import { hashSeed, mulberry32, randomInt, type Rng } from './random';
import { normalizeStops, simulateStrategy } from './simulate';
import { summarize, type DistributionSummary } from './stats';
import { validateStrategy } from './validation';
import type { RaceConfig, RaceEvent, Strategy } from './types';

export interface MonteCarloOptions {
  runs: number;
  seed: number;
  /** Move the next planned stop forward into an SC/VSC if it falls within the reaction window. Default true. */
  opportunisticPitting?: boolean;
  /** Reaction window in laps for SC (VSC uses half). Default 6. */
  reactWindow?: number;
}

export interface MonteCarloResult {
  summary: DistributionSummary;
  /** Total race time per run, in run order. */
  samples: number[];
  /** Number of runs that featured a Safety Car. */
  safetyCarRuns: number;
  /** Number of runs that featured a VSC. */
  vscRuns: number;
}

export interface MonteCarloComparison {
  a: MonteCarloResult;
  b: MonteCarloResult;
  /** Probability strategy A finishes ahead of B (ties count half). */
  winProbabilityA: number;
  winProbabilityB: number;
  /** Mean of (B - A) per run; positive = A faster on average. */
  meanDelta: number;
  /** Median of the per-run deltas. */
  medianDelta: number;
  deltas: number[];
}

export const MAX_RUNS = 20000;

/** Sample SC / VSC periods for one race. At most one of each, non-overlapping (SC wins). */
export function sampleRaceEvents(config: RaceConfig, rng: Rng): RaceEvent[] {
  const events: RaceEvent[] = [];
  const winStart = Math.max(1, Math.min(config.scWindowStart, config.laps - 1));
  const winEnd = Math.max(winStart, Math.min(config.scWindowEnd, config.laps - 1));
  // Always draw the same number of random values so streams stay aligned.
  const scRoll = rng();
  const scLap = randomInt(rng, winStart, winEnd);
  const scLen = randomInt(rng, 3, 5);
  const vscRoll = rng();
  const vscLap = randomInt(rng, winStart, winEnd);
  const vscLen = randomInt(rng, 1, 2);
  if (scRoll < config.scProbability) {
    events.push({ type: 'SC', startLap: scLap, endLap: Math.min(config.laps, scLap + scLen - 1) });
  }
  if (vscRoll < config.vscProbability) {
    const vsc: RaceEvent = { type: 'VSC', startLap: vscLap, endLap: Math.min(config.laps, vscLap + vscLen - 1) };
    const overlaps = events.some((e) => vsc.startLap <= e.endLap + 1 && vsc.endLap >= e.startLap - 1);
    if (!overlaps) events.push(vsc);
  }
  return events.sort((x, y) => x.startLap - y.startLap);
}

/**
 * Opportunistic reaction: when a neutralisation starts, bring the next planned stop forward to that
 * lap if it is within the reaction window and the result stays legal.
 */
export function adaptStrategyToEvents(
  config: RaceConfig,
  strategy: Strategy,
  events: readonly RaceEvent[],
  reactWindow = 6,
): Strategy {
  let current: Strategy = { ...strategy, stops: normalizeStops(config, strategy.stops) };
  let baseErrors = -1;
  for (const event of events) {
    const window = event.type === 'SC' ? reactWindow : Math.max(1, Math.floor(reactWindow / 2));
    const lap = event.startLap;
    if (lap > config.laps - 1) continue;
    if (current.stops.some((s) => s.lap >= lap && s.lap <= event.endLap)) continue; // already boxing under it
    const idx = current.stops.findIndex((s) => s.lap > event.endLap);
    if (idx < 0) continue;
    const stop = current.stops[idx];
    const prev = idx > 0 ? current.stops[idx - 1].lap : 0;
    if (stop.lap - lap > window || lap <= prev) continue;
    const candidate: Strategy = { ...current, stops: current.stops.map((s, j) => (j === idx ? { ...s, lap } : s)) };
    if (baseErrors < 0) baseErrors = validateStrategy(config, current).errors.length;
    if (validateStrategy(config, candidate).errors.length > baseErrors) continue;
    current = candidate;
  }
  return current;
}

function runSeeds(seed: number, run: number) {
  const base = hashSeed(seed);
  return {
    events: mulberry32(hashSeed(base, run, 0)),
    noise: (stream: number) => mulberry32(hashSeed(base, run, stream)),
  };
}

function clampRuns(runs: number): number {
  return Math.max(1, Math.min(MAX_RUNS, Math.round(runs)));
}

function runOne(
  config: RaceConfig,
  strategy: Strategy,
  events: RaceEvent[],
  rng: Rng,
  options: MonteCarloOptions,
): number {
  const adapted =
    options.opportunisticPitting === false || events.length === 0
      ? strategy
      : adaptStrategyToEvents(config, strategy, events, options.reactWindow ?? 6);
  return simulateStrategy(config, adapted, { events, rng }).totalTime;
}

function finalize(samples: number[], sc: number, vsc: number): MonteCarloResult {
  return { summary: summarize(samples), samples, safetyCarRuns: sc, vscRuns: vsc };
}

/** Seeded Monte Carlo distribution of total race time for one strategy. */
export function runMonteCarlo(config: RaceConfig, strategy: Strategy, options: MonteCarloOptions): MonteCarloResult {
  const runs = clampRuns(options.runs);
  const samples: number[] = [];
  let sc = 0;
  let vsc = 0;
  for (let r = 0; r < runs; r++) {
    const seeds = runSeeds(options.seed, r);
    const events = sampleRaceEvents(config, seeds.events);
    if (events.some((e) => e.type === 'SC')) sc++;
    if (events.some((e) => e.type === 'VSC')) vsc++;
    samples.push(runOne(config, strategy, events, seeds.noise(1), options));
  }
  return finalize(samples, sc, vsc);
}

/**
 * Head-to-head Monte Carlo with common random numbers: both strategies face the same SC/VSC
 * draws in each run, with independent driver noise streams.
 */
export function compareMonteCarlo(
  config: RaceConfig,
  a: Strategy,
  b: Strategy,
  options: MonteCarloOptions,
): MonteCarloComparison {
  const runs = clampRuns(options.runs);
  const sa: number[] = [];
  const sb: number[] = [];
  const deltas: number[] = [];
  let sc = 0;
  let vsc = 0;
  let winsA = 0;
  for (let r = 0; r < runs; r++) {
    const seeds = runSeeds(options.seed, r);
    const events = sampleRaceEvents(config, seeds.events);
    if (events.some((e) => e.type === 'SC')) sc++;
    if (events.some((e) => e.type === 'VSC')) vsc++;
    const ta = runOne(config, a, events, seeds.noise(1), options);
    const tb = runOne(config, b, events, seeds.noise(2), options);
    sa.push(ta);
    sb.push(tb);
    deltas.push(tb - ta);
    if (ta < tb) winsA += 1;
    else if (ta === tb) winsA += 0.5;
  }
  const winProbabilityA = winsA / runs;
  const deltaSummary = summarize(deltas);
  return {
    a: finalize(sa, sc, vsc),
    b: finalize(sb, sc, vsc),
    winProbabilityA,
    winProbabilityB: 1 - winProbabilityA,
    meanDelta: deltaSummary.mean,
    medianDelta: deltaSummary.p50,
    deltas,
  };
}
