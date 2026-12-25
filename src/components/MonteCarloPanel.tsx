import { useMemo, useState } from 'react';
import {
  compareMonteCarlo,
  histogram,
  type RaceConfig,
  type Strategy,
} from '../engine';
import { formatDelta, formatNumber, formatPercent, formatRaceTime } from '../lib/format';
import { STRATEGY_COLORS } from '../lib/theme';

interface MonteCarloPanelProps {
  config: RaceConfig;
  strategyA: Strategy;
  strategyB: Strategy;
}

const RUN_PRESETS = [200, 500, 1000, 2500] as const;

const W = 680;
const H = 200;
const PAD = { top: 18, right: 16, bottom: 28, left: 42 };
const PW = W - PAD.left - PAD.right;
const PH = H - PAD.top - PAD.bottom;

export function MonteCarloPanel({ config, strategyA, strategyB }: MonteCarloPanelProps) {
  const [runs, setRuns] = useState<number>(500);
  const [seed, setSeed] = useState<number>(42);
  const [opportunisticPitting, setOpportunisticPitting] = useState<boolean>(true);
  const [reactWindow, setReactWindow] = useState<number>(6);
  const [hoverBin, setHoverBin] = useState<number | null>(null);

  const mc = useMemo(
    () =>
      compareMonteCarlo(config, strategyA, strategyB, {
        runs,
        seed,
        opportunisticPitting,
        reactWindow,
      }),
    [config, strategyA, strategyB, runs, seed, opportunisticPitting, reactWindow],
  );

  const bins = useMemo(() => histogram([mc.a.samples, mc.b.samples], 28), [mc.a.samples, mc.b.samples]);

  const maxCount = useMemo(() => {
    let m = 1;
    for (const b of bins) m = Math.max(m, b.counts[0] ?? 0, b.counts[1] ?? 0);
    return m;
  }, [bins]);

  const minTime = bins[0]?.from ?? 0;
  const maxTime = bins[bins.length - 1]?.to ?? 1;
  const span = Math.max(1e-6, maxTime - minTime);

  const xOfTime = (t: number) => PAD.left + ((t - minTime) / span) * PW;
  const binW = bins.length > 0 ? PW / bins.length : 10;

  const activeBin = hoverBin !== null ? bins[hoverBin] : null;

  return (
    <section className="panel overflow-hidden">
      <div className="panel-header flex-wrap">
        <div className="flex items-center gap-2">
          <span className="h-2 w-2 rounded-full bg-stratA" />
          <h3 className="panel-title">Seeded Monte Carlo Race Simulation</h3>
          <span className="num text-[11px] text-carbon-400">
            ({mc.a.summary.runs} runs · seed {seed})
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 text-xs">
          <div className="inline-flex rounded-md border border-carbon-700 bg-carbon-900 p-0.5">
            {RUN_PRESETS.map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => setRuns(n)}
                className={`num rounded px-2 py-0.5 text-[11px] font-medium transition ${
                  runs === n ? 'bg-carbon-700 text-white' : 'text-carbon-400 hover:text-carbon-200'
                }`}
              >
                {n}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5">
            <label className="label" htmlFor="mc-seed">Seed</label>
            <input
              id="mc-seed"
              type="number"
              value={seed}
              onChange={(e) => setSeed(Math.round(Number(e.target.value) || 0))}
              className="input num !w-20 !py-0.5 text-xs"
            />
            <button
              type="button"
              className="btn !px-2 !py-0.5 text-[11px]"
              onClick={() => setSeed((s) => ((s * 1664525 + 1013904223) >>> 0) % 99999)}
              title="Pick a new deterministic seed"
            >
              Reseed
            </button>
          </div>

          <label className="flex cursor-pointer items-center gap-1.5 text-[11px] text-carbon-300">
            <input
              type="checkbox"
              checked={opportunisticPitting}
              onChange={(e) => setOpportunisticPitting(e.target.checked)}
              className="h-3.5 w-3.5 rounded border-carbon-600 bg-carbon-900 accent-apex"
            />
            SC/VSC React ({reactWindow}L)
          </label>
          {opportunisticPitting && (
            <input
              type="range"
              min={2}
              max={12}
              value={reactWindow}
              onChange={(e) => setReactWindow(Number(e.target.value))}
              className="slider !w-16"
              aria-label="Safety Car reaction window laps"
            />
          )}
        </div>
      </div>

      <div className="space-y-4 p-4">
        {/* Win Probability Split Bar */}
        <div>
          <div className="mb-1.5 flex items-baseline justify-between gap-2">
            <div className="flex items-baseline gap-2">
              <span className="text-xs font-semibold" style={{ color: STRATEGY_COLORS.A }}>
                Strategy A Win Prob
              </span>
              <span className="num text-lg font-extrabold text-carbon-100">
                {formatPercent(mc.winProbabilityA, 1)}
              </span>
            </div>
            <div className="num text-xs text-carbon-300">
              Mean Δ (B−A):{' '}
              <span
                className="font-bold"
                style={{ color: mc.meanDelta >= 0 ? STRATEGY_COLORS.A : STRATEGY_COLORS.B }}
              >
                {formatDelta(mc.meanDelta, 2)}
              </span>{' '}
              · SC {formatPercent(mc.a.safetyCarRuns / Math.max(1, mc.a.summary.runs), 0)} · VSC{' '}
              {formatPercent(mc.a.vscRuns / Math.max(1, mc.a.summary.runs), 0)}
            </div>
            <div className="flex items-baseline gap-2">
              <span className="num text-lg font-extrabold text-carbon-100">
                {formatPercent(mc.winProbabilityB, 1)}
              </span>
              <span className="text-xs font-semibold" style={{ color: STRATEGY_COLORS.B }}>
                Strategy B Win Prob
              </span>
            </div>
          </div>

          <div className="flex h-3.5 w-full overflow-hidden rounded-full border border-carbon-700 bg-carbon-950">
            <div
              className="h-full transition-[width] duration-150"
              style={{ width: `${mc.winProbabilityA * 100}%`, backgroundColor: STRATEGY_COLORS.A }}
            />
            <div
              className="h-full transition-[width] duration-150"
              style={{ width: `${mc.winProbabilityB * 100}%`, backgroundColor: STRATEGY_COLORS.B }}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          {/* Percentile Comparison Table */}
          <div className="overflow-x-auto lg:col-span-5">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-carbon-700 text-[10px] uppercase tracking-wider text-carbon-400">
                  <th className="py-1.5 pr-2">Metric</th>
                  <th className="py-1.5 px-2 text-right" style={{ color: STRATEGY_COLORS.A }}>
                    Strategy A
                  </th>
                  <th className="py-1.5 px-2 text-right" style={{ color: STRATEGY_COLORS.B }}>
                    Strategy B
                  </th>
                  <th className="py-1.5 pl-2 text-right">B − A</th>
                </tr>
              </thead>
              <tbody className="num divide-y divide-carbon-800/80 text-carbon-200">
                {(
                  [
                    ['p10 (Fast)', mc.a.summary.p10, mc.b.summary.p10],
                    ['p50 (Median)', mc.a.summary.p50, mc.b.summary.p50],
                    ['p90 (Slow)', mc.a.summary.p90, mc.b.summary.p90],
                    ['Mean', mc.a.summary.mean, mc.b.summary.mean],
                    ['Std Dev (σ)', mc.a.summary.std, mc.b.summary.std],
                  ] as const
                ).map(([label, va, vb], idx) => {
                  const isStd = idx === 4;
                  const diff = vb - va;
                  return (
                    <tr key={label} className={idx === 1 ? 'bg-carbon-900/70 font-semibold' : ''}>
                      <td className="py-1.5 pr-2 font-sans text-carbon-300">{label}</td>
                      <td className="py-1.5 px-2 text-right">
                        {isStd ? `${formatNumber(va, 2)}s` : formatRaceTime(va)}
                      </td>
                      <td className="py-1.5 px-2 text-right">
                        {isStd ? `${formatNumber(vb, 2)}s` : formatRaceTime(vb)}
                      </td>
                      <td
                        className="py-1.5 pl-2 text-right font-semibold"
                        style={{
                          color: isStd
                            ? '#8792a5'
                            : diff > 0.05
                              ? STRATEGY_COLORS.A
                              : diff < -0.05
                                ? STRATEGY_COLORS.B
                                : '#b5bfcf',
                        }}
                      >
                        {formatDelta(diff, 2)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Total Race Time Distribution Histogram */}
          <div className="lg:col-span-7">
            <div className="mb-1 flex items-center justify-between text-[11px] text-carbon-400">
              <span>Total Race Time Distribution (dashed = p50 median)</span>
              {activeBin && (
                <span className="num text-carbon-200">
                  {formatRaceTime(activeBin.from)}–{formatRaceTime(activeBin.to)} · A:{activeBin.counts[0]} · B:
                  {activeBin.counts[1]}
                </span>
              )}
            </div>
            <svg
              viewBox={`0 0 ${W} ${H}`}
              className="h-auto w-full select-none rounded-lg border border-carbon-800 bg-carbon-950/60"
              role="img"
              aria-label="Monte Carlo race time distribution histogram for Strategy A and Strategy B"
              onMouseLeave={() => setHoverBin(null)}
            >
              {[0, 0.5, 1].map((f, i) => {
                const y = PAD.top + f * PH;
                const val = Math.round(maxCount * (1 - f));
                return (
                  <g key={i}>
                    <line x1={PAD.left} x2={PAD.left + PW} y1={y} y2={y} stroke="#1f2632" strokeDasharray="3 3" />
                    <text x={PAD.left - 6} y={y + 3.5} textAnchor="end" className="fill-carbon-400 font-mono text-[10px]">
                      {val}
                    </text>
                  </g>
                );
              })}

              {bins.map((b, idx) => {
                const x = PAD.left + idx * binW;
                const ha = ((b.counts[0] ?? 0) / maxCount) * PH;
                const hb = ((b.counts[1] ?? 0) / maxCount) * PH;
                const hovered = hoverBin === idx;
                return (
                  <g key={idx} onMouseEnter={() => setHoverBin(idx)}>
                    <rect x={x} y={PAD.top} width={binW} height={PH} fill={hovered ? 'rgba(255,255,255,0.05)' : 'transparent'} />
                    <rect
                      x={x + 0.8}
                      y={PAD.top + PH - ha}
                      width={Math.max(1, binW * 0.55)}
                      height={ha}
                      fill={STRATEGY_COLORS.A}
                      fillOpacity={hovered ? 0.9 : 0.6}
                    />
                    <rect
                      x={x + binW * 0.4}
                      y={PAD.top + PH - hb}
                      width={Math.max(1, binW * 0.55)}
                      height={hb}
                      fill={STRATEGY_COLORS.B}
                      fillOpacity={hovered ? 0.9 : 0.55}
                    />
                  </g>
                );
              })}

              {/* p50 vertical markers */}
              <line
                x1={xOfTime(mc.a.summary.p50)}
                x2={xOfTime(mc.a.summary.p50)}
                y1={PAD.top}
                y2={PAD.top + PH}
                stroke={STRATEGY_COLORS.A}
                strokeWidth={1.6}
                strokeDasharray="4 3"
              />
              <line
                x1={xOfTime(mc.b.summary.p50)}
                x2={xOfTime(mc.b.summary.p50)}
                y1={PAD.top}
                y2={PAD.top + PH}
                stroke={STRATEGY_COLORS.B}
                strokeWidth={1.6}
                strokeDasharray="4 3"
              />

              {/* X labels */}
              {[0, 0.25, 0.5, 0.75, 1].map((f, i) => {
                const t = minTime + f * span;
                return (
                  <text
                    key={i}
                    x={PAD.left + f * PW}
                    y={H - 8}
                    textAnchor={i === 0 ? 'start' : i === 4 ? 'end' : 'middle'}
                    className="fill-carbon-400 font-mono text-[10px]"
                  >
                    {formatRaceTime(t)}
                  </text>
                );
              })}
            </svg>
          </div>
        </div>
      </div>
    </section>
  );
}
