import { useMemo, useState } from 'react';
import {
  DEFAULT_DURATION,
  analyzePitWindow,
  type NeutralizationType,
  type RaceConfig,
  type Strategy,
} from '../engine';
import { formatNumber, formatRaceTime } from '../lib/format';
import { STRATEGY_COLORS, type StrategySlot } from '../lib/theme';

interface SafetyCarPanelProps {
  config: RaceConfig;
  strategyA: Strategy;
  strategyB: Strategy;
}

const W = 560;
const H = 195;
const PAD = { top: 16, right: 14, bottom: 26, left: 42 };
const PW = W - PAD.left - PAD.right;
const PH = H - PAD.top - PAD.bottom;

export function SafetyCarPanel({ config, strategyA, strategyB }: SafetyCarPanelProps) {
  const [slot, setSlot] = useState<StrategySlot>('A');
  const [type, setType] = useState<NeutralizationType>('SC');
  const [duration, setDuration] = useState<number>(DEFAULT_DURATION.SC);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const strategy = slot === 'A' ? strategyA : strategyB;

  const points = useMemo(
    () =>
      analyzePitWindow(config, strategy, {
        type,
        duration,
        fromLap: 1,
        toLap: Math.max(1, config.laps - 1),
      }),
    [config, strategy, type, duration],
  );

  const maxGain = useMemo(() => {
    let m = 2;
    for (const p of points) m = Math.max(m, p.gain);
    return Math.ceil(m * 1.12);
  }, [points]);

  const boxWindows = useMemo(() => {
    const ranges: { from: number; to: number; peakGain: number; peakLap: number }[] = [];
    for (const p of points) {
      if (p.action !== 'BOX') continue;
      const last = ranges[ranges.length - 1];
      if (last && p.lap === last.to + 1) {
        last.to = p.lap;
        if (p.gain > last.peakGain) {
          last.peakGain = p.gain;
          last.peakLap = p.lap;
        }
      } else {
        ranges.push({ from: p.lap, to: p.lap, peakGain: p.gain, peakLap: p.lap });
      }
    }
    return ranges;
  }, [points]);

  const bestPoint = useMemo(() => {
    let best = points[0] ?? null;
    for (const p of points) if (!best || p.gain > best.gain) best = p;
    return best;
  }, [points]);

  const activePoint = hoverIdx !== null ? points[hoverIdx] : bestPoint;
  const barW = points.length > 0 ? Math.max(2, PW / points.length - 1) : 6;

  return (
    <div className="panel flex flex-col overflow-hidden">
      <div className="panel-header flex-wrap">
        <div className="flex items-center gap-2">
          <h3 className="panel-title">Safety Car / VSC Pit-Window Analyzer</h3>
        </div>
        <div className="flex items-center gap-1.5">
          <div className="inline-flex rounded-md border border-carbon-700 bg-carbon-900 p-0.5 text-[11px]">
            {(['A', 'B'] as const).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setSlot(s)}
                className={`rounded px-2 py-0.5 font-semibold transition ${
                  slot === s ? 'bg-carbon-700 text-white' : 'text-carbon-400 hover:text-carbon-200'
                }`}
              >
                Strat {s}
              </button>
            ))}
          </div>
          <div className="inline-flex rounded-md border border-carbon-700 bg-carbon-900 p-0.5 text-[11px]">
            {(['SC', 'VSC'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => {
                  setType(t);
                  setDuration(DEFAULT_DURATION[t]);
                }}
                className={`rounded px-2 py-0.5 font-semibold transition ${
                  type === t
                    ? t === 'SC'
                      ? 'bg-amber-500/25 text-amber-200'
                      : 'bg-sky-500/25 text-sky-200'
                    : 'text-carbon-400 hover:text-carbon-200'
                }`}
              >
                {t}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="space-y-3 p-4">
        {/* Controls & Window summary */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2">
            <label className="label" htmlFor="sc-dur">Duration</label>
            <input
              id="sc-dur"
              type="number"
              min={1}
              max={10}
              value={duration}
              onChange={(e) => setDuration(Math.max(1, Math.min(10, Math.round(Number(e.target.value) || 1))))}
              className="input num !w-14 !py-0.5 text-center text-xs"
            />
            <span className="text-carbon-400">laps</span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="label">Box Windows:</span>
            {boxWindows.length === 0 ? (
              <span className="text-carbon-400">Stay out on all laps</span>
            ) : (
              boxWindows.map((w, i) => (
                <span
                  key={i}
                  className="chip border-emerald-500/40 bg-emerald-500/15 text-emerald-200"
                >
                  L{w.from === w.to ? w.from : `${w.from}–${w.to}`} (+{formatNumber(w.peakGain, 1)}s)
                </span>
              ))
            )}
          </div>
        </div>

        {/* SVG Bar Chart */}
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="h-auto w-full select-none"
          role="img"
          aria-label="Time gained by boxing under Safety Car or VSC by lap"
          onMouseLeave={() => setHoverIdx(null)}
        >
          {[0, 0.25, 0.5, 0.75, 1].map((f, i) => {
            const val = maxGain * (1 - f);
            const y = PAD.top + f * PH;
            return (
              <g key={i}>
                <line x1={PAD.left} x2={PAD.left + PW} y1={y} y2={y} stroke="#1f2632" strokeDasharray="3 3" />
                <text x={PAD.left - 6} y={y + 3.5} textAnchor="end" className="fill-carbon-400 font-mono text-[10px]">
                  +{val.toFixed(0)}s
                </text>
              </g>
            );
          })}

          {points.map((p, idx) => {
            const x = PAD.left + (idx / Math.max(1, points.length)) * PW;
            const h = (p.gain / maxGain) * PH;
            const y = PAD.top + PH - h;
            const isHover = hoverIdx === idx;
            const fill =
              p.action === 'BOX'
                ? type === 'SC'
                  ? '#f59e0b'
                  : STRATEGY_COLORS[slot]
                : '#3a4557';
            return (
              <g key={p.lap} onMouseEnter={() => setHoverIdx(idx)} className="cursor-pointer">
                <rect x={x} y={PAD.top} width={PW / Math.max(1, points.length)} height={PH} fill="transparent" />
                <rect
                  x={x + 0.5}
                  y={y}
                  width={barW}
                  height={Math.max(1, h)}
                  rx={1.5}
                  fill={fill}
                  fillOpacity={isHover ? 1 : p.action === 'BOX' ? 0.85 : 0.45}
                />
              </g>
            );
          })}

          {/* X-axis tick labels */}
          {points
            .filter((_, i) => i === 0 || i === points.length - 1 || (i + 1) % Math.max(5, Math.round(points.length / 6)) === 0)
            .map((p) => {
              const idx = p.lap - points[0].lap;
              const x = PAD.left + ((idx + 0.5) / Math.max(1, points.length)) * PW;
              return (
                <text key={p.lap} x={x} y={H - 7} textAnchor="middle" className="fill-carbon-400 font-mono text-[10px]">
                  L{p.lap}
                </text>
              );
            })}
        </svg>

        {/* Active lap readout */}
        {activePoint && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-carbon-700/80 bg-carbon-900/70 px-3 py-2 text-xs">
            <div className="flex items-center gap-2">
              <span className="num font-bold text-carbon-100">
                {type} on Lap {activePoint.lap}
              </span>
              <span
                className={`chip ${
                  activePoint.action === 'BOX'
                    ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200'
                    : 'border-carbon-600 bg-carbon-800 text-carbon-300'
                }`}
              >
                {activePoint.action === 'BOX' ? 'BOX NOW' : 'STAY OUT'}
              </span>
            </div>
            <div className="num flex flex-wrap items-center gap-3 text-[11px] text-carbon-300">
              <span>Stay out: {formatRaceTime(activePoint.stayOutTime)}</span>
              <span>React: {formatRaceTime(activePoint.boxTime)}</span>
              <span className="font-bold text-emerald-300">
                Gain: +{formatNumber(activePoint.gain, 2)}s
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
