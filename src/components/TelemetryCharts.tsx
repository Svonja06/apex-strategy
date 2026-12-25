import { useMemo, useState } from 'react';
import {
  CATEGORY_COMPOUNDS,
  conditionAtLap,
  effectiveCliffAge,
  gapSeries,
  getCompoundSpec,
  tyreLapDelta,
  type RaceConfig,
  type SimulationResult,
} from '../engine';
import { formatDelta, formatLapTime, formatNumber, formatRaceTime } from '../lib/format';
import { COMPOUND_STYLE, STRATEGY_COLORS } from '../lib/theme';
import { CompoundBadge } from './CompoundBadge';

interface TelemetryChartsProps {
  config: RaceConfig;
  simA: SimulationResult;
  simB: SimulationResult;
  onSwapStrategies: () => void;
}

const W = 680;
const H = 260;
const PAD = { top: 18, right: 18, bottom: 32, left: 54 };
const PLOT_W = W - PAD.left - PAD.right;
const PLOT_H = H - PAD.top - PAD.bottom;

function niceTicks(min: number, max: number, count = 5): number[] {
  if (!Number.isFinite(min) || !Number.isFinite(max)) return [0];
  if (Math.abs(max - min) < 1e-6) return [min];
  const step = (max - min) / (count - 1);
  return Array.from({ length: count }, (_, i) => min + i * step);
}

export function TelemetryCharts({ config, simA, simB, onSwapStrategies }: TelemetryChartsProps) {
  const [hoverLap, setHoverLap] = useState<number | null>(null);
  const [includePitSpikes, setIncludePitSpikes] = useState(false);
  const [showDegModal, setShowDegModal] = useState(false);

  const gaps = useMemo(() => gapSeries(simA, simB), [simA, simB]);
  const totalLaps = Math.max(1, gaps.length);
  const finalDelta = simB.totalTime - simA.totalTime; // positive = A faster
  const winner = Math.abs(finalDelta) < 0.0005 ? 'TIE' : finalDelta > 0 ? 'A' : 'B';

  const fastestA = useMemo(
    () => Math.min(...simA.laps.map((l) => l.lapTime - l.pitLoss)),
    [simA.laps],
  );
  const fastestB = useMemo(
    () => Math.min(...simB.laps.map((l) => l.lapTime - l.pitLoss)),
    [simB.laps],
  );

  // Gap chart Y scale (symmetric around 0 with some headroom)
  const gapBounds = useMemo(() => {
    let maxAbs = 1;
    for (const g of gaps) maxAbs = Math.max(maxAbs, Math.abs(g));
    const padded = Math.ceil(maxAbs * 1.15);
    return { min: -padded, max: padded };
  }, [gaps]);

  // Lap-time chart Y scale
  const lapBounds = useMemo(() => {
    const vals: number[] = [];
    for (const l of simA.laps) vals.push(includePitSpikes ? l.lapTime : l.lapTime - l.pitLoss);
    for (const l of simB.laps) vals.push(includePitSpikes ? l.lapTime : l.lapTime - l.pitLoss);
    if (vals.length === 0) return { min: 80, max: 100 };
    const lo = Math.min(...vals);
    const hi = Math.max(...vals);
    const span = Math.max(1, hi - lo);
    return { min: lo - span * 0.08, max: hi + span * 0.1 };
  }, [simA.laps, simB.laps, includePitSpikes]);

  const xForLap = (lap: number) =>
    PAD.left + ((lap - 1) / Math.max(1, totalLaps - 1)) * PLOT_W;

  const yForGap = (g: number) =>
    PAD.top + ((gapBounds.max - g) / (gapBounds.max - gapBounds.min)) * PLOT_H;

  const yForLap = (t: number) =>
    PAD.top + ((lapBounds.max - t) / (lapBounds.max - lapBounds.min)) * PLOT_H;

  const gapLinePath = useMemo(() => {
    if (gaps.length === 0) return '';
    return gaps
      .map((g, i) => `${i === 0 ? 'M' : 'L'}${xForLap(i + 1).toFixed(2)},${yForGap(g).toFixed(2)}`)
      .join(' ');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gaps, gapBounds, totalLaps]);

  const zeroY = yForGap(0);

  const gapAreaPath = useMemo(() => {
    if (gaps.length === 0) return '';
    const firstX = xForLap(1).toFixed(2);
    const lastX = xForLap(totalLaps).toFixed(2);
    return `${gapLinePath} L${lastX},${zeroY.toFixed(2)} L${firstX},${zeroY.toFixed(2)} Z`;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gapLinePath, zeroY, totalLaps]);

  const lapPath = (sim: SimulationResult) =>
    sim.laps
      .map((l, i) => {
        const val = includePitSpikes ? l.lapTime : l.lapTime - l.pitLoss;
        return `${i === 0 ? 'M' : 'L'}${xForLap(l.lap).toFixed(2)},${yForLap(val).toFixed(2)}`;
      })
      .join(' ');

  const pathLapA = useMemo(
    () => lapPath(simA),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [simA, lapBounds, includePitSpikes, totalLaps],
  );
  const pathLapB = useMemo(
    () => lapPath(simB),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [simB, lapBounds, includePitSpikes, totalLaps],
  );

  const handleSvgMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0) return;
    const svgX = ((e.clientX - rect.left) / rect.width) * W;
    const ratio = (svgX - PAD.left) / PLOT_W;
    const lap = Math.max(1, Math.min(totalLaps, Math.round(ratio * (totalLaps - 1)) + 1));
    setHoverLap(lap);
  };

  const activeLap = hoverLap ?? totalLaps;
  const recA = simA.laps[activeLap - 1];
  const recB = simB.laps[activeLap - 1];
  const activeGap = gaps[activeLap - 1] ?? 0;

  const lapXTicks = useMemo(() => {
    const step = totalLaps <= 20 ? 5 : totalLaps <= 60 ? 10 : 15;
    const ticks: number[] = [1];
    for (let l = step; l < totalLaps; l += step) ticks.push(l);
    if (ticks[ticks.length - 1] !== totalLaps) ticks.push(totalLaps);
    return ticks;
  }, [totalLaps]);

  return (
    <section className="space-y-3">
      {/* Head-to-Head KPI Banner */}
      <div className="panel flex flex-wrap items-center justify-between gap-4 px-4 py-3">
        <div className="flex flex-wrap items-center gap-5">
          <div>
            <div className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: STRATEGY_COLORS.A }} />
              <span className="label">{simA.strategy.name}</span>
            </div>
            <div className="num mt-0.5 text-lg font-bold text-carbon-100">
              {formatRaceTime(simA.totalTime)}
            </div>
            <div className="num text-[11px] text-carbon-400">
              Best {formatLapTime(fastestA)} · {simA.pitStops.length} stop{simA.pitStops.length === 1 ? '' : 's'}
            </div>
          </div>

          <div className="rounded-lg border border-carbon-700 bg-carbon-900/90 px-3.5 py-2 text-center">
            <div className="label">Head-to-Head Delta</div>
            <div
              className="num mt-0.5 text-lg font-extrabold"
              style={{
                color:
                  winner === 'A'
                    ? STRATEGY_COLORS.A
                    : winner === 'B'
                      ? STRATEGY_COLORS.B
                      : '#dfe5ee',
              }}
            >
              {winner === 'TIE'
                ? 'DEAD HEAT'
                : `${winner === 'A' ? 'A' : 'B'} ahead by ${formatNumber(Math.abs(finalDelta), 3)}s`}
            </div>
            <div className="num text-[10px] text-carbon-400">
              B − A = {formatDelta(finalDelta, 3)}
            </div>
          </div>

          <div>
            <div className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: STRATEGY_COLORS.B }} />
              <span className="label">{simB.strategy.name}</span>
            </div>
            <div className="num mt-0.5 text-lg font-bold text-carbon-100">
              {formatRaceTime(simB.totalTime)}
            </div>
            <div className="num text-[11px] text-carbon-400">
              Best {formatLapTime(fastestB)} · {simB.pitStops.length} stop{simB.pitStops.length === 1 ? '' : 's'}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            className="btn"
            onClick={() => setShowDegModal((v) => !v)}
          >
            {showDegModal ? 'Hide Tyre Curves' : 'Tyre Degradation Curves'}
          </button>
          <button type="button" className="btn" onClick={onSwapStrategies}>
            Swap A ⇄ B
          </button>
        </div>
      </div>

      {/* Optional Tyre Degradation Curves panel */}
      {showDegModal && <TyreDegChart config={config} />}

      {/* Hover Telemetry Readout Strip */}
      {recA && recB && (
        <div className="panel flex flex-wrap items-center justify-between gap-3 px-4 py-2 text-xs">
          <div className="flex items-center gap-2">
            <span className="rounded bg-carbon-750 px-2 py-0.5 font-mono text-[11px] font-bold text-carbon-100">
              LAP {activeLap}/{totalLaps}
            </span>
            <span className="text-[11px] text-carbon-400">
              {hoverLap ? 'Inspecting hovered lap' : 'Hover charts to scrub laps'} ·{' '}
              <span className="capitalize">{conditionAtLap(config, activeLap)}</span>
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: STRATEGY_COLORS.A }} />
              <CompoundBadge compound={recA.compound} size="xs" />
              <span className="num text-carbon-100">{formatLapTime(recA.lapTime)}</span>
              <span className="num text-[11px] text-carbon-400">
                age {recA.tyreAge}L · {recA.fuelKg.toFixed(1)}kg{recA.pitStop ? ' · PIT' : ''}
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: STRATEGY_COLORS.B }} />
              <CompoundBadge compound={recB.compound} size="xs" />
              <span className="num text-carbon-100">{formatLapTime(recB.lapTime)}</span>
              <span className="num text-[11px] text-carbon-400">
                age {recB.tyreAge}L · {recB.fuelKg.toFixed(1)}kg{recB.pitStop ? ' · PIT' : ''}
              </span>
            </div>
            <div className="num font-semibold" style={{ color: activeGap >= 0 ? STRATEGY_COLORS.A : STRATEGY_COLORS.B }}>
              Gap: {activeGap >= 0 ? `A +${activeGap.toFixed(2)}s` : `B +${Math.abs(activeGap).toFixed(2)}s`}
            </div>
          </div>
        </div>
      )}

      {/* Charts Grid: Race Gap + Lap-Time Evolution */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Race Gap Chart */}
        <div className="panel overflow-hidden">
          <div className="panel-header">
            <h3 className="panel-title">Lap-by-Lap Race Gap (B − A)</h3>
            <div className="flex items-center gap-3 text-[10px] text-carbon-300">
              <span className="flex items-center gap-1">
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: STRATEGY_COLORS.A }} />
                Above 0: A ahead
              </span>
              <span className="flex items-center gap-1">
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: STRATEGY_COLORS.B }} />
                Below 0: B ahead
              </span>
            </div>
          </div>
          <div className="p-2">
            <svg
              viewBox={`0 0 ${W} ${H}`}
              className="h-auto w-full select-none"
              role="img"
              aria-label="Lap-by-lap race gap chart between Strategy A and Strategy B"
              onMouseMove={handleSvgMove}
              onMouseLeave={() => setHoverLap(null)}
            >
              <defs>
                <clipPath id="gap-clip-pos">
                  <rect x={PAD.left} y={PAD.top} width={PLOT_W} height={Math.max(0, zeroY - PAD.top)} />
                </clipPath>
                <clipPath id="gap-clip-neg">
                  <rect x={PAD.left} y={zeroY} width={PLOT_W} height={Math.max(0, PAD.top + PLOT_H - zeroY)} />
                </clipPath>
              </defs>

              {/* Y grid lines */}
              {niceTicks(gapBounds.min, gapBounds.max, 5).map((tick, i) => {
                const y = yForGap(tick);
                const isZero = Math.abs(tick) < 1e-6;
                return (
                  <g key={i}>
                    <line
                      x1={PAD.left}
                      x2={PAD.left + PLOT_W}
                      y1={y}
                      y2={y}
                      stroke={isZero ? '#5b6678' : '#1f2632'}
                      strokeDasharray={isZero ? undefined : '3 3'}
                      strokeWidth={isZero ? 1.2 : 1}
                    />
                    <text
                      x={PAD.left - 8}
                      y={y + 3.5}
                      textAnchor="end"
                      className="fill-carbon-400 font-mono text-[10px]"
                    >
                      {tick > 0 ? `+${tick.toFixed(0)}s` : `${tick.toFixed(0)}s`}
                    </text>
                  </g>
                );
              })}

              {/* X axis labels */}
              {lapXTicks.map((lap) => {
                const x = xForLap(lap);
                return (
                  <text
                    key={lap}
                    x={x}
                    y={H - 10}
                    textAnchor="middle"
                    className="fill-carbon-400 font-mono text-[10px]"
                  >
                    L{lap}
                  </text>
                );
              })}

              {/* Pit stop vertical markers */}
              {simA.pitStops.map((p, i) => (
                <line
                  key={`pa-${i}`}
                  x1={xForLap(p.lap)}
                  x2={xForLap(p.lap)}
                  y1={PAD.top}
                  y2={PAD.top + PLOT_H}
                  stroke={STRATEGY_COLORS.A}
                  strokeOpacity={0.35}
                  strokeDasharray="2 3"
                />
              ))}
              {simB.pitStops.map((p, i) => (
                <line
                  key={`pb-${i}`}
                  x1={xForLap(p.lap)}
                  x2={xForLap(p.lap)}
                  y1={PAD.top}
                  y2={PAD.top + PLOT_H}
                  stroke={STRATEGY_COLORS.B}
                  strokeOpacity={0.35}
                  strokeDasharray="2 3"
                />
              ))}

              {/* Shaded areas */}
              <path d={gapAreaPath} fill={STRATEGY_COLORS.A} fillOpacity={0.16} clipPath="url(#gap-clip-pos)" />
              <path d={gapAreaPath} fill={STRATEGY_COLORS.B} fillOpacity={0.16} clipPath="url(#gap-clip-neg)" />

              {/* Gap line */}
              <path d={gapLinePath} fill="none" stroke="#dfe5ee" strokeWidth={2} strokeLinejoin="round" />

              {/* Hover crosshair */}
              {hoverLap !== null && (
                <g>
                  <line
                    x1={xForLap(hoverLap)}
                    x2={xForLap(hoverLap)}
                    y1={PAD.top}
                    y2={PAD.top + PLOT_H}
                    stroke="#dfe5ee"
                    strokeOpacity={0.45}
                    strokeWidth={1}
                  />
                  <circle
                    cx={xForLap(hoverLap)}
                    cy={yForGap(gaps[hoverLap - 1] ?? 0)}
                    r={4.5}
                    fill={activeGap >= 0 ? STRATEGY_COLORS.A : STRATEGY_COLORS.B}
                    stroke="#0a0d12"
                    strokeWidth={1.5}
                  />
                </g>
              )}
            </svg>
          </div>
        </div>

        {/* Lap-Time Evolution Chart */}
        <div className="panel overflow-hidden">
          <div className="panel-header">
            <h3 className="panel-title">Lap-Time Evolution</h3>
            <label className="flex cursor-pointer items-center gap-1.5 text-[11px] text-carbon-300">
              <input
                type="checkbox"
                checked={includePitSpikes}
                onChange={(e) => setIncludePitSpikes(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-carbon-600 bg-carbon-900 accent-apex"
              />
              Include pit-loss spikes
            </label>
          </div>
          <div className="p-2">
            <svg
              viewBox={`0 0 ${W} ${H}`}
              className="h-auto w-full select-none"
              role="img"
              aria-label="Lap-time evolution chart comparing Strategy A and Strategy B"
              onMouseMove={handleSvgMove}
              onMouseLeave={() => setHoverLap(null)}
            >
              {/* Y grid lines */}
              {niceTicks(lapBounds.min, lapBounds.max, 5).map((tick, i) => {
                const y = yForLap(tick);
                return (
                  <g key={i}>
                    <line
                      x1={PAD.left}
                      x2={PAD.left + PLOT_W}
                      y1={y}
                      y2={y}
                      stroke="#1f2632"
                      strokeDasharray="3 3"
                    />
                    <text
                      x={PAD.left - 8}
                      y={y + 3.5}
                      textAnchor="end"
                      className="fill-carbon-400 font-mono text-[10px]"
                    >
                      {formatLapTime(tick)}
                    </text>
                  </g>
                );
              })}

              {/* X axis labels */}
              {lapXTicks.map((lap) => (
                <text
                  key={lap}
                  x={xForLap(lap)}
                  y={H - 10}
                  textAnchor="middle"
                  className="fill-carbon-400 font-mono text-[10px]"
                >
                  L{lap}
                </text>
              ))}

              {/* Strategy lines */}
              <path
                d={pathLapA}
                fill="none"
                stroke={STRATEGY_COLORS.A}
                strokeWidth={2}
                strokeLinejoin="round"
              />
              <path
                d={pathLapB}
                fill="none"
                stroke={STRATEGY_COLORS.B}
                strokeWidth={2}
                strokeLinejoin="round"
              />

              {/* Pit-in markers on each line */}
              {simA.pitStops.map((p, i) => {
                const rec = simA.laps[p.lap - 1];
                if (!rec) return null;
                const y = yForLap(includePitSpikes ? rec.lapTime : rec.lapTime - rec.pitLoss);
                return (
                  <circle
                    key={`la-${i}`}
                    cx={xForLap(p.lap)}
                    cy={y}
                    r={3.5}
                    fill={COMPOUND_STYLE[p.toCompound].color}
                    stroke={STRATEGY_COLORS.A}
                    strokeWidth={1.5}
                  />
                );
              })}
              {simB.pitStops.map((p, i) => {
                const rec = simB.laps[p.lap - 1];
                if (!rec) return null;
                const y = yForLap(includePitSpikes ? rec.lapTime : rec.lapTime - rec.pitLoss);
                return (
                  <circle
                    key={`lb-${i}`}
                    cx={xForLap(p.lap)}
                    cy={y}
                    r={3.5}
                    fill={COMPOUND_STYLE[p.toCompound].color}
                    stroke={STRATEGY_COLORS.B}
                    strokeWidth={1.5}
                  />
                );
              })}

              {/* Hover crosshair */}
              {hoverLap !== null && recA && recB && (
                <g>
                  <line
                    x1={xForLap(hoverLap)}
                    x2={xForLap(hoverLap)}
                    y1={PAD.top}
                    y2={PAD.top + PLOT_H}
                    stroke="#dfe5ee"
                    strokeOpacity={0.45}
                    strokeWidth={1}
                  />
                  <circle
                    cx={xForLap(hoverLap)}
                    cy={yForLap(includePitSpikes ? recA.lapTime : recA.lapTime - recA.pitLoss)}
                    r={4}
                    fill={STRATEGY_COLORS.A}
                    stroke="#0a0d12"
                    strokeWidth={1.5}
                  />
                  <circle
                    cx={xForLap(hoverLap)}
                    cy={yForLap(includePitSpikes ? recB.lapTime : recB.lapTime - recB.pitLoss)}
                    r={4}
                    fill={STRATEGY_COLORS.B}
                    stroke="#0a0d12"
                    strokeWidth={1.5}
                  />
                </g>
              )}
            </svg>
          </div>
        </div>
      </div>
    </section>
  );
}

function TyreDegChart({ config }: { config: RaceConfig }) {
  const dryCompounds = CATEGORY_COMPOUNDS[config.category].filter(
    (c) => c === 'SOFT' || c === 'MEDIUM' || c === 'HARD',
  );
  const maxAge = Math.min(Math.max(30, config.laps), 60);
  const curves = dryCompounds.map((compound) => {
    const spec = getCompoundSpec(config.category, compound);
    const cliff = effectiveCliffAge(spec, 'dry', config.degMultiplier);
    const points = Array.from({ length: maxAge }, (_, i) => {
      const age = i + 1;
      const wear = i;
      return { age, delta: tyreLapDelta(spec, wear, age, 'dry', config.degMultiplier) };
    });
    return { compound, cliff, points };
  });

  const allY = curves.flatMap((c) => c.points.map((p) => p.delta));
  const minY = Math.min(...allY, -1);
  const maxY = Math.min(Math.max(...allY, 3), 10);

  const cw = 680;
  const ch = 200;
  const pad = { top: 16, right: 20, bottom: 28, left: 48 };
  const pw = cw - pad.left - pad.right;
  const ph = ch - pad.top - pad.bottom;

  const xOf = (age: number) => pad.left + ((age - 1) / Math.max(1, maxAge - 1)) * pw;
  const yOf = (val: number) =>
    pad.top + ((maxY - Math.min(maxY, Math.max(minY, val))) / Math.max(0.1, maxY - minY)) * ph;

  return (
    <div className="panel overflow-hidden">
      <div className="panel-header flex-wrap">
        <h3 className="panel-title">
          Dry Tyre Degradation Curves ({config.category} · Deg {config.degMultiplier.toFixed(2)}×)
        </h3>
        <div className="flex flex-wrap items-center gap-3 text-[11px]">
          {curves.map((c) => (
            <span key={c.compound} className="flex items-center gap-1.5 text-carbon-300">
              <CompoundBadge compound={c.compound} size="xs" />
              <span className="num">
                Cliff ~{Number.isFinite(c.cliff) ? `${Math.round(c.cliff)}L` : '∞'}
              </span>
            </span>
          ))}
        </div>
      </div>
      <div className="p-2">
        <svg viewBox={`0 0 ${cw} ${ch}`} className="h-auto w-full">
          {niceTicks(minY, maxY, 5).map((tick, i) => {
            const y = yOf(tick);
            return (
              <g key={i}>
                <line x1={pad.left} x2={pad.left + pw} y1={y} y2={y} stroke="#1f2632" strokeDasharray="3 3" />
                <text x={pad.left - 8} y={y + 3.5} textAnchor="end" className="fill-carbon-400 font-mono text-[10px]">
                  {tick >= 0 ? `+${tick.toFixed(1)}s` : `${tick.toFixed(1)}s`}
                </text>
              </g>
            );
          })}
          {[1, 10, 20, 30, 40, 50, 60]
            .filter((a) => a <= maxAge)
            .map((a) => (
              <text key={a} x={xOf(a)} y={ch - 8} textAnchor="middle" className="fill-carbon-400 font-mono text-[10px]">
                L{a}
              </text>
            ))}
          {curves.map((c) => {
            const d = c.points
              .map((p, i) => `${i === 0 ? 'M' : 'L'}${xOf(p.age).toFixed(2)},${yOf(p.delta).toFixed(2)}`)
              .join(' ');
            const color = COMPOUND_STYLE[c.compound].color;
            return (
              <g key={c.compound}>
                <path d={d} fill="none" stroke={color} strokeWidth={2.2} strokeLinejoin="round" />
                {Number.isFinite(c.cliff) && c.cliff <= maxAge && (
                  <line
                    x1={xOf(c.cliff)}
                    x2={xOf(c.cliff)}
                    y1={pad.top}
                    y2={pad.top + ph}
                    stroke={color}
                    strokeOpacity={0.35}
                    strokeDasharray="2 3"
                  />
                )}
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}
