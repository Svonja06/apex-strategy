import { simulateStrategy } from './simulate';
import type { RaceConfig, SimulationResult, Strategy } from './types';

export interface UndercutOptions {
  /** Index of the pit stop (in both strategies) being contested. Default 0. */
  stopIndex?: number;
  /** Gap to the rival at the decision point in seconds; positive = we are behind. Default 0. */
  currentGap?: number;
  /** Rival tyre degradation relative to ours (1 = identical, >1 = rival degrades faster). */
  rivalDegMultiplier?: number;
  /** Extra time the rival loses on their out-lap (poor warm-up), seconds. */
  rivalOutLapDelta?: number;
  /** Extra time we lose on our out-lap, seconds. */
  ourOutLapDelta?: number;
  /** Maximum offset in laps to evaluate on each side (default 3). */
  maxOffset?: number;
}

export interface UndercutOptionResult {
  /** Negative = pit earlier than the rival (undercut), positive = later (overcut). */
  offset: number;
  pitLap: number;
  /** Time gained on the rival between decision lap and evaluation lap (positive = good for us). */
  timeGained: number;
  /** Gain relative to mirroring the rival's stop (offset 0). */
  gapDelta: number;
  /** Gap after the sequence; positive = still behind, negative = ahead. */
  finalGap: number;
  gainsPosition: boolean;
}

export type UndercutRecommendation = 'UNDERCUT' | 'OVERCUT' | 'MIRROR' | 'NONE';

export interface UndercutResult {
  rivalPitLap: number;
  decisionLap: number;
  evaluationLap: number;
  options: UndercutOptionResult[];
  best: UndercutOptionResult | null;
  /** Best gap delta for pitting 1..N laps earlier (or null if none valid). */
  undercutGain: number | null;
  /** Best gap delta for pitting 1..N laps later (or null if none valid). */
  overcutGain: number | null;
  recommendation: UndercutRecommendation;
  summary: string;
}

const EPS = 0.05;

function cumAt(sim: SimulationResult, lap: number): number {
  if (lap <= 0) return 0;
  return sim.laps[Math.min(lap, sim.laps.length) - 1].cumulativeTime;
}

/**
 * Undercut / overcut calculator. Holding the rival's stop fixed, it evaluates our contested stop
 * at rivalLap + offset for offset in [-maxOffset, +maxOffset], simulating both cars with their own
 * tyre degradation and out-lap characteristics, and measures how much time we gain between the
 * decision lap (just before the earliest option) and the evaluation lap (after the latest out-lap).
 */
export function calculateUndercut(
  config: RaceConfig,
  ours: Strategy,
  rival: Strategy,
  options: UndercutOptions = {},
): UndercutResult {
  const stopIndex = options.stopIndex ?? 0;
  const maxOffset = Math.max(1, Math.round(options.maxOffset ?? 3));
  const currentGap = options.currentGap ?? 0;
  const rivalStop = rival.stops[stopIndex];
  const ourStop = ours.stops[stopIndex];

  if (!rivalStop || !ourStop) {
    return {
      rivalPitLap: rivalStop?.lap ?? 0,
      decisionLap: 0,
      evaluationLap: 0,
      options: [],
      best: null,
      undercutGain: null,
      overcutGain: null,
      recommendation: 'NONE',
      summary: 'Both strategies need a pit stop at this index to compare undercut and overcut.',
    };
  }

  const R = rivalStop.lap;
  const decisionLap = Math.max(0, R - maxOffset - 1);
  const evaluationLap = Math.min(config.laps, R + maxOffset + 2);

  const rivalSim = simulateStrategy(config, rival, {
    degMultiplier: options.rivalDegMultiplier ?? 1,
    outLapDelta: options.rivalOutLapDelta ?? 0,
  });
  const rivalWindow = cumAt(rivalSim, evaluationLap) - cumAt(rivalSim, decisionLap);

  const prevLap = stopIndex > 0 ? ours.stops[stopIndex - 1].lap : 0;
  const nextLap = stopIndex < ours.stops.length - 1 ? ours.stops[stopIndex + 1].lap : config.laps;

  const results: UndercutOptionResult[] = [];
  for (let offset = -maxOffset; offset <= maxOffset; offset++) {
    const pitLap = R + offset;
    if (pitLap <= prevLap || pitLap >= nextLap || pitLap < 1 || pitLap > config.laps - 1) continue;
    const shifted: Strategy = {
      ...ours,
      stops: ours.stops.map((s, i) => (i === stopIndex ? { ...s, lap: pitLap } : s)),
    };
    const sim = simulateStrategy(config, shifted, { outLapDelta: options.ourOutLapDelta ?? 0 });
    const ourWindow = cumAt(sim, evaluationLap) - cumAt(sim, decisionLap);
    const timeGained = rivalWindow - ourWindow;
    results.push({ offset, pitLap, timeGained, gapDelta: 0, finalGap: currentGap - timeGained, gainsPosition: false });
  }

  const mirror = results.find((r) => r.offset === 0);
  const reference = mirror ? mirror.timeGained : 0;
  for (const r of results) {
    r.gapDelta = r.timeGained - reference;
    r.gainsPosition = currentGap > 0 && r.finalGap < 0;
  }

  let best: UndercutOptionResult | null = null;
  for (const r of results) if (!best || r.timeGained > best.timeGained + 1e-9) best = r;

  const bestOf = (pred: (r: UndercutOptionResult) => boolean): number | null => {
    const subset = results.filter(pred);
    return subset.length ? Math.max(...subset.map((r) => r.gapDelta)) : null;
  };
  const undercutGain = bestOf((r) => r.offset < 0);
  const overcutGain = bestOf((r) => r.offset > 0);

  let recommendation: UndercutRecommendation = 'MIRROR';
  if (!best) recommendation = 'NONE';
  else if (best.offset < 0 && best.gapDelta > EPS) recommendation = 'UNDERCUT';
  else if (best.offset > 0 && best.gapDelta > EPS) recommendation = 'OVERCUT';

  let summary: string;
  if (!best) summary = 'No valid pit-lap offsets around the rival stop.';
  else if (recommendation === 'MIRROR')
    summary = `Cover the rival: box on lap ${R}. Neither undercut nor overcut gains more than ${EPS.toFixed(2)} s.`;
  else {
    const laps = Math.abs(best.offset);
    summary =
      `${recommendation === 'UNDERCUT' ? 'Undercut' : 'Overcut'}: box ${laps} lap${laps === 1 ? '' : 's'} ` +
      `${best.offset < 0 ? 'earlier' : 'later'} (lap ${best.pitLap}) for ${best.gapDelta.toFixed(2)} s vs mirroring` +
      (currentGap > 0 ? (best.gainsPosition ? ' - enough to take the position.' : ' - not enough to pass.') : '.');
  }

  return { rivalPitLap: R, decisionLap, evaluationLap, options: results, best, undercutGain, overcutGain, recommendation, summary };
}
