import type { Compound } from '../engine';

export interface CompoundStyle {
  color: string;
  text: string;
  label: string;
  short: string;
}

export const COMPOUND_STYLE: Record<Compound, CompoundStyle> = {
  SOFT: { color: '#ef3b3b', text: '#ffffff', label: 'Soft', short: 'S' },
  MEDIUM: { color: '#f6c915', text: '#111111', label: 'Medium', short: 'M' },
  HARD: { color: '#f1f3f5', text: '#111111', label: 'Hard', short: 'H' },
  INTERMEDIATE: { color: '#2fbf5b', text: '#ffffff', label: 'Intermediate', short: 'I' },
  WET: { color: '#2f7fe6', text: '#ffffff', label: 'Wet', short: 'W' },
};

export const STRATEGY_COLORS = { A: '#22d3ee', B: '#f472b6' } as const;
export type StrategySlot = keyof typeof STRATEGY_COLORS;
