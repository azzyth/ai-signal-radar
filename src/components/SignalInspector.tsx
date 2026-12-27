import { Bookmark, BookmarkCheck, ExternalLink, Layers, Sparkles, X } from 'lucide-react';
import type { SignalCluster, SignalVerdict } from '../types';
import { STANDING_EQUUS } from '../lib/asciiHorses';
import { getPaintingForCategory } from '../lib/paintings';

interface SignalInspectorProps {
  cluster: SignalCluster | null;
  isBookmarked: boolean;
  isSavingBookmark: boolean;
  onToggleBookmark: (cluster: SignalCluster) => void;
  onCloseMobile?: () => void;
}

const VERDICT_STYLES: Record<SignalVerdict, string> = {
  Confirmed: 'border-[var(--color-cyan-veil)]/45 bg-[var(--color-cyan-veil)]/14 text-[var(--color-cyan-bright)]',
  Corroborated: 'border-[#8fbac4]/40 bg-[#8fbac4]/12 text-[#b6dce4]',
  'Leak / Rumor': 'border-[var(--color-gold)]/45 bg-[var(--color-gold)]/12 text-[var(--color-gold)]',
  Hype: 'border-[var(--color-crimson)]/45 bg-[var(--color-crimson)]/14 text-[#eb918c]',
};

const PLATFORM_LABELS: Record<string, string> = {
  reddit: 'Reddit',
  hn: 'Hacker News',
  arxiv: 'arXiv',
  labs: 'AI Labs',
  x: 'X / Bridge',
};

function formatTime(iso: string): string {
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return '';
  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(ts));
}

export function SignalInspector({
  cluster,
  isBookmarked,
  isSavingBookmark,
  onToggleBookmark,
  onCloseMobile,
}: SignalInspectorProps) {
  if (!cluster) {
    return (
      <aside className="veil-panel-strong flex flex-col items-center justify-center rounded-2xl p-8 text-center">
        <pre aria-hidden="true" className="ascii-equus ascii-cyan-glow text-[8.5px] opacity-80">
          {STANDING_EQUUS}
        </pre>
        <h2 className="mt-5 font-[var(--font-display)] text-xl text-[var(--color-ivory)]">
          Select a Signal Cluster
        </h2>
        <p className="mt-2 max-w-xs text-sm text-[var(--color-mist)]">
          Inspect cross-platform corroboration, velocity burst z-scores, and agentic workflow impact.
        </p>
      </aside>
    );
  }

  const painting = getPaintingForCategory(cluster.category);

  return (
    <aside className="veil-panel-strong flex flex-col rounded-2xl p-5 sm:p-6">
      {/* Medieval Painting Plate + Headline */}
      <div className="flex items-start gap-3.5">
        <div className="h-16 w-16 shrink-0 overflow-hidden rounded-xl border border-[var(--color-cyan-veil)]/30 bg-[#090E14]">
          <img
            src={painting.src}
            alt={`${painting.title} by ${painting.artist}`}
            className="h-full w-full object-cover"
          />
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className={`rounded-md border px-2 py-0.5 font-[var(--font-mono)] text-[11px] font-medium ${VERDICT_STYLES[cluster.verdict] || VERDICT_STYLES.Corroborated}`}
              >
                {cluster.verdict}
              </span>
              <span className="rounded-md border border-white/12 bg-white/5 px-2 py-0.5 text-[11px] text-[var(--color-mist)]">
                {cluster.category}
              </span>
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => onToggleBookmark(cluster)}
                disabled={isSavingBookmark}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                  isBookmarked
                    ? 'border-[var(--color-gold)]/50 bg-[var(--color-gold)]/15 text-[var(--color-gold)]'
                    : 'border-white/15 bg-white/5 text-[var(--color-ivory)] hover:border-[var(--color-cyan-veil)]/50'
                }`}
              >
                {isBookmarked ? <BookmarkCheck className="h-3.5 w-3.5" /> : <Bookmark className="h-3.5 w-3.5" />}
                <span>{isBookmarked ? 'Saved' : 'Save'}</span>
              </button>

              {onCloseMobile && (
                <button
                  type="button"
                  onClick={onCloseMobile}
                  aria-label="Close details"
                  className="rounded-lg border border-white/12 p-1.5 text-[var(--color-mist)] hover:text-[var(--color-ivory)] lg:hidden"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>

          <div className="mt-1.5 font-[var(--font-mono)] text-[10px] text-[var(--color-mist-dim)]">
            {painting.title} · {painting.artist} ({painting.year})
          </div>
        </div>
      </div>

      <h2 className="mt-4 font-[var(--font-display)] text-xl leading-snug font-medium text-[var(--color-ivory)]">
        {cluster.headline}
      </h2>

      {cluster.summary && (
        <p className="mt-2 text-sm leading-relaxed text-[var(--color-mist)]">
          {cluster.summary}
        </p>
      )}

      {/* Agentic Workflow Takeaway */}
      <div className="mt-4 rounded-xl border border-[var(--color-cyan-veil)]/28 bg-[var(--color-cyan-veil)]/[0.07] p-3.5">
        <div className="flex items-center gap-1.5 font-[var(--font-mono)] text-[11px] font-medium text-[var(--color-cyan-bright)]">
          <Sparkles className="h-3.5 w-3.5" />
          <span>Agentic Workflow Takeaway</span>
        </div>
        <p className="mt-1.5 text-sm leading-relaxed text-[var(--color-ivory)]/92">
          {cluster.agenticTakeaway}
        </p>
      </div>

      {/* ML Score Breakdown */}
      <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
        <div className="rounded-xl border border-white/10 bg-[#090E14]/75 p-2.5">
          <div className="text-[11px] text-[var(--color-mist)]">Signal</div>
          <div className="mt-0.5 font-[var(--font-mono)] text-base font-semibold text-[var(--color-ivory)] tabular-nums">
            {cluster.signalScore}
            <span className="text-[11px] font-normal text-[var(--color-mist-dim)]">/100</span>
          </div>
        </div>
        <div className="rounded-xl border border-white/10 bg-[#090E14]/75 p-2.5">
          <div className="text-[11px] text-[var(--color-mist)]">Velocity</div>
          <div className="mt-0.5 font-[var(--font-mono)] text-base font-semibold text-[var(--color-cyan-bright)] tabular-nums">
            {cluster.velocityZScore >= 0 ? `+${cluster.velocityZScore.toFixed(2)}` : cluster.velocityZScore.toFixed(2)}σ
          </div>
        </div>
        <div className="rounded-xl border border-white/10 bg-[#090E14]/75 p-2.5">
          <div className="text-[11px] text-[var(--color-mist)]">Corrob.</div>
          <div className="mt-0.5 font-[var(--font-mono)] text-base font-semibold text-[var(--color-gold)] tabular-nums">
            {cluster.corroborationScore}%
          </div>
        </div>
        <div className="rounded-xl border border-white/10 bg-[#090E14]/75 p-2.5">
          <div className="text-[11px] text-[var(--color-mist)]">Agentic Fit</div>
          <div className="mt-0.5 font-[var(--font-mono)] text-base font-semibold text-[var(--color-ivory)] tabular-nums">
            {cluster.agenticUtilityScore}%
          </div>
        </div>
      </div>

      {cluster.rationale && (
        <p className="mt-3 text-xs text-[var(--color-mist)]">
          <span className="font-medium text-[var(--color-ivory)]">Classifier note:</span> {cluster.rationale}
        </p>
      )}

      {cluster.entities.length > 0 && (
        <div className="mt-3.5 flex flex-wrap gap-1.5">
          {cluster.entities.map((entity) => (
            <span
              key={entity}
              className="rounded-md border border-[var(--color-cyan-veil)]/20 bg-[var(--color-obsidian-soft)] px-2 py-0.5 font-[var(--font-mono)] text-[11px] text-[var(--color-mist)]"
            >
              {entity}
            </span>
          ))}
        </div>
      )}

      {/* Cross-Platform Clustered Sources */}
      <div className="mt-5 border-t border-white/10 pt-4">
        <div className="flex items-center justify-between">
          <h3 className="flex items-center gap-2 text-sm font-medium text-[var(--color-ivory)]">
            <Layers className="h-4 w-4 text-[var(--color-cyan-veil)]" />
            <span>Clustered Sources ({cluster.posts.length})</span>
          </h3>
          {cluster.primaryUrl && (
            <a
              href={cluster.primaryUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-[var(--font-mono)] text-xs text-[var(--color-cyan-bright)] hover:underline"
            >
              <span>Open Link</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          )}
        </div>

        <ul className="mt-3 space-y-2">
          {cluster.posts.map((post) => (
            <li
              key={post.id}
              className="rounded-xl border border-white/10 bg-[#090E14]/75 p-3 transition hover:border-[var(--color-cyan-veil)]/35"
            >
              <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--color-mist)]">
                <span className="font-medium text-[var(--color-ivory)]">
                  {PLATFORM_LABELS[post.platform] || post.platform} · {post.sourceName}
                </span>
                <span className="font-[var(--font-mono)] tabular-nums">
                  {formatTime(post.publishedAt)}
                </span>
              </div>
              <a
                href={post.url || post.externalUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-1 block text-sm text-[var(--color-ivory)] hover:text-[var(--color-cyan-bright)]"
              >
                {post.title}
              </a>
              <div className="mt-1.5 flex flex-wrap items-center gap-3 font-[var(--font-mono)] text-[11px] text-[var(--color-mist-dim)] tabular-nums">
                <span>by {post.author}</span>
                <span>score {post.score}</span>
                <span>comments {post.comments}</span>
                <span>z={post.velocityZ.toFixed(2)}</span>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </aside>
  );
}
