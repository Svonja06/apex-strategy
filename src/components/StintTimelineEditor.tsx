import { useRef, useState } from 'react';
import {
  CATEGORY_COMPOUNDS,
  conditionAtLap,
  type Compound,
  type RaceConfig,
  type SimulationResult,
  type Strategy,
  type ValidationResult,
} from '../engine';
import { formatLapTime, formatRaceTime } from '../lib/format';
import { COMPOUND_STYLE, STRATEGY_COLORS, type StrategySlot } from '../lib/theme';
import { CompoundBadge, CompoundSelector } from './CompoundBadge';

interface StintTimelineEditorProps {
  slot: StrategySlot;
  config: RaceConfig;
  strategy: Strategy;
  simulation: SimulationResult;
  validation: ValidationResult;
  onChange: (next: Strategy) => void;
  onOptimize: () => void;
  onCloneToOther: () => void;
  onExportJson: () => void;
}

function pickNextCompound(config: RaceConfig, current: Compound): Compound {
  const allowed = CATEGORY_COMPOUNDS[config.category];
  if (current === 'SOFT' && allowed.includes('MEDIUM')) return 'MEDIUM';
  if (current === 'MEDIUM' && allowed.includes('HARD')) return 'HARD';
  if (current === 'HARD' && allowed.includes('MEDIUM')) return 'MEDIUM';
  if (current === 'INTERMEDIATE' || current === 'WET') return 'MEDIUM';
  return allowed.find((c) => c !== current) ?? current;
}

export function StintTimelineEditor({
  slot,
  config,
  strategy,
  simulation,
  validation,
  onChange,
  onOptimize,
  onCloneToOther,
  onExportJson,
}: StintTimelineEditorProps) {
  const accent = STRATEGY_COLORS[slot];
  const barRef = useRef<HTMLDivElement | null>(null);
  const [draggingIdx, setDraggingIdx] = useState<number | null>(null);

  const stops = strategy.stops;
  const totalLaps = Math.max(2, config.laps);

  // Build stints directly from strategy stops for responsive editing even if temporarily invalid
  const stintSegments: {
    index: number;
    compound: Compound;
    startLap: number;
    endLap: number;
    laps: number;
  }[] = [];
  let prevLap = 0;
  stops.forEach((stop, i) => {
    const end = Math.max(prevLap + 1, Math.min(totalLaps - 1, stop.lap));
    stintSegments.push({
      index: i,
      compound: i === 0 ? strategy.startCompound : stops[i - 1].compound,
      startLap: prevLap + 1,
      endLap: end,
      laps: Math.max(1, end - prevLap),
    });
    prevLap = end;
  });
  stintSegments.push({
    index: stops.length,
    compound: stops.length === 0 ? strategy.startCompound : stops[stops.length - 1].compound,
    startLap: prevLap + 1,
    endLap: totalLaps,
    laps: Math.max(1, totalLaps - prevLap),
  });

  const updateStopLap = (idx: number, rawLap: number) => {
    const minLap = idx > 0 ? stops[idx - 1].lap + 1 : 1;
    const maxLap = idx < stops.length - 1 ? stops[idx + 1].lap - 1 : totalLaps - 1;
    if (minLap > maxLap) return;
    const lap = Math.max(minLap, Math.min(maxLap, Math.round(rawLap)));
    if (lap === stops[idx].lap) return;
    onChange({
      ...strategy,
      stops: stops.map((s, i) => (i === idx ? { ...s, lap } : s)),
    });
  };

  const updateStopCompound = (idx: number, compound: Compound) => {
    onChange({
      ...strategy,
      stops: stops.map((s, i) => (i === idx ? { ...s, compound } : s)),
    });
  };

  const removeStop = (idx: number) => {
    onChange({
      ...strategy,
      stops: stops.filter((_, i) => i !== idx),
    });
  };

  const addStop = () => {
    // Split the longest stint in half
    let longestIdx = 0;
    let longestLen = -1;
    stintSegments.forEach((seg, i) => {
      if (seg.laps > longestLen) {
        longestLen = seg.laps;
        longestIdx = i;
      }
    });
    const seg = stintSegments[longestIdx];
    const newLap = Math.max(seg.startLap, Math.min(totalLaps - 1, Math.floor((seg.startLap + seg.endLap) / 2)));
    if (stops.some((s) => s.lap === newLap)) return;
    const compound = pickNextCompound(config, seg.compound);
    const nextStops = [...stops, { lap: newLap, compound }].sort((a, b) => a.lap - b.lap);
    onChange({ ...strategy, stops: nextStops });
  };

  const handlePointerMove = (idx: number, clientX: number) => {
    const el = barRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0) return;
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const targetLap = Math.round(ratio * totalLaps);
    updateStopLap(idx, targetLap);
  };

  const avgLap =
    simulation.laps.length > 0
      ? simulation.laps.reduce((acc, l) => acc + (l.lapTime - l.pitLoss), 0) / simulation.laps.length
      : 0;

  const rule = validation.twoCompoundRule;
  const hasWeatherPhases = config.baseCondition !== 'dry' || config.conditions.length > 0;

  return (
    <div className="panel flex flex-col overflow-hidden">
      {/* Header */}
      <div className="panel-header flex-wrap" style={{ borderTop: `2px solid ${accent}` }}>
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <span
            className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded font-mono text-xs font-bold text-carbon-950"
            style={{ backgroundColor: accent }}
          >
            {slot}
          </span>
          <input
            type="text"
            value={strategy.name}
            onChange={(e) => onChange({ ...strategy, name: e.target.value })}
            aria-label={`Strategy ${slot} name`}
            className="min-w-0 flex-1 truncate rounded border border-transparent bg-transparent px-1.5 py-0.5 text-sm font-semibold text-carbon-100 hover:border-carbon-700 focus:border-carbon-500 focus:bg-carbon-900 focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            className="btn !px-2 !py-1 text-[11px]"
            onClick={onOptimize}
            title="Find the fastest deterministic legal strategy for this circuit"
          >
            Auto-Optimize
          </button>
          <button
            type="button"
            className="btn !px-2 !py-1 text-[11px]"
            onClick={onCloneToOther}
            title={`Copy Strategy ${slot} to Strategy ${slot === 'A' ? 'B' : 'A'}`}
          >
            Copy → {slot === 'A' ? 'B' : 'A'}
          </button>
          <button
            type="button"
            className="btn !px-2 !py-1 text-[11px]"
            onClick={onExportJson}
            title={`Export Strategy ${slot} as JSON`}
          >
            JSON
          </button>
        </div>
      </div>

      {/* Summary KPIs + Two-Compound Rule Indicator */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-carbon-700/60 bg-carbon-900/50 px-4 py-2">
        <div className="flex flex-wrap items-baseline gap-4">
          <div>
            <span className="label block">Total Race Time</span>
            <span className="num text-base font-bold text-carbon-100">
              {formatRaceTime(simulation.totalTime)}
            </span>
          </div>
          <div>
            <span className="label block">Avg Pace</span>
            <span className="num text-xs font-medium text-carbon-200">{formatLapTime(avgLap)}</span>
          </div>
          <div>
            <span className="label block">Stops</span>
            <span className="num text-xs font-medium text-carbon-200">{stops.length}</span>
          </div>
        </div>

        {/* F1 Two-Compound Rule Indicator */}
        {config.category === 'F1' ? (
          rule.applies ? (
            <span
              className={`chip ${
                rule.satisfied
                  ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                  : 'border-red-500/50 bg-red-500/15 text-red-300'
              }`}
              title="F1 dry-race rule requires at least two different slick compounds"
            >
              <span>{rule.satisfied ? '✓' : '✕'}</span>
              <span>
                2-Compound Rule:{' '}
                {rule.satisfied
                  ? rule.dryCompoundsUsed.map((c) => COMPOUND_STYLE[c].short).join('/')
                  : 'Violation'}
              </span>
            </span>
          ) : (
            <span className="chip border-carbon-600 bg-carbon-800 text-carbon-300">
              Wet/Mixed · 2-Comp Exempt
            </span>
          )
        ) : (
          <span className="chip border-amber-500/30 bg-amber-500/10 text-amber-300">
            GT3 · Min {config.minPitStops} stop{config.minPitStops === 1 ? '' : 's'}
          </span>
        )}
      </div>

      {/* Interactive Stint Timeline Bar */}
      <div className="px-4 pt-3 pb-2">
        <div className="mb-1 flex items-center justify-between text-[10px] text-carbon-400">
          <span className="uppercase tracking-wider">Interactive Stint Timeline (drag pit handles)</span>
          <span className="num">L1 — L{totalLaps}</span>
        </div>

        {/* Optional weather strip */}
        {hasWeatherPhases && (
          <div className="mb-1 flex h-1.5 w-full overflow-hidden rounded-full bg-carbon-800" title="Track conditions by lap">
            {Array.from({ length: totalLaps }, (_, i) => {
              const cond = conditionAtLap(config, i + 1);
              const color =
                cond === 'wet' ? '#2f7fe6' : cond === 'damp' ? '#2fbf5b' : 'rgba(255,255,255,0.08)';
              return <div key={i} className="flex-1" style={{ backgroundColor: color }} />;
            })}
          </div>
        )}

        <div
          ref={barRef}
          className="relative flex h-10 w-full select-none items-stretch rounded-lg border border-carbon-700 bg-carbon-950 p-0.5"
        >
          {stintSegments.map((seg, i) => {
            const style = COMPOUND_STYLE[seg.compound];
            const widthPct = (seg.laps / totalLaps) * 100;
            return (
              <div
                key={i}
                className="relative flex items-center justify-center overflow-hidden first:rounded-l-md last:rounded-r-md transition-[width] duration-75"
                style={{
                  width: `${widthPct}%`,
                  backgroundColor: `${style.color}26`,
                  borderBottom: `3px solid ${style.color}`,
                }}
                title={`Stint ${i + 1}: ${style.label} (Laps ${seg.startLap}–${seg.endLap}, ${seg.laps} laps)`}
              >
                <div className="flex items-center gap-1 px-1 text-[11px] font-semibold">
                  <span className="font-mono font-bold" style={{ color: style.color }}>
                    {style.short}
                  </span>
                  {widthPct > 11 && (
                    <span className="num text-[10px] text-carbon-200">{seg.laps}L</span>
                  )}
                </div>
              </div>
            );
          })}

          {/* Draggable pit stop handles */}
          {stops.map((stop, idx) => {
            const pct = (stop.lap / totalLaps) * 100;
            const active = draggingIdx === idx;
            return (
              <button
                key={idx}
                type="button"
                aria-label={`Pit stop ${idx + 1} on lap ${stop.lap}. Drag or use arrow keys to move.`}
                style={{ left: `${pct}%` }}
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture(e.pointerId);
                  setDraggingIdx(idx);
                  handlePointerMove(idx, e.clientX);
                }}
                onPointerMove={(e) => {
                  if (draggingIdx === idx) handlePointerMove(idx, e.clientX);
                }}
                onPointerUp={(e) => {
                  if (draggingIdx === idx) {
                    e.currentTarget.releasePointerCapture(e.pointerId);
                    setDraggingIdx(null);
                  }
                }}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowLeft') {
                    e.preventDefault();
                    updateStopLap(idx, stop.lap - 1);
                  } else if (e.key === 'ArrowRight') {
                    e.preventDefault();
                    updateStopLap(idx, stop.lap + 1);
                  }
                }}
                className={`group absolute top-0 bottom-0 z-10 flex -translate-x-1/2 cursor-ew-resize items-center justify-center px-1.5 focus:outline-none ${
                  active ? 'scale-105' : ''
                }`}
              >
                <span
                  className={`flex h-full w-1 rounded-full transition ${
                    active ? 'bg-white shadow-[0_0_8px_#fff]' : 'bg-carbon-200/90 group-hover:bg-white'
                  }`}
                />
                <span className="num pointer-events-none absolute -top-2.5 rounded bg-carbon-900 px-1 py-px text-[9px] font-bold text-carbon-100 ring-1 ring-carbon-600">
                  L{stop.lap}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Stint & Pit Stop Controls */}
      <div className="flex-1 space-y-2 px-4 py-2">
        {/* Starting compound */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-carbon-700/70 bg-carbon-900/60 px-3 py-2">
          <div className="flex items-center gap-2">
            <CompoundBadge compound={strategy.startCompound} size="sm" />
            <div>
              <div className="text-xs font-semibold text-carbon-100">Start · Stint 1</div>
              <div className="num text-[10px] text-carbon-400">
                Laps 1–{stintSegments[0].endLap} ({stintSegments[0].laps} laps)
              </div>
            </div>
          </div>
          <CompoundSelector
            category={config.category}
            value={strategy.startCompound}
            onChange={(compound) => onChange({ ...strategy, startCompound: compound })}
            ariaLabel={`Strategy ${slot} starting compound`}
          />
        </div>

        {/* Pit stops */}
        {stops.map((stop, idx) => {
          const minLap = idx > 0 ? stops[idx - 1].lap + 1 : 1;
          const maxLap = idx < stops.length - 1 ? stops[idx + 1].lap - 1 : totalLaps - 1;
          const nextSeg = stintSegments[idx + 1];
          const pitEvent = simulation.pitStops[idx];
          return (
            <div
              key={idx}
              className="rounded-lg border border-carbon-700/70 bg-carbon-900/60 px-3 py-2"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <CompoundBadge compound={stop.compound} size="sm" />
                  <div>
                    <div className="text-xs font-semibold text-carbon-100">
                      Pit {idx + 1} → Stint {idx + 2}
                    </div>
                    <div className="num text-[10px] text-carbon-400">
                      Laps {nextSeg.startLap}–{nextSeg.endLap} ({nextSeg.laps}L)
                      {pitEvent ? ` · Loss ${pitEvent.totalLoss.toFixed(1)}s` : ''}
                      {pitEvent && pitEvent.fuelAddedKg > 0
                        ? ` · +${pitEvent.fuelAddedKg.toFixed(0)}kg`
                        : ''}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <CompoundSelector
                    category={config.category}
                    value={stop.compound}
                    onChange={(compound) => updateStopCompound(idx, compound)}
                    ariaLabel={`Strategy ${slot} stop ${idx + 1} compound`}
                  />
                  <button
                    type="button"
                    onClick={() => removeStop(idx)}
                    title="Remove pit stop"
                    className="rounded p-1 text-carbon-400 transition hover:bg-red-500/15 hover:text-red-300"
                    aria-label={`Remove pit stop ${idx + 1}`}
                  >
                    <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8">
                      <path strokeLinecap="round" d="M6 6l8 8M14 6l-8 8" />
                    </svg>
                  </button>
                </div>
              </div>

              <div className="mt-2 flex items-center gap-2.5">
                <span className="label shrink-0">Pit Lap</span>
                <input
                  type="range"
                  min={minLap}
                  max={Math.max(minLap, maxLap)}
                  value={stop.lap}
                  onChange={(e) => updateStopLap(idx, Number(e.target.value))}
                  className="slider flex-1"
                  aria-label={`Strategy ${slot} stop ${idx + 1} lap slider`}
                />
                <input
                  type="number"
                  min={minLap}
                  max={Math.max(minLap, maxLap)}
                  value={stop.lap}
                  onChange={(e) => updateStopLap(idx, Number(e.target.value))}
                  className="input num !w-16 !py-0.5 text-center text-xs"
                  aria-label={`Strategy ${slot} stop ${idx + 1} lap`}
                />
              </div>
            </div>
          );
        })}

        <button
          type="button"
          onClick={addStop}
          disabled={stops.length >= Math.min(8, totalLaps - 2)}
          className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-carbon-600 py-1.5 text-xs font-medium text-carbon-300 transition hover:border-carbon-400 hover:bg-carbon-800/50 hover:text-carbon-100 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <span>+ Add Pit Stop</span>
        </button>
      </div>

      {/* Validation feedback */}
      {(validation.errors.length > 0 || validation.warnings.length > 0) && (
        <div className="space-y-1 border-t border-carbon-700/70 bg-carbon-950/60 px-4 py-2 text-[11px]">
          {validation.errors.map((err, i) => (
            <div key={`err-${i}`} className="flex items-start gap-1.5 text-red-300">
              <span className="font-bold">✕</span>
              <span>{err.message}</span>
            </div>
          ))}
          {validation.warnings.map((warn, i) => (
            <div key={`warn-${i}`} className="flex items-start gap-1.5 text-amber-300">
              <span className="font-bold">!</span>
              <span>{warn.message}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
