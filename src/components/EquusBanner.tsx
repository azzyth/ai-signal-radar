import { useEffect, useState } from 'react';
import { LogIn, LogOut, Pause, Play, RefreshCw } from 'lucide-react';
import type { User } from 'firebase/auth';
import type { DriftSnapshot, GaitState } from '../types';
import { GAIT_INTERVAL_MS, GALLOP_FRAMES } from '../lib/asciiHorses';

interface EquusBannerProps {
  drift: DriftSnapshot | null;
  clusterCount: number;
  lastRefreshedAt: string | null;
  isRefreshing: boolean;
  onRefresh: () => void;
  user: User | null;
  onSignIn: () => void;
  onSignOut: () => void;
}

const GAIT_LABELS: Record<GaitState, { label: string; detail: string; tone: string }> = {
  GALLOP: {
    label: 'Gallop',
    detail: 'High-velocity agentic surge',
    tone: 'text-[var(--color-gold)] border-[var(--color-gold)]/35 bg-[var(--color-gold)]/10',
  },
  CANTER: {
    label: 'Canter',
    detail: 'Active cross-platform momentum',
    tone: 'text-[var(--color-celadon)] border-[var(--color-celadon)]/35 bg-[var(--color-celadon)]/10',
  },
  TROT: {
    label: 'Trot',
    detail: 'Steady ecosystem flow',
    tone: 'text-[var(--color-mist)] border-white/15 bg-white/5',
  },
};

function formatRelativeTime(iso: string | null): string {
  if (!iso) return 'Syncing...';
  const diffMin = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60000));
  if (diffMin < 1) return 'Just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.round(diffMin / 60);
  return `${diffHr}h ago`;
}

export function EquusBanner({
  drift,
  clusterCount,
  lastRefreshedAt,
  isRefreshing,
  onRefresh,
  user,
  onSignIn,
  onSignOut,
}: EquusBannerProps) {
  const gait: GaitState = drift?.gaitState || 'TROT';
  const [frameIdx, setFrameIdx] = useState(0);
  const [motionPaused, setMotionPaused] = useState(false);

  useEffect(() => {
    if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setMotionPaused(true);
    }
  }, []);

  useEffect(() => {
    if (motionPaused) return;
    const interval = window.setInterval(() => {
      setFrameIdx((prev) => (prev + 1) % GALLOP_FRAMES.length);
    }, GAIT_INTERVAL_MS[gait]);
    return () => window.clearInterval(interval);
  }, [gait, motionPaused]);

  const gaitMeta = GAIT_LABELS[gait];

  return (
    <header className="relative overflow-hidden border-b border-white/10 bg-[var(--color-void)]">
      {/* Ethereal horses painting backdrop */}
      <img
        src="/ethereal-horses.jpg"
        alt="Ethereal oil painting of silver-dappled horses running through twilight mist"
        className="pointer-events-none absolute inset-0 h-full w-full object-cover object-[72%_46%] opacity-78"
      />
      <div className="ethereal-canvas-mask pointer-events-none absolute inset-0" />

      <div className="relative mx-auto max-w-[1440px] px-4 py-5 sm:px-6 lg:px-8">
        {/* Top bar: brand + live actions */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-baseline gap-3">
            <h1 className="font-[var(--font-display)] text-2xl font-medium tracking-[-0.02em] text-[var(--color-ivory)] sm:text-3xl">
              Equus Radar
            </h1>
            <span className="hidden text-sm text-[var(--color-mist)] sm:inline">
              Agentic AI Signal &amp; Leak Observatory
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onRefresh}
              disabled={isRefreshing}
              className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-[var(--color-slate-deep)]/85 px-3.5 py-1.5 text-xs font-medium text-[var(--color-ivory)] backdrop-blur-sm transition hover:border-[var(--color-gold)]/50 hover:bg-[var(--color-slate-wash)] disabled:opacity-55"
            >
              <RefreshCw className={`h-3.5 w-3.5 text-[var(--color-gold)] ${isRefreshing ? 'animate-spin' : ''}`} />
              <span>{isRefreshing ? 'Syncing' : 'Sync Live'}</span>
            </button>

            {user ? (
              <div className="flex items-center gap-2 rounded-full border border-white/15 bg-[var(--color-slate-deep)]/85 py-1 pl-2 pr-2.5 backdrop-blur-sm">
                {user.photoURL ? (
                  <img
                    src={user.photoURL}
                    alt={user.displayName || 'User avatar'}
                    className="h-5 w-5 rounded-full object-cover"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[var(--color-gold)]/20 text-[10px] font-semibold text-[var(--color-gold)]">
                    {(user.displayName || user.email || 'U').slice(0, 1).toUpperCase()}
                  </span>
                )}
                <span className="hidden max-w-[120px] truncate text-xs text-[var(--color-ivory)] sm:inline">
                  {user.displayName || user.email}
                </span>
                <button
                  type="button"
                  onClick={onSignOut}
                  title="Sign out"
                  aria-label="Sign out"
                  className="rounded-full p-1 text-[var(--color-mist)] transition hover:bg-white/10 hover:text-[var(--color-ivory)]"
                >
                  <LogOut className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={onSignIn}
                className="inline-flex items-center gap-2 rounded-full border border-[var(--color-gold)]/40 bg-[var(--color-gold)]/15 px-3.5 py-1.5 text-xs font-medium text-[var(--color-ivory)] backdrop-blur-sm transition hover:bg-[var(--color-gold)]/25"
              >
                <LogIn className="h-3.5 w-3.5 text-[var(--color-gold)]" />
                <span>Sign in with Google</span>
              </button>
            )}
          </div>
        </div>

        {/* Ethereal Horizon: concise mission + animated ASCII horse gait strip */}
        <div className="mt-4 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-xl space-y-2.5">
            <p className="text-sm leading-relaxed text-[var(--color-mist)]">
              Live cross-platform intelligence for coding agents, MCP servers, open-weight drops, and
              early model leaks — clustered, corroborated, and monitored for topic drift.
            </p>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 font-[var(--font-mono)] text-xs text-[var(--color-mist)] tabular-nums">
              <span>
                <strong className="font-medium text-[var(--color-ivory)]">{clusterCount}</strong> active clusters
              </span>
              <span>
                Dedup{' '}
                <strong className="font-medium text-[var(--color-celadon)]">
                  {drift ? `${Math.round(drift.dedupRatio * 100)}%` : '—'}
                </strong>
              </span>
              <span>
                PSI{' '}
                <strong className="font-medium text-[var(--color-ivory)]">
                  {drift ? drift.overallPsi.toFixed(3) : '—'}
                </strong>{' '}
                ({drift?.driftState || 'Calculating'})
              </span>
              <span>Updated {formatRelativeTime(lastRefreshedAt)}</span>
            </div>
          </div>

          {/* Signature Move: ASCII Equine Gait Telemetry */}
          <div className="flex items-center gap-3 self-start rounded-xl border border-white/12 bg-[var(--color-void)]/75 px-3.5 py-2.5 backdrop-blur-sm lg:self-auto">
            <pre
              aria-label={`ASCII horse in ${gaitMeta.label} gait`}
              className="ascii-equus text-[9px] text-[var(--color-gold)]/90 sm:text-[10px]"
            >
              {GALLOP_FRAMES[frameIdx]}
            </pre>
            <div className="flex flex-col items-start gap-1.5 border-l border-white/10 pl-3">
              <span className={`rounded-full border px-2 py-0.5 font-[var(--font-mono)] text-[11px] font-medium ${gaitMeta.tone}`}>
                {gaitMeta.label} · z={drift?.topVelocityZ?.toFixed(2) ?? '0.00'}
              </span>
              <span className="text-[11px] text-[var(--color-mist)]">{gaitMeta.detail}</span>
              <button
                type="button"
                onClick={() => setMotionPaused((p) => !p)}
                className="inline-flex items-center gap-1 text-[11px] text-[var(--color-mist-dim)] transition hover:text-[var(--color-ivory)]"
              >
                {motionPaused ? <Play className="h-3 w-3" /> : <Pause className="h-3 w-3" />}
                <span>{motionPaused ? 'Resume gait' : 'Pause gait'}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </header>
  );
}
