import { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  query,
  setDoc,
  where,
} from 'firebase/firestore';
import {
  Activity,
  Bookmark,
  BookmarkCheck,
  ExternalLink,
  LogIn,
  LogOut,
  Radio,
  RefreshCw,
  Search,
  Terminal,
  Trash2,
} from 'lucide-react';
import {
  auth,
  db,
  handleFirestoreError,
  isEmbeddedPreview,
  normalizeLocalhostIfNeeded,
  OperationType,
  signInWithGoogle,
  signOutUser,
} from './lib/firebase';
import type {
  DefaultLeaker,
  DriftSnapshot,
  PlatformId,
  SignalCluster,
  UserBookmark,
  WatchlistSource,
} from './types';
import { blockMeter, SignalInspector, VERDICT_STAMP } from './components/SignalInspector';
import { AsciiPaintingBackdrop } from './components/AsciiPaintingBackdrop';
import { DriftDashboard } from './components/DriftDashboard';
import { WatchlistView } from './components/WatchlistView';
import { MEDIEVAL_PAINTINGS, type MedievalPainting } from './lib/paintings';

type ActiveTab = 'feed' | 'drift' | 'watchlist' | 'saved';

const CATEGORIES = [
  'All',
  'Coding Agents',
  'MCP & Skills',
  'Models & Weights',
  'Evals & Harnesses',
  'Leaks & Rumors',
  'Infra & Latency',
];

const PLATFORM_CODE: Record<PlatformId, string> = {
  reddit: 'REDDIT',
  hn: 'HN',
  arxiv: 'ARXIV',
  labs: 'LABS',
  x: 'X_BRDG',
};

function formatAge(iso: string): string {
  const diffMin = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60000));
  if (diffMin < 60) return `${diffMin}m`;
  const diffHr = Math.round(diffMin / 60);
  if (diffHr < 48) return `${diffHr}h`;
  return `${Math.round(diffHr / 24)}d`;
}

function formatUtcClock(now: Date): string {
  return now.toISOString().slice(11, 19);
}

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('feed');
  const [clusters, setClusters] = useState<SignalCluster[]>([]);
  const [drift, setDrift] = useState<DriftSnapshot | null>(null);
  const [defaultSubreddits, setDefaultSubreddits] = useState<string[]>([
    'LocalLLaMA',
    'ClaudeAI',
    'OpenAI',
    'MachineLearning',
    'singularity',
  ]);
  const [defaultLeakers, setDefaultLeakers] = useState<DefaultLeaker[]>([]);
  const [activePainting, setActivePainting] = useState<MedievalPainting>(MEDIEVAL_PAINTINGS[0]);
  const [showAsciiBg, setShowAsciiBg] = useState(true);
  const [utcTime, setUtcTime] = useState(() => formatUtcClock(new Date()));

  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [verdictFilter, setVerdictFilter] = useState('All');
  const [platformFilter, setPlatformFilter] = useState('All');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);

  // Auth & User Firestore state
  const [user, setUser] = useState<User | null>(null);
  const [authBanner, setAuthBanner] = useState<string | null>(null);
  const [showOpenInBrowserLink, setShowOpenInBrowserLink] = useState(false);
  const [bookmarks, setBookmarks] = useState<UserBookmark[]>([]);
  const [watchlists, setWatchlists] = useState<WatchlistSource[]>([]);
  const [isSavingBookmark, setIsSavingBookmark] = useState(false);
  const [isSubmittingWatchlist, setIsSubmittingWatchlist] = useState(false);

  useEffect(() => {
    normalizeLocalhostIfNeeded();
    const timer = window.setInterval(() => setUtcTime(formatUtcClock(new Date())), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const fetchSignals = useCallback(async () => {
    try {
      setLoadError(null);
      const res = await fetch('/api/signals');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      setClusters(data.clusters || []);
      setDrift(data.drift || null);
      if (data.defaults?.subreddits) setDefaultSubreddits(data.defaults.subreddits);
      if (data.defaults?.xLeakers) setDefaultLeakers(data.defaults.xLeakers);
      setSelectedId((prev) => prev || data.clusters?.[0]?.id || null);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Unable to load live signals.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchSignals();
  }, [fetchSignals]);

  // Authenticated Firestore realtime listeners — attached only when signed in
  useEffect(() => {
    let unsubBookmarks: (() => void) | null = null;
    let unsubWatchlists: (() => void) | null = null;

    const unsubAuth = onAuthStateChanged(auth, (currentUser) => {
      unsubBookmarks?.();
      unsubWatchlists?.();
      unsubBookmarks = null;
      unsubWatchlists = null;

      setUser(currentUser);
      if (!currentUser) {
        setBookmarks([]);
        setWatchlists([]);
        return;
      }

      const bookmarksQ = query(
        collection(db, 'bookmarks'),
        where('ownerId', '==', currentUser.uid)
      );
      unsubBookmarks = onSnapshot(
        bookmarksQ,
        (snap) => {
          const items = snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<UserBookmark, 'id'>) }))
            .sort((a, b) => Date.parse(b.savedAt) - Date.parse(a.savedAt));
          setBookmarks(items);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'bookmarks')
      );

      const watchlistsQ = query(
        collection(db, 'watchlists'),
        where('ownerId', '==', currentUser.uid)
      );
      unsubWatchlists = onSnapshot(
        watchlistsQ,
        (snap) => {
          const items = snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<WatchlistSource, 'id'>) }))
            .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
          setWatchlists(items);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'watchlists')
      );
    });

    return () => {
      unsubAuth();
      unsubBookmarks?.();
      unsubWatchlists?.();
    };
  }, []);

  const handleSignIn = useCallback(async (): Promise<User | null> => {
    setAuthBanner(null);
    if (isEmbeddedPreview()) setShowOpenInBrowserLink(true);
    try {
      const signedInUser = await signInWithGoogle();
      setShowOpenInBrowserLink(false);
      return signedInUser;
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      if (
        code === 'auth/popup-blocked' ||
        code === 'auth/popup-closed-by-user' ||
        code === 'auth/cancelled-popup-request' ||
        code === 'auth/unauthorized-domain'
      ) {
        setShowOpenInBrowserLink(true);
        setAuthBanner('Sign-in popup blocked in this frame. Open in a standalone browser tab to sign in.');
      } else {
        setAuthBanner(err instanceof Error ? err.message : 'Sign-in failed. Please retry.');
      }
      return null;
    }
  }, []);

  const handleRefresh = useCallback(async () => {
    setIsRefreshing(true);
    setLoadError(null);
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (auth.currentUser) {
        const token = await auth.currentUser.getIdToken();
        headers.Authorization = `Bearer ${token}`;
      }
      const res = await fetch('/api/refresh', { method: 'POST', headers });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      setClusters(data.clusters || []);
      setDrift(data.drift || null);
      if (data.clusters?.[0]?.id) {
        setSelectedId((prev) => prev || data.clusters[0].id);
      }
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Refresh failed.');
    } finally {
      setIsRefreshing(false);
    }
  }, []);

  const bookmarkedClusterIds = useMemo(
    () => new Set(bookmarks.map((b) => b.clusterId)),
    [bookmarks]
  );

  const handleToggleBookmark = useCallback(
    async (cluster: SignalCluster) => {
      setIsSavingBookmark(true);
      try {
        const hadUser = Boolean(auth.currentUser);
        let activeUser = auth.currentUser;
        if (!activeUser) {
          activeUser = await handleSignIn();
          if (!activeUser) return;
        }

        const docId = `${activeUser.uid}_${cluster.id}`.slice(0, 140);
        const ref = doc(db, 'bookmarks', docId);
        const alreadySaved =
          bookmarkedClusterIds.has(cluster.id) ||
          (!hadUser && (await getDoc(ref).catch(() => null))?.exists());

        if (alreadySaved && hadUser) {
          try {
            await deleteDoc(ref);
          } catch (err) {
            handleFirestoreError(err, OperationType.DELETE, `bookmarks/${docId}`);
          }
        } else if (!alreadySaved) {
          try {
            await setDoc(ref, {
              ownerId: activeUser.uid,
              clusterId: cluster.id,
              headline: cluster.headline.slice(0, 280),
              category: cluster.category.slice(0, 48),
              verdict: cluster.verdict.slice(0, 32),
              signalScore: Number(cluster.signalScore) || 0,
              primaryUrl: (cluster.primaryUrl || '').slice(0, 600),
              note: cluster.agenticTakeaway.slice(0, 400),
              savedAt: new Date().toISOString(),
            });
          } catch (err) {
            handleFirestoreError(err, OperationType.CREATE, `bookmarks/${docId}`);
          }
        }
      } finally {
        setIsSavingBookmark(false);
      }
    },
    [bookmarkedClusterIds, handleSignIn]
  );

  const handleDeleteBookmark = useCallback(async (bookmarkId: string) => {
    try {
      await deleteDoc(doc(db, 'bookmarks', bookmarkId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `bookmarks/${bookmarkId}`);
    }
  }, []);

  const handleAddWatchlistSource = useCallback(
    async (payload: {
      platform: 'x' | 'reddit' | 'rss';
      handle: string;
      feedUrl: string;
      focusTag: string;
    }) => {
      setIsSubmittingWatchlist(true);
      try {
        let activeUser = auth.currentUser;
        if (!activeUser) {
          activeUser = await handleSignIn();
          if (!activeUser) return;
        }
        const safeKey = payload.handle.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40);
        const docId = `${activeUser.uid}_${payload.platform}_${safeKey}_${Date.now().toString(36)}`;
        const ref = doc(db, 'watchlists', docId);
        try {
          await setDoc(ref, {
            ownerId: activeUser.uid,
            platform: payload.platform,
            handle: payload.handle.slice(0, 80),
            feedUrl: payload.feedUrl.slice(0, 500),
            focusTag: payload.focusTag.slice(0, 48),
            credibilityWeight: payload.platform === 'rss' ? 0.8 : payload.platform === 'reddit' ? 0.7 : 0.65,
            createdAt: new Date().toISOString(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, `watchlists/${docId}`);
        }
      } finally {
        setIsSubmittingWatchlist(false);
      }
    },
    [handleSignIn]
  );

  const handleDeleteWatchlistSource = useCallback(async (id: string) => {
    try {
      await deleteDoc(doc(db, 'watchlists', id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `watchlists/${id}`);
    }
  }, []);

  const filteredClusters = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return clusters.filter((c) => {
      if (categoryFilter !== 'All' && c.category !== categoryFilter) return false;
      if (verdictFilter !== 'All' && c.verdict !== verdictFilter) return false;
      if (platformFilter !== 'All' && !c.platforms.includes(platformFilter as PlatformId)) return false;
      if (!q) return true;
      const haystack = `${c.headline} ${c.summary} ${c.entities.join(' ')} ${c.category}`.toLowerCase();
      return haystack.includes(q);
    });
  }, [clusters, categoryFilter, verdictFilter, platformFilter, searchQuery]);

  const selectedCluster = useMemo(
    () => filteredClusters.find((c) => c.id === selectedId) || filteredClusters[0] || null,
    [filteredClusters, selectedId]
  );

  const standaloneUrl = typeof window !== 'undefined' ? window.location.href : '';

  return (
    <div className="relative min-h-screen pb-20 text-[var(--color-bone)] lg:pb-10">
      <AsciiPaintingBackdrop painting={activePainting} showAscii={showAsciiBg} />

      {/* Top Cloister Phosphor Command Bar */}
      <header className="sticky top-0 z-30 border-b border-[var(--color-grid-line)] bg-[var(--color-stone-void)]/82 backdrop-blur-sm">
        <div className="mx-auto flex max-w-[1480px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          {/* Left: Brand & Status */}
          <div className="flex items-center gap-4">
            <div>
              <h1 className="font-pixel text-[22px] leading-none text-[var(--color-bone)]">
                EQUUS_RADAR <span className="text-xs text-[var(--color-ash)]">v1.5</span>
              </h1>
              <div className="mt-1 font-pixel text-[11px] text-[var(--color-verdigris)]">
                [● SIGNAL_BOARD_ONLINE // AGENTIC_TELEMETRY]
              </div>
            </div>

            {/* Desktop Primary Tabs */}
            <nav aria-label="Primary sections" className="hidden items-center gap-1.5 lg:flex">
              {(
                [
                  { id: 'feed', label: 'SIGNAL_FEED', badge: filteredClusters.length },
                  { id: 'drift', label: 'DRIFT_PSI' },
                  { id: 'watchlist', label: 'WATCHLIST', badge: watchlists.length || undefined },
                  { id: 'saved', label: 'SAVED', badge: bookmarks.length || undefined },
                ] as const
              ).map((tab) => {
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`border px-3 py-1.5 font-pixel text-[11px] uppercase transition ${
                      active
                        ? 'border-[var(--color-amber)] bg-[var(--color-amber)] text-[#121311]'
                        : 'border-[var(--color-grid-line)] bg-[var(--color-stone-panel)] text-[var(--color-ash)] hover:border-[var(--color-grid-strong)] hover:text-[var(--color-bone)]'
                    }`}
                  >
                    {tab.label}
                    {'badge' in tab && tab.badge !== undefined ? ` (${tab.badge})` : ''}
                  </button>
                );
              })}
            </nav>
          </div>

          {/* Right: Live Telemetry Readout + Sync + Auth */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="hidden items-center gap-3 border border-[var(--color-grid-line)] bg-[var(--color-stone-panel)] px-3 py-1.5 font-pixel text-[11px] text-[var(--color-ash)] xl:flex">
              <span>SIGMA: +{(drift?.topVelocityZ ?? 0).toFixed(2)}σ</span>
              <span>|</span>
              <span>PSI: {drift ? drift.overallPsi.toFixed(2) : '—'}</span>
              <span>|</span>
              <span className="text-[var(--color-bone)]">UTC: {utcTime}</span>
            </div>

            <button
              type="button"
              onClick={handleRefresh}
              disabled={isRefreshing}
              className="inline-flex items-center gap-1.5 border border-[var(--color-grid-line)] bg-[var(--color-stone-panel)] px-2.5 py-1.5 font-pixel text-[11px] uppercase text-[var(--color-bone)] transition hover:border-[var(--color-amber)] disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 text-[var(--color-amber)] ${isRefreshing ? 'animate-spin' : ''}`} />
              <span>{isRefreshing ? 'SYNCING' : 'SYNC'}</span>
            </button>

            {user ? (
              <div className="flex items-center gap-2 border border-[var(--color-grid-line)] bg-[var(--color-stone-panel)] px-2.5 py-1.5 font-pixel text-[11px]">
                <span className="max-w-[110px] truncate text-[var(--color-bone)]">
                  {user.displayName || user.email}
                </span>
                <button
                  type="button"
                  onClick={signOutUser}
                  aria-label="Sign out"
                  title="Sign out"
                  className="text-[var(--color-ash)] hover:text-[var(--color-crimson)]"
                >
                  <LogOut className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={handleSignIn}
                className="inline-flex items-center gap-1.5 border border-[var(--color-amber)] bg-[var(--color-amber)]/15 px-2.5 py-1.5 font-pixel text-[11px] uppercase text-[var(--color-bone)] transition hover:bg-[var(--color-amber)] hover:text-[#121311]"
              >
                <LogIn className="h-3.5 w-3.5" />
                <span>Sign in with Google</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="relative z-10 mx-auto max-w-[1480px] space-y-4 px-4 pt-4 sm:px-6">
        {(authBanner || showOpenInBrowserLink) && (
          <div
            role="alert"
            className="cloister-panel flex flex-wrap items-center justify-between gap-2 border-[var(--color-amber)] px-4 py-2.5 font-pixel text-[11px]"
          >
            <span>{authBanner || 'Open Equus Radar in a standalone browser tab to complete Google Sign-In.'}</span>
            <a
              href={standaloneUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 bg-[var(--color-amber)] px-2.5 py-1 text-[#121311]"
            >
              <span>OPEN IN BROWSER TO SIGN IN</span>
              <ExternalLink className="h-3 w-3" />
            </a>
          </div>
        )}

        {loadError && (
          <div
            role="alert"
            className="cloister-panel flex items-center justify-between gap-3 border-[var(--color-crimson)] px-4 py-2.5 font-pixel text-[11px]"
          >
            <span>[SYNC_ERROR] {loadError}</span>
            <button
              type="button"
              onClick={handleRefresh}
              className="border border-[var(--color-grid-strong)] px-2.5 py-1 hover:border-[var(--color-amber)]"
            >
              RETRY
            </button>
          </div>
        )}

        {activeTab === 'feed' && (
          <div className="grid gap-4 lg:grid-cols-[minmax(0,1.38fr)_minmax(360px,0.78fr)] lg:items-start">
            {/* Left Column: ASCII Pipeline Schematic + Departure Board Table */}
            <div className="space-y-4 min-w-0">
              {/* ASCII Schematic Pipeline Stream (Signature Move from Option B) */}
              <section className="cloister-panel overflow-x-auto px-4 py-3">
                <div className="mb-2 flex items-center justify-between gap-2 font-pixel text-[11px] uppercase text-[var(--color-ash)]">
                  <span>░ PIPELINE_STREAM</span>
                  <span className="text-[var(--color-verdigris)]">
                    {drift ? `${drift.totalRawPosts} RAW · ${drift.totalClusters} CLUSTERS · GAIT:${drift.gaitState}` : 'WARMING_UP'}
                  </span>
                </div>
                <div className="flex min-w-max items-center gap-2 font-pixel text-[11px] text-[var(--color-bone)]">
                  <span className="border border-[var(--color-grid-strong)] bg-[var(--color-stone-void)] px-2.5 py-1">
                    [HN/ARXIV/LABS]
                  </span>
                  <span className="text-[var(--color-ash-dim)]">──►</span>
                  <span className="border border-[var(--color-grid-strong)] bg-[var(--color-stone-void)] px-2.5 py-1">
                    [TF-IDF_CLUSTER]
                  </span>
                  <span className="text-[var(--color-ash-dim)]">──►</span>
                  <span className="border border-[var(--color-grid-strong)] bg-[var(--color-stone-void)] px-2.5 py-1">
                    [BURST_Z_SCORE]
                  </span>
                  <span className="text-[var(--color-ash-dim)]">──►</span>
                  <span className="border border-[var(--color-grid-strong)] bg-[var(--color-stone-void)] px-2.5 py-1">
                    [PSI_DRIFT]
                  </span>
                  <span className="text-[var(--color-ash-dim)]">──►</span>
                  <span className="border border-[var(--color-amber)] bg-[var(--color-amber)]/15 px-2.5 py-1 text-[var(--color-amber)]">
                    [SIGNAL_BOARD]
                  </span>
                </div>
              </section>

              {/* Filter Bar */}
              <div className="cloister-panel space-y-2.5 p-3">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                  <label className="relative flex-1">
                    <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[var(--color-ash-dim)]" />
                    <input
                      type="search"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Filter model, MCP, coding agent, harness, or leaker..."
                      className="w-full border border-[var(--color-grid-line)] bg-[var(--color-stone-void)] py-1.5 pr-3 pl-9 text-xs text-[var(--color-bone)] placeholder:text-[var(--color-ash-dim)]"
                    />
                  </label>

                  <div className="flex flex-wrap gap-2">
                    <select
                      aria-label="Filter by verdict"
                      value={verdictFilter}
                      onChange={(e) => setVerdictFilter(e.target.value)}
                      className="border border-[var(--color-grid-line)] bg-[var(--color-stone-void)] px-2.5 py-1.5 font-pixel text-[11px] uppercase text-[var(--color-bone)]"
                    >
                      <option value="All">VERDICT: ALL</option>
                      <option value="Confirmed">CONFIRMED</option>
                      <option value="Corroborated">CORROBORATED</option>
                      <option value="Leak / Rumor">LEAK / RUMOR</option>
                      <option value="Hype">HYPE</option>
                    </select>

                    <select
                      aria-label="Filter by source platform"
                      value={platformFilter}
                      onChange={(e) => setPlatformFilter(e.target.value)}
                      className="border border-[var(--color-grid-line)] bg-[var(--color-stone-void)] px-2.5 py-1.5 font-pixel text-[11px] uppercase text-[var(--color-bone)]"
                    >
                      <option value="All">SOURCE: ALL</option>
                      <option value="hn">HACKER NEWS</option>
                      <option value="arxiv">ARXIV / HF</option>
                      <option value="labs">AI LABS</option>
                      <option value="reddit">REDDIT</option>
                      <option value="x">X BRIDGE</option>
                    </select>
                  </div>
                </div>

                <div className="flex gap-1.5 overflow-x-auto pb-0.5">
                  {CATEGORIES.map((cat) => {
                    const active = categoryFilter === cat;
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setCategoryFilter(cat)}
                        className={`shrink-0 border px-2.5 py-1 font-pixel text-[11px] uppercase transition ${
                          active
                            ? 'border-[var(--color-amber)] bg-[var(--color-amber)]/18 text-[var(--color-amber)]'
                            : 'border-[var(--color-grid-line)] bg-[var(--color-stone-void)] text-[var(--color-ash)] hover:border-[var(--color-grid-strong)] hover:text-[var(--color-bone)]'
                        }`}
                      >
                        {cat}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Tabular Signal Departure Board */}
              <section aria-label="Tabular Signal Feed" className="cloister-panel">
                <div className="flex items-center justify-between border-b border-[var(--color-grid-line)] px-4 py-2.5 font-pixel text-[11px] uppercase text-[var(--color-ash)]">
                  <span>░ TABULAR_SIGNAL_FEED</span>
                  <span>{filteredClusters.length} ROWS</span>
                </div>

                {/* Desktop Column Header Row */}
                <div className="hidden grid-cols-[62px_68px_minmax(0,1fr)_72px_104px_118px_32px] items-center gap-3 border-b border-[var(--color-grid-line)] bg-[var(--color-stone-void)] px-4 py-2 font-pixel text-[11px] uppercase text-[var(--color-ash)] md:grid">
                  <span>AGE ]</span>
                  <span>ORIGIN ]</span>
                  <span>SIGNAL_METRIC / NEWS ]</span>
                  <span>BURST ]</span>
                  <span>STATUS ]</span>
                  <span>BLOCK_METER ]</span>
                  <span className="sr-only">Save</span>
                </div>

                {isLoading ? (
                  <div className="divide-y divide-[var(--color-grid-line)]">
                    {Array.from({ length: 8 }).map((_, i) => (
                      <div key={i} className="h-14 animate-pulse bg-[var(--color-stone-panel)]" />
                    ))}
                  </div>
                ) : filteredClusters.length === 0 ? (
                  <div className="p-10 text-center font-pixel text-xs text-[var(--color-ash)]">
                    NO MATCHING SIGNALS. CLEAR FILTERS OR CLICK SYNC.
                  </div>
                ) : (
                  <div className="divide-y divide-[var(--color-grid-line)]">
                    {filteredClusters.map((cluster) => {
                      const isSelected = selectedCluster?.id === cluster.id;
                      const saved = bookmarkedClusterIds.has(cluster.id);
                      const originLabel = PLATFORM_CODE[cluster.platforms[0]] || 'FEED';
                      return (
                        <article
                          key={cluster.id}
                          role="button"
                          tabIndex={0}
                          onClick={() => {
                            setSelectedId(cluster.id);
                            setMobileDrawerOpen(true);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              setSelectedId(cluster.id);
                              setMobileDrawerOpen(true);
                            }
                          }}
                          className={`cursor-pointer px-4 py-3 transition ${
                            isSelected
                              ? 'bg-[var(--color-stone-elevated)]/85 ring-1 ring-inset ring-[var(--color-amber)]'
                              : 'hover:bg-[var(--color-stone-hover)]/70'
                          }`}
                        >
                          {/* Desktop Tabular Departure Row */}
                          <div className="hidden grid-cols-[62px_68px_minmax(0,1fr)_72px_104px_118px_32px] items-center gap-3 md:grid">
                            <span className="font-pixel text-[11px] text-[var(--color-ash)]">
                              {formatAge(cluster.publishedAt)}
                            </span>
                            <span className="font-pixel text-[11px] text-[var(--color-verdigris)]">
                              {originLabel}
                            </span>
                            <div className="min-w-0">
                              <div className="truncate text-[13px] font-medium text-[var(--color-bone)]">
                                {cluster.headline}
                              </div>
                              <div className="mt-0.5 truncate font-pixel text-[11px] text-[var(--color-ash-dim)]">
                                {cluster.category.toUpperCase()}
                                {cluster.sourceCount > 1 ? ` · ${cluster.sourceCount} SOURCES` : ''}
                              </div>
                            </div>
                            <span className="font-pixel text-[11px] text-[var(--color-amber)]">
                              {cluster.velocityZScore >= 0
                                ? `+${cluster.velocityZScore.toFixed(2)}`
                                : cluster.velocityZScore.toFixed(2)}
                              σ
                            </span>
                            <span
                              className={`inline-block text-center font-pixel text-[11px] uppercase px-1.5 py-0.5 ${
                                VERDICT_STAMP[cluster.verdict] || VERDICT_STAMP.Corroborated
                              }`}
                            >
                              {cluster.verdict === 'Leak / Rumor' ? 'LEAK' : cluster.verdict.toUpperCase()}
                            </span>
                            <span className="font-pixel text-[11px] text-[var(--color-bone)]">
                              <span className="text-[var(--color-bone)]/85">{blockMeter(cluster.signalScore, 7)}</span>{' '}
                              {cluster.signalScore}%
                            </span>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleToggleBookmark(cluster);
                              }}
                              aria-label={saved ? 'Remove bookmark' : 'Save signal'}
                              className={`p-1 ${
                                saved
                                  ? 'text-[var(--color-amber)]'
                                  : 'text-[var(--color-ash-dim)] hover:text-[var(--color-bone)]'
                              }`}
                            >
                              {saved ? <BookmarkCheck className="h-4 w-4" /> : <Bookmark className="h-4 w-4" />}
                            </button>
                          </div>

                          {/* Mobile / Android Tactical Card */}
                          <div className="space-y-2 md:hidden">
                            <div className="flex items-center justify-between gap-2 font-pixel text-[11px]">
                              <div className="flex items-center gap-2">
                                <span
                                  className={`px-1.5 py-0.5 uppercase ${
                                    VERDICT_STAMP[cluster.verdict] || VERDICT_STAMP.Corroborated
                                  }`}
                                >
                                  {cluster.verdict === 'Leak / Rumor' ? 'LEAK' : cluster.verdict.toUpperCase()}
                                </span>
                                <span className="text-[var(--color-verdigris)]">{originLabel}</span>
                                <span className="text-[var(--color-ash-dim)]">{formatAge(cluster.publishedAt)}</span>
                              </div>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleToggleBookmark(cluster);
                                }}
                                aria-label={saved ? 'Remove bookmark' : 'Save signal'}
                                className={saved ? 'text-[var(--color-amber)]' : 'text-[var(--color-ash)]'}
                              >
                                {saved ? <BookmarkCheck className="h-4 w-4" /> : <Bookmark className="h-4 w-4" />}
                              </button>
                            </div>
                            <h3 className="text-sm leading-snug font-medium text-[var(--color-bone)]">
                              {cluster.headline}
                            </h3>
                            <div className="flex items-center justify-between font-pixel text-[11px] text-[var(--color-ash)]">
                              <span>{blockMeter(cluster.signalScore, 8)} {cluster.signalScore}%</span>
                              <span className="text-[var(--color-amber)]">
                                {cluster.velocityZScore >= 0 ? `+${cluster.velocityZScore.toFixed(1)}` : cluster.velocityZScore.toFixed(1)}σ
                              </span>
                            </div>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </section>
            </div>

            {/* Right Column: Sticky Signal Inspector */}
            <div className="sticky top-[74px] hidden lg:block">
              <SignalInspector
                cluster={selectedCluster}
                isBookmarked={selectedCluster ? bookmarkedClusterIds.has(selectedCluster.id) : false}
                isSavingBookmark={isSavingBookmark}
                onToggleBookmark={handleToggleBookmark}
              />
            </div>
          </div>
        )}

        {activeTab === 'drift' && <DriftDashboard drift={drift} />}

        {activeTab === 'watchlist' && (
          <WatchlistView
            user={user}
            watchlists={watchlists}
            defaultSubreddits={defaultSubreddits}
            defaultLeakers={defaultLeakers}
            isSubmitting={isSubmittingWatchlist}
            isRefreshing={isRefreshing}
            onAddSource={handleAddWatchlistSource}
            onDeleteSource={handleDeleteWatchlistSource}
            onSyncWithWatchlist={handleRefresh}
          />
        )}

        {activeTab === 'saved' && (
          <section className="cloister-panel p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--color-grid-line)] pb-3">
              <h2 className="font-pixel text-xs uppercase text-[var(--color-bone)]">
                ░ SAVED_AGENTIC_SIGNALS ({bookmarks.length})
              </h2>
              {!user && (
                <button
                  type="button"
                  onClick={handleSignIn}
                  className="bg-[var(--color-amber)] px-3 py-1 font-pixel text-[11px] uppercase text-[#121311]"
                >
                  Sign in with Google
                </button>
              )}
            </div>

            {!user ? (
              <p className="mt-5 font-pixel text-xs text-[var(--color-ash)]">
                SIGN IN WITH GOOGLE TO SYNC BOOKMARKED SIGNALS ACROSS PC AND ANDROID.
              </p>
            ) : bookmarks.length === 0 ? (
              <p className="mt-5 font-pixel text-xs text-[var(--color-ash)]">
                NO SAVED SIGNALS YET. CLICK THE BOOKMARK ICON ON ANY ROW IN SIGNAL_FEED.
              </p>
            ) : (
              <ul className="mt-3 divide-y divide-[var(--color-grid-line)]">
                {bookmarks.map((bm) => (
                  <li key={bm.id} className="flex items-start justify-between gap-4 py-3.5">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2 font-pixel text-[11px]">
                        <span className="bg-[var(--color-verdigris)] px-1.5 py-0.5 uppercase text-[#121311]">
                          {bm.verdict}
                        </span>
                        <span className="text-[var(--color-ash)]">{bm.category.toUpperCase()}</span>
                        <span className="text-[var(--color-amber)]">SCORE:{bm.signalScore}%</span>
                      </div>
                      <a
                        href={bm.primaryUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-1.5 block text-sm font-medium text-[var(--color-bone)] hover:text-[var(--color-amber)]"
                      >
                        {bm.headline}
                      </a>
                      {bm.note && (
                        <p className="mt-1 text-xs leading-relaxed text-[var(--color-ash)]">{bm.note}</p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteBookmark(bm.id)}
                      aria-label="Delete saved signal"
                      className="p-1 text-[var(--color-ash)] hover:text-[var(--color-crimson)]"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}

        {/* Bottom Technical Status Rail + Subtle Ambient Backdrop Controls */}
        <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--color-grid-line)] pt-3 font-pixel text-[11px] text-[var(--color-ash-dim)]">
          <span>
            OBSERVATORY // LIVE_PIPELINE · GAIT: {drift?.gaitState || 'TROT'} · CLUSTERS: {clusters.length}
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex items-center gap-1.5">
              <span>BG:</span>
              <select
                aria-label="Select background painting"
                value={activePainting.id}
                onChange={(e) => {
                  const found = MEDIEVAL_PAINTINGS.find((p) => p.id === e.target.value);
                  if (found) setActivePainting(found);
                }}
                className="border border-[var(--color-grid-line)] bg-[var(--color-stone-void)]/85 px-1.5 py-0.5 font-pixel text-[11px] text-[var(--color-ash)] hover:border-[var(--color-grid-strong)]"
              >
                {MEDIEVAL_PAINTINGS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.shortLabel.toUpperCase()} ({p.year})
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              onClick={() => setShowAsciiBg((v) => !v)}
              className="border border-[var(--color-grid-line)] bg-[var(--color-stone-void)]/85 px-1.5 py-0.5 font-pixel text-[11px] text-[var(--color-ash)] hover:border-[var(--color-amber)] hover:text-[var(--color-bone)]"
            >
              [ASCII: {showAsciiBg ? 'ON' : 'OFF'}]
            </button>
            <span className="hidden xl:inline">DEPARTURE MONO (SIL OFL)</span>
          </div>
        </footer>
      </main>

      {/* Mobile / Android Slide-up Cluster Detail Sheet */}
      {mobileDrawerOpen && selectedCluster && (
        <div
          className="fixed inset-0 z-40 flex items-end bg-black/80 lg:hidden"
          onClick={() => setMobileDrawerOpen(false)}
        >
          <div
            className="max-h-[88vh] w-full overflow-y-auto border-t border-[var(--color-amber)] bg-[var(--color-stone-void)] p-2 pb-safe"
            onClick={(e) => e.stopPropagation()}
          >
            <SignalInspector
              cluster={selectedCluster}
              isBookmarked={bookmarkedClusterIds.has(selectedCluster.id)}
              isSavingBookmark={isSavingBookmark}
              onToggleBookmark={handleToggleBookmark}
              onCloseMobile={() => setMobileDrawerOpen(false)}
            />
          </div>
        </div>
      )}

      {/* Mobile / Android Bottom Navigation Bar */}
      <nav
        aria-label="Mobile navigation"
        className="fixed right-0 bottom-0 left-0 z-30 border-t border-[var(--color-grid-line)] bg-[var(--color-stone-void)] pb-safe lg:hidden"
      >
        <div className="grid grid-cols-4">
          {(
            [
              { id: 'feed', label: 'FEED', icon: Terminal },
              { id: 'drift', label: 'DRIFT', icon: Activity },
              { id: 'watchlist', label: 'SOURCES', icon: Radio },
              { id: 'saved', label: 'SAVED', icon: Bookmark },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`flex flex-col items-center gap-1 py-2.5 font-pixel text-[11px] ${
                  active ? 'text-[var(--color-amber)]' : 'text-[var(--color-ash)]'
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
