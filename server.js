import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { initializeApp as initializeAdminApp, getApps as getAdminApps, applicationDefault } from 'firebase-admin/app';
import { getAuth as getAdminAuth } from 'firebase-admin/auth';
import { getFirestore as getAdminFirestore } from 'firebase-admin/firestore';
import { ingestLiveSignals, DEFAULT_REDDIT_SUBS, DEFAULT_X_LEAKERS } from './lib/ingestion.js';
import { clusterAndScorePosts, computeDriftSnapshot } from './lib/mlEngine.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 8080);
const HOST = process.env.K_SERVICE ? '0.0.0.0' : '127.0.0.1';
const REFRESH_TTL_MS = 15 * 60 * 1000;
const MANUAL_COOLDOWN_MS = 25 * 1000;

function loadFirebaseConfig() {
  const cfgPath = path.join(__dirname, 'firebase-applet-config.json');
  if (!fs.existsSync(cfgPath)) return null;
  try {
    return JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
  } catch (err) {
    console.error('Failed to parse firebase-applet-config.json:', err.message);
    return null;
  }
}

const firebaseConfig = loadFirebaseConfig();
let adminDb = null;
let adminAuth = null;

if (firebaseConfig?.projectId) {
  try {
    const app =
      getAdminApps().length > 0
        ? getAdminApps()[0]
        : initializeAdminApp({
            credential: applicationDefault(),
            projectId: firebaseConfig.projectId,
          });
    adminDb = firebaseConfig.firestoreDatabaseId
      ? getAdminFirestore(app, firebaseConfig.firestoreDatabaseId)
      : getAdminFirestore(app);
    adminAuth = getAdminAuth(app);
  } catch (err) {
    console.warn('Firebase Admin initialization warning:', err.message);
  }
}

const app = express();
app.use(express.json({ limit: '100kb' }));

let inflightRefresh = null;
let lastRefreshedAt = 0;
let memorySnapshot = {
  clusters: [],
  drift: null,
};

async function readClustersFromFirestore() {
  if (!adminDb) return null;
  try {
    const [clustersSnap, driftDoc] = await Promise.all([
      adminDb.collection('clusters').orderBy('signalScore', 'desc').limit(80).get(),
      adminDb.collection('driftSnapshots').doc('latest').get(),
    ]);
    if (clustersSnap.empty) return null;
    const clusters = clustersSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
    const drift = driftDoc.exists ? { id: driftDoc.id, ...driftDoc.data() } : null;
    return { clusters, drift };
  } catch (err) {
    console.warn('Firestore read warning:', err.message);
    return null;
  }
}

async function persistToFirestore(clusters, drift) {
  if (!adminDb) return false;
  try {
    const batch = adminDb.batch();
    const topClusters = clusters.slice(0, 60);
    for (const cluster of topClusters) {
      const ref = adminDb.collection('clusters').doc(cluster.id);
      batch.set(ref, cluster, { merge: true });
    }
    const driftRef = adminDb.collection('driftSnapshots').doc('latest');
    batch.set(driftRef, drift, { merge: false });
    await batch.commit();
    return true;
  } catch (err) {
    console.warn('Firestore persist warning:', err.message);
    return false;
  }
}

async function loadUserCustomSources(uid) {
  if (!adminDb || !uid) return [];
  try {
    const snap = await adminDb
      .collection('watchlists')
      .where('ownerId', '==', uid)
      .limit(12)
      .get();
    return snap.docs.map((d) => d.data());
  } catch (err) {
    console.warn('Failed to load user watchlist sources:', err.message);
    return [];
  }
}

async function runIngestionPipeline(customSources = []) {
  const nowMs = Date.now();
  const { posts, sourceHealth } = await ingestLiveSignals({ customSources });
  const clusters = clusterAndScorePosts(posts, { nowMs });
  const drift = computeDriftSnapshot(clusters, posts.length, sourceHealth, nowMs);

  memorySnapshot = { clusters, drift };
  lastRefreshedAt = nowMs;

  if (clusters.length > 0) {
    await persistToFirestore(clusters, drift);
  }

  return { clusters, drift, persistedAt: new Date(nowMs).toISOString() };
}

async function ensureFreshData(force = false, customSources = []) {
  const now = Date.now();
  if (!force && memorySnapshot.clusters.length > 0 && now - lastRefreshedAt < REFRESH_TTL_MS) {
    return memorySnapshot;
  }

  if (!force && memorySnapshot.clusters.length === 0) {
    const stored = await readClustersFromFirestore();
    if (stored && stored.clusters.length > 0) {
      memorySnapshot = stored;
      const storedMs = stored.drift?.generatedAt ? Date.parse(stored.drift.generatedAt) : 0;
      if (Number.isFinite(storedMs) && now - storedMs < REFRESH_TTL_MS) {
        lastRefreshedAt = storedMs;
        return stored;
      }
    }
  }

  if (!inflightRefresh) {
    inflightRefresh = runIngestionPipeline(customSources).finally(() => {
      inflightRefresh = null;
    });
  }
  return inflightRefresh;
}

app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    lastRefreshedAt: lastRefreshedAt ? new Date(lastRefreshedAt).toISOString() : null,
    totalClusters: memorySnapshot.clusters.length,
    gaitState: memorySnapshot.drift?.gaitState || 'TROT',
  });
});

app.get('/api/signals', async (_req, res) => {
  try {
    const data = await ensureFreshData(false);
    res.json({
      clusters: data.clusters || [],
      drift: data.drift || null,
      lastRefreshedAt: lastRefreshedAt ? new Date(lastRefreshedAt).toISOString() : null,
      defaults: {
        subreddits: DEFAULT_REDDIT_SUBS,
        xLeakers: DEFAULT_X_LEAKERS,
      },
    });
  } catch (err) {
    console.error('Error serving /api/signals:', err);
    res.status(500).json({ error: 'Unable to load live signals right now.' });
  }
});

app.post('/api/refresh', async (req, res) => {
  try {
    let customSources = [];
    const authHeader = req.headers.authorization || '';
    if (authHeader.startsWith('Bearer ')) {
      const idToken = authHeader.slice(7).trim();
      if (!adminAuth) {
        return res.status(503).json({ error: 'Authentication verification unavailable.' });
      }
      try {
        const decoded = await adminAuth.verifyIdToken(idToken);
        customSources = await loadUserCustomSources(decoded.uid);
      } catch {
        return res.status(401).json({ error: 'Invalid or expired sign-in token.' });
      }
    } else if (Date.now() - lastRefreshedAt < MANUAL_COOLDOWN_MS && memorySnapshot.clusters.length > 0) {
      return res.json({
        clusters: memorySnapshot.clusters,
        drift: memorySnapshot.drift,
        lastRefreshedAt: new Date(lastRefreshedAt).toISOString(),
        cached: true,
        defaults: {
          subreddits: DEFAULT_REDDIT_SUBS,
          xLeakers: DEFAULT_X_LEAKERS,
        },
      });
    }

    const data = await ensureFreshData(true, customSources);
    res.json({
      clusters: data.clusters || [],
      drift: data.drift || null,
      lastRefreshedAt: new Date(lastRefreshedAt).toISOString(),
      cached: false,
      defaults: {
        subreddits: DEFAULT_REDDIT_SUBS,
        xLeakers: DEFAULT_X_LEAKERS,
      },
    });
  } catch (err) {
    console.error('Error refreshing signals:', err);
    res.status(500).json({ error: 'Refresh failed. Please retry shortly.' });
  }
});

// Serve built Vite SPA
const distDir = path.join(__dirname, 'dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api/')) return next();
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

app.listen(PORT, HOST, () => {
  console.log(`Equus Radar listening at http://localhost:${PORT}`);
  // Warm initial cache asynchronously after bind
  ensureFreshData(false).catch((err) => {
    console.warn('Warmup fetch note:', err.message);
  });
});
