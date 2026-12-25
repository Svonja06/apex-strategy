import { useState } from 'react';
import type { SimulationResult } from '../engine';
import { formatDelta, formatLapTime, formatNumber, formatRaceTime } from '../lib/format';
import { STRATEGY_COLORS } from '../lib/theme';
import { CompoundBadge } from './CompoundBadge';

interface LapTelemetryTableProps {
  simA: SimulationResult;
  simB: SimulationResult;
  onExportCsv: () => void;
}

type TableView = 'diff' | 'A' | 'B';

export function LapTelemetryTable({ simA, simB, onExportCsv }: LapTelemetryTableProps) {
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<TableView>('diff');

  const singleSim = view === 'A' ? simA : simB;
  const totalLaps = Math.min(simA.laps.length, simB.laps.length);

  return (
    <section className="panel overflow-hidden">
      <div className="panel-header flex-wrap">
        <div className="flex items-center gap-2">
          <h3 className="panel-title">Lap-by-Lap Telemetry Log</h3>
          <span className="num text-[11px] text-carbon-400">({totalLaps} laps)</span>
        </div>
        <div className="flex items-center gap-2">
          {open && (
            <div className="inline-flex rounded-md border border-carbon-700 bg-carbon-900 p-0.5 text-[11px]">
              {(
                [
                  ['diff', 'A vs B'],
                  ['A', 'Strategy A'],
                  ['B', 'Strategy B'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setView(id)}
                  className={`rounded px-2 py-0.5 font-medium transition ${
                    view === id ? 'bg-carbon-700 text-white' : 'text-carbon-400 hover:text-carbon-200'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          )}
          <button type="button" className="btn" onClick={onExportCsv}>
            Download CSV
          </button>
          <button
            type="button"
            className="btn"
            onClick={() => setOpen((v) => !v)}
            aria-expanded={open}
          >
            {open ? 'Hide Table' : 'Inspect Laps'}
          </button>
        </div>
      </div>

      {open && (
        <div className="max-h-[380px] overflow-auto">
          {view === 'diff' ? (
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 z-10 bg-carbon-900 text-[10px] uppercase tracking-wider text-carbon-400">
                <tr className="border-b border-carbon-700">
                  <th className="px-3 py-2">Lap</th>
                  <th className="px-2 py-2" style={{ color: STRATEGY_COLORS.A }}>A Tyre</th>
                  <th className="px-2 py-2 text-right" style={{ color: STRATEGY_COLORS.A }}>A Lap</th>
                  <th className="px-2 py-2 text-right" style={{ color: STRATEGY_COLORS.A }}>A Fuel</th>
                  <th className="px-2 py-2" style={{ color: STRATEGY_COLORS.B }}>B Tyre</th>
                  <th className="px-2 py-2 text-right" style={{ color: STRATEGY_COLORS.B }}>B Lap</th>
                  <th className="px-2 py-2 text-right" style={{ color: STRATEGY_COLORS.B }}>B Fuel</th>
                  <th className="px-3 py-2 text-right">Gap (B − A)</th>
                </tr>
              </thead>
              <tbody className="num divide-y divide-carbon-800/70">
                {simA.laps.slice(0, totalLaps).map((la, i) => {
                  const lb = simB.laps[i];
                  const gap = lb.cumulativeTime - la.cumulativeTime;
                  return (
                    <tr
                      key={la.lap}
                      className={la.pitStop || lb.pitStop ? 'bg-carbon-800/50' : 'hover:bg-carbon-900/50'}
                    >
                      <td className="px-3 py-1.5 font-semibold text-carbon-300">L{la.lap}</td>
                      <td className="px-2 py-1.5">
                        <div className="flex items-center gap-1.5">
                          <CompoundBadge compound={la.compound} size="xs" />
                          <span className="text-carbon-400">{la.tyreAge}L</span>
                          {la.pitStop && (
                            <span className="rounded bg-stratA/20 px-1 text-[9px] font-bold text-stratA">
                              PIT
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-2 py-1.5 text-right text-carbon-100">{formatLapTime(la.lapTime)}</td>
                      <td className="px-2 py-1.5 text-right text-carbon-400">{formatNumber(la.fuelKg, 1)}</td>
                      <td className="px-2 py-1.5">
                        <div className="flex items-center gap-1.5">
                          <CompoundBadge compound={lb.compound} size="xs" />
                          <span className="text-carbon-400">{lb.tyreAge}L</span>
                          {lb.pitStop && (
                            <span className="rounded bg-stratB/20 px-1 text-[9px] font-bold text-stratB">
                              PIT
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-2 py-1.5 text-right text-carbon-100">{formatLapTime(lb.lapTime)}</td>
                      <td className="px-2 py-1.5 text-right text-carbon-400">{formatNumber(lb.fuelKg, 1)}</td>
                      <td
                        className="px-3 py-1.5 text-right font-semibold"
                        style={{ color: gap >= 0 ? STRATEGY_COLORS.A : STRATEGY_COLORS.B }}
                      >
                        {formatDelta(gap, 2)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          ) : (
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 z-10 bg-carbon-900 text-[10px] uppercase tracking-wider text-carbon-400">
                <tr className="border-b border-carbon-700">
                  <th className="px-3 py-2">Lap</th>
                  <th className="px-2 py-2">Stint</th>
                  <th className="px-2 py-2">Compound</th>
                  <th className="px-2 py-2 text-right">Age</th>
                  <th className="px-2 py-2 text-right">Lap Time</th>
                  <th className="px-2 py-2 text-right">Tyre Δ</th>
                  <th className="px-2 py-2 text-right">Fuel Δ</th>
                  <th className="px-2 py-2 text-right">Fuel (kg)</th>
                  <th className="px-2 py-2 text-right">Pit Loss</th>
                  <th className="px-3 py-2 text-right">Cumulative</th>
                </tr>
              </thead>
              <tbody className="num divide-y divide-carbon-800/70">
                {singleSim.laps.map((l) => (
                  <tr key={l.lap} className={l.pitStop ? 'bg-carbon-800/60' : 'hover:bg-carbon-900/50'}>
                    <td className="px-3 py-1.5 font-semibold text-carbon-300">L{l.lap}</td>
                    <td className="px-2 py-1.5 text-carbon-400">S{l.stint}</td>
                    <td className="px-2 py-1.5">
                      <CompoundBadge compound={l.compound} size="xs" showLabel />
                    </td>
                    <td className="px-2 py-1.5 text-right text-carbon-300">{l.tyreAge}</td>
                    <td className="px-2 py-1.5 text-right text-carbon-100">{formatLapTime(l.lapTime)}</td>
                    <td className="px-2 py-1.5 text-right text-carbon-300">{formatDelta(l.tyreDelta, 2)}</td>
                    <td className="px-2 py-1.5 text-right text-carbon-300">{formatDelta(l.fuelDelta, 2)}</td>
                    <td className="px-2 py-1.5 text-right text-carbon-400">{formatNumber(l.fuelKg, 1)}</td>
                    <td className="px-2 py-1.5 text-right text-amber-300">
                      {l.pitStop ? `+${formatNumber(l.pitLoss, 2)}s` : '—'}
                    </td>
                    <td className="px-3 py-1.5 text-right text-carbon-200">
                      {formatRaceTime(l.cumulativeTime)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
    </section>
  );
}
