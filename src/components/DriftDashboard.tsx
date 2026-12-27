import { Activity, AlertTriangle, CheckCircle2, Radio } from 'lucide-react';
import type { DriftSnapshot } from '../types';
import { CYAN_HORSE_FRAMES } from '../lib/asciiHorses';

interface DriftDashboardProps {
  drift: DriftSnapshot | null;
}

export function DriftDashboard({ drift }: DriftDashboardProps) {
  if (!drift) {
    return (
      <section className="veil-panel rounded-2xl p-8 text-center">
        <p className="text-sm text-[var(--color-mist)]">
          Waiting for the first ingestion pass to compute PSI drift metrics...
        </p>
      </section>
    );
  }

  const driftColor =
    drift.driftState === 'Significant Drift'
      ? 'text-[#eb918c] border-[var(--color-crimson)]/45 bg-[var(--color-crimson)]/14'
      : drift.driftState === 'Moderate Shift'
        ? 'text-[var(--color-gold)] border-[var(--color-gold)]/45 bg-[var(--color-gold)]/12'
        : 'text-[var(--color-cyan-bright)] border-[var(--color-cyan-veil)]/45 bg-[var(--color-cyan-veil)]/14';

  return (
    <div className="space-y-5">
      <section className="grid gap-4 md:grid-cols-3">
        <div className="veil-panel rounded-2xl p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-medium text-[var(--color-mist)]">
              Population Stability Index (PSI)
            </h2>
            <span className={`rounded-md border px-2 py-0.5 font-[var(--font-mono)] text-[11px] font-medium ${driftColor}`}>
              {drift.driftState}
            </span>
          </div>
          <div className="mt-3 font-[var(--font-mono)] text-3xl font-semibold text-[var(--color-ivory)] tabular-nums">
            {drift.overallPsi.toFixed(4)}
          </div>
          <p className="mt-2 text-xs leading-relaxed text-[var(--color-mist)]">
            Thresholds: &lt; 0.10 Stable · 0.10–0.25 Moderate Shift · ≥ 0.25 Significant Drift.
          </p>
        </div>

        <div className="veil-panel rounded-2xl p-5">
          <h2 className="text-sm font-medium text-[var(--color-mist)]">
            TF-IDF Deduplication Compression
          </h2>
          <div className="mt-3 font-[var(--font-mono)] text-3xl font-semibold text-[var(--color-cyan-bright)] tabular-nums">
            {Math.round(drift.dedupRatio * 100)}%
          </div>
          <p className="mt-2 font-[var(--font-mono)] text-xs text-[var(--color-mist)] tabular-nums">
            {drift.totalRawPosts} raw posts → {drift.totalClusters} clustered stories
          </p>
        </div>

        <div className="veil-panel flex items-center justify-between rounded-2xl p-5">
          <div>
            <h2 className="text-sm font-medium text-[var(--color-mist)]">Peak Burst Velocity</h2>
            <div className="mt-3 font-[var(--font-mono)] text-3xl font-semibold text-[var(--color-gold)] tabular-nums">
              +{(drift.topVelocityZ ?? 0).toFixed(2)}σ
            </div>
            <p className="mt-2 font-[var(--font-mono)] text-xs text-[var(--color-mist)]">
              Gait: <strong className="text-[var(--color-cyan-bright)]">{drift.gaitState}</strong>
            </p>
          </div>
          <pre aria-hidden="true" className="ascii-equus ascii-cyan-glow text-[6.5px] opacity-85">
            {CYAN_HORSE_FRAMES[0]}
          </pre>
        </div>
      </section>

      <section className="veil-panel rounded-2xl p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-[var(--font-display)] text-xl text-[var(--color-ivory)]">
              Topic Distribution Shift (24h vs Baseline)
            </h2>
            <p className="mt-1 text-xs text-[var(--color-mist)]">
              Cyan fill shows live 24h topic share; relic gold marker marks expected baseline share.
            </p>
          </div>
          <Activity className="h-4 w-4 text-[var(--color-cyan-veil)]" />
        </div>

        <div className="mt-5 overflow-x-auto">
          <table className="w-full min-w-[600px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-white/10 text-xs text-[var(--color-mist)]">
                <th className="pb-2.5 font-medium">Agentic Category</th>
                <th className="pb-2.5 font-medium">24h Share</th>
                <th className="pb-2.5 font-medium">Baseline</th>
                <th className="pb-2.5 font-medium">Delta</th>
                <th className="pb-2.5 font-medium">Share Visual</th>
                <th className="pb-2.5 text-right font-medium">PSI Contrib.</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/8 font-[var(--font-mono)] text-xs tabular-nums">
              {drift.topicDistribution.map((row) => (
                <tr key={row.category} className="hover:bg-white/[0.03]">
                  <td className="py-3 font-[var(--font-sans)] text-sm font-medium text-[var(--color-ivory)]">
                    {row.category}
                  </td>
                  <td className="py-3 text-[var(--color-ivory)]">{row.actualShare.toFixed(1)}%</td>
                  <td className="py-3 text-[var(--color-mist)]">{row.expectedShare.toFixed(1)}%</td>
                  <td
                    className={`py-3 ${
                      row.deltaPct > 3
                        ? 'text-[var(--color-cyan-bright)]'
                        : row.deltaPct < -3
                          ? 'text-[#eb918c]'
                          : 'text-[var(--color-mist)]'
                    }`}
                  >
                    {row.deltaPct >= 0 ? `+${row.deltaPct.toFixed(1)}%` : `${row.deltaPct.toFixed(1)}%`}
                  </td>
                  <td className="py-3 pr-4">
                    <div className="relative h-2 w-36 overflow-hidden rounded-full bg-white/10">
                      <div
                        className="h-full rounded-full bg-[var(--color-cyan-veil)]"
                        style={{ width: `${Math.min(100, row.actualShare * 2)}%` }}
                      />
                      <div
                        className="absolute top-0 bottom-0 w-0.5 bg-[var(--color-gold)]"
                        style={{ left: `${Math.min(98, row.expectedShare * 2)}%` }}
                        title={`Baseline: ${row.expectedShare}%`}
                      />
                    </div>
                  </td>
                  <td className="py-3 text-right text-[var(--color-mist)]">
                    {row.psiContribution.toFixed(4)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="veil-panel rounded-2xl p-5 sm:p-6">
        <h2 className="font-[var(--font-display)] text-xl text-[var(--color-ivory)]">
          Live Source Adapter Health
        </h2>
        <p className="mt-1 text-xs text-[var(--color-mist)]">
          Latency and status across Reddit, Hacker News, arXiv, AI Lab RSS, and X connectors.
        </p>

        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {drift.sourceHealth.map((src) => (
            <div
              key={`${src.platform}-${src.name}`}
              className="flex items-start justify-between gap-3 rounded-xl border border-white/10 bg-[#090E14]/75 p-3.5"
            >
              <div>
                <div className="flex items-center gap-2 text-sm font-medium text-[var(--color-ivory)]">
                  {src.status === 'live' ? (
                    <CheckCircle2 className="h-3.5 w-3.5 text-[var(--color-cyan-bright)]" />
                  ) : src.status === 'standby' ? (
                    <Radio className="h-3.5 w-3.5 text-[var(--color-gold)]" />
                  ) : (
                    <AlertTriangle className="h-3.5 w-3.5 text-[#eb918c]" />
                  )}
                  <span>{src.name}</span>
                </div>
                {src.note && <p className="mt-1 text-xs text-[var(--color-mist)]">{src.note}</p>}
              </div>
              <div className="text-right font-[var(--font-mono)] text-xs tabular-nums">
                <div className="text-[var(--color-ivory)]">
                  {src.count} {src.count === 1 ? 'post' : 'posts'}
                </div>
                {typeof src.latencyMs === 'number' && (
                  <div className="text-[var(--color-mist-dim)]">{src.latencyMs}ms</div>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
