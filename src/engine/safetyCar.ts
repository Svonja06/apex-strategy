import { normalizeStops, simulateStrategy } from './simulate';
import { validateStrategy } from './validation';
import type { NeutralizationType, RaceConfig, RaceEvent, Strategy } from './types';

/** Typical neutralisation durations (laps). */
export const DEFAULT_DURATION: Record<NeutralizationType, number> = { SC: 4, VSC: 2 };

export type PitWindowAction = 'BOX' | 'STAY_OUT';

export interface PitWindowPoint {
  lap: number;
  type: NeutralizationType;
  /** Race time keeping the planned strategy with the neutralisation. */
  stayOutTime: number;
  /** Best race time when reacting (moving a stop or adding one under the neutralisation). */
  boxTime: number;
  /** stayOutTime - boxTime, seconds (>= 0). */
  gain: number;
  action: PitWindowAction;
  /** Strategy achieving boxTime (equals the plan when staying out). */
  bestStrategy: Strategy;
}

export interface PitWindowOptions {
  type: NeutralizationType;
  duration?: number;
  fromLap?: number;
  toLap?: number;
  /** Minimum gain (s) to recommend boxing. Default 0.5. */
  threshold?: number;
}

/** Candidate reactions to a neutralisation starting on `lap`. */
export function reactionCandidates(config: RaceConfig, strategy: Strategy, lap: number): Strategy[] {
  const stops = normalizeStops(config, strategy.stops);
  const candidates: Strategy[] = [];
  if (lap < 1 || lap > config.laps - 1) return candidates;
  // 1) move an existing stop to this lap (keeping order)
  stops.forEach((stop, i) => {
    const prev = i > 0 ? stops[i - 1].lap : 0;
    const next = i < stops.length - 1 ? stops[i + 1].lap : config.laps;
    if (stop.lap !== lap && lap > prev && lap < next) {
      candidates.push({ ...strategy, stops: stops.map((s, j) => (j === i ? { ...s, lap } : s)) });
    }
  });
  // 2) add an extra stop for a fresh set of the current compound
  if (!stops.some((s) => s.lap === lap)) {
    let current = strategy.startCompound;
    for (const s of stops) if (s.lap < lap) current = s.compound;
    const extra = [...stops, { lap, compound: current }].sort((a, b) => a.lap - b.lap);
    candidates.push({ ...strategy, stops: extra });
  }
  return candidates;
}

/**
 * Safety Car / VSC pit-window analyser: for each lap a neutralisation could start, compare
 * staying on plan with the best reaction (box now) and report the time gain.
 */
export function analyzePitWindow(config: RaceConfig, strategy: Strategy, options: PitWindowOptions): PitWindowPoint[] {
  const duration = Math.max(1, Math.round(options.duration ?? DEFAULT_DURATION[options.type]));
  const from = Math.max(1, options.fromLap ?? 1);
  const to = Math.min(config.laps - 1, options.toLap ?? config.laps - 1);
  const threshold = options.threshold ?? 0.5;
  const baseErrors = validateStrategy(config, strategy).errors.length;
  const points: PitWindowPoint[] = [];

  for (let lap = from; lap <= to; lap++) {
    const events: RaceEvent[] = [{ type: options.type, startLap: lap, endLap: Math.min(config.laps, lap + duration - 1) }];
    const stayOutTime = simulateStrategy(config, strategy, { events }).totalTime;
    let boxTime = stayOutTime;
    let bestStrategy = strategy;
    for (const cand of reactionCandidates(config, strategy, lap)) {
      if (validateStrategy(config, cand).errors.length > baseErrors) continue;
      const t = simulateStrategy(config, cand, { events }).totalTime;
      if (t < boxTime) {
        boxTime = t;
        bestStrategy = cand;
      }
    }
    const gain = stayOutTime - boxTime;
    const action: PitWindowAction = gain > threshold ? 'BOX' : 'STAY_OUT';
    points.push({ lap, type: options.type, stayOutTime, boxTime, gain, action, bestStrategy: action === 'BOX' ? bestStrategy : strategy });
  }
  return points;
}
