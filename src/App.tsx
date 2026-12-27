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
  Radio,
  Search,
  Sparkles,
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
  SignalVerdict,
  UserBookmark,
  WatchlistSource,
} from './types';
import { AsciiPaintingCanvas, type AsciiBackdropMode } from './components/AsciiPaintingCanvas';
import { EquusBanner } from './components/EquusBanner';
import { SignalInspector } from './components/SignalInspector';
import { DriftDashboard } from './components/DriftDashboard';
import { WatchlistView } from './components/WatchlistView';
import { STANDING_EQUUS } from './lib/asciiHorses';
import { getPaintingForCategory, MEDIEVAL_PAINTINGS, type MedievalPainting } from './lib/paintings';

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

const VERDICT_PILL: Record<SignalVerdict, string> = {
  Confirmed: 'border-[var(--color-cyan-veil)]/40 bg-[var(--color-cyan-veil)]/14 text-[var(--color-cyan-bright)]',
  Corroborated: 'border-[#8fbac4]/35 bg-[#8fbac4]/12 text-[#b6dce4]',
  'Leak / Rumor': 'border-[var(--color-gold)]/45 bg-[var(--color-gold)]/12 text-[var(--color-gold)]',
  Hype: 'border-[var(--color-crimson)]/40 bg-[var(--color-crimson)]/14 text-[#eb918c]',
};

const PLATFORM_SHORT: Record<PlatformId, string> = {
  reddit: 'Reddit',
  hn: 'HN',
  arxiv: 'arXiv',
  labs: 'Labs',
  x: 'X',
};

function formatAge(iso: string): string {
  const diffMin = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60000));
  if (diffMin < 60) return `${diffMin}m`;
  const diffHr = Math.round(diffMin / 60);
  if (diffHr < 48) return `${diffHr}h`;
  return `${Math.round(diffHr / 24)}d`;
}

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('feed');
  const [clusters, setClusters] = useState<SignalCluster[]>([]);
  const [drift, setDrift] = useState<DriftSnapshot | null>(null);
  const [lastRefreshedAt, setLastRefreshedAt] = useState<string | null>(null);
  const [defaultSubreddits, setDefaultSubreddits] = useState<string[]>([
    'LocalLLaMA',
    'ClaudeAI',
    'OpenAI',
    'MachineLearning',
    'singularity',
  ]);
  const [defaultLeakers, setDefaultLeakers] = useState<DefaultLeaker[]>([]);

  // Medieval Art + ASCII Canvas State
  const [asciiMode, setAsciiMode] = useState<AsciiBackdropMode>('A');
  const [activePainting, setActivePainting] = useState<MedievalPainting>(MEDIEVAL_PAINTINGS[0]);
  const [motionPaused, setMotionPaused] = useState(false);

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
    if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setMotionPaused(true);
    }
  }, []);

  const cycleAsciiMode = useCallback(() => {
    setAsciiMode((prev) => (prev === 'A' ? 'B' : prev === 'B' ? 'OFF' : 'A'));
  }, []);

  const fetchSignals = useCallback(async () => {
    try {
      setLoadError(null);
      const res = await fetch('/api/signals');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      setClusters(data.clusters || []);
      setDrift(data.drift || null);
      setLastRefreshedAt(data.lastRefreshedAt || null);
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

  // Authenticated Firestore realtime listeners — only attached when user is signed in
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
        (err) => {
          handleFirestoreError(err, OperationType.LIST, 'bookmarks');
        }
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
        (err) => {
          handleFirestoreError(err, OperationType.LIST, 'watchlists');
        }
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
    if (isEmbeddedPreview()) {
      setShowOpenInBrowserLink(true);
    }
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
        setAuthBanner('Sign-in popup could not complete here. Open the app in a standalone browser tab to sign in.');
      } else {
        setAuthBanner(err instanceof Error ? err.message : 'Sign-in failed. Please try again.');
      }
      return null;
    }
  }, []);

  const handleSignOut = useCallback(async () => {
    await signOutUser();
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
      setLastRefreshedAt(data.lastRefreshedAt || null);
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

  const handleInspectFromDeck = useCallback((cluster: SignalCluster) => {
    setActiveTab('feed');
    setCategoryFilter('All');
    setVerdictFilter('All');
    setPlatformFilter('All');
    setSearchQuery('');
    setSelectedId(cluster.id);
    setMobileDrawerOpen(true);
  }, []);

  const standaloneUrl = typeof window !== 'undefined' ? window.location.href : '';

  return (
    <div className="relative min-h-screen bg-[var(--color-void)] pb-20 text-[var(--color-ivory)] lg:pb-12">
      {/* Real-time Full-Viewport Medieval Painting -> ASCII Canvas Backdrop */}
      <AsciiPaintingCanvas
        imageSrc={activePainting.src}
        mode={asciiMode}
        animate={!motionPaused}
      />

      {/* Foreground Application Layer */}
      <div className="relative z-10">
        <EquusBanner
          drift={drift}
          clusters={clusters}
          lastRefreshedAt={lastRefreshedAt}
          isRefreshing={isRefreshing}
          onRefresh={handleRefresh}
          user={user}
          onSignIn={handleSignIn}
          onSignOut={handleSignOut}
          asciiMode={asciiMode}
          onCycleAsciiMode={cycleAsciiMode}
          motionPaused={motionPaused}
          onToggleMotion={() => setMotionPaused((p) => !p)}
          activePainting={activePainting}
          onSelectPainting={setActivePainting}
          onInspectCluster={handleInspectFromDeck}
          isClusterBookmarked={(id) => bookmarkedClusterIds.has(id)}
          onToggleBookmark={handleToggleBookmark}
        />

        {/* Auth / Embedded Preview Fallback Banner */}
        {(authBanner || showOpenInBrowserLink) && (
          <div
            role="alert"
            className="mx-auto mt-3 max-w-[1440px] px-4 sm:px-6 lg:px-8"
          >
            <div className="veil-panel flex flex-wrap items-center justify-between gap-2 rounded-xl border-[var(--color-gold)]/40 px-4 py-2.5 text-xs text-[var(--color-ivory)]">
              <span>{authBanner || 'For Google Sign-In, open Equus Radar in a standalone browser tab.'}</span>
              <a
                href={standaloneUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-lg border border-[var(--color-gold)]/45 bg-[var(--color-gold)]/12 px-3 py-1 font-medium text-[var(--color-gold)] hover:bg-[var(--color-gold)]/20"
              >
                <span>Open in Browser to Sign In</span>
                <ExternalLink className="h-3 w-3" />
              </a>
            </div>
          </div>
        )}

        {/* Desktop Navigation Strip */}
        <nav
          aria-label="Primary sections"
          className="sticky top-0 z-20 mt-3 hidden border-y border-[var(--color-cyan-veil)]/12 bg-[#090E14]/90 backdrop-blur-md lg:block"
        >
          <div className="mx-auto max-w-[1440px] px-8 py-1.5">
            <div className="inline-flex items-center gap-1 rounded-xl">
            {(
              [
                { id: 'feed', label: 'Signal Feed', icon: Sparkles, badge: filteredClusters.length },
                { id: 'drift', label: 'Topic Drift & ML', icon: Activity },
                { id: 'watchlist', label: 'Watchlist & X Bridge', icon: Radio, badge: watchlists.length || undefined },
                { id: 'saved', label: 'Saved Signals', icon: Bookmark, badge: bookmarks.length || undefined },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-medium transition ${
                    active
                      ? 'bg-[var(--color-cyan-veil)]/18 text-[var(--color-ivory)] ring-1 ring-[var(--color-cyan-veil)]/45'
                      : 'text-[var(--color-mist)] hover:bg-white/5 hover:text-[var(--color-ivory)]'
                  }`}
                >
                  <Icon
                    className={`h-3.5 w-3.5 ${
                      active ? 'text-[var(--color-cyan-bright)]' : 'text-[var(--color-mist-dim)]'
                    }`}
                  />
                  <span>{tab.label}</span>
                  {'badge' in tab && tab.badge !== undefined && (
                    <span className="rounded bg-white/8 px-1.5 py-0.5 font-[var(--font-mono)] text-[10px] text-[var(--color-mist)] tabular-nums">
                      {tab.badge}
                    </span>
                  )}
                </button>
              );
            })}
            </div>
          </div>
        </nav>

        {/* Main Content */}
        <main className="mx-auto max-w-[1440px] px-4 pt-4 sm:px-6 lg:px-8">
          {loadError && (
            <div
              role="alert"
              className="veil-panel mb-4 flex items-center justify-between gap-3 rounded-xl border-[var(--color-crimson)]/45 px-4 py-3 text-sm text-[var(--color-ivory)]"
            >
              <span>Signal sync issue: {loadError}</span>
              <button
                type="button"
                onClick={handleRefresh}
                className="rounded-lg border border-white/20 px-3 py-1 text-xs font-medium hover:bg-white/10"
              >
                Retry
              </button>
            </div>
          )}

          {activeTab === 'feed' && (
            <div className="space-y-4">
              {/* Filter Bar */}
              <div className="veil-panel flex flex-col gap-3 rounded-2xl p-3.5">
                <div className="flex flex-col gap-2.5 md:flex-row md:items-center">
                  <label className="relative flex-1">
                    <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--color-mist-dim)]" />
                    <input
                      type="search"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Filter by model, MCP, agent harness, or leaker..."
                      className="w-full rounded-xl border border-white/12 bg-[#090E14]/90 py-2 pr-3.5 pl-10 text-sm text-[var(--color-ivory)] placeholder:text-[var(--color-mist-dim)]"
                    />
                  </label>

                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      aria-label="Filter by verdict"
                      value={verdictFilter}
                      onChange={(e) => setVerdictFilter(e.target.value)}
                      className="rounded-xl border border-white/12 bg-[#090E14]/90 px-3 py-2 font-[var(--font-mono)] text-xs text-[var(--color-ivory)]"
                    >
                      <option value="All">All Verdicts</option>
                      <option value="Confirmed">Confirmed</option>
                      <option value="Corroborated">Corroborated</option>
                      <option value="Leak / Rumor">Leak / Rumor</option>
                      <option value="Hype">Hype</option>
                    </select>

                    <select
                      aria-label="Filter by source platform"
                      value={platformFilter}
                      onChange={(e) => setPlatformFilter(e.target.value)}
                      className="rounded-xl border border-white/12 bg-[#090E14]/90 px-3 py-2 font-[var(--font-mono)] text-xs text-[var(--color-ivory)]"
                    >
                      <option value="All">All Sources</option>
                      <option value="reddit">Reddit</option>
                      <option value="hn">Hacker News</option>
                      <option value="arxiv">arXiv</option>
                      <option value="labs">AI Labs</option>
                      <option value="x">X / Bridge</option>
                    </select>
                  </div>
                </div>

                {/* Agentic Category Pills */}
                <div className="flex gap-1.5 overflow-x-auto pb-0.5">
                  {CATEGORIES.map((cat) => {
                    const active = categoryFilter === cat;
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setCategoryFilter(cat)}
                        className={`shrink-0 rounded-lg border px-3 py-1 text-xs font-medium transition ${
                          active
                            ? 'border-[var(--color-cyan-veil)]/55 bg-[var(--color-cyan-veil)]/18 text-[var(--color-ivory)]'
                            : 'border-white/10 bg-[#090E14]/65 text-[var(--color-mist)] hover:border-white/25 hover:text-[var(--color-ivory)]'
                        }`}
                      >
                        {cat}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Master-Detail Split */}
              <div className="grid gap-5 lg:grid-cols-[minmax(0,1.15fr)_minmax(380px,0.85fr)] lg:items-start">
                <section aria-label="Signal clusters" className="space-y-2.5">
                  {isLoading ? (
                    Array.from({ length: 6 }).map((_, idx) => (
                      <div key={idx} className="veil-row h-28 animate-pulse rounded-2xl" />
                    ))
                  ) : filteredClusters.length === 0 ? (
                    <div className="veil-panel flex flex-col items-center rounded-2xl p-10 text-center">
                      <pre aria-hidden="true" className="ascii-equus ascii-cyan-glow text-[8px] opacity-75">
                        {STANDING_EQUUS}
                      </pre>
                      <h2 className="mt-4 font-[var(--font-display)] text-lg text-[var(--color-ivory)]">
                        No matching signals in this view
                      </h2>
                      <p className="mt-1.5 text-sm text-[var(--color-mist)]">
                        Clear a filter or trigger a live sync to pull fresh posts.
                      </p>
                    </div>
                  ) : (
                    filteredClusters.map((cluster) => {
                      const isSelected = selectedCluster?.id === cluster.id;
                      const saved = bookmarkedClusterIds.has(cluster.id);
                      const thumb = getPaintingForCategory(cluster.category);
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
                          className={`cursor-pointer rounded-2xl p-3.5 sm:p-4 ${
                            isSelected ? 'veil-row-selected' : 'veil-row'
                          }`}
                        >
                          <div className="flex items-start gap-3.5">
                            {/* Miniature Medieval Art Plate */}
                            <div className="hidden h-12 w-12 shrink-0 overflow-hidden rounded-lg border border-white/12 bg-[#090E14] sm:block">
                              <img
                                src={thumb.src}
                                alt=""
                                aria-hidden="true"
                                className="h-full w-full object-cover opacity-85"
                              />
                            </div>

                            <div className="min-w-0 flex-1">
                              <div className="flex items-start justify-between gap-2.5">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span
                                    className={`rounded-md border px-2 py-0.5 font-[var(--font-mono)] text-[10px] font-medium ${
                                      VERDICT_PILL[cluster.verdict] || VERDICT_PILL.Corroborated
                                    }`}
                                  >
                                    {cluster.verdict}
                                  </span>
                                  <span className="rounded-md border border-white/10 bg-white/5 px-2 py-0.5 text-[11px] text-[var(--color-mist)]">
                                    {cluster.category}
                                  </span>
                                  {cluster.platforms.map((p) => (
                                    <span
                                      key={p}
                                      className="font-[var(--font-mono)] text-[11px] text-[var(--color-mist-dim)]"
                                    >
                                      {PLATFORM_SHORT[p] || p}
                                    </span>
                                  ))}
                                </div>

                                <div className="flex shrink-0 items-center gap-1.5 font-[var(--font-mono)] text-xs tabular-nums">
                                  <span
                                    title="Composite ML Signal Score"
                                    className="rounded-md border border-[var(--color-cyan-veil)]/30 bg-[#090E14]/90 px-2 py-0.5 font-semibold text-[var(--color-ivory)]"
                                  >
                                    {cluster.signalScore}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleToggleBookmark(cluster);
                                    }}
                                    aria-label={saved ? 'Remove bookmark' : 'Save signal'}
                                    className={`rounded-lg p-1 transition ${
                                      saved
                                        ? 'text-[var(--color-gold)]'
                                        : 'text-[var(--color-mist-dim)] hover:text-[var(--color-ivory)]'
                                    }`}
                                  >
                                    {saved ? <BookmarkCheck className="h-4 w-4" /> : <Bookmark className="h-4 w-4" />}
                                  </button>
                                </div>
                              </div>

                              <h3 className="mt-2 text-[15px] leading-snug font-medium text-[var(--color-ivory)]">
                                {cluster.headline}
                              </h3>

                              <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[var(--color-mist)]">
                                {cluster.agenticTakeaway}
                              </p>

                              <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 font-[var(--font-mono)] text-[11px] text-[var(--color-mist-dim)] tabular-nums">
                                <div className="flex items-center gap-3">
                                  <span>
                                    burst{' '}
                                    <strong className="font-medium text-[var(--color-cyan-bright)]">
                                      {cluster.velocityZScore >= 0
                                        ? `+${cluster.velocityZScore.toFixed(1)}`
                                        : cluster.velocityZScore.toFixed(1)}
                                      σ
                                    </strong>
                                  </span>
                                  <span>
                                    corrob{' '}
                                    <strong className="font-medium text-[var(--color-gold)]">
                                      {cluster.corroborationScore}%
                                    </strong>
                                  </span>
                                  <span>
                                    {cluster.sourceCount} {cluster.sourceCount === 1 ? 'post' : 'posts'}
                                  </span>
                                </div>
                                <span>{formatAge(cluster.publishedAt)} ago</span>
                              </div>
                            </div>
                          </div>
                        </article>
                      );
                    })
                  )}
                </section>

                <div className="sticky top-16 hidden lg:block">
                  <SignalInspector
                    cluster={selectedCluster}
                    isBookmarked={selectedCluster ? bookmarkedClusterIds.has(selectedCluster.id) : false}
                    isSavingBookmark={isSavingBookmark}
                    onToggleBookmark={handleToggleBookmark}
                  />
                </div>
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
            <section className="veil-panel rounded-2xl p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-[var(--font-display)] text-xl text-[var(--color-ivory)]">
                    Saved Agentic Signals
                  </h2>
                  <p className="mt-1 text-xs text-[var(--color-mist)]">
                    Signals bookmarked for your coding agent stack, synced across PC and Android.
                  </p>
                </div>
                {!user && (
                  <button
                    type="button"
                    onClick={handleSignIn}
                    className="rounded-full bg-[var(--color-cyan-veil)] px-4 py-1.5 text-xs font-semibold text-[#081016] hover:bg-[var(--color-cyan-bright)]"
                  >
                    Sign in with Google
                  </button>
                )}
              </div>

              {!user ? (
                <div className="mt-8 flex flex-col items-center py-6 text-center">
                  <pre aria-hidden="true" className="ascii-equus ascii-cyan-glow text-[8px] opacity-75">
                    {STANDING_EQUUS}
                  </pre>
                  <p className="mt-4 max-w-sm text-sm text-[var(--color-mist)]">
                    Sign in with Google to save high-signal releases and leaks to your personal library.
                  </p>
                </div>
              ) : bookmarks.length === 0 ? (
                <p className="mt-6 text-sm text-[var(--color-mist)]">
                  No saved signals yet. Tap the bookmark icon on any cluster in the Signal Feed.
                </p>
              ) : (
                <ul className="mt-5 divide-y divide-white/8">
                  {bookmarks.map((bm) => (
                    <li key={bm.id} className="flex items-start justify-between gap-4 py-4">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="rounded-md border border-[var(--color-cyan-veil)]/35 bg-[var(--color-cyan-veil)]/12 px-2 py-0.5 font-[var(--font-mono)] text-[var(--color-cyan-bright)]">
                            {bm.verdict}
                          </span>
                          <span className="text-[var(--color-mist)]">{bm.category}</span>
                          <span className="font-[var(--font-mono)] text-[var(--color-mist-dim)] tabular-nums">
                            Score {bm.signalScore}
                          </span>
                        </div>
                        <a
                          href={bm.primaryUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mt-1.5 block text-base font-medium text-[var(--color-ivory)] hover:text-[var(--color-cyan-bright)]"
                        >
                          {bm.headline}
                        </a>
                        {bm.note && (
                          <p className="mt-1 text-xs leading-relaxed text-[var(--color-mist)]">
                            {bm.note}
                          </p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeleteBookmark(bm.id)}
                        aria-label="Delete saved signal"
                        className="rounded-lg p-1.5 text-[var(--color-mist)] hover:bg-white/10 hover:text-[#eb918c]"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}
        </main>
      </div>

      {/* Mobile / Android Slide-up Cluster Detail Sheet */}
      {mobileDrawerOpen && selectedCluster && (
        <div
          className="fixed inset-0 z-40 flex items-end bg-black/75 backdrop-blur-xs lg:hidden"
          onClick={() => setMobileDrawerOpen(false)}
        >
          <div
            className="max-h-[86vh] w-full overflow-y-auto rounded-t-3xl bg-[#0A1016] p-2 pb-safe"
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
        className="fixed right-0 bottom-0 left-0 z-30 border-t border-[var(--color-cyan-veil)]/18 bg-[#090E14]/94 backdrop-blur-md pb-safe lg:hidden"
      >
        <div className="grid grid-cols-4">
          {(
            [
              { id: 'feed', label: 'Radar', icon: Sparkles },
              { id: 'drift', label: 'Drift', icon: Activity },
              { id: 'watchlist', label: 'Sources', icon: Radio },
              { id: 'saved', label: 'Saved', icon: Bookmark },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`flex flex-col items-center gap-1 py-2.5 text-[11px] font-medium ${
                  active ? 'text-[var(--color-cyan-bright)]' : 'text-[var(--color-mist)]'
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
