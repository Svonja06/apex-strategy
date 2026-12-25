import type { CompoundSpec, TrackCondition } from './types';

export interface TyreDeltaBreakdown {
  grip: number;
  condition: number;
  warmup: number;
  linear: number;
  cliff: number;
  total: number;
}

/**
 * Effective cliff onset (in wear-laps) after scaling by the degradation multiplier.
 * Higher degradation tracks reach the cliff earlier.
 */
export function effectiveCliffAge(
  spec: CompoundSpec,
  condition: TrackCondition,
  degMultiplier: number,
): number {
  const deg = Math.max(0, degMultiplier) * spec.conditionWear[condition];
  return deg > 0 ? spec.cliffAge / deg : Number.POSITIVE_INFINITY;
}

/**
 * Nonlinear tyre model, three phases:
 *  1. warm-up: first lap on a fresh set carries `warmupPenalty`;
 *  2. linear wear: `wearRate * deg * wear` seconds;
 *  3. cliff: past the (deg-scaled) cliff age a quadratic term `cliffRate * (wear - cliff)^2`
 *     produces an accelerating lap-time drop-off.
 *
 * @param wear accumulated wear in lap-equivalents *before* this lap (0 on a fresh set)
 * @param lapsOnSet laps on this set including the current one (1 = first lap)
 */
export function tyreDeltaBreakdown(
  spec: CompoundSpec,
  wear: number,
  lapsOnSet: number,
  condition: TrackCondition,
  degMultiplier: number,
): TyreDeltaBreakdown {
  const deg = Math.max(0, degMultiplier) * spec.conditionWear[condition];
  const w = Math.max(0, wear);
  const grip = spec.gripOffset;
  const cond = spec.conditionOffset[condition];
  const warmup = lapsOnSet <= 1 ? spec.warmupPenalty : 0;
  const linear = spec.wearRate * deg * w;
  const cliffAt = effectiveCliffAge(spec, condition, degMultiplier);
  const over = Math.max(0, w - cliffAt);
  const cliff = spec.cliffRate * over * over;
  return { grip, condition: cond, warmup, linear, cliff, total: grip + cond + warmup + linear + cliff };
}

export function tyreLapDelta(
  spec: CompoundSpec,
  wear: number,
  lapsOnSet: number,
  condition: TrackCondition,
  degMultiplier: number,
): number {
  return tyreDeltaBreakdown(spec, wear, lapsOnSet, condition, degMultiplier).total;
}
