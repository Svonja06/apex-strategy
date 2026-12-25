import { useMemo, useState } from 'react';
import { calculateUndercut, type RaceConfig, type Strategy } from '../engine';
import { formatDelta, formatNumber } from '../lib/format';
import { STRATEGY_COLORS } from '../lib/theme';

interface UndercutPanelProps {
  config: RaceConfig;
  strategyA: Strategy;
  strategyB: Strategy;
}

export function UndercutPanel({ config, strategyA, strategyB }: UndercutPanelProps) {
  const maxStops = Math.min(strategyA.stops.length, strategyB.stops.length);
  const [stopIndex, setStopIndex] = useState(0);
  const [currentGap, setCurrentGap] = useState(1.2);
  const [rivalDegMultiplier, setRivalDegMultiplier] = useState(1.0);
  const [rivalOutLapDelta, setRivalOutLapDelta] = useState(0.0);

  const safeStopIndex = maxStops > 0 ? Math.min(stopIndex, maxStops - 1) : 0;

  const result = useMemo(
    () =>
      calculateUndercut(config, strategyA, strategyB, {
        stopIndex: safeStopIndex,
        currentGap,
        rivalDegMultiplier,
        rivalOutLapDelta,
        maxOffset: 3,
      }),
    [config, strategyA, strategyB, safeStopIndex, currentGap, rivalDegMultiplier, rivalOutLapDelta],
  );

  const maxAbsDelta = useMemo(() => {
    let m = 0.25;
    for (const o of result.options) m = Math.max(m, Math.abs(o.gapDelta));
    return m;
  }, [result.options]);

  const badgeTone =
    result.recommendation === 'UNDERCUT'
      ? 'border-cyan-400/50 bg-cyan-500/15 text-cyan-200'
      : result.recommendation === 'OVERCUT'
        ? 'border-amber-400/50 bg-amber-500/15 text-amber-200'
        : result.recommendation === 'MIRROR'
          ? 'border-carbon-500 bg-carbon-750 text-carbon-200'
          : 'border-carbon-700 bg-carbon-900 text-carbon-400';

  return (
    <div className="panel flex flex-col overflow-hidden">
      <div className="panel-header flex-wrap">
        <div className="flex items-center gap-2">
          <h3 className="panel-title">Undercut / Overcut Window</h3>
          <span className={`chip ${badgeTone}`}>{result.recommendation}</span>
        </div>
        <span className="text-[11px] text-carbon-400">
          Strategy A vs Rival B (Stop {safeStopIndex + 1})
        </span>
      </div>

      <div className="space-y-3 p-4">
        {/* Controls */}
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <div>
            <label className="label block mb-1" htmlFor="uc-stop">Contested Stop</label>
            <select
              id="uc-stop"
              className="input text-xs"
              value={safeStopIndex}
              disabled={maxStops <= 1}
              onChange={(e) => setStopIndex(Number(e.target.value))}
            >
              {Array.from({ length: Math.max(1, maxStops) }, (_, i) => (
                <option key={i} value={i}>
                  Stop #{i + 1} (Rival L{strategyB.stops[i]?.lap ?? '—'})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label block mb-1" htmlFor="uc-gap">Gap Behind (s)</label>
            <input
              id="uc-gap"
              type="number"
              min={0}
              max={15}
              step={0.1}
              value={currentGap}
              onChange={(e) => setCurrentGap(Math.max(0, Number(e.target.value) || 0))}
              className="input num text-xs"
            />
          </div>
          <div>
            <label className="label block mb-1" htmlFor="uc-rdeg">Rival Deg ×</label>
            <input
              id="uc-rdeg"
              type="number"
              min={0.5}
              max={2}
              step={0.05}
              value={rivalDegMultiplier}
              onChange={(e) => setRivalDegMultiplier(Math.max(0.5, Number(e.target.value) || 1))}
              className="input num text-xs"
            />
          </div>
          <div>
            <label className="label block mb-1" htmlFor="uc-outlap">Rival Out-Lap +s</label>
            <input
              id="uc-outlap"
              type="number"
              min={-2}
              max={5}
              step={0.1}
              value={rivalOutLapDelta}
              onChange={(e) => setRivalOutLapDelta(Number(e.target.value) || 0)}
              className="input num text-xs"
            />
          </div>
        </div>

        {/* Summary banner */}
        <div className="rounded-lg border border-carbon-700/80 bg-carbon-900/70 px-3 py-2 text-xs text-carbon-200">
          {result.summary}
        </div>

        {/* Best undercut vs overcut KPIs */}
        {result.options.length > 0 && (
          <>
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-lg border border-carbon-700/70 bg-carbon-900/50 px-2 py-1.5">
                <div className="label">Best Undercut</div>
                <div
                  className="num mt-0.5 text-sm font-bold"
                  style={{ color: (result.undercutGain ?? 0) > 0 ? STRATEGY_COLORS.A : '#8792a5' }}
                >
                  {result.undercutGain !== null ? formatDelta(result.undercutGain, 2) : '--'}
                </div>
              </div>
              <div className="rounded-lg border border-carbon-700/70 bg-carbon-900/50 px-2 py-1.5">
                <div className="label">Rival Pit Lap</div>
                <div className="num mt-0.5 text-sm font-bold text-carbon-100">L{result.rivalPitLap}</div>
              </div>
              <div className="rounded-lg border border-carbon-700/70 bg-carbon-900/50 px-2 py-1.5">
                <div className="label">Best Overcut</div>
                <div
                  className="num mt-0.5 text-sm font-bold"
                  style={{ color: (result.overcutGain ?? 0) > 0 ? '#f6c915' : '#8792a5' }}
                >
                  {result.overcutGain !== null ? formatDelta(result.overcutGain, 2) : '--'}
                </div>
              </div>
            </div>

            {/* Offset diverging bars */}
            <div className="space-y-1.5">
              {result.options.map((opt) => {
                const isBest = result.best?.offset === opt.offset;
                const pct = Math.min(100, (Math.abs(opt.gapDelta) / maxAbsDelta) * 100);
                const positive = opt.gapDelta >= 0;
                const tag =
                  opt.offset < 0
                    ? `${opt.offset}L (Under)`
                    : opt.offset > 0
                      ? `+${opt.offset}L (Over)`
                      : '0L (Mirror)';
                return (
                  <div
                    key={opt.offset}
                    className={`grid grid-cols-[96px_42px_1fr_64px_62px] items-center gap-2 rounded-md px-2 py-1 text-[11px] ${
                      isBest ? 'bg-carbon-750/90 ring-1 ring-stratA/40' : 'bg-carbon-900/40'
                    }`}
                  >
                    <span className={`font-medium ${isBest ? 'text-white' : 'text-carbon-300'}`}>
                      {tag}
                    </span>
                    <span className="num text-carbon-400">L{opt.pitLap}</span>
                    <div className="relative flex h-3.5 items-center">
                      <div className="absolute left-1/2 top-0 bottom-0 w-px bg-carbon-600" />
                      <div className="flex w-1/2 justify-end pr-0.5">
                        {!positive && (
                          <div
                            className="h-2.5 rounded-l bg-red-500/70"
                            style={{ width: `${pct}%` }}
                          />
                        )}
                      </div>
                      <div className="flex w-1/2 justify-start pl-0.5">
                        {positive && opt.gapDelta > 0.001 && (
                          <div
                            className="h-2.5 rounded-r"
                            style={{
                              width: `${pct}%`,
                              backgroundColor: opt.offset < 0 ? STRATEGY_COLORS.A : '#f6c915',
                            }}
                          />
                        )}
                      </div>
                    </div>
                    <span
                      className={`num text-right font-semibold ${
                        opt.gapDelta > 0.05
                          ? 'text-emerald-300'
                          : opt.gapDelta < -0.05
                            ? 'text-red-300'
                            : 'text-carbon-300'
                      }`}
                    >
                      {formatDelta(opt.gapDelta, 2)}
                    </span>
                    <span
                      className={`num text-right text-[10px] ${
                        opt.gainsPosition ? 'font-bold text-emerald-300' : 'text-carbon-400'
                      }`}
                    >
                      {opt.gainsPosition
                        ? `PASS (${formatNumber(Math.abs(opt.finalGap), 2)}s)`
                        : `${opt.finalGap >= 0 ? '+' : '−'}${formatNumber(Math.abs(opt.finalGap), 2)}s`}
                    </span>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
