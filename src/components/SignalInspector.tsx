import { Bookmark, BookmarkCheck, ExternalLink, X } from 'lucide-react';
import type { SignalCluster, SignalVerdict } from '../types';
import { getPaintingForCategory, type MedievalPainting } from '../lib/paintings';
import { AsciiDitherPlate } from './AsciiDitherPlate';

interface SignalInspectorProps {
  cluster: SignalCluster | null;
  isBookmarked: boolean;
  isSavingBookmark: boolean;
  onToggleBookmark: (cluster: SignalCluster) => void;
  onCloseMobile?: () => void;
  overridePainting?: MedievalPainting | null;
  onSelectPainting?: (painting: MedievalPainting) => void;
}

export function blockMeter(percent: number, slots = 10): string {
  const clamped = Math.max(0, Math.min(100, percent));
  const filled = Math.round((clamped / 100) * slots);
  return `${'█'.repeat(filled)}${'░'.repeat(slots - filled)}`;
}

export const VERDICT_STAMP: Record<SignalVerdict, string> = {
  Confirmed: 'bg-[var(--color-verdigris)] text-[#101311]',
  Corroborated: 'bg-[var(--color-bone)] text-[#121311]',
  'Leak / Rumor': 'bg-[var(--color-amber)] text-[#121311]',
  Hype: 'bg-[var(--color-crimson)] text-[#121311]',
};

const PLATFORM_LABELS: Record<string, string> = {
  reddit: 'REDDIT',
  hn: 'HN',
  arxiv: 'ARXIV',
  labs: 'LABS',
  x: 'X_BRIDGE',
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
  overridePainting,
  onSelectPainting,
}: SignalInspectorProps) {
  const painting = overridePainting || getPaintingForCategory(cluster?.category);
  const plateCode = cluster ? `SIG_${cluster.id.slice(-4).toUpperCase()}` : 'PLATE_0000';

  if (!cluster) {
    return (
      <aside className="cloister-panel p-4 sm:p-5">
        <AsciiDitherPlate
          painting={painting}
          plateCode={plateCode}
          onSelectPainting={onSelectPainting}
        />
        <p className="mt-4 border-t border-[var(--color-grid-line)] pt-4 font-pixel text-[11px] text-[var(--color-ash)]">
          SELECT A ROW FROM THE DEPARTURE BOARD TO INSPECT CROSS-PLATFORM CLUSTERS AND ML WEIGHTS.
        </p>
      </aside>
    );
  }

  const velocityPct = Math.max(0, Math.min(100, Math.round(((cluster.velocityZScore + 1) / 4) * 100)));

  return (
    <aside className="cloister-panel space-y-4 p-4 sm:p-5">
      {/* Top Action Strip on mobile */}
      {onCloseMobile && (
        <div className="flex items-center justify-between border-b border-[var(--color-grid-line)] pb-2 lg:hidden">
          <span className="font-pixel text-[11px] text-[var(--color-amber)]">SIGNAL_DETAIL</span>
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close details"
            className="border border-[var(--color-grid-line)] p-1 text-[var(--color-ash)] hover:text-[var(--color-bone)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Medieval Oil Painting Plate + Live 1-Bit Dither Preview */}
      <AsciiDitherPlate
        painting={painting}
        plateCode={plateCode}
        onSelectPainting={onSelectPainting}
      />

      {/* Verdict + Actions */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--color-grid-line)] pt-4">
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`px-2 py-0.5 font-pixel text-[11px] font-normal uppercase ${
              VERDICT_STAMP[cluster.verdict] || VERDICT_STAMP.Corroborated
            }`}
          >
            [ {cluster.verdict === 'Leak / Rumor' ? 'LEAK' : cluster.verdict.toUpperCase()} ]
          </span>
          <span className="border border-[var(--color-grid-line)] bg-[var(--color-stone-void)] px-2 py-0.5 font-pixel text-[11px] uppercase text-[var(--color-ash)]">
            {cluster.category}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onToggleBookmark(cluster)}
            disabled={isSavingBookmark}
            className={`inline-flex items-center gap-1.5 border px-2.5 py-1 font-pixel text-[11px] uppercase transition ${
              isBookmarked
                ? 'border-[var(--color-amber)] bg-[var(--color-amber)]/15 text-[var(--color-amber)]'
                : 'border-[var(--color-grid-line)] bg-[var(--color-stone-void)] text-[var(--color-bone)] hover:border-[var(--color-grid-strong)]'
            }`}
          >
            {isBookmarked ? <BookmarkCheck className="h-3.5 w-3.5" /> : <Bookmark className="h-3.5 w-3.5" />}
            <span>{isBookmarked ? 'SAVED' : 'SAVE'}</span>
          </button>

          {cluster.primaryUrl && (
            <a
              href={cluster.primaryUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 border border-[var(--color-grid-line)] bg-[var(--color-stone-void)] px-2.5 py-1 font-pixel text-[11px] uppercase text-[var(--color-bone)] transition hover:border-[var(--color-amber)] hover:text-[var(--color-amber)]"
            >
              <span>OPEN</span>
              <ExternalLink className="h-3 w-3" />
            </a>
          )}
        </div>
      </div>

      {/* Headline & Summary */}
      <div>
        <h2 className="text-base leading-snug font-semibold text-[var(--color-bone)] sm:text-[17px]">
          {cluster.headline}
        </h2>
        {cluster.summary && (
          <p className="mt-2 text-sm leading-relaxed text-[var(--color-ash)]">
            {cluster.summary}
          </p>
        )}
      </div>

      {/* Agentic Workflow Takeaway */}
      <div className="cloister-panel-inset p-3">
        <div className="font-pixel text-[11px] uppercase text-[var(--color-amber)]">
          ░ AGENTIC_TAKEAWAY
        </div>
        <p className="mt-1.5 text-xs leading-relaxed text-[var(--color-bone)]/92">
          {cluster.agenticTakeaway}
        </p>
      </div>

      {/* Tabular ML Breakdown (Departure Mono Style) */}
      <div className="cloister-panel-inset p-3">
        <div className="mb-2 flex items-center justify-between font-pixel text-[11px] uppercase text-[var(--color-ash)]">
          <span>[ PARAMETER ]</span>
          <span>[ VALUE / METER ]</span>
        </div>
        <div className="space-y-1.5 font-pixel text-[11px]">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[var(--color-ash)]">SIGNAL_SCORE</span>
            <span className="text-[var(--color-bone)]">
              <span className="text-[var(--color-verdigris)]">{blockMeter(cluster.signalScore)}</span>{' '}
              {String(cluster.signalScore).padStart(2, '0')}%
            </span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-[var(--color-ash)]">BURST_VELOCITY</span>
            <span className="text-[var(--color-amber)]">
              {blockMeter(velocityPct)}{' '}
              {cluster.velocityZScore >= 0
                ? `+${cluster.velocityZScore.toFixed(2)}`
                : cluster.velocityZScore.toFixed(2)}
              σ
            </span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-[var(--color-ash)]">CORROBORATION</span>
            <span className="text-[var(--color-bone)]">
              <span className="text-[var(--color-bone)]/80">{blockMeter(cluster.corroborationScore)}</span>{' '}
              {cluster.corroborationScore}%
            </span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-[var(--color-ash)]">AGENTIC_FIT</span>
            <span className="text-[var(--color-bone)]">
              <span className="text-[var(--color-verdigris)]">{blockMeter(cluster.agenticUtilityScore)}</span>{' '}
              {cluster.agenticUtilityScore}%
            </span>
          </div>
        </div>
        {cluster.rationale && (
          <p className="mt-2.5 border-t border-[var(--color-grid-line)] pt-2 text-xs text-[var(--color-ash)]">
            {cluster.rationale}
          </p>
        )}
      </div>

      {/* Entity Tags */}
      {cluster.entities.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {cluster.entities.map((entity) => (
            <span
              key={entity}
              className="border border-[var(--color-grid-line)] bg-[var(--color-stone-void)] px-2 py-0.5 font-pixel text-[11px] uppercase text-[var(--color-ash)]"
            >
              {entity}
            </span>
          ))}
        </div>
      )}

      {/* Clustered Cross-Platform Sources */}
      <div className="border-t border-[var(--color-grid-line)] pt-3">
        <div className="font-pixel text-[11px] uppercase text-[var(--color-ash)]">
          ░ CLUSTERED_SOURCES ({cluster.posts.length})
        </div>

        <ul className="mt-2.5 space-y-2">
          {cluster.posts.map((post) => (
            <li
              key={post.id}
              className="cloister-panel-inset p-2.5 transition hover:border-[var(--color-grid-strong)]"
            >
              <div className="flex items-center justify-between gap-2 font-pixel text-[11px] text-[var(--color-ash)]">
                <span className="text-[var(--color-verdigris)]">
                  [{PLATFORM_LABELS[post.platform] || post.platform}] {post.sourceName}
                </span>
                <span>{formatTime(post.publishedAt)}</span>
              </div>
              <a
                href={post.url || post.externalUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-1 block text-xs leading-snug font-medium text-[var(--color-bone)] hover:text-[var(--color-amber)]"
              >
                {post.title}
              </a>
              <div className="mt-1 flex flex-wrap gap-3 font-pixel text-[11px] text-[var(--color-ash-dim)]">
                <span>BY:{post.author}</span>
                <span>PTS:{post.score}</span>
                <span>CMT:{post.comments}</span>
                <span>Z:{post.velocityZ.toFixed(2)}</span>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </aside>
  );
}
