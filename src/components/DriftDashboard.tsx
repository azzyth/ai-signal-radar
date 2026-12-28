import type { DriftSnapshot } from '../types';
import { blockMeter } from './SignalInspector';

interface DriftDashboardProps {
  drift: DriftSnapshot | null;
}

export function DriftDashboard({ drift }: DriftDashboardProps) {
  if (!drift) {
    return (
      <section className="cloister-panel p-8 text-center font-pixel text-xs text-[var(--color-ash)]">
        AWAITING INITIAL INGESTION PASS FOR PSI DRIFT COMPUTATION...
      </section>
    );
  }

  const driftStamp =
    drift.driftState === 'Significant Drift'
      ? 'bg-[var(--color-crimson)] text-[#121311]'
      : drift.driftState === 'Moderate Shift'
        ? 'bg-[var(--color-amber)] text-[#121311]'
        : 'bg-[var(--color-verdigris)] text-[#121311]';

  return (
    <div className="space-y-4">
      <section className="grid gap-4 md:grid-cols-3">
        <div className="cloister-panel p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="font-pixel text-[11px] uppercase text-[var(--color-ash)]">
              POPULATION_STABILITY_INDEX
            </span>
            <span className={`px-2 py-0.5 font-pixel text-[11px] uppercase ${driftStamp}`}>
              {drift.driftState}
            </span>
          </div>
          <div className="mt-3 font-pixel text-[22px] text-[var(--color-bone)]">
            {drift.overallPsi.toFixed(4)} PSI
          </div>
          <p className="mt-2 text-xs text-[var(--color-ash)]">
            &lt; 0.10 Stable · 0.10–0.25 Moderate Shift · ≥ 0.25 Significant Drift (Laplace α=0.5).
          </p>
        </div>

        <div className="cloister-panel p-4">
          <span className="font-pixel text-[11px] uppercase text-[var(--color-ash)]">
            TF_IDF_DEDUP_COMPRESSION
          </span>
          <div className="mt-3 font-pixel text-[22px] text-[var(--color-verdigris)]">
            {Math.round(drift.dedupRatio * 100)}%
          </div>
          <p className="mt-2 font-pixel text-[11px] text-[var(--color-ash)]">
            {drift.totalRawPosts} RAW ─► {drift.totalClusters} CLUSTERS
          </p>
        </div>

        <div className="cloister-panel p-4">
          <span className="font-pixel text-[11px] uppercase text-[var(--color-ash)]">
            PEAK_BURST_VELOCITY
          </span>
          <div className="mt-3 font-pixel text-[22px] text-[var(--color-amber)]">
            +{(drift.topVelocityZ ?? 0).toFixed(2)}σ
          </div>
          <p className="mt-2 font-pixel text-[11px] text-[var(--color-ash)]">
            HERD_GAIT: <span className="text-[var(--color-bone)]">[{drift.gaitState}]</span>
          </p>
        </div>
      </section>

      <section className="cloister-panel p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--color-grid-line)] pb-3">
          <h2 className="font-pixel text-xs uppercase text-[var(--color-bone)]">
            ░ TOPIC_DISTRIBUTION_SHIFT (24H VS BASELINE)
          </h2>
          <span className="font-pixel text-[11px] text-[var(--color-ash)]">
            ACTUAL_SHARE [ █ ] · DELTA
          </span>
        </div>

        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[620px] border-collapse text-left">
            <thead>
              <tr className="border-b border-[var(--color-grid-line)] font-pixel text-[11px] uppercase text-[var(--color-ash)]">
                <th className="py-2 pr-3 font-normal">CATEGORY ]</th>
                <th className="py-2 pr-3 font-normal">24H_SHARE ]</th>
                <th className="py-2 pr-3 font-normal">BASELINE ]</th>
                <th className="py-2 pr-3 font-normal">DELTA ]</th>
                <th className="py-2 pr-3 font-normal">BLOCK_METER ]</th>
                <th className="py-2 text-right font-normal">PSI_CONTRIB ]</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--color-grid-line)] font-pixel text-[11px]">
              {drift.topicDistribution.map((row) => (
                <tr key={row.category} className="hover:bg-[var(--color-stone-hover)]">
                  <td className="py-2.5 pr-3 text-[var(--color-bone)]">{row.category.toUpperCase()}</td>
                  <td className="py-2.5 pr-3 text-[var(--color-bone)]">{row.actualShare.toFixed(1)}%</td>
                  <td className="py-2.5 pr-3 text-[var(--color-ash)]">{row.expectedShare.toFixed(1)}%</td>
                  <td
                    className={`py-2.5 pr-3 ${
                      row.deltaPct > 3
                        ? 'text-[var(--color-amber)]'
                        : row.deltaPct < -3
                          ? 'text-[var(--color-crimson)]'
                          : 'text-[var(--color-ash)]'
                    }`}
                  >
                    {row.deltaPct >= 0 ? `+${row.deltaPct.toFixed(1)}%` : `${row.deltaPct.toFixed(1)}%`}
                  </td>
                  <td className="py-2.5 pr-3 text-[var(--color-verdigris)]">
                    {blockMeter(Math.min(100, row.actualShare * 2), 12)}
                  </td>
                  <td className="py-2.5 text-right text-[var(--color-ash)]">
                    {row.psiContribution.toFixed(4)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="cloister-panel p-4 sm:p-5">
        <h2 className="border-b border-[var(--color-grid-line)] pb-3 font-pixel text-xs uppercase text-[var(--color-bone)]">
          ░ LIVE_SOURCE_ADAPTER_HEALTH
        </h2>

        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {drift.sourceHealth.map((src) => {
            const statusColor =
              src.status === 'live'
                ? 'text-[var(--color-verdigris)]'
                : src.status === 'standby'
                  ? 'text-[var(--color-amber)]'
                  : 'text-[var(--color-crimson)]';
            return (
              <div
                key={`${src.platform}-${src.name}`}
                className="cloister-panel-inset flex items-start justify-between gap-3 p-3"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 font-pixel text-[11px] uppercase">
                    <span className={statusColor}>●</span>
                    <span className="truncate text-[var(--color-bone)]">{src.name}</span>
                  </div>
                  {src.note && (
                    <p className="mt-1 text-xs text-[var(--color-ash)]">{src.note}</p>
                  )}
                </div>
                <div className="shrink-0 text-right font-pixel text-[11px]">
                  <div className="text-[var(--color-bone)]">
                    {src.count} {src.count === 1 ? 'POST' : 'POSTS'}
                  </div>
                  {typeof src.latencyMs === 'number' && (
                    <div className="text-[var(--color-ash-dim)]">{src.latencyMs}MS</div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
