import { useMemo, useState } from 'react';
import {
  DEFAULT_PRESET_ID,
  PRESETS,
  getPreset,
  isCompoundAllowed,
  optimizeStrategy,
  parseStrategyJSON,
  resultsToJSON,
  serializeBundle,
  serializeStrategy,
  simulateStrategy,
  telemetryToCSV,
  validateStrategy,
  type Category,
  type Compound,
  type RaceConfig,
  type Strategy,
} from './engine';
import { HeaderBar } from './components/HeaderBar';
import { LapTelemetryTable } from './components/LapTelemetryTable';
import { MonteCarloPanel } from './components/MonteCarloPanel';
import { RaceConfigPanel } from './components/RaceConfigPanel';
import { SafetyCarPanel } from './components/SafetyCarPanel';
import { StintTimelineEditor } from './components/StintTimelineEditor';
import { TelemetryCharts } from './components/TelemetryCharts';
import { UndercutPanel } from './components/UndercutPanel';
import { downloadText, readFileAsText, slugify } from './lib/download';

function cloneConfig(config: RaceConfig): RaceConfig {
  return { ...config, conditions: config.conditions.map((c) => ({ ...c })) };
}

function cloneStrategy(strategy: Strategy): Strategy {
  return { ...strategy, stops: strategy.stops.map((s) => ({ ...s })) };
}

function fallbackCompound(category: Category, c: Compound): Compound {
  if (isCompoundAllowed(category, c)) return c;
  return c === 'INTERMEDIATE' ? 'WET' : 'MEDIUM';
}

function adaptStrategyToConfig(strategy: Strategy, config: RaceConfig): Strategy {
  const maxLap = Math.max(1, config.laps - 1);
  const adaptedStops: Strategy['stops'] = [];
  let prev = 0;
  for (const s of strategy.stops) {
    const lap = Math.min(maxLap, Math.max(prev + 1, Math.round(s.lap)));
    if (lap <= maxLap && lap > prev) {
      adaptedStops.push({ lap, compound: fallbackCompound(config.category, s.compound) });
      prev = lap;
    }
  }
  return {
    name: strategy.name,
    startCompound: fallbackCompound(config.category, strategy.startCompound),
    stops: adaptedStops,
  };
}

const initialPreset = getPreset(DEFAULT_PRESET_ID) ?? PRESETS[0];

export default function App() {
  const [activePresetId, setActivePresetId] = useState<string | null>(initialPreset.id);
  const [config, setConfig] = useState<RaceConfig>(() => cloneConfig(initialPreset.config));
  const [strategyA, setStrategyA] = useState<Strategy>(() => cloneStrategy(initialPreset.strategies[0]));
  const [strategyB, setStrategyB] = useState<Strategy>(() => cloneStrategy(initialPreset.strategies[1]));
  const [statusMessage, setStatusMessage] = useState<{ tone: 'info' | 'error'; text: string } | null>(null);

  const simA = useMemo(() => simulateStrategy(config, strategyA), [config, strategyA]);
  const simB = useMemo(() => simulateStrategy(config, strategyB), [config, strategyB]);
  const valA = useMemo(() => validateStrategy(config, strategyA), [config, strategyA]);
  const valB = useMemo(() => validateStrategy(config, strategyB), [config, strategyB]);

  const handleSelectPreset = (presetId: string) => {
    const preset = getPreset(presetId);
    if (!preset) return;
    setActivePresetId(preset.id);
    setConfig(cloneConfig(preset.config));
    setStrategyA(cloneStrategy(preset.strategies[0]));
    setStrategyB(cloneStrategy(preset.strategies[1]));
    setStatusMessage({ tone: 'info', text: `Loaded preset: ${preset.label}` });
  };

  const handleChangeConfig = (next: RaceConfig) => {
    setActivePresetId(null);
    setConfig(next);
    if (next.laps !== config.laps || next.category !== config.category) {
      setStrategyA((s) => adaptStrategyToConfig(s, next));
      setStrategyB((s) => adaptStrategyToConfig(s, next));
    }
  };

  const handleChangeCategory = (category: Category) => {
    if (category === config.category) return;
    const basePreset = PRESETS.find((p) => p.category === category);
    const nextConfig: RaceConfig = basePreset
      ? {
          ...cloneConfig(basePreset.config),
          name: config.name,
          laps: config.laps,
          baseLapTime: config.baseLapTime,
          degMultiplier: config.degMultiplier,
        }
      : { ...config, category };
    setActivePresetId(null);
    setConfig(nextConfig);
    setStrategyA((s) => adaptStrategyToConfig(s, nextConfig));
    setStrategyB((s) => adaptStrategyToConfig(s, nextConfig));
  };

  const handleOptimize = (slot: 'A' | 'B') => {
    const opt = optimizeStrategy(config);
    if (!opt) {
      setStatusMessage({
        tone: 'error',
        text: 'Could not find a legal strategy for the current race parameters. Check fuel and pit settings.',
      });
      return;
    }
    const next = { ...opt.strategy, name: `${opt.strategy.name} (${slot})` };
    if (slot === 'A') setStrategyA(next);
    else setStrategyB(next);
    setStatusMessage({
      tone: 'info',
      text: `Optimized Strategy ${slot}: ${opt.strategy.stops.length} stop${opt.strategy.stops.length === 1 ? '' : 's'} (${opt.evaluated} candidates evaluated).`,
    });
  };

  const handleSwapStrategies = () => {
    setStrategyA(strategyB);
    setStrategyB(strategyA);
  };

  const handleExportBundle = () => {
    const json = serializeBundle(config, [strategyA, strategyB]);
    downloadText(`apex-plan-${slugify(config.name)}.json`, json, 'application/json');
    setStatusMessage({ tone: 'info', text: 'Exported race config and both strategies as JSON.' });
  };

  const handleExportResultsJson = () => {
    const json = resultsToJSON(config, [simA, simB]);
    downloadText(`apex-results-${slugify(config.name)}.json`, json, 'application/json');
    setStatusMessage({ tone: 'info', text: 'Exported full simulation telemetry as JSON.' });
  };

  const handleExportCsv = () => {
    const csv = telemetryToCSV([simA, simB]);
    downloadText(`apex-telemetry-${slugify(config.name)}.csv`, csv, 'text/csv');
    setStatusMessage({ tone: 'info', text: 'Exported lap-by-lap telemetry for both strategies as CSV.' });
  };

  const handleExportStrategy = (strategy: Strategy) => {
    const json = serializeStrategy(strategy, config.category);
    downloadText(`apex-strategy-${slugify(strategy.name)}.json`, json, 'application/json');
    setStatusMessage({ tone: 'info', text: `Exported "${strategy.name}" as JSON.` });
  };

  const handleImportFile = async (file: File) => {
    try {
      const text = await readFileAsText(file);
      const parsed = parseStrategyJSON(text);
      if (!parsed.ok) {
        setStatusMessage({ tone: 'error', text: `Import failed: ${parsed.error}` });
        return;
      }
      const nextConfig = parsed.config ? cloneConfig(parsed.config) : config;
      if (parsed.config) {
        setActivePresetId(null);
        setConfig(nextConfig);
      }
      if (parsed.strategies.length >= 2) {
        setStrategyA(adaptStrategyToConfig(parsed.strategies[0], nextConfig));
        setStrategyB(adaptStrategyToConfig(parsed.strategies[1], nextConfig));
        setStatusMessage({
          tone: 'info',
          text: `Imported ${parsed.config ? 'race config and ' : ''}2 strategies from ${file.name}.`,
        });
      } else {
        setStrategyA(adaptStrategyToConfig(parsed.strategies[0], nextConfig));
        setStatusMessage({
          tone: 'info',
          text: `Imported "${parsed.strategies[0].name}" into Strategy A from ${file.name}.`,
        });
      }
    } catch (err) {
      setStatusMessage({
        tone: 'error',
        text: `Could not read file: ${err instanceof Error ? err.message : String(err)}`,
      });
    }
  };

  return (
    <div className="min-h-screen flex flex-col">
      <HeaderBar
        category={config.category}
        raceName={config.name}
        onExportBundle={handleExportBundle}
        onExportResultsJson={handleExportResultsJson}
        onExportCsv={handleExportCsv}
        onImportFile={handleImportFile}
        statusMessage={statusMessage}
        onDismissStatus={() => setStatusMessage(null)}
      />

      <main className="mx-auto flex w-full max-w-[1480px] flex-1 flex-col gap-4 px-4 py-4">
        {/* Circuit Presets & Editable Race Parameters */}
        <RaceConfigPanel
          activePresetId={activePresetId}
          config={config}
          onSelectPreset={handleSelectPreset}
          onChangeConfig={handleChangeConfig}
          onChangeCategory={handleChangeCategory}
        />

        {/* Interactive Strategy A & Strategy B Editors */}
        <section className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          <StintTimelineEditor
            slot="A"
            config={config}
            strategy={strategyA}
            simulation={simA}
            validation={valA}
            onChange={setStrategyA}
            onOptimize={() => handleOptimize('A')}
            onCloneToOther={() =>
              setStrategyB({ ...cloneStrategy(strategyA), name: `${strategyA.name} (copy)` })
            }
            onExportJson={() => handleExportStrategy(strategyA)}
          />
          <StintTimelineEditor
            slot="B"
            config={config}
            strategy={strategyB}
            simulation={simB}
            validation={valB}
            onChange={setStrategyB}
            onOptimize={() => handleOptimize('B')}
            onCloneToOther={() =>
              setStrategyA({ ...cloneStrategy(strategyB), name: `${strategyB.name} (copy)` })
            }
            onExportJson={() => handleExportStrategy(strategyB)}
          />
        </section>

        {/* Head-to-Head Summary & Interactive SVG Telemetry Charts */}
        <TelemetryCharts
          config={config}
          simA={simA}
          simB={simB}
          onSwapStrategies={handleSwapStrategies}
        />

        {/* Seeded Monte Carlo Comparison */}
        <MonteCarloPanel config={config} strategyA={strategyA} strategyB={strategyB} />

        {/* Undercut/Overcut & Safety Car / VSC Pit-Window Analyzers */}
        <section className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          <UndercutPanel config={config} strategyA={strategyA} strategyB={strategyB} />
          <SafetyCarPanel config={config} strategyA={strategyA} strategyB={strategyB} />
        </section>

        {/* Lap-by-Lap Telemetry Table */}
        <LapTelemetryTable simA={simA} simB={simB} onExportCsv={handleExportCsv} />
      </main>

      <footer className="mt-6 border-t border-carbon-800 bg-carbon-950/70 py-4 text-center text-[11px] text-carbon-400">
        <div className="mx-auto flex max-w-[1480px] flex-wrap items-center justify-between gap-2 px-4">
          <span>Apex Strategy · Offline F1 &amp; GT3 Race Strategy Simulator</span>
          <span>Pure client-side deterministic &amp; seeded Monte Carlo telemetry engine</span>
        </div>
      </footer>
    </div>
  );
}
