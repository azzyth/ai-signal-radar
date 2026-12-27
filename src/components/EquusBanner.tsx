import { useEffect, useState } from 'react';
import {
  Bookmark,
  BookmarkCheck,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Frame,
  LogIn,
  LogOut,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type { DriftSnapshot, GaitState, SignalCluster } from '../types';
import { CYAN_HORSE_FRAMES, GAIT_INTERVAL_MS, GOTHIC_ARCH_GHOST } from '../lib/asciiHorses';
import { getPaintingForCategory, MEDIEVAL_PAINTINGS, type MedievalPainting } from '../lib/paintings';
import type { AsciiBackdropMode } from './AsciiPaintingCanvas';

interface EquusBannerProps {
  drift: DriftSnapshot | null;
  clusters: SignalCluster[];
  lastRefreshedAt: string | null;
  isRefreshing: boolean;
  onRefresh: () => void;
  user: User | null;
  onSignIn: () => void;
  onSignOut: () => void;
  asciiMode: AsciiBackdropMode;
  onCycleAsciiMode: () => void;
  motionPaused: boolean;
  onToggleMotion: () => void;
  activePainting: MedievalPainting;
  onSelectPainting: (painting: MedievalPainting) => void;
  onInspectCluster: (cluster: SignalCluster) => void;
  isClusterBookmarked: (clusterId: string) => boolean;
  onToggleBookmark: (cluster: SignalCluster) => void;
}

function KnightGlyph({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M6 20h12" />
      <path d="M8 20v-2.5c0-1.5 1.2-2.6 2.2-3.7 1.2-1.3 1.4-2.8.8-4.2-.8.5-1.9.9-3 .8-.6-.1-1-.6-.8-1.2l1.2-3.4c.5-1.3 1.8-2.3 3.3-2.3h1.6l1.3-1.5.7 2c1.8.8 3.2 2.7 3.2 5.2 0 3.2-1.8 5.4-3.3 7.3-.4.5-.6 1-.6 1.6V20" />
      <circle cx="12.5" cy="7.5" r="0.6" fill="currentColor" />
    </svg>
  );
}

function formatRelativeTime(iso: string | null): string {
  if (!iso) return 'syncing';
  const diffMin = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60000));
  if (diffMin < 1) return 'just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  return `${Math.round(diffMin / 60)}h ago`;
}

export function EquusBanner({
  drift,
  clusters,
  lastRefreshedAt,
  isRefreshing,
  onRefresh,
  user,
  onSignIn,
  onSignOut,
  asciiMode,
  onCycleAsciiMode,
  motionPaused,
  onToggleMotion,
  activePainting,
  onSelectPainting,
  onInspectCluster,
  isClusterBookmarked,
  onToggleBookmark,
}: EquusBannerProps) {
  const gait: GaitState = drift?.gaitState || 'TROT';
  const [frameIdx, setFrameIdx] = useState(0);
  const [deckIdx, setDeckIdx] = useState(0);

  useEffect(() => {
    if (motionPaused) return;
    const interval = window.setInterval(() => {
      setFrameIdx((prev) => (prev + 1) % CYAN_HORSE_FRAMES.length);
    }, GAIT_INTERVAL_MS[gait]);
    return () => window.clearInterval(interval);
  }, [gait, motionPaused]);

  const featuredList = clusters.slice(0, 8);
  const safeDeckIdx = featuredList.length > 0 ? deckIdx % featuredList.length : 0;
  const featured = featuredList[safeDeckIdx] || null;
  const deckPainting = featured ? getPaintingForCategory(featured.category) : activePainting;
  const featuredSaved = featured ? isClusterBookmarked(featured.id) : false;

  const scorePct = featured ? Math.max(8, Math.min(100, featured.signalScore)) : 50;
  const dedupPct = drift ? Math.round(drift.dedupRatio * 100) : 0;

  return (
    <header className="relative z-20">
      {/* Minimal Obsidian Top Bar (modeled after reference image 1 & 2) */}
      <div className="border-b border-[var(--color-cyan-veil)]/15 bg-[#090E14]/82 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-2.5 px-4 py-2.5 sm:px-6 lg:px-8">
          <div className="flex items-center gap-2.5">
            <span
              className="h-2.5 w-2.5 rounded-full bg-[var(--color-cyan-veil)] shadow-[0_0_10px_rgba(107,176,188,0.85)]"
              aria-hidden="true"
            />
            <span className="font-[var(--font-mono)] text-sm font-medium tracking-wide text-[var(--color-ivory)]">
              equus
            </span>
            <span className="hidden font-[var(--font-mono)] text-xs text-[var(--color-mist-dim)] sm:inline">
              / agentic signal &amp; leak observatory
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            {/* ASC:A / ASC:B / ASC:0 mode switch */}
            <button
              type="button"
              onClick={onCycleAsciiMode}
              title="Cycle ASCII canvas renderer (Chromatic Matrix / Nocturne Ghost / Oil Veil)"
              className="rounded-lg border border-[var(--color-cyan-veil)]/35 bg-[var(--color-cyan-veil)]/12 px-2.5 py-1 font-[var(--font-mono)] text-xs font-medium text-[var(--color-cyan-bright)] transition hover:bg-[var(--color-cyan-veil)]/22"
            >
              ASC:{asciiMode === 'OFF' ? '0' : asciiMode}
            </button>

            {/* Knight toggle for ASCII gait & ambient shimmer */}
            <button
              type="button"
              onClick={onToggleMotion}
              title={motionPaused ? 'Resume ASCII gallop & shimmer' : 'Pause ASCII gallop & shimmer'}
              aria-label={motionPaused ? 'Resume animation' : 'Pause animation'}
              className={`rounded-lg border p-1.5 transition ${
                motionPaused
                  ? 'border-white/12 bg-white/5 text-[var(--color-mist-dim)]'
                  : 'border-[var(--color-cyan-veil)]/35 bg-[var(--color-cyan-veil)]/14 text-[var(--color-cyan-bright)]'
              }`}
            >
              <KnightGlyph className="h-4 w-4" />
            </button>

            {/* Painting Backdrop Selector */}
            <label className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-[var(--color-obsidian)]/85 px-2.5 py-1 text-xs text-[var(--color-mist)]">
              <Frame className="h-3.5 w-3.5 text-[var(--color-cyan-veil)]" />
              <select
                aria-label="Select medieval painting backdrop"
                value={activePainting.id}
                onChange={(e) => {
                  const found = MEDIEVAL_PAINTINGS.find((p) => p.id === e.target.value);
                  if (found) onSelectPainting(found);
                }}
                className="bg-transparent font-[var(--font-mono)] text-xs text-[var(--color-ivory)] focus:outline-none"
              >
                {MEDIEVAL_PAINTINGS.map((p) => (
                  <option key={p.id} value={p.id} className="bg-[#0B1016] text-[#EAF0F2]">
                    {p.shortLabel}
                  </option>
                ))}
              </select>
            </label>

            {/* Live Sync */}
            <button
              type="button"
              onClick={onRefresh}
              disabled={isRefreshing}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-[var(--color-obsidian)]/85 px-2.5 py-1 font-[var(--font-mono)] text-xs text-[var(--color-ivory)] transition hover:border-[var(--color-cyan-veil)]/45 disabled:opacity-55"
            >
              <RefreshCw className={`h-3.5 w-3.5 text-[var(--color-cyan-veil)] ${isRefreshing ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">{isRefreshing ? 'syncing' : 'sync'}</span>
            </button>

            {/* Google Sign-In / Account */}
            {user ? (
              <div className="flex items-center gap-1.5 rounded-lg border border-white/12 bg-[var(--color-obsidian)]/90 py-1 pl-1.5 pr-2">
                {user.photoURL ? (
                  <img
                    src={user.photoURL}
                    alt={user.displayName || 'User avatar'}
                    className="h-4 w-4 rounded-full object-cover"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <span className="flex h-4 w-4 items-center justify-center rounded-full bg-[var(--color-cyan-veil)]/25 font-[var(--font-mono)] text-[10px] text-[var(--color-cyan-bright)]">
                    {(user.displayName || user.email || 'U').slice(0, 1).toUpperCase()}
                  </span>
                )}
                <span className="hidden max-w-[100px] truncate text-xs text-[var(--color-ivory)] md:inline">
                  {user.displayName || user.email}
                </span>
                <button
                  type="button"
                  onClick={onSignOut}
                  aria-label="Sign out"
                  title="Sign out"
                  className="text-[var(--color-mist)] transition hover:text-[var(--color-ivory)]"
                >
                  <LogOut className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={onSignIn}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--color-cyan-veil)]/40 bg-[var(--color-cyan-veil)]/16 px-2.5 py-1 text-xs font-medium text-[var(--color-ivory)] transition hover:bg-[var(--color-cyan-veil)]/28"
              >
                <LogIn className="h-3.5 w-3.5 text-[var(--color-cyan-bright)]" />
                <span>Sign in with Google</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Veil Signal Deck — Medieval Oil Painting Plate + Cyan ASCII Horse + Velocity Scrubber */}
      <div className="mx-auto max-w-[1440px] px-4 pt-4 pb-2 sm:px-6 lg:px-8">
        <div className="veil-panel-strong relative overflow-hidden rounded-2xl p-4 sm:p-5">
          {/* Faint monochrome ASCII Gothic Arch ghost behind the deck center */}
          <pre
            aria-hidden="true"
            className="ascii-equus pointer-events-none absolute top-1/2 left-1/2 hidden -translate-x-1/2 -translate-y-1/2 text-[10px] text-[var(--color-cyan-veil)]/[0.08] md:block"
          >
            {GOTHIC_ARCH_GHOST}
          </pre>

          <div className="relative flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            {/* Left + Center: Medieval Painting Art Plate & Lead Breaking Signal */}
            <div className="flex min-w-0 flex-1 items-start gap-4">
              {/* Square Medieval Oil Painting Plate (like veil widget album art) */}
              <div className="group relative h-24 w-24 shrink-0 overflow-hidden rounded-xl border border-[var(--color-cyan-veil)]/30 bg-[#090E14] sm:h-28 sm:w-28">
                <img
                  src={deckPainting.src}
                  alt={`${deckPainting.title} by ${deckPainting.artist}`}
                  className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                />
                <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/40 to-transparent px-1.5 py-1">
                  <div className="truncate font-[var(--font-mono)] text-[9px] text-[var(--color-ivory)]/90">
                    {deckPainting.artist}
                  </div>
                </div>
              </div>

              {/* Lead Signal Readout + Scrubber Track */}
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="line-clamp-1 font-[var(--font-display)] text-lg font-medium text-[var(--color-ivory)] sm:text-xl">
                    {featured ? featured.headline : 'Equus Signal Observatory'}
                  </h1>
                  {featured && (
                    <span className="shrink-0 rounded-md border border-[var(--color-cyan-veil)]/35 bg-[var(--color-cyan-veil)]/14 px-2 py-0.5 font-[var(--font-mono)] text-[11px] font-medium uppercase text-[var(--color-cyan-bright)]">
                      {featured.verdict === 'Leak / Rumor' ? 'LEAK' : featured.verdict}
                    </span>
                  )}
                </div>

                <p className="mt-1 line-clamp-1 text-xs text-[var(--color-mist)] sm:text-sm">
                  {featured
                    ? `${featured.category} · ${featured.sourceCount} clustered ${featured.sourceCount === 1 ? 'source' : 'sources'} · ${featured.agenticTakeaway}`
                    : 'Live cross-platform clustering across Reddit, Hacker News, arXiv, AI labs, and X bridges.'}
                </p>

                {/* Velocity Scrubber Track (homage to veil player bar) */}
                <div className="mt-3 flex items-center gap-3">
                  <span className="font-[var(--font-mono)] text-[11px] text-[var(--color-mist)] tabular-nums">
                    {featured ? `${featured.signalScore}` : '00'}
                  </span>
                  <div className="relative h-1.5 flex-1 rounded-full bg-white/12">
                    <div
                      className="h-full rounded-full bg-[var(--color-cyan-veil)]/75 transition-all duration-300"
                      style={{ width: `${scorePct}%` }}
                    />
                    <span
                      className="absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[var(--color-cyan-veil)] shadow-[0_0_10px_rgba(107,176,188,0.85)]"
                      style={{ left: `${scorePct}%` }}
                    />
                  </div>
                  <span className="font-[var(--font-mono)] text-[11px] text-[var(--color-mist)] tabular-nums">
                    100
                  </span>
                </div>

                {/* Compact Deck Transport & Telemetry Controls */}
                <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        setDeckIdx((i) =>
                          featuredList.length ? (i - 1 + featuredList.length) % featuredList.length : 0
                        )
                      }
                      disabled={featuredList.length <= 1}
                      aria-label="Previous top signal"
                      className="rounded-full p-1.5 text-[var(--color-mist)] transition hover:bg-white/8 hover:text-[var(--color-ivory)] disabled:opacity-40"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </button>

                    <button
                      type="button"
                      onClick={() => featured && onInspectCluster(featured)}
                      disabled={!featured}
                      className="inline-flex items-center gap-1.5 rounded-full bg-[var(--color-cyan-veil)] px-3.5 py-1 text-xs font-semibold text-[#081016] transition hover:bg-[var(--color-cyan-bright)] disabled:opacity-45"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      <span>Inspect</span>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        setDeckIdx((i) => (featuredList.length ? (i + 1) % featuredList.length : 0))
                      }
                      disabled={featuredList.length <= 1}
                      aria-label="Next top signal"
                      className="rounded-full p-1.5 text-[var(--color-mist)] transition hover:bg-white/8 hover:text-[var(--color-ivory)] disabled:opacity-40"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </button>

                    {featured && (
                      <>
                        <button
                          type="button"
                          onClick={() => onToggleBookmark(featured)}
                          aria-label={featuredSaved ? 'Remove bookmark' : 'Save featured signal'}
                          className={`rounded-full p-1.5 transition ${
                            featuredSaved
                              ? 'text-[var(--color-gold)]'
                              : 'text-[var(--color-mist)] hover:text-[var(--color-ivory)]'
                          }`}
                        >
                          {featuredSaved ? (
                            <BookmarkCheck className="h-4 w-4" />
                          ) : (
                            <Bookmark className="h-4 w-4" />
                          )}
                        </button>
                        {featured.primaryUrl && (
                          <a
                            href={featured.primaryUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label="Open primary source"
                            className="rounded-full p-1.5 text-[var(--color-mist)] transition hover:text-[var(--color-cyan-bright)]"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                          </a>
                        )}
                      </>
                    )}
                  </div>

                  {/* Compact Telemetry Readout + Ramp */}
                  <div className="flex items-center gap-3 font-[var(--font-mono)] text-[11px] text-[var(--color-mist)] tabular-nums">
                    <span>{clusters.length} clusters</span>
                    <span>PSI {drift ? drift.overallPsi.toFixed(2) : '—'}</span>
                    <span className="hidden sm:inline">dedup {dedupPct}%</span>
                    <span className="hidden text-[var(--color-mist-dim)] md:inline">
                      {formatRelativeTime(lastRefreshedAt)}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Right: Glowing Cyan Dot-Matrix ASCII Galloping Horse Sprite (reference image 2) */}
            <div className="flex shrink-0 items-center justify-between gap-3 border-t border-[var(--color-cyan-veil)]/15 pt-3 lg:flex-col lg:items-end lg:justify-center lg:border-t-0 lg:border-l lg:pt-0 lg:pl-5">
              <pre
                aria-label={`Animated ASCII horse running at ${gait} speed`}
                className="ascii-equus ascii-cyan-glow text-[7.5px] sm:text-[8.5px]"
              >
                {CYAN_HORSE_FRAMES[frameIdx]}
              </pre>
              <div className="text-right font-[var(--font-mono)] text-[11px] tabular-nums">
                <div className="text-[var(--color-cyan-bright)]">
                  {gait} · +{(drift?.topVelocityZ ?? 0).toFixed(2)}σ
                </div>
                <div className="text-[10px] text-[var(--color-mist-dim)]">
                  {activePainting.title} ({activePainting.year})
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </header>
  );
}
