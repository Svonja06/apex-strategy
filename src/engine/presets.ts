import type { Category, RaceConfig, Strategy } from './types';

export interface Preset {
  id: string;
  label: string;
  category: Category;
  description: string;
  config: RaceConfig;
  strategies: [Strategy, Strategy];
}

const F1_BASE: Omit<RaceConfig, 'name' | 'laps' | 'baseLapTime' | 'pitLaneLoss' | 'degMultiplier' | 'scProbability' | 'vscProbability' | 'scWindowEnd'> = {
  category: 'F1',
  fuelLoadKg: 105,
  fuelBurnKgPerLap: 1.75,
  fuelEffectPerKg: 0.033,
  refuelling: false,
  refuelRateKgPerSec: 0,
  stationaryTime: 2.4,
  minStationaryTime: 0,
  minPitStops: 0,
  baseCondition: 'dry',
  conditions: [],
  scWindowStart: 2,
  scLapTimeFactor: 1.4,
  vscLapTimeFactor: 1.3,
  scPitLossFactor: 0.45,
  vscPitLossFactor: 0.62,
  lapTimeNoise: 0.25,
  pitStopNoise: 0.35,
};

const GT3_BASE: Omit<RaceConfig, 'name' | 'laps' | 'baseLapTime' | 'pitLaneLoss' | 'degMultiplier' | 'scProbability' | 'vscProbability' | 'scWindowEnd'> = {
  category: 'GT3',
  fuelLoadKg: 90,
  fuelBurnKgPerLap: 3.1,
  fuelEffectPerKg: 0.03,
  refuelling: true,
  refuelRateKgPerSec: 2.2,
  stationaryTime: 22,
  minStationaryTime: 0,
  minPitStops: 1,
  baseCondition: 'dry',
  conditions: [],
  scWindowStart: 2,
  scLapTimeFactor: 1.45,
  vscLapTimeFactor: 1.35,
  scPitLossFactor: 0.5,
  vscPitLossFactor: 0.65,
  lapTimeNoise: 0.4,
  pitStopNoise: 0.8,
};

export const PRESETS: readonly Preset[] = [
  {
    id: 'f1-high-deg',
    label: 'F1 · High-Deg (Bahrain / Barcelona style)',
    category: 'F1',
    description: 'Abrasive surface and heavy rear-tyre load: two stops are usually fastest.',
    config: {
      ...F1_BASE,
      name: 'High-Deg Circuit',
      laps: 57,
      baseLapTime: 94.5,
      pitLaneLoss: 22.5,
      degMultiplier: 1.35,
      scProbability: 0.35,
      vscProbability: 0.3,
      scWindowEnd: 54,
    },
    strategies: [
      { name: 'Two-stop S-M-H', startCompound: 'SOFT', stops: [{ lap: 14, compound: 'MEDIUM' }, { lap: 35, compound: 'HARD' }] },
      { name: 'One-stop M-H', startCompound: 'MEDIUM', stops: [{ lap: 22, compound: 'HARD' }] },
    ],
  },
  {
    id: 'f1-low-deg',
    label: 'F1 · Low-Deg (Monza / Red Bull Ring style)',
    category: 'F1',
    description: 'Smooth tarmac, low tyre energy: one-stop races with a long first stint.',
    config: {
      ...F1_BASE,
      name: 'Low-Deg Circuit',
      laps: 53,
      baseLapTime: 82.5,
      pitLaneLoss: 23.5,
      degMultiplier: 0.7,
      scProbability: 0.3,
      vscProbability: 0.3,
      scWindowEnd: 50,
    },
    strategies: [
      { name: 'One-stop M-H', startCompound: 'MEDIUM', stops: [{ lap: 24, compound: 'HARD' }] },
      { name: 'One-stop H-M', startCompound: 'HARD', stops: [{ lap: 32, compound: 'MEDIUM' }] },
    ],
  },
  {
    id: 'f1-street',
    label: 'F1 · Street (Monaco / Singapore style)',
    category: 'F1',
    description: 'Walls everywhere: high Safety Car likelihood, track position is king.',
    config: {
      ...F1_BASE,
      name: 'Street Circuit',
      laps: 62,
      baseLapTime: 95.5,
      pitLaneLoss: 27.5,
      degMultiplier: 0.8,
      scProbability: 0.75,
      vscProbability: 0.45,
      scWindowEnd: 58,
      fuelLoadKg: 110,
    },
    strategies: [
      { name: 'One-stop M-H', startCompound: 'MEDIUM', stops: [{ lap: 25, compound: 'HARD' }] },
      { name: 'Long first stint H-S', startCompound: 'HARD', stops: [{ lap: 42, compound: 'SOFT' }] },
    ],
  },
  {
    id: 'f1-wet-mixed',
    label: 'F1 · Wet/Mixed (Spa / Silverstone style)',
    category: 'F1',
    description: 'Damp opening laps drying to slicks: time the crossover from Intermediates.',
    config: {
      ...F1_BASE,
      name: 'Mixed-Conditions Circuit',
      laps: 44,
      baseLapTime: 106.5,
      pitLaneLoss: 20.5,
      degMultiplier: 1.0,
      scProbability: 0.5,
      vscProbability: 0.4,
      scWindowEnd: 41,
      fuelLoadKg: 100,
      fuelBurnKgPerLap: 2.2,
      conditions: [{ fromLap: 1, toLap: 11, condition: 'damp' }],
    },
    strategies: [
      { name: 'Inter → Hard', startCompound: 'INTERMEDIATE', stops: [{ lap: 11, compound: 'HARD' }] },
      { name: 'Inter → Soft → Medium', startCompound: 'INTERMEDIATE', stops: [{ lap: 9, compound: 'SOFT' }, { lap: 24, compound: 'MEDIUM' }] },
    ],
  },
  {
    id: 'gt3-sprint',
    label: 'GT3 · Sprint (60 min, mandatory stop)',
    category: 'GT3',
    description: 'One-hour sprint with a mandatory driver-change stop and minimum stationary time, no refuelling.',
    config: {
      ...GT3_BASE,
      name: 'GT3 Sprint',
      laps: 34,
      baseLapTime: 103.5,
      pitLaneLoss: 24,
      degMultiplier: 1.0,
      refuelling: false,
      fuelLoadKg: 110,
      fuelBurnKgPerLap: 3.1,
      stationaryTime: 8,
      minStationaryTime: 70,
      minPitStops: 1,
      scProbability: 0.45,
      vscProbability: 0.0,
      scWindowEnd: 31,
    },
    strategies: [
      { name: 'Early stop S→M', startCompound: 'SOFT', stops: [{ lap: 14, compound: 'MEDIUM' }] },
      { name: 'Late stop M→S', startCompound: 'MEDIUM', stops: [{ lap: 20, compound: 'SOFT' }] },
    ],
  },
  {
    id: 'gt3-endurance',
    label: 'GT3 · Endurance (3 hours, refuelling)',
    category: 'GT3',
    description: 'Three-hour race with refuelling: stint length capped by fuel range, tyres double-stinted.',
    config: {
      ...GT3_BASE,
      name: 'GT3 Endurance 3h',
      laps: 98,
      baseLapTime: 108,
      pitLaneLoss: 26,
      degMultiplier: 0.9,
      scProbability: 0.7,
      vscProbability: 0.35,
      scWindowEnd: 94,
    },
    strategies: [
      {
        name: 'Three stops (max fuel)',
        startCompound: 'MEDIUM',
        stops: [
          { lap: 27, compound: 'MEDIUM' },
          { lap: 51, compound: 'MEDIUM' },
          { lap: 75, compound: 'SOFT' },
        ],
      },
      {
        name: 'Four stops (short fills)',
        startCompound: 'SOFT',
        stops: [
          { lap: 18, compound: 'HARD' },
          { lap: 39, compound: 'HARD' },
          { lap: 60, compound: 'MEDIUM' },
          { lap: 80, compound: 'SOFT' },
        ],
      },
    ],
  },
];

export function getPreset(id: string): Preset | undefined {
  return PRESETS.find((p) => p.id === id);
}

export const DEFAULT_PRESET_ID = 'f1-high-deg';
