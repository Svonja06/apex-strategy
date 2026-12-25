import { describe, expect, it } from 'vitest';
import type { Strategy } from '../types';
import { twoCompoundRuleStatus, validateRaceConfig, validateStrategy } from '../validation';
import { makeConfig, makeGT3Config, oneStop, twoStop } from './fixtures';

const codes = (s: Strategy, config = makeConfig()) => validateStrategy(config, s).errors.map((e) => e.code);

describe('strategy validation', () => {
  it('accepts legal strategies', () => {
    const r = validateStrategy(makeConfig(), oneStop);
    expect(r.valid).toBe(true);
    expect(r.errors).toEqual([]);
    expect(validateStrategy(makeConfig(), twoStop).valid).toBe(true);
  });

  it('rejects pit laps outside the race with a clear message', () => {
    const r = validateStrategy(makeConfig(), { name: 'x', startCompound: 'MEDIUM', stops: [{ lap: 50, compound: 'HARD' }] });
    expect(r.valid).toBe(false);
    expect(r.errors[0].code).toBe('PIT_LAP_OUT_OF_RANGE');
    expect(r.errors[0].message).toContain('between 1 and 49');
    expect(r.errors[0].stopIndex).toBe(0);
    expect(codes({ name: 'x', startCompound: 'MEDIUM', stops: [{ lap: 0, compound: 'HARD' }] })).toContain('PIT_LAP_OUT_OF_RANGE');
  });

  it('rejects unordered and duplicate pit laps', () => {
    const unordered: Strategy = { name: 'x', startCompound: 'SOFT', stops: [{ lap: 30, compound: 'MEDIUM' }, { lap: 20, compound: 'HARD' }] };
    const r = validateStrategy(makeConfig(), unordered);
    expect(r.errors.map((e) => e.code)).toContain('PIT_LAPS_NOT_ORDERED');
    expect(r.errors.find((e) => e.code === 'PIT_LAPS_NOT_ORDERED')?.message).toMatch(/increasing lap order/);
    const dup: Strategy = { name: 'x', startCompound: 'SOFT', stops: [{ lap: 20, compound: 'MEDIUM' }, { lap: 20, compound: 'HARD' }] };
    expect(validateStrategy(makeConfig(), dup).errors[0].message).toMatch(/duplicates/);
  });

  it('rejects non-integer pit laps', () => {
    expect(codes({ name: 'x', startCompound: 'SOFT', stops: [{ lap: 12.5, compound: 'HARD' }] })).toContain('PIT_LAP_NOT_INTEGER');
  });

  it('rejects compounds not allowed for the category', () => {
    const gt3 = makeGT3Config();
    const s: Strategy = { name: 'x', startCompound: 'INTERMEDIATE', stops: [{ lap: 20, compound: 'MEDIUM' }] };
    const r = validateStrategy(gt3, s);
    expect(r.errors.map((e) => e.code)).toContain('COMPOUND_NOT_ALLOWED');
    expect(r.errors[0].message).toContain('not available in GT3');
    const atStop: Strategy = { name: 'x', startCompound: 'MEDIUM', stops: [{ lap: 20, compound: 'INTERMEDIATE' }] };
    expect(validateStrategy(gt3, atStop).errors[0]).toMatchObject({ code: 'COMPOUND_NOT_ALLOWED', stopIndex: 0 });
  });

  it('rejects unknown compound strings', () => {
    const s = { name: 'x', startCompound: 'SUPERSOFT', stops: [] } as unknown as Strategy;
    expect(codes(s)).toContain('UNKNOWN_COMPOUND');
  });

  it('enforces the F1 dry two-compound rule', () => {
    const single: Strategy = { name: 'x', startCompound: 'MEDIUM', stops: [{ lap: 25, compound: 'MEDIUM' }] };
    const r = validateStrategy(makeConfig(), single);
    expect(r.twoCompoundRule).toEqual({ applies: true, satisfied: false, dryCompoundsUsed: ['MEDIUM'] });
    expect(r.errors.map((e) => e.code)).toContain('TWO_COMPOUND_RULE');
    expect(codes({ name: 'x', startCompound: 'HARD', stops: [] })).toContain('TWO_COMPOUND_RULE');
  });

  it('waives the two-compound rule in wet races, with wet tyres, and in GT3', () => {
    const single: Strategy = { name: 'x', startCompound: 'MEDIUM', stops: [{ lap: 25, compound: 'MEDIUM' }] };
    const mixed = makeConfig({ conditions: [{ fromLap: 1, toLap: 5, condition: 'damp' }] });
    expect(twoCompoundRuleStatus(mixed, single).applies).toBe(false);
    const withInters: Strategy = { name: 'x', startCompound: 'INTERMEDIATE', stops: [{ lap: 25, compound: 'MEDIUM' }] };
    expect(twoCompoundRuleStatus(makeConfig(), withInters)).toMatchObject({ applies: false, satisfied: true });
    expect(twoCompoundRuleStatus(makeGT3Config({ refuelling: false, fuelLoadKg: 200 }), single).applies).toBe(false);
  });

  it('enforces mandatory pit stops', () => {
    const gt3 = makeGT3Config({ refuelling: false, fuelLoadKg: 200 });
    const r = validateStrategy(gt3, { name: 'x', startCompound: 'MEDIUM', stops: [] });
    expect(r.errors.map((e) => e.code)).toContain('MIN_PIT_STOPS');
    expect(r.errors.find((e) => e.code === 'MIN_PIT_STOPS')?.message).toContain('1 mandatory pit stop');
  });

  it('rejects stints longer than the fuel range when refuelling', () => {
    const gt3 = makeGT3Config(); // range 30 laps
    const r = validateStrategy(gt3, { name: 'x', startCompound: 'MEDIUM', stops: [{ lap: 25, compound: 'MEDIUM' }] });
    expect(r.errors.find((e) => e.code === 'STINT_EXCEEDS_FUEL')?.message).toContain('Stint 2 (35 laps)');
    const ok = validateStrategy(gt3, { name: 'x', startCompound: 'MEDIUM', stops: [{ lap: 20, compound: 'MEDIUM' }, { lap: 40, compound: 'SOFT' }] });
    expect(ok.valid).toBe(true);
  });

  it('warns about stints far past the cliff and mismatched conditions', () => {
    const longSoft: Strategy = { name: 'x', startCompound: 'SOFT', stops: [{ lap: 40, compound: 'MEDIUM' }] };
    const r = validateStrategy(makeConfig(), longSoft);
    expect(r.valid).toBe(true);
    expect(r.warnings.map((w) => w.code)).toContain('STINT_PAST_CLIFF');
    const wetInDry: Strategy = { name: 'x', startCompound: 'WET', stops: [{ lap: 25, compound: 'MEDIUM' }] };
    expect(validateStrategy(makeConfig(), wetInDry).warnings.map((w) => w.code)).toContain('COMPOUND_CONDITION_MISMATCH');
  });
});

describe('race config validation', () => {
  it('accepts the fixture', () => {
    expect(validateRaceConfig(makeConfig())).toEqual([]);
  });

  it('flags bad parameters', () => {
    const issues = validateRaceConfig(
      makeConfig({ laps: 1, baseLapTime: 5, scProbability: 1.5, scWindowStart: 30, scWindowEnd: 10, pitLaneLoss: -1 }),
    ).map((i) => i.code);
    expect(issues).toEqual(
      expect.arrayContaining(['CONFIG_LAPS', 'CONFIG_LAP_TIME', 'CONFIG_PROBABILITY', 'CONFIG_SC_WINDOW', 'CONFIG_PIT_LOSS']),
    );
  });

  it('flags insufficient fuel without refuelling', () => {
    const issues = validateRaceConfig(makeConfig({ fuelLoadKg: 50 }));
    expect(issues[0].code).toBe('CONFIG_FUEL_SHORT');
    expect(issues[0].message).toContain('not enough for 50 laps');
  });

  it('requires a positive refuel rate when refuelling', () => {
    expect(validateRaceConfig(makeGT3Config({ refuelRateKgPerSec: 0 })).map((i) => i.code)).toContain('CONFIG_REFUEL_RATE');
  });
});
