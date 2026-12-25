import { describe, expect, it } from 'vitest';
import { CATEGORY_COMPOUNDS, getCompoundSpec, isCompoundAllowed } from '../compounds';
import { optimizeStrategy } from '../optimizer';
import { PRESETS, getPreset, DEFAULT_PRESET_ID } from '../presets';
import { simulateStrategy } from '../simulate';
import { validateRaceConfig, validateStrategy } from '../validation';
import { makeConfig } from './fixtures';

describe('compounds per category', () => {
  it('F1 has five compounds, GT3 four (no intermediate)', () => {
    expect(CATEGORY_COMPOUNDS.F1).toEqual(['SOFT', 'MEDIUM', 'HARD', 'INTERMEDIATE', 'WET']);
    expect(CATEGORY_COMPOUNDS.GT3).toEqual(['SOFT', 'MEDIUM', 'HARD', 'WET']);
    expect(isCompoundAllowed('GT3', 'INTERMEDIATE')).toBe(false);
  });

  it('softer compounds wear faster and cliff earlier', () => {
    for (const cat of ['F1', 'GT3'] as const) {
      const [s, m, h] = (['SOFT', 'MEDIUM', 'HARD'] as const).map((c) => getCompoundSpec(cat, c));
      expect(s.gripOffset).toBeLessThan(m.gripOffset);
      expect(m.gripOffset).toBeLessThan(h.gripOffset);
      expect(s.wearRate).toBeGreaterThan(m.wearRate);
      expect(m.wearRate).toBeGreaterThan(h.wearRate);
      expect(s.cliffAge).toBeLessThan(m.cliffAge);
      expect(m.cliffAge).toBeLessThan(h.cliffAge);
    }
  });
});

describe('presets', () => {
  it('ships F1 and GT3 presets with valid configs and strategies', () => {
    expect(PRESETS.filter((p) => p.category === 'F1').length).toBeGreaterThanOrEqual(4);
    expect(PRESETS.filter((p) => p.category === 'GT3').length).toBeGreaterThanOrEqual(2);
    for (const p of PRESETS) {
      expect(p.config.category).toBe(p.category);
      expect(validateRaceConfig(p.config)).toEqual([]);
      for (const s of p.strategies) {
        const v = validateStrategy(p.config, s);
        expect(v.errors, `${p.id} / ${s.name}`).toEqual([]);
        const res = simulateStrategy(p.config, s);
        expect(res.totalTime).toBeGreaterThan(p.config.laps * p.config.baseLapTime * 0.95);
      }
    }
  });

  it('looks up presets by id', () => {
    expect(getPreset(DEFAULT_PRESET_ID)?.id).toBe(DEFAULT_PRESET_ID);
    expect(getPreset('nope')).toBeUndefined();
  });
});

describe('strategy optimiser', () => {
  it('finds a valid strategy at least as fast as the presets', () => {
    for (const p of PRESETS.slice(0, 2)) {
      const best = optimizeStrategy(p.config);
      expect(best).not.toBeNull();
      expect(validateStrategy(p.config, best!.strategy).valid).toBe(true);
      for (const s of p.strategies) expect(best!.totalTime).toBeLessThanOrEqual(simulateStrategy(p.config, s).totalTime + 1e-6);
    }
  });

  it('respects fuel-range driven minimum stops when refuelling', () => {
    const gt3 = PRESETS.find((p) => p.id === 'gt3-endurance')!;
    const best = optimizeStrategy(gt3.config)!;
    expect(validateStrategy(gt3.config, best.strategy).errors).toEqual([]);
    expect(best.strategy.stops.length).toBeGreaterThanOrEqual(3);
  });

  it('is deterministic', () => {
    const c = makeConfig();
    expect(optimizeStrategy(c)).toEqual(optimizeStrategy(c));
  });
});
