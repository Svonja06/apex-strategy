import { useState } from 'react';
import {
  PRESETS,
  fuelBurnLapDelta,
  fuelRangeLaps,
  validateRaceConfig,
  type Category,
  type ConditionPhase,
  type RaceConfig,
  type TrackCondition,
} from '../engine';
import { formatLapTime, formatNumber, formatPercent } from '../lib/format';

interface RaceConfigPanelProps {
  activePresetId: string | null;
  config: RaceConfig;
  onSelectPreset: (presetId: string) => void;
  onChangeConfig: (next: RaceConfig) => void;
  onChangeCategory: (category: Category) => void;
}

const CONDITIONS: TrackCondition[] = ['dry', 'damp', 'wet'];

export function RaceConfigPanel({
  activePresetId,
  config,
  onSelectPreset,
  onChangeConfig,
  onChangeCategory,
}: RaceConfigPanelProps) {
  const [expanded, setExpanded] = useState(false);
  const configIssues = validateRaceConfig(config);
  const fuelBurnDelta = fuelBurnLapDelta(config);
  const rangeLaps = fuelRangeLaps(config);

  const updateNum = (key: keyof RaceConfig, raw: string, fallback = 0) => {
    const parsed = Number(raw);
    onChangeConfig({ ...config, [key]: Number.isFinite(parsed) ? parsed : fallback });
  };

  const updatePhase = (idx: number, patch: Partial<ConditionPhase>) => {
    const conditions = config.conditions.map((p, i) => (i === idx ? { ...p, ...patch } : p));
    onChangeConfig({ ...config, conditions });
  };

  const addPhase = () => {
    const start = config.conditions.length
      ? Math.min(config.laps, config.conditions[config.conditions.length - 1].toLap + 1)
      : 1;
    const end = Math.min(config.laps, start + Math.max(4, Math.round(config.laps * 0.2)));
    onChangeConfig({
      ...config,
      conditions: [...config.conditions, { fromLap: start, toLap: end, condition: 'damp' }],
    });
  };

  const removePhase = (idx: number) => {
    onChangeConfig({
      ...config,
      conditions: config.conditions.filter((_, i) => i !== idx),
    });
  };

  return (
    <section className="panel overflow-hidden">
      <div className="panel-header flex-wrap">
        <div className="flex items-center gap-2">
          <span className="h-2 w-2 rounded-full bg-apex" />
          <h2 className="panel-title">Circuit Profile &amp; Race Parameters</h2>
          {activePresetId === null && (
            <span className="chip border-stratA/40 bg-stratA/10 text-cyan-200">Custom</span>
          )}
        </div>
        <button
          type="button"
          className="btn"
          onClick={() => setExpanded((v) => !v)}
          aria-expanded={expanded}
        >
          {expanded ? 'Hide Track Editor' : 'Customize Parameters'}
          <svg
            viewBox="0 0 20 20"
            className={`h-3.5 w-3.5 transition-transform ${expanded ? 'rotate-180' : ''}`}
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
          >
            <path strokeLinecap="round" strokeLinejoin="round" d="M6 8l4 4 4-4" />
          </svg>
        </button>
      </div>

      {/* Preset selector strip */}
      <div className="grid grid-cols-2 gap-2 p-3 sm:grid-cols-3 lg:grid-cols-6">
        {PRESETS.map((preset) => {
          const active = activePresetId === preset.id;
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => onSelectPreset(preset.id)}
              className={`group flex flex-col items-start rounded-lg border px-3 py-2 text-left transition ${
                active
                  ? 'border-apex/70 bg-apex/12 shadow-[0_0_0_1px_rgba(225,6,0,0.25)]'
                  : 'border-carbon-700 bg-carbon-900/60 hover:border-carbon-500 hover:bg-carbon-800/80'
              }`}
            >
              <div className="flex w-full items-center justify-between gap-1">
                <span
                  className={`text-[10px] font-bold uppercase tracking-wider ${
                    preset.category === 'F1' ? 'text-red-400' : 'text-amber-400'
                  }`}
                >
                  {preset.category}
                </span>
                <span className="num text-[10px] text-carbon-400">{preset.config.laps}L</span>
              </div>
              <span className="mt-0.5 text-xs font-semibold text-carbon-100 line-clamp-1">
                {preset.config.name}
              </span>
              <span className="mt-0.5 text-[10px] text-carbon-400 line-clamp-2">
                {preset.description}
              </span>
            </button>
          );
        })}
      </div>

      {/* Live telemetry KPI strip */}
      <div className="grid grid-cols-2 gap-px border-t border-carbon-700/70 bg-carbon-700/50 sm:grid-cols-4 lg:grid-cols-8">
        <MetricCell label="Distance" value={`${config.laps} laps`} />
        <MetricCell label="Base Lap" value={formatLapTime(config.baseLapTime)} />
        <MetricCell
          label="Pit Loss"
          value={`${formatNumber(config.pitLaneLoss + Math.max(config.stationaryTime, config.minStationaryTime), 1)}s`}
          sub={`${formatNumber(config.pitLaneLoss, 1)} + ${formatNumber(Math.max(config.stationaryTime, config.minStationaryTime), 1)}s`}
        />
        <MetricCell label="Tyre Deg" value={`${formatNumber(config.degMultiplier, 2)}×`} />
        <MetricCell
          label="Fuel Load"
          value={`${formatNumber(config.fuelLoadKg, 0)} kg`}
          sub={config.refuelling ? `Range ${rangeLaps}L` : `${formatNumber(fuelBurnDelta, 3)}s/lap`}
        />
        <MetricCell
          label="SC / VSC"
          value={`${formatPercent(config.scProbability, 0)} / ${formatPercent(config.vscProbability, 0)}`}
        />
        <MetricCell
          label="Weather"
          value={
            config.conditions.length > 0
              ? `${config.baseCondition} + ${config.conditions.length} phase${config.conditions.length > 1 ? 's' : ''}`
              : config.baseCondition
          }
          capitalize
        />
        <MetricCell
          label="Rules"
          value={
            config.refuelling
              ? `Refuel · ≥${config.minPitStops} stop`
              : config.category === 'F1'
                ? 'No refuel · 2-comp'
                : `≥${config.minPitStops} stop`
          }
        />
      </div>

      {/* Validation issues */}
      {configIssues.length > 0 && (
        <div className="border-t border-red-500/40 bg-red-950/40 px-4 py-2 text-xs text-red-200">
          {configIssues.map((issue) => (
            <div key={issue.code}>• {issue.message}</div>
          ))}
        </div>
      )}

      {/* Expandable custom editor */}
      {expanded && (
        <div className="space-y-4 border-t border-carbon-700/70 bg-carbon-900/50 p-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            <div>
              <label className="label block mb-1" htmlFor="cfg-category">Category</label>
              <div className="grid grid-cols-2 gap-1" id="cfg-category">
                {(['F1', 'GT3'] as const).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => onChangeCategory(cat)}
                    className={`rounded-md border px-2 py-1 text-xs font-semibold transition ${
                      config.category === cat
                        ? 'border-apex bg-apex/20 text-white'
                        : 'border-carbon-600 bg-carbon-900 text-carbon-400 hover:text-carbon-200'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="label block mb-1" htmlFor="cfg-name">Circuit Name</label>
              <input
                id="cfg-name"
                type="text"
                className="input"
                value={config.name}
                onChange={(e) => onChangeConfig({ ...config, name: e.target.value })}
              />
            </div>

            <div>
              <label className="label block mb-1" htmlFor="cfg-laps">Race Laps</label>
              <input
                id="cfg-laps"
                type="number"
                min={2}
                max={500}
                step={1}
                className="input num"
                value={config.laps}
                onChange={(e) => {
                  const laps = Math.max(2, Math.min(500, Math.round(Number(e.target.value) || 2)));
                  onChangeConfig({
                    ...config,
                    laps,
                    scWindowEnd: Math.min(laps - 1, Math.max(config.scWindowStart, config.scWindowEnd)),
                  });
                }}
              />
            </div>

            <div>
              <label className="label block mb-1" htmlFor="cfg-baselap">Base Lap Time (s)</label>
              <input
                id="cfg-baselap"
                type="number"
                min={20}
                max={400}
                step={0.1}
                className="input num"
                value={config.baseLapTime}
                onChange={(e) => updateNum('baseLapTime', e.target.value, 90)}
              />
            </div>

            <div>
              <label className="label block mb-1" htmlFor="cfg-deg">Deg Multiplier</label>
              <input
                id="cfg-deg"
                type="number"
                min={0}
                max={3}
                step={0.05}
                className="input num"
                value={config.degMultiplier}
                onChange={(e) => updateNum('degMultiplier', e.target.value, 1)}
              />
            </div>

            <div>
              <label className="label block mb-1" htmlFor="cfg-pitlane">Pit-Lane Loss (s)</label>
              <input
                id="cfg-pitlane"
                type="number"
                min={0}
                max={120}
                step={0.5}
                className="input num"
                value={config.pitLaneLoss}
                onChange={(e) => updateNum('pitLaneLoss', e.target.value, 20)}
              />
            </div>

            <div>
              <label className="label block mb-1" htmlFor="cfg-stat">Stationary Time (s)</label>
              <input
                id="cfg-stat"
                type="number"
                min={0}
                max={180}
                step={0.1}
                className="input num"
                value={config.stationaryTime}
                onChange={(e) => updateNum('stationaryTime', e.target.value, 2.5)}
              />
            </div>

            <div>
              <label className="label block mb-1" htmlFor="cfg-minstat">Min Stationary (s)</label>
              <input
                id="cfg-minstat"
                type="number"
                min={0}
                max={180}
                step={1}
                className="input num"
                value={config.minStationaryTime}
                onChange={(e) => updateNum('minStationaryTime', e.target.value, 0)}
              />
            </div>

            <div>
              <label className="label block mb-1" htmlFor="cfg-minstops">Min Pit Stops</label>
              <input
                id="cfg-minstops"
                type="number"
                min={0}
                max={10}
                step={1}
                className="input num"
                value={config.minPitStops}
                onChange={(e) => updateNum('minPitStops', e.target.value, 0)}
              />
            </div>

            <div>
              <label className="label block mb-1" htmlFor="cfg-fuel">Fuel Load / Tank (kg)</label>
              <input
                id="cfg-fuel"
                type="number"
                min={0}
                max={300}
                step={1}
                className="input num"
                value={config.fuelLoadKg}
                onChange={(e) => updateNum('fuelLoadKg', e.target.value, 100)}
              />
            </div>

            <div>
              <label className="label block mb-1" htmlFor="cfg-burn">Fuel Burn (kg/lap)</label>
              <input
                id="cfg-burn"
                type="number"
                min={0}
                max={15}
                step={0.05}
                className="input num"
                value={config.fuelBurnKgPerLap}
                onChange={(e) => updateNum('fuelBurnKgPerLap', e.target.value, 1.8)}
              />
            </div>

            <div>
              <label className="label block mb-1" htmlFor="cfg-fueleff">Fuel Effect (s/kg)</label>
              <input
                id="cfg-fueleff"
                type="number"
                min={0}
                max={0.2}
                step={0.001}
                className="input num"
                value={config.fuelEffectPerKg}
                onChange={(e) => updateNum('fuelEffectPerKg', e.target.value, 0.033)}
              />
            </div>

            <div>
              <label className="label block mb-1" htmlFor="cfg-scprob">SC Probability (%)</label>
              <input
                id="cfg-scprob"
                type="number"
                min={0}
                max={100}
                step={5}
                className="input num"
                value={Math.round(config.scProbability * 100)}
                onChange={(e) =>
                  onChangeConfig({
                    ...config,
                    scProbability: Math.max(0, Math.min(1, (Number(e.target.value) || 0) / 100)),
                  })
                }
              />
            </div>

            <div>
              <label className="label block mb-1" htmlFor="cfg-vscprob">VSC Probability (%)</label>
              <input
                id="cfg-vscprob"
                type="number"
                min={0}
                max={100}
                step={5}
                className="input num"
                value={Math.round(config.vscProbability * 100)}
                onChange={(e) =>
                  onChangeConfig({
                    ...config,
                    vscProbability: Math.max(0, Math.min(1, (Number(e.target.value) || 0) / 100)),
                  })
                }
              />
            </div>

            <div>
              <label className="label block mb-1" htmlFor="cfg-lapnoise">Lap Noise σ (s)</label>
              <input
                id="cfg-lapnoise"
                type="number"
                min={0}
                max={3}
                step={0.05}
                className="input num"
                value={config.lapTimeNoise}
                onChange={(e) => updateNum('lapTimeNoise', e.target.value, 0.25)}
              />
            </div>

            <div>
              <label className="label block mb-1" htmlFor="cfg-pitnoise">Pit Noise σ (s)</label>
              <input
                id="cfg-pitnoise"
                type="number"
                min={0}
                max={5}
                step={0.05}
                className="input num"
                value={config.pitStopNoise}
                onChange={(e) => updateNum('pitStopNoise', e.target.value, 0.35)}
              />
            </div>

            <div>
              <label className="label block mb-1" htmlFor="cfg-refuel">Refuelling</label>
              <div className="flex items-center gap-2 pt-1">
                <input
                  id="cfg-refuel"
                  type="checkbox"
                  checked={config.refuelling}
                  onChange={(e) =>
                    onChangeConfig({
                      ...config,
                      refuelling: e.target.checked,
                      refuelRateKgPerSec:
                        e.target.checked && config.refuelRateKgPerSec <= 0 ? 2.2 : config.refuelRateKgPerSec,
                    })
                  }
                  className="h-4 w-4 rounded border-carbon-600 bg-carbon-900 accent-apex"
                />
                <span className="text-xs text-carbon-200">
                  {config.refuelling ? 'Enabled' : 'Disabled'}
                </span>
              </div>
            </div>

            {config.refuelling && (
              <div>
                <label className="label block mb-1" htmlFor="cfg-refuelrate">Refuel Rate (kg/s)</label>
                <input
                  id="cfg-refuelrate"
                  type="number"
                  min={0.5}
                  max={10}
                  step={0.1}
                  className="input num"
                  value={config.refuelRateKgPerSec}
                  onChange={(e) => updateNum('refuelRateKgPerSec', e.target.value, 2.2)}
                />
              </div>
            )}
          </div>

          {/* Track weather / condition phases */}
          <div className="rounded-lg border border-carbon-700/80 bg-carbon-950/60 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-3">
                <span className="label">Base Track Condition</span>
                <div className="inline-flex rounded-md border border-carbon-700 bg-carbon-900 p-0.5">
                  {CONDITIONS.map((cond) => (
                    <button
                      key={cond}
                      type="button"
                      onClick={() => onChangeConfig({ ...config, baseCondition: cond })}
                      className={`rounded px-2.5 py-0.5 text-[11px] font-medium capitalize transition ${
                        config.baseCondition === cond
                          ? 'bg-carbon-700 text-white'
                          : 'text-carbon-400 hover:text-carbon-200'
                      }`}
                    >
                      {cond}
                    </button>
                  ))}
                </div>
              </div>
              <button type="button" className="btn" onClick={addPhase}>
                + Add Weather Phase
              </button>
            </div>

            {config.conditions.length > 0 && (
              <div className="mt-2.5 space-y-2">
                {config.conditions.map((phase, idx) => (
                  <div
                    key={idx}
                    className="flex flex-wrap items-center gap-2 rounded-md border border-carbon-700/60 bg-carbon-900/70 px-2.5 py-1.5 text-xs"
                  >
                    <span className="label">Laps</span>
                    <input
                      type="number"
                      min={1}
                      max={config.laps}
                      value={phase.fromLap}
                      onChange={(e) =>
                        updatePhase(idx, {
                          fromLap: Math.max(1, Math.min(config.laps, Math.round(Number(e.target.value) || 1))),
                        })
                      }
                      className="input num !w-16 !py-0.5 text-xs"
                      aria-label={`Phase ${idx + 1} start lap`}
                    />
                    <span className="text-carbon-400">to</span>
                    <input
                      type="number"
                      min={1}
                      max={config.laps}
                      value={phase.toLap}
                      onChange={(e) =>
                        updatePhase(idx, {
                          toLap: Math.max(1, Math.min(config.laps, Math.round(Number(e.target.value) || 1))),
                        })
                      }
                      className="input num !w-16 !py-0.5 text-xs"
                      aria-label={`Phase ${idx + 1} end lap`}
                    />
                    <select
                      value={phase.condition}
                      onChange={(e) => updatePhase(idx, { condition: e.target.value as TrackCondition })}
                      className="input !w-28 !py-0.5 text-xs capitalize"
                      aria-label={`Phase ${idx + 1} condition`}
                    >
                      {CONDITIONS.map((cond) => (
                        <option key={cond} value={cond}>
                          {cond}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => removePhase(idx)}
                      className="ml-auto rounded px-2 py-0.5 text-[11px] text-carbon-400 hover:bg-red-500/15 hover:text-red-300"
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

function MetricCell({
  label,
  value,
  sub,
  capitalize = false,
}: {
  label: string;
  value: string;
  sub?: string;
  capitalize?: boolean;
}) {
  return (
    <div className="bg-carbon-850 px-3 py-2">
      <div className="label">{label}</div>
      <div className={`num mt-0.5 text-xs font-semibold text-carbon-100 ${capitalize ? 'capitalize' : ''}`}>
        {value}
      </div>
      {sub && <div className="num text-[10px] text-carbon-400">{sub}</div>}
    </div>
  );
}
