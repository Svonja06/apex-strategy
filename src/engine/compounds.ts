import type { Category, Compound, CompoundSpec, TrackCondition } from './types';

export const ALL_COMPOUNDS: readonly Compound[] = ['SOFT', 'MEDIUM', 'HARD', 'INTERMEDIATE', 'WET'];

export const CATEGORY_COMPOUNDS: Record<Category, readonly Compound[]> = {
  F1: ['SOFT', 'MEDIUM', 'HARD', 'INTERMEDIATE', 'WET'],
  GT3: ['SOFT', 'MEDIUM', 'HARD', 'WET'],
};

export const DRY_COMPOUNDS: readonly Compound[] = ['SOFT', 'MEDIUM', 'HARD'];

/** Extra base lap time per track condition, as a fraction of the dry base lap time. */
export const TRACK_CONDITION_FACTOR: Record<TrackCondition, number> = {
  dry: 0,
  damp: 0.05,
  wet: 0.11,
};

const SLICK_CONDITION_OFFSET: Record<TrackCondition, number> = { dry: 0, damp: 4.5, wet: 13 };
const SLICK_CONDITION_WEAR: Record<TrackCondition, number> = { dry: 1, damp: 0.6, wet: 0.5 };

const F1_SPECS: Record<Compound, CompoundSpec> = {
  SOFT: {
    compound: 'SOFT', label: 'Soft', short: 'S', dry: true,
    gripOffset: -0.65, wearRate: 0.085, cliffAge: 16, cliffRate: 0.05, warmupPenalty: 0.5,
    conditionOffset: SLICK_CONDITION_OFFSET, conditionWear: SLICK_CONDITION_WEAR,
  },
  MEDIUM: {
    compound: 'MEDIUM', label: 'Medium', short: 'M', dry: true,
    gripOffset: 0, wearRate: 0.055, cliffAge: 26, cliffRate: 0.04, warmupPenalty: 0.9,
    conditionOffset: SLICK_CONDITION_OFFSET, conditionWear: SLICK_CONDITION_WEAR,
  },
  HARD: {
    compound: 'HARD', label: 'Hard', short: 'H', dry: true,
    gripOffset: 0.45, wearRate: 0.035, cliffAge: 38, cliffRate: 0.03, warmupPenalty: 1.5,
    conditionOffset: SLICK_CONDITION_OFFSET, conditionWear: SLICK_CONDITION_WEAR,
  },
  INTERMEDIATE: {
    compound: 'INTERMEDIATE', label: 'Intermediate', short: 'I', dry: false,
    gripOffset: 0, wearRate: 0.06, cliffAge: 30, cliffRate: 0.04, warmupPenalty: 0.8,
    conditionOffset: { dry: 3.4, damp: -0.2, wet: 3.2 },
    conditionWear: { dry: 3, damp: 1, wet: 0.8 },
  },
  WET: {
    compound: 'WET', label: 'Wet', short: 'W', dry: false,
    gripOffset: 0, wearRate: 0.05, cliffAge: 35, cliffRate: 0.03, warmupPenalty: 0.8,
    conditionOffset: { dry: 6.5, damp: 2.2, wet: -0.3 },
    conditionWear: { dry: 3.5, damp: 1.3, wet: 0.8 },
  },
};

const GT3_SPECS: Record<Compound, CompoundSpec> = {
  SOFT: {
    compound: 'SOFT', label: 'Soft', short: 'S', dry: true,
    gripOffset: -0.4, wearRate: 0.04, cliffAge: 26, cliffRate: 0.03, warmupPenalty: 1.0,
    conditionOffset: SLICK_CONDITION_OFFSET, conditionWear: SLICK_CONDITION_WEAR,
  },
  MEDIUM: {
    compound: 'MEDIUM', label: 'Medium', short: 'M', dry: true,
    gripOffset: 0, wearRate: 0.025, cliffAge: 36, cliffRate: 0.025, warmupPenalty: 1.4,
    conditionOffset: SLICK_CONDITION_OFFSET, conditionWear: SLICK_CONDITION_WEAR,
  },
  HARD: {
    compound: 'HARD', label: 'Hard', short: 'H', dry: true,
    gripOffset: 0.3, wearRate: 0.016, cliffAge: 50, cliffRate: 0.02, warmupPenalty: 2.0,
    conditionOffset: SLICK_CONDITION_OFFSET, conditionWear: SLICK_CONDITION_WEAR,
  },
  // GT3 has no intermediate; spec kept only so lookups are total. Validation rejects it.
  INTERMEDIATE: {
    compound: 'INTERMEDIATE', label: 'Intermediate', short: 'I', dry: false,
    gripOffset: 0, wearRate: 0.05, cliffAge: 30, cliffRate: 0.03, warmupPenalty: 1.0,
    conditionOffset: { dry: 4, damp: 0.5, wet: 3 },
    conditionWear: { dry: 3, damp: 1, wet: 0.8 },
  },
  WET: {
    compound: 'WET', label: 'Wet', short: 'W', dry: false,
    gripOffset: 0, wearRate: 0.035, cliffAge: 40, cliffRate: 0.025, warmupPenalty: 1.2,
    conditionOffset: { dry: 6, damp: 0.8, wet: -0.3 },
    conditionWear: { dry: 3.5, damp: 1.1, wet: 0.8 },
  },
};

export function getCompoundSpec(category: Category, compound: Compound): CompoundSpec {
  return category === 'F1' ? F1_SPECS[compound] : GT3_SPECS[compound];
}

export function isCompoundAllowed(category: Category, compound: Compound): boolean {
  return CATEGORY_COMPOUNDS[category].includes(compound);
}

export function isDryCompound(compound: Compound): boolean {
  return DRY_COMPOUNDS.includes(compound);
}

export function isCompound(value: unknown): value is Compound {
  return typeof value === 'string' && (ALL_COMPOUNDS as readonly string[]).includes(value);
}

const COMPOUND_ALIASES: Record<string, Compound> = {
  S: 'SOFT', SOFT: 'SOFT',
  M: 'MEDIUM', MED: 'MEDIUM', MEDIUM: 'MEDIUM',
  H: 'HARD', HARD: 'HARD',
  I: 'INTERMEDIATE', INT: 'INTERMEDIATE', INTER: 'INTERMEDIATE', INTERS: 'INTERMEDIATE', INTERMEDIATE: 'INTERMEDIATE',
  W: 'WET', WET: 'WET', WETS: 'WET', RAIN: 'WET',
};

/** Parse a compound name leniently ("soft", "S", "Inter" ...). Returns null if unknown. */
export function parseCompound(value: unknown): Compound | null {
  if (typeof value !== 'string') return null;
  return COMPOUND_ALIASES[value.trim().toUpperCase()] ?? null;
}
