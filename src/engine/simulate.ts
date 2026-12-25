import { getCompoundSpec, TRACK_CONDITION_FACTOR } from './compounds';
import { fuelLapDelta, refuelAmount, startingFuel } from './fuel';
import { pitStopLoss } from './pit';
import { gaussian, type Rng } from './random';
import { tyreLapDelta } from './tyre';
import type {
  LapRecord,
  NeutralizationType,
  PitEvent,
  PitStopPlan,
  RaceConfig,
  RaceEvent,
  SimulationResult,
  StintSummary,
  Strategy,
  TrackCondition,
} from './types';

/** Tyre wear accrued per lap under neutralisation (lap-equivalents). */
export const NEUTRALIZED_WEAR: Record<NeutralizationType, number> = { SC: 0.25, VSC: 0.4 };

export interface SimulationOptions {
  /** Neutralisation periods to apply. */
  events?: RaceEvent[];
  /** Seeded RNG for lap-time and pit-stop noise. Without it the simulation is fully deterministic. */
  rng?: Rng;
  /** Override lap-time noise sigma (defaults to config.lapTimeNoise when rng is supplied). */
  lapTimeNoise?: number;
  /** Override pit-stop noise sigma (defaults to config.pitStopNoise when rng is supplied). */
  pitStopNoise?: number;
  /** Driver/car specific degradation multiplier on top of the track multiplier. */
  degMultiplier?: number;
  /** Extra time on each out-lap (after a stop), e.g. a rival with poor tyre warm-up. */
  outLapDelta?: number;
  /** Constant pace offset per lap (s). */
  paceOffset?: number;
}

/** Track condition on a given lap. */
export function conditionAtLap(config: RaceConfig, lap: number): TrackCondition {
  for (const phase of config.conditions) {
    if (lap >= phase.fromLap && lap <= phase.toLap) return phase.condition;
  }
  return config.baseCondition;
}

/** Whether every lap of the race is dry. */
export function isDryRace(config: RaceConfig): boolean {
  if (config.baseCondition !== 'dry') {
    // A non-dry base can only be fully overridden by dry phases covering every lap.
    for (let lap = 1; lap <= config.laps; lap++) if (conditionAtLap(config, lap) !== 'dry') return false;
    return true;
  }
  return config.conditions.every(
    (p) => p.condition === 'dry' || p.toLap < 1 || p.fromLap > config.laps || p.fromLap > p.toLap,
  );
}

/** Active neutralisation on a lap; SC takes precedence over VSC. */
export function eventAtLap(events: readonly RaceEvent[] | undefined, lap: number): NeutralizationType | null {
  if (!events || events.length === 0) return null;
  let found: NeutralizationType | null = null;
  for (const e of events) {
    if (lap >= e.startLap && lap <= e.endLap) {
      if (e.type === 'SC') return 'SC';
      found = 'VSC';
    }
  }
  return found;
}

/** Stops sorted by lap, restricted to the legal range 1..laps-1 with duplicates removed. */
export function normalizeStops(config: RaceConfig, stops: readonly PitStopPlan[]): PitStopPlan[] {
  const sorted = stops
    .filter((s) => Number.isFinite(s.lap) && s.lap >= 1 && s.lap <= config.laps - 1)
    .map((s) => ({ lap: Math.round(s.lap), compound: s.compound }))
    .sort((a, b) => a.lap - b.lap);
  const out: PitStopPlan[] = [];
  for (const s of sorted) if (out.length === 0 || out[out.length - 1].lap !== s.lap) out.push(s);
  return out;
}

/** Stint lengths (laps) implied by a strategy. */
export function stintLengths(config: RaceConfig, strategy: Strategy): number[] {
  const stops = normalizeStops(config, strategy.stops);
  const lengths: number[] = [];
  let prev = 0;
  for (const s of stops) {
    lengths.push(s.lap - prev);
    prev = s.lap;
  }
  lengths.push(config.laps - prev);
  return lengths;
}

/** Simulate a full race for one strategy, producing lap-by-lap telemetry. */
export function simulateStrategy(
  config: RaceConfig,
  strategy: Strategy,
  options: SimulationOptions = {},
): SimulationResult {
  const stops = normalizeStops(config, strategy.stops);
  const lengths = stintLengths(config, strategy);
  const events = options.events ?? [];
  const rng = options.rng;
  const lapSigma = rng ? options.lapTimeNoise ?? config.lapTimeNoise : 0;
  const pitSigma = rng ? options.pitStopNoise ?? config.pitStopNoise : 0;
  const degMultiplier = config.degMultiplier * (options.degMultiplier ?? 1);
  const outLapDelta = options.outLapDelta ?? 0;
  const paceOffset = options.paceOffset ?? 0;

  const laps: LapRecord[] = [];
  const pitStops: PitEvent[] = [];

  let stopIdx = 0;
  let stint = 1;
  let compound = strategy.startCompound;
  let lapsOnSet = 0;
  let wear = 0;
  let fuel = startingFuel(config, lengths[0]);
  let cumulative = 0;

  for (let lap = 1; lap <= config.laps; lap++) {
    lapsOnSet += 1;
    const condition = conditionAtLap(config, lap);
    const event = eventAtLap(events, lap);
    const spec = getCompoundSpec(config.category, compound);

    const tyreDelta = tyreLapDelta(spec, wear, lapsOnSet, condition, degMultiplier);
    const fuelDelta = fuelLapDelta(config, fuel);
    let racingLap =
      config.baseLapTime * (1 + TRACK_CONDITION_FACTOR[condition]) + fuelDelta + tyreDelta + paceOffset;
    if (lapsOnSet === 1 && stint > 1) racingLap += outLapDelta;

    let lapTime = racingLap;
    if (event === 'SC') lapTime = Math.max(racingLap, config.baseLapTime * config.scLapTimeFactor);
    else if (event === 'VSC') lapTime = Math.max(racingLap, config.baseLapTime * config.vscLapTimeFactor);
    else if (rng && lapSigma > 0) lapTime += gaussian(rng) * lapSigma;

    wear += event ? NEUTRALIZED_WEAR[event] : 1;
    fuel = Math.max(0, fuel - config.fuelBurnKgPerLap);

    let pitLaneTime = 0;
    let stationaryTime = 0;
    let pitLoss = 0;
    const isStop = stopIdx < stops.length && stops[stopIdx].lap === lap;
    const recordCompound = compound;
    const recordStint = stint;
    const recordAge = lapsOnSet;
    const recordWear = wear - (event ? NEUTRALIZED_WEAR[event] : 1);

    if (isStop) {
      const plan = stops[stopIdx];
      const fuelAddedKg = refuelAmount(config, fuel, lengths[stopIdx + 1]);
      let stationaryNoise = 0;
      if (rng && pitSigma > 0) {
        stationaryNoise = Math.abs(gaussian(rng)) * pitSigma;
        // Occasional slow stop (wheel-gun issue, unsafe-release hold).
        if (rng() < 0.03) stationaryNoise += 2 + rng() * 4;
      }
      const loss = pitStopLoss(config, { event, fuelAddedKg, stationaryNoise });
      pitLaneTime = loss.pitLaneTime;
      stationaryTime = loss.stationaryTime;
      pitLoss = loss.total;
      lapTime += pitLoss;
      pitStops.push({
        lap,
        fromCompound: compound,
        toCompound: plan.compound,
        pitLaneTime,
        stationaryTime,
        totalLoss: pitLoss,
        fuelAddedKg,
        underEvent: event,
      });
      fuel += fuelAddedKg;
      compound = plan.compound;
      lapsOnSet = 0;
      wear = 0;
      stint += 1;
      stopIdx += 1;
    }

    cumulative += lapTime;
    laps.push({
      lap,
      stint: recordStint,
      compound: recordCompound,
      tyreAge: recordAge,
      tyreWear: recordWear,
      lapTime,
      cumulativeTime: cumulative,
      fuelKg: fuel,
      fuelDelta,
      tyreDelta,
      pitStop: isStop,
      pitLaneTime,
      stationaryTime,
      pitLoss,
      event,
      condition,
    });
  }

  return { strategy, laps, pitStops, stints: summarizeStints(laps), totalTime: cumulative };
}

export function summarizeStints(laps: readonly LapRecord[]): StintSummary[] {
  const stints: StintSummary[] = [];
  for (const rec of laps) {
    let current = stints[stints.length - 1];
    if (!current || current.index !== rec.stint) {
      current = { index: rec.stint, compound: rec.compound, startLap: rec.lap, endLap: rec.lap, laps: 0, averageLapTime: 0 };
      stints.push(current);
    }
    current.endLap = rec.lap;
    current.averageLapTime = (current.averageLapTime * current.laps + (rec.lapTime - rec.pitLoss)) / (current.laps + 1);
    current.laps += 1;
  }
  return stints;
}

/** Fast path: total race time only. */
export function totalRaceTime(config: RaceConfig, strategy: Strategy, options: SimulationOptions = {}): number {
  return simulateStrategy(config, strategy, options).totalTime;
}

/** Per-lap gap series: positive = strategy A ahead of strategy B by that many seconds. */
export function gapSeries(a: SimulationResult, b: SimulationResult): number[] {
  const n = Math.min(a.laps.length, b.laps.length);
  const out: number[] = [];
  for (let i = 0; i < n; i++) out.push(b.laps[i].cumulativeTime - a.laps[i].cumulativeTime);
  return out;
}
