import type { RaceConfig } from './types';

/** Lap-time penalty (s) of carrying `fuelKg` of fuel. */
export function fuelLapDelta(config: Pick<RaceConfig, 'fuelEffectPerKg'>, fuelKg: number): number {
  return Math.max(0, fuelKg) * config.fuelEffectPerKg;
}

/** Lap time gained each lap from burning fuel (s/lap). */
export function fuelBurnLapDelta(config: Pick<RaceConfig, 'fuelEffectPerKg' | 'fuelBurnKgPerLap'>): number {
  return config.fuelBurnKgPerLap * config.fuelEffectPerKg;
}

/** Fuel needed to complete `laps` racing laps. */
export function fuelForLaps(config: Pick<RaceConfig, 'fuelBurnKgPerLap'>, laps: number): number {
  return Math.max(0, laps) * config.fuelBurnKgPerLap;
}

/** Maximum laps achievable on a full tank. */
export function fuelRangeLaps(config: Pick<RaceConfig, 'fuelBurnKgPerLap' | 'fuelLoadKg'>): number {
  if (config.fuelBurnKgPerLap <= 0) return Number.POSITIVE_INFINITY;
  return Math.floor(config.fuelLoadKg / config.fuelBurnKgPerLap + 1e-9);
}

/**
 * Fuel on board at the start of the race.
 * Non-refuelling: the configured fuel load. Refuelling: just enough for the first stint
 * (capped by tank capacity), as teams avoid carrying unnecessary weight.
 */
export function startingFuel(config: RaceConfig, firstStintLaps: number): number {
  if (!config.refuelling) return config.fuelLoadKg;
  return Math.min(config.fuelLoadKg, fuelForLaps(config, firstStintLaps));
}

/** Fuel to add at a stop so the next stint can be completed (capped by tank capacity). */
export function refuelAmount(config: RaceConfig, currentFuelKg: number, nextStintLaps: number): number {
  if (!config.refuelling) return 0;
  const target = Math.min(config.fuelLoadKg, fuelForLaps(config, nextStintLaps));
  return Math.max(0, target - currentFuelKg);
}
