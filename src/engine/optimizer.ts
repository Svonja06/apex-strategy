import { CATEGORY_COMPOUNDS, getCompoundSpec } from './compounds';
import { fuelRangeLaps } from './fuel';
import { conditionAtLap, totalRaceTime } from './simulate';
import { validateStrategy } from './validation';
import type { Compound, RaceConfig, Strategy } from './types';

export interface OptimizeOptions {
  /** Max additional stops beyond the minimum to explore (default 2). */
  extraStops?: number;
  /** Hard cap on stops (default 5). */
  maxStops?: number;
}

export interface OptimizeResult {
  strategy: Strategy;
  totalTime: number;
  evaluated: number;
}

function sequences(compounds: readonly Compound[], length: number): Compound[][] {
  if (length === 0) return [[]];
  const out: Compound[][] = [];
  for (const head of compounds) for (const tail of sequences(compounds, length - 1)) out.push([head, ...tail]);
  return out;
}

/**
 * Compound sequences to explore. Short races: every combination. Long multi-stint races:
 * first / middle (repeated) / last compound, to keep the search space small.
 */
function compoundPlans(compounds: readonly Compound[], stints: number): Compound[][] {
  if (stints <= 4) return sequences(compounds, stints);
  const out: Compound[][] = [];
  for (const first of compounds)
    for (const mid of compounds)
      for (const last of compounds) out.push([first, ...Array<Compound>(stints - 2).fill(mid), last]);
  return out;
}

/** Compounds that are sensible for at least part of the race. */
function candidateCompounds(config: RaceConfig): Compound[] {
  const conds = new Set<string>();
  for (let lap = 1; lap <= config.laps; lap++) conds.add(conditionAtLap(config, lap));
  return CATEGORY_COMPOUNDS[config.category].filter((c) => {
    const spec = getCompoundSpec(config.category, c);
    return [...conds].some((cond) => (cond === 'dry') === spec.dry);
  });
}

/**
 * Deterministic heuristic optimiser: for each stop count and compound sequence, start from evenly
 * spaced stops and run coordinate descent on pit laps with shrinking step sizes. Only strategies
 * without validation errors are considered.
 */
export function optimizeStrategy(config: RaceConfig, options: OptimizeOptions = {}): OptimizeResult | null {
  const range = fuelRangeLaps(config);
  const fuelStops = config.refuelling && Number.isFinite(range) && range > 0 ? Math.ceil(config.laps / range) - 1 : 0;
  const minStops = Math.max(config.minPitStops, fuelStops, config.category === 'F1' ? 1 : 0);
  const maxStops = Math.min(
    options.maxStops ?? 6,
    minStops + (options.extraStops ?? (minStops >= 3 ? 1 : 2)),
    config.laps - 1,
  );
  const compounds = candidateCompounds(config);
  let best: OptimizeResult | null = null;
  let evaluated = 0;

  const score = (s: Strategy): number => {
    evaluated++;
    if (validateStrategy(config, s).errors.length > 0) return Number.POSITIVE_INFINITY;
    return totalRaceTime(config, s);
  };

  for (let n = minStops; n <= maxStops; n++) {
    for (const seq of compoundPlans(compounds, n + 1)) {
      const laps = Array.from({ length: n }, (_, i) => Math.round(((i + 1) * config.laps) / (n + 1)));
      const build = (ls: number[]): Strategy => ({
        name: `Optimal ${n}-stop`,
        startCompound: seq[0],
        stops: ls.map((lap, i) => ({ lap, compound: seq[i + 1] })),
      });
      let current = laps;
      let currentTime = score(build(current));
      for (const step of [8, 4, 2, 1]) {
        let improved = true;
        let guard = 0;
        while (improved && guard++ < 50) {
          improved = false;
          for (let i = 0; i < n; i++) {
            for (const dir of [-step, step]) {
              const trial = current.slice();
              trial[i] += dir;
              const lo = i > 0 ? trial[i - 1] + 1 : 1;
              const hi = i < n - 1 ? trial[i + 1] - 1 : config.laps - 1;
              if (trial[i] < lo || trial[i] > hi) continue;
              const t = score(build(trial));
              if (t < currentTime - 1e-9) {
                current = trial;
                currentTime = t;
                improved = true;
              }
            }
          }
        }
      }
      if (Number.isFinite(currentTime) && (!best || currentTime < best.totalTime)) {
        best = { strategy: build(current), totalTime: currentTime, evaluated: 0 };
      }
    }
  }
  if (best) best.evaluated = evaluated;
  return best;
}
