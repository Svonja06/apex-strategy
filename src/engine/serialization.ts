import { parseCompound } from './compounds';
import type { Category, RaceConfig, SimulationResult, Strategy } from './types';

export const STRATEGY_FORMAT = 'apex-strategy/strategy';
export const BUNDLE_FORMAT = 'apex-strategy/bundle';
export const RESULTS_FORMAT = 'apex-strategy/results';
export const FORMAT_VERSION = 1;

export interface StrategyFile {
  format: typeof STRATEGY_FORMAT;
  version: number;
  category?: Category;
  strategy: Strategy;
}

export interface StrategyBundle {
  format: typeof BUNDLE_FORMAT;
  version: number;
  config: RaceConfig;
  strategies: Strategy[];
}

export type ParseResult =
  | { ok: true; strategies: Strategy[]; config?: RaceConfig; category?: Category }
  | { ok: false; error: string };

export function serializeStrategy(strategy: Strategy, category?: Category): string {
  const file: StrategyFile = { format: STRATEGY_FORMAT, version: FORMAT_VERSION, ...(category ? { category } : {}), strategy };
  return JSON.stringify(file, null, 2);
}

export function serializeBundle(config: RaceConfig, strategies: Strategy[]): string {
  const bundle: StrategyBundle = { format: BUNDLE_FORMAT, version: FORMAT_VERSION, config, strategies };
  return JSON.stringify(bundle, null, 2);
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/** Validate and normalise an unknown value into a Strategy, or return an error message. */
export function coerceStrategy(value: unknown, label = 'strategy'): Strategy | string {
  if (!isRecord(value)) return `${label}: expected an object.`;
  const startCompound = parseCompound(value.startCompound);
  if (!startCompound) return `${label}: "startCompound" is missing or not a known compound.`;
  if (value.stops !== undefined && !Array.isArray(value.stops)) return `${label}: "stops" must be an array.`;
  const rawStops = (value.stops as unknown[] | undefined) ?? [];
  const stops: Strategy['stops'] = [];
  for (let i = 0; i < rawStops.length; i++) {
    const s = rawStops[i];
    if (!isRecord(s)) return `${label}: stop ${i + 1} must be an object with "lap" and "compound".`;
    const lap = typeof s.lap === 'number' ? s.lap : typeof s.lap === 'string' ? Number(s.lap) : NaN;
    if (!Number.isFinite(lap)) return `${label}: stop ${i + 1} has an invalid "lap".`;
    const compound = parseCompound(s.compound);
    if (!compound) return `${label}: stop ${i + 1} has an unknown compound "${String(s.compound)}".`;
    stops.push({ lap: Math.round(lap), compound });
  }
  const name = typeof value.name === 'string' && value.name.trim() ? value.name.trim().slice(0, 80) : 'Imported strategy';
  return { name, startCompound, stops };
}

const CONFIG_NUMBER_KEYS: (keyof RaceConfig)[] = [
  'laps', 'baseLapTime', 'fuelLoadKg', 'fuelBurnKgPerLap', 'fuelEffectPerKg', 'refuelRateKgPerSec',
  'pitLaneLoss', 'stationaryTime', 'minStationaryTime', 'minPitStops', 'degMultiplier', 'scProbability',
  'vscProbability', 'scWindowStart', 'scWindowEnd', 'scLapTimeFactor', 'vscLapTimeFactor', 'scPitLossFactor',
  'vscPitLossFactor', 'lapTimeNoise', 'pitStopNoise',
];

function coerceConfig(value: unknown): RaceConfig | null {
  if (!isRecord(value)) return null;
  if (value.category !== 'F1' && value.category !== 'GT3') return null;
  for (const key of CONFIG_NUMBER_KEYS) if (typeof value[key] !== 'number' || !Number.isFinite(value[key])) return null;
  if (typeof value.refuelling !== 'boolean') return null;
  const cond = value.baseCondition;
  if (cond !== 'dry' && cond !== 'damp' && cond !== 'wet') return null;
  if (!Array.isArray(value.conditions)) return null;
  return { ...(value as unknown as RaceConfig), name: typeof value.name === 'string' ? value.name : 'Imported race' };
}

/**
 * Parse an imported JSON document. Accepts a strategy file, a bundle (config + strategies),
 * an array of strategies, or a bare strategy object.
 */
export function parseStrategyJSON(text: string): ParseResult {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch (e) {
    return { ok: false, error: `Invalid JSON: ${(e as Error).message}` };
  }
  if (Array.isArray(data)) {
    if (data.length === 0) return { ok: false, error: 'No strategies found in file.' };
    const strategies: Strategy[] = [];
    for (let i = 0; i < data.length; i++) {
      const s = coerceStrategy(data[i], `strategy ${i + 1}`);
      if (typeof s === 'string') return { ok: false, error: s };
      strategies.push(s);
    }
    return { ok: true, strategies };
  }
  if (!isRecord(data)) return { ok: false, error: 'Expected a JSON object describing a strategy.' };
  if (typeof data.version === 'number' && data.version > FORMAT_VERSION) {
    return { ok: false, error: `Unsupported file version ${data.version} (this app reads up to ${FORMAT_VERSION}).` };
  }
  if (data.format === BUNDLE_FORMAT || Array.isArray(data.strategies)) {
    const list = data.strategies;
    if (!Array.isArray(list) || list.length === 0) return { ok: false, error: 'Bundle contains no strategies.' };
    const strategies: Strategy[] = [];
    for (let i = 0; i < list.length; i++) {
      const s = coerceStrategy(list[i], `strategy ${i + 1}`);
      if (typeof s === 'string') return { ok: false, error: s };
      strategies.push(s);
    }
    const config = data.config !== undefined ? coerceConfig(data.config) : null;
    return { ok: true, strategies, ...(config ? { config, category: config.category } : {}) };
  }
  const inner = data.format === STRATEGY_FORMAT || isRecord(data.strategy) ? data.strategy : data;
  const s = coerceStrategy(inner);
  if (typeof s === 'string') return { ok: false, error: s };
  const category = data.category === 'F1' || data.category === 'GT3' ? data.category : undefined;
  return { ok: true, strategies: [s], ...(category ? { category } : {}) };
}

/** RFC 4180 field escaping. */
export function csvEscape(value: string | number | boolean | null | undefined): string {
  if (value === null || value === undefined) return '';
  const s = typeof value === 'number' ? formatNumber(value) : String(value);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function formatNumber(n: number): string {
  if (!Number.isFinite(n)) return '';
  return Number.isInteger(n) ? String(n) : n.toFixed(3);
}

export function toCSV(rows: readonly (readonly (string | number | boolean | null | undefined)[])[]): string {
  return rows.map((r) => r.map(csvEscape).join(',')).join('\r\n') + '\r\n';
}

/** Minimal RFC 4180 parser (quoted fields, escaped quotes, CRLF/LF). */
export function parseCSV(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else inQuotes = false;
      } else field += c;
    } else if (c === '"') inQuotes = true;
    else if (c === ',') {
      row.push(field);
      field = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else field += c;
  }
  if (field !== '' || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

export const TELEMETRY_HEADER = [
  'strategy', 'lap', 'stint', 'compound', 'tyre_age', 'lap_time_s', 'cumulative_s', 'fuel_kg',
  'fuel_delta_s', 'tyre_delta_s', 'pit_stop', 'pit_lane_s', 'stationary_s', 'pit_loss_s', 'event', 'condition',
] as const;

/** Lap-by-lap telemetry as CSV. Multiple results are concatenated with a strategy column. */
export function telemetryToCSV(results: SimulationResult | readonly SimulationResult[]): string {
  const list = Array.isArray(results) ? results : [results as SimulationResult];
  const rows: (string | number | boolean | null)[][] = [[...TELEMETRY_HEADER]];
  for (const res of list) {
    for (const l of res.laps) {
      rows.push([
        res.strategy.name, l.lap, l.stint, l.compound, l.tyreAge, l.lapTime, l.cumulativeTime, l.fuelKg,
        l.fuelDelta, l.tyreDelta, l.pitStop ? 1 : 0, l.pitLaneTime, l.stationaryTime, l.pitLoss, l.event ?? '', l.condition,
      ]);
    }
  }
  return toCSV(rows);
}

/** Full simulation results (config, strategies, telemetry) as JSON. */
export function resultsToJSON(config: RaceConfig, results: readonly SimulationResult[], extra: Record<string, unknown> = {}): string {
  return JSON.stringify(
    {
      format: RESULTS_FORMAT,
      version: FORMAT_VERSION,
      config,
      results: results.map((r) => ({
        strategy: r.strategy,
        totalTime: r.totalTime,
        pitStops: r.pitStops,
        stints: r.stints,
        laps: r.laps,
      })),
      ...extra,
    },
    null,
    2,
  );
}
