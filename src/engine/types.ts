/**
 * Core domain types for the Apex Strategy simulation engine.
 * The engine is pure TypeScript and has no framework or DOM dependencies.
 */

export type Category = 'F1' | 'GT3';

export type Compound = 'SOFT' | 'MEDIUM' | 'HARD' | 'INTERMEDIATE' | 'WET';

export type TrackCondition = 'dry' | 'damp' | 'wet';

export type NeutralizationType = 'SC' | 'VSC';

/** Per-compound tyre model characteristics. */
export interface CompoundSpec {
  compound: Compound;
  label: string;
  /** One-letter code used in compact displays (S, M, H, I, W). */
  short: string;
  /** Whether this is a dry (slick) compound. */
  dry: boolean;
  /** Lap-time offset (s) relative to the reference compound in its ideal window. Negative = faster. */
  gripOffset: number;
  /** Linear wear phase: seconds lost per lap of accumulated wear. */
  wearRate: number;
  /** Wear (in laps) after which the cliff begins, before the track degradation multiplier is applied. */
  cliffAge: number;
  /** Quadratic cliff coefficient: extra seconds = cliffRate * (wear - cliff)^2. */
  cliffRate: number;
  /** Extra lap time on the first lap of a fresh set (cold tyres / warm-up). */
  warmupPenalty: number;
  /** Additional lap-time offset per track condition (slicks on a wet track are very slow, etc.). */
  conditionOffset: Record<TrackCondition, number>;
  /** Wear-rate multiplier per track condition (inters overheat on a dry track). */
  conditionWear: Record<TrackCondition, number>;
}

/** A lap range with a given track condition (inclusive bounds). */
export interface ConditionPhase {
  fromLap: number;
  toLap: number;
  condition: TrackCondition;
}

/** Full race / track parameter set. All times are in seconds, masses in kilograms. */
export interface RaceConfig {
  category: Category;
  name: string;
  /** Number of race laps. */
  laps: number;
  /** Representative dry lap time on the reference compound with an empty tank and fresh tyres. */
  baseLapTime: number;
  /** Fuel on board at the start (non-refuelling) or tank capacity (refuelling categories). */
  fuelLoadKg: number;
  /** Fuel burned per racing lap. */
  fuelBurnKgPerLap: number;
  /** Lap-time sensitivity to fuel mass (s per kg). */
  fuelEffectPerKg: number;
  /** Whether refuelling is allowed during pit stops (GT3 endurance). */
  refuelling: boolean;
  /** Refuelling rate in kg per second while stationary. */
  refuelRateKgPerSec: number;
  /** Time lost driving through the pit lane versus staying on track (excl. stationary time). */
  pitLaneLoss: number;
  /** Stationary time for a tyre change. */
  stationaryTime: number;
  /** Regulatory minimum stationary time (e.g. GT3 sprint mandatory stop). 0 = none. */
  minStationaryTime: number;
  /** Regulatory minimum number of pit stops. */
  minPitStops: number;
  /** Track tyre-degradation severity multiplier (1 = nominal). */
  degMultiplier: number;
  /** Default track condition when no phase applies. */
  baseCondition: TrackCondition;
  /** Optional condition phases (e.g. damp opening laps). */
  conditions: ConditionPhase[];
  /** Probability of at least one Safety Car period during the race (0..1). */
  scProbability: number;
  /** Probability of a Virtual Safety Car period during the race (0..1). */
  vscProbability: number;
  /** First lap on which a neutralisation may start (Monte Carlo). */
  scWindowStart: number;
  /** Last lap on which a neutralisation may start (Monte Carlo). */
  scWindowEnd: number;
  /** Lap time under SC relative to base lap time (e.g. 1.4 = 40 % slower). */
  scLapTimeFactor: number;
  /** Lap time under VSC relative to base lap time. */
  vscLapTimeFactor: number;
  /** Fraction of the pit-lane loss paid when pitting under SC. */
  scPitLossFactor: number;
  /** Fraction of the pit-lane loss paid when pitting under VSC. */
  vscPitLossFactor: number;
  /** Std-dev of random lap-time noise (Monte Carlo). */
  lapTimeNoise: number;
  /** Std-dev of random stationary-time noise (Monte Carlo). */
  pitStopNoise: number;
}

export interface PitStopPlan {
  /** Lap at whose end the car enters the pits (in-lap). Must be 1..laps-1. */
  lap: number;
  /** Compound fitted at this stop. */
  compound: Compound;
}

export interface Strategy {
  name: string;
  startCompound: Compound;
  stops: PitStopPlan[];
}

/** A neutralisation period, inclusive lap bounds. */
export interface RaceEvent {
  type: NeutralizationType;
  startLap: number;
  endLap: number;
}

export interface LapRecord {
  lap: number;
  /** 1-based stint index. */
  stint: number;
  compound: Compound;
  /** Laps completed on this set including the current lap (1 = out-lap / first lap). */
  tyreAge: number;
  /** Accumulated wear (lap-equivalents) before this lap. */
  tyreWear: number;
  lapTime: number;
  cumulativeTime: number;
  /** Fuel remaining at the end of the lap (after any refuelling). */
  fuelKg: number;
  /** Lap-time contribution of the fuel mass on this lap. */
  fuelDelta: number;
  /** Lap-time contribution of the tyre model on this lap. */
  tyreDelta: number;
  pitStop: boolean;
  pitLaneTime: number;
  stationaryTime: number;
  pitLoss: number;
  event: NeutralizationType | null;
  condition: TrackCondition;
}

export interface PitEvent {
  lap: number;
  fromCompound: Compound;
  toCompound: Compound;
  pitLaneTime: number;
  stationaryTime: number;
  totalLoss: number;
  fuelAddedKg: number;
  underEvent: NeutralizationType | null;
}

export interface StintSummary {
  index: number;
  compound: Compound;
  startLap: number;
  endLap: number;
  laps: number;
  averageLapTime: number;
}

export interface SimulationResult {
  strategy: Strategy;
  laps: LapRecord[];
  pitStops: PitEvent[];
  stints: StintSummary[];
  totalTime: number;
}

export interface ValidationIssue {
  code: string;
  message: string;
  stopIndex?: number;
}

export interface TwoCompoundRuleStatus {
  /** Whether the rule applies (F1, dry race, no wet-weather tyres used). */
  applies: boolean;
  satisfied: boolean;
  dryCompoundsUsed: Compound[];
}

export interface ValidationResult {
  valid: boolean;
  errors: ValidationIssue[];
  warnings: ValidationIssue[];
  twoCompoundRule: TwoCompoundRuleStatus;
}
