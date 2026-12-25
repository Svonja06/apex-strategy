import { describe, expect, it } from 'vitest';
import { mulberry32 } from '../random';
import {
  conditionAtLap,
  eventAtLap,
  gapSeries,
  isDryRace,
  normalizeStops,
  simulateStrategy,
  stintLengths,
  summarizeStints,
} from '../simulate';
import type { Strategy } from '../types';
import { makeConfig, makeGT3Config, oneStop, twoStop } from './fixtures';

describe('stint simulation', () => {
  const config = makeConfig();

  it('produces one telemetry record per lap with consistent cumulative time', () => {
    const res = simulateStrategy(config, oneStop);
    expect(res.laps).toHaveLength(config.laps);
    let sum = 0;
    res.laps.forEach((l, i) => {
      expect(l.lap).toBe(i + 1);
      sum += l.lapTime;
      expect(l.cumulativeTime).toBeCloseTo(sum, 6);
    });
    expect(res.totalTime).toBeCloseTo(sum, 6);
  });

  it('records the pit stop on the in-lap and resets tyre age on the out-lap', () => {
    const res = simulateStrategy(config, oneStop);
    const inLap = res.laps[21];
    const outLap = res.laps[22];
    expect(inLap.pitStop).toBe(true);
    expect(inLap.compound).toBe('MEDIUM');
    expect(inLap.tyreAge).toBe(22);
    expect(inLap.pitLoss).toBeCloseTo(22.5);
    expect(inLap.pitLaneTime).toBe(20);
    expect(inLap.stationaryTime).toBe(2.5);
    expect(outLap.compound).toBe('HARD');
    expect(outLap.tyreAge).toBe(1);
    expect(outLap.stint).toBe(2);
    expect(res.pitStops).toEqual([
      expect.objectContaining({ lap: 22, fromCompound: 'MEDIUM', toCompound: 'HARD', fuelAddedKg: 0, underEvent: null }),
    ]);
  });

  it('burns fuel every lap and gets faster from the lighter car', () => {
    const noDeg = makeConfig({ degMultiplier: 0 });
    const res = simulateStrategy(noDeg, { name: 'x', startCompound: 'MEDIUM', stops: [] });
    expect(res.laps[0].fuelKg).toBeCloseTo(100 - 1.8);
    expect(res.laps[9].fuelKg).toBeCloseTo(100 - 18);
    // with no wear, consecutive laps (after warm-up) differ exactly by the fuel-burn delta
    const diff = res.laps[5].lapTime - res.laps[6].lapTime;
    expect(diff).toBeCloseTo(1.8 * 0.03, 10);
  });

  it('computes lap time as base + fuel + tyre', () => {
    const res = simulateStrategy(config, oneStop);
    for (const l of res.laps.filter((x) => !x.pitStop)) {
      expect(l.lapTime).toBeCloseTo(config.baseLapTime + l.fuelDelta + l.tyreDelta, 10);
    }
  });

  it('summarises stints', () => {
    const res = simulateStrategy(config, twoStop);
    expect(res.stints.map((s) => [s.compound, s.startLap, s.endLap, s.laps])).toEqual([
      ['SOFT', 1, 14, 14],
      ['MEDIUM', 15, 32, 18],
      ['MEDIUM', 33, 50, 18],
    ]);
    expect(summarizeStints(res.laps)).toEqual(res.stints);
    expect(stintLengths(config, twoStop)).toEqual([14, 18, 18]);
  });

  it('a no-stop race on worn tyres eventually falls off the cliff', () => {
    const res = simulateStrategy(config, { name: 'no stop', startCompound: 'SOFT', stops: [] });
    expect(res.laps[45].lapTime).toBeGreaterThan(res.laps[10].lapTime + 3);
  });

  it('normalises stops: sorts, deduplicates and drops out-of-range laps', () => {
    const stops = normalizeStops(config, [
      { lap: 30, compound: 'HARD' },
      { lap: 10, compound: 'SOFT' },
      { lap: 10, compound: 'MEDIUM' },
      { lap: 0, compound: 'HARD' },
      { lap: 50, compound: 'HARD' },
    ]);
    expect(stops.map((s) => s.lap)).toEqual([10, 30]);
  });

  it('applies Safety Car lap times, cheaper stops and reduced wear', () => {
    const events = [{ type: 'SC' as const, startLap: 20, endLap: 23 }];
    const green = simulateStrategy(config, oneStop);
    const sc = simulateStrategy(config, oneStop, { events });
    expect(sc.laps[19].event).toBe('SC');
    expect(sc.laps[19].lapTime).toBeCloseTo(config.baseLapTime * config.scLapTimeFactor);
    expect(sc.laps[21].pitLoss).toBeCloseTo(12.5); // pit on lap 22 under SC
    expect(sc.pitStops[0].underEvent).toBe('SC');
    expect(sc.laps[20].tyreWear).toBeCloseTo(19.25); // 19 green laps + 1 SC lap at 25 % wear
    expect(green.laps[20].tyreWear).toBe(20);
    expect(eventAtLap(events, 24)).toBeNull();
  });

  it('SC takes precedence over an overlapping VSC', () => {
    const events = [
      { type: 'VSC' as const, startLap: 5, endLap: 8 },
      { type: 'SC' as const, startLap: 7, endLap: 9 },
    ];
    expect(eventAtLap(events, 6)).toBe('VSC');
    expect(eventAtLap(events, 7)).toBe('SC');
    expect(eventAtLap(undefined, 7)).toBeNull();
  });

  it('applies rival out-lap delta and degradation multiplier', () => {
    const base = simulateStrategy(config, oneStop);
    const slowOut = simulateStrategy(config, oneStop, { outLapDelta: 1.5 });
    expect(slowOut.laps[22].lapTime - base.laps[22].lapTime).toBeCloseTo(1.5);
    expect(slowOut.laps[0].lapTime).toBeCloseTo(base.laps[0].lapTime); // not on race start
    const highDeg = simulateStrategy(config, oneStop, { degMultiplier: 1.3 });
    expect(highDeg.totalTime).toBeGreaterThan(base.totalTime);
  });

  it('is deterministic without rng and reproducible with a seeded rng', () => {
    expect(simulateStrategy(config, twoStop).totalTime).toBe(simulateStrategy(config, twoStop).totalTime);
    const a = simulateStrategy(config, twoStop, { rng: mulberry32(7) });
    const b = simulateStrategy(config, twoStop, { rng: mulberry32(7) });
    const c = simulateStrategy(config, twoStop, { rng: mulberry32(8) });
    expect(a.totalTime).toBe(b.totalTime);
    expect(a.totalTime).not.toBe(c.totalTime);
  });

  it('refuels in GT3 endurance and sizes stationary time by fuel added', () => {
    const gt3 = makeGT3Config();
    const s: Strategy = { name: 'gt3', startCompound: 'MEDIUM', stops: [{ lap: 20, compound: 'MEDIUM' }, { lap: 40, compound: 'MEDIUM' }] };
    const res = simulateStrategy(gt3, s);
    expect(res.laps[0].fuelKg).toBeCloseTo(60 - 3);
    expect(res.laps[19].fuelKg).toBeCloseTo(60); // emptied then refuelled for 20 laps
    expect(res.pitStops[0].fuelAddedKg).toBeCloseTo(60);
    expect(res.pitStops[0].stationaryTime).toBeCloseTo(30);
    expect(res.laps[res.laps.length - 1].fuelKg).toBeCloseTo(0, 6);
  });

  it('builds a gap series (positive = A ahead)', () => {
    const a = simulateStrategy(config, oneStop);
    const b = simulateStrategy(config, oneStop, { paceOffset: 0.1 });
    const gaps = gapSeries(a, b);
    expect(gaps).toHaveLength(config.laps);
    expect(gaps[9]).toBeCloseTo(1.0);
  });

  it('resolves track condition phases', () => {
    const mixed = makeConfig({ conditions: [{ fromLap: 1, toLap: 10, condition: 'damp' }] });
    expect(conditionAtLap(mixed, 5)).toBe('damp');
    expect(conditionAtLap(mixed, 11)).toBe('dry');
    expect(isDryRace(mixed)).toBe(false);
    expect(isDryRace(config)).toBe(true);
    expect(isDryRace(makeConfig({ baseCondition: 'wet' }))).toBe(false);
    const inter = simulateStrategy(mixed, { name: 'i', startCompound: 'INTERMEDIATE', stops: [{ lap: 10, compound: 'MEDIUM' }] });
    const slick = simulateStrategy(mixed, { name: 's', startCompound: 'SOFT', stops: [{ lap: 10, compound: 'MEDIUM' }] });
    expect(inter.totalTime).toBeLessThan(slick.totalTime);
  });
});
