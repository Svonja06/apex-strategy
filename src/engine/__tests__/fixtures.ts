import type { RaceConfig, Strategy } from '../types';

/** Simple, noise-free F1 config used across tests. */
export function makeConfig(overrides: Partial<RaceConfig> = {}): RaceConfig {
  return {
    category: 'F1',
    name: 'Test Circuit',
    laps: 50,
    baseLapTime: 90,
    fuelLoadKg: 100,
    fuelBurnKgPerLap: 1.8,
    fuelEffectPerKg: 0.03,
    refuelling: false,
    refuelRateKgPerSec: 0,
    pitLaneLoss: 20,
    stationaryTime: 2.5,
    minStationaryTime: 0,
    minPitStops: 0,
    degMultiplier: 1,
    baseCondition: 'dry',
    conditions: [],
    scProbability: 0.5,
    vscProbability: 0.3,
    scWindowStart: 2,
    scWindowEnd: 45,
    scLapTimeFactor: 1.4,
    vscLapTimeFactor: 1.3,
    scPitLossFactor: 0.5,
    vscPitLossFactor: 0.6,
    lapTimeNoise: 0.25,
    pitStopNoise: 0.4,
    ...overrides,
  };
}

export function makeGT3Config(overrides: Partial<RaceConfig> = {}): RaceConfig {
  return makeConfig({
    category: 'GT3',
    laps: 60,
    baseLapTime: 105,
    fuelLoadKg: 90,
    fuelBurnKgPerLap: 3,
    refuelling: true,
    refuelRateKgPerSec: 2,
    stationaryTime: 20,
    minPitStops: 1,
    scWindowEnd: 55,
    ...overrides,
  });
}

export const oneStop: Strategy = { name: 'One-stop M-H', startCompound: 'MEDIUM', stops: [{ lap: 22, compound: 'HARD' }] };

export const twoStop: Strategy = {
  name: 'Two-stop S-M-M',
  startCompound: 'SOFT',
  stops: [
    { lap: 14, compound: 'MEDIUM' },
    { lap: 32, compound: 'MEDIUM' },
  ],
};
