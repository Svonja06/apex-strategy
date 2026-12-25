import { describe, expect, it } from 'vitest';
import {
  adaptStrategyToEvents,
  compareMonteCarlo,
  MAX_RUNS,
  runMonteCarlo,
  sampleRaceEvents,
} from '../monteCarlo';
import { gaussian, hashSeed, mulberry32, randomInt } from '../random';
import { histogram, mean, percentile, percentileSorted, stdDev, summarize } from '../stats';
import { makeConfig, oneStop, twoStop } from './fixtures';

describe('seeded random utilities', () => {
  it('mulberry32 is deterministic and in [0, 1)', () => {
    const a = mulberry32(123);
    const b = mulberry32(123);
    for (let i = 0; i < 1000; i++) {
      const x = a();
      expect(x).toBe(b());
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThan(1);
    }
  });

  it('hashSeed separates streams', () => {
    expect(hashSeed(1, 2, 3)).toBe(hashSeed(1, 2, 3));
    expect(hashSeed(1, 2, 3)).not.toBe(hashSeed(1, 2, 4));
    expect(hashSeed(1, 2)).not.toBe(hashSeed(2, 1));
  });

  it('gaussian has roughly zero mean and unit variance', () => {
    const rng = mulberry32(99);
    const xs = Array.from({ length: 20000 }, () => gaussian(rng));
    expect(Math.abs(mean(xs))).toBeLessThan(0.03);
    expect(stdDev(xs)).toBeGreaterThan(0.97);
    expect(stdDev(xs)).toBeLessThan(1.03);
  });

  it('randomInt is inclusive', () => {
    const rng = mulberry32(5);
    const seen = new Set<number>();
    for (let i = 0; i < 500; i++) seen.add(randomInt(rng, 3, 5));
    expect([...seen].sort()).toEqual([3, 4, 5]);
    expect(randomInt(rng, 7, 7)).toBe(7);
  });
});

describe('statistics', () => {
  it('computes interpolated percentiles', () => {
    const xs = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
    expect(percentileSorted(xs, 0)).toBe(1);
    expect(percentileSorted(xs, 100)).toBe(10);
    expect(percentileSorted(xs, 50)).toBeCloseTo(5.5);
    expect(percentile([10, 1, 5], 50)).toBe(5);
    expect(percentileSorted(xs, 10)).toBeCloseTo(1.9);
    expect(percentileSorted([], 50)).toBeNaN();
  });

  it('summarises a distribution', () => {
    const s = summarize([4, 2, 8, 6]);
    expect(s).toMatchObject({ runs: 4, mean: 5, min: 2, max: 8, p50: 5 });
    expect(s.std).toBeCloseTo(Math.sqrt(20 / 3));
    expect(s.p10).toBeLessThan(s.p50);
    expect(s.p90).toBeGreaterThan(s.p50);
  });

  it('builds a shared histogram', () => {
    const bins = histogram([[0, 1, 2, 3], [3, 3, 3]], 3);
    expect(bins).toHaveLength(3);
    expect(bins.reduce((n, b) => n + b.counts[0], 0)).toBe(4);
    expect(bins[2].counts[1]).toBe(3);
    expect(histogram([[]], 3)).toEqual([]);
    expect(histogram([[5, 5]], 2)[0].from).toBeCloseTo(4.5);
  });
});

describe('Monte Carlo simulation', () => {
  const config = makeConfig();

  it('same seed gives identical results', () => {
    const a = runMonteCarlo(config, oneStop, { runs: 300, seed: 42 });
    const b = runMonteCarlo(config, oneStop, { runs: 300, seed: 42 });
    expect(a.samples).toEqual(b.samples);
    expect(a.summary).toEqual(b.summary);
    const c1 = compareMonteCarlo(config, oneStop, twoStop, { runs: 300, seed: 7 });
    const c2 = compareMonteCarlo(config, oneStop, twoStop, { runs: 300, seed: 7 });
    expect(c1).toEqual(c2);
  });

  it('different seeds give different samples', () => {
    const a = runMonteCarlo(config, oneStop, { runs: 200, seed: 1 });
    const b = runMonteCarlo(config, oneStop, { runs: 200, seed: 2 });
    expect(a.samples).not.toEqual(b.samples);
  });

  it('reports ordered percentiles and real variance', () => {
    const r = runMonteCarlo(config, oneStop, { runs: 1000, seed: 3 });
    expect(r.summary.runs).toBe(1000);
    expect(r.summary.p10).toBeLessThan(r.summary.p50);
    expect(r.summary.p50).toBeLessThan(r.summary.p90);
    expect(r.summary.min).toBeLessThanOrEqual(r.summary.p10);
    expect(r.summary.max).toBeGreaterThanOrEqual(r.summary.p90);
    expect(r.summary.std).toBeGreaterThan(0);
  });

  it('Safety Car frequency tracks the configured probability', () => {
    const r = runMonteCarlo(makeConfig({ scProbability: 0.4, vscProbability: 0 }), oneStop, { runs: 2000, seed: 11 });
    expect(r.safetyCarRuns / 2000).toBeGreaterThan(0.36);
    expect(r.safetyCarRuns / 2000).toBeLessThan(0.44);
    expect(r.vscRuns).toBe(0);
  });

  it('collapses to the deterministic time with no noise and no neutralisations', () => {
    const quiet = makeConfig({ scProbability: 0, vscProbability: 0, lapTimeNoise: 0, pitStopNoise: 0 });
    const r = runMonteCarlo(quiet, oneStop, { runs: 50, seed: 9 });
    expect(r.summary.std).toBeCloseTo(0, 9);
    expect(r.summary.p10).toBeCloseTo(r.summary.p90, 9);
  });

  it('win probabilities are complementary and favour the clearly faster strategy', () => {
    const slow = { ...oneStop, name: 'slow', stops: [{ lap: 5, compound: 'HARD' as const }] };
    const c = compareMonteCarlo(config, oneStop, slow, { runs: 500, seed: 21 });
    expect(c.winProbabilityA + c.winProbabilityB).toBeCloseTo(1, 12);
    expect(c.winProbabilityA).toBeGreaterThan(0.8);
    expect(c.meanDelta).toBeGreaterThan(0);
    expect(c.deltas).toHaveLength(500);
  });

  it('identical strategies split the win probability evenly in expectation', () => {
    const c = compareMonteCarlo(config, oneStop, oneStop, { runs: 2000, seed: 5 });
    expect(c.winProbabilityA).toBeGreaterThan(0.44);
    expect(c.winProbabilityA).toBeLessThan(0.56);
  });

  it('compareMonteCarlo strategy A matches the single-strategy run (common random numbers)', () => {
    const single = runMonteCarlo(config, twoStop, { runs: 200, seed: 77 });
    const c = compareMonteCarlo(config, twoStop, oneStop, { runs: 200, seed: 77 });
    expect(c.a.samples).toEqual(single.samples);
  });

  it('clamps the number of runs', () => {
    expect(runMonteCarlo(config, oneStop, { runs: 0, seed: 1 }).summary.runs).toBe(1);
    expect(MAX_RUNS).toBeGreaterThanOrEqual(10000);
  });

  it('runs 1000 races quickly', () => {
    const t0 = performance.now();
    compareMonteCarlo(config, oneStop, twoStop, { runs: 1000, seed: 1 });
    expect(performance.now() - t0).toBeLessThan(3000);
  });
});

describe('race event sampling and opportunistic pitting', () => {
  const config = makeConfig({ scProbability: 1, vscProbability: 1, scWindowStart: 10, scWindowEnd: 20 });

  it('samples events inside the window, non-overlapping', () => {
    const rng = mulberry32(1);
    for (let i = 0; i < 200; i++) {
      const events = sampleRaceEvents(config, rng);
      expect(events.length).toBeGreaterThanOrEqual(1);
      for (const e of events) {
        expect(e.startLap).toBeGreaterThanOrEqual(10);
        expect(e.startLap).toBeLessThanOrEqual(20);
        expect(e.endLap).toBeGreaterThanOrEqual(e.startLap);
      }
      if (events.length === 2) expect(events[0].endLap).toBeLessThan(events[1].startLap);
    }
  });

  it('never samples events when probabilities are zero', () => {
    const rng = mulberry32(1);
    const quiet = makeConfig({ scProbability: 0, vscProbability: 0 });
    for (let i = 0; i < 50; i++) expect(sampleRaceEvents(quiet, rng)).toEqual([]);
  });

  it('moves the next stop into a nearby Safety Car', () => {
    const adapted = adaptStrategyToEvents(config, oneStop, [{ type: 'SC', startLap: 18, endLap: 21 }], 6);
    expect(adapted.stops[0].lap).toBe(18);
  });

  it('ignores neutralisations outside the reaction window', () => {
    const adapted = adaptStrategyToEvents(config, oneStop, [{ type: 'SC', startLap: 5, endLap: 8 }], 6);
    expect(adapted.stops[0].lap).toBe(22);
  });

  it('does not move a stop already inside the neutralisation', () => {
    const adapted = adaptStrategyToEvents(config, oneStop, [{ type: 'SC', startLap: 20, endLap: 23 }], 6);
    expect(adapted.stops[0].lap).toBe(22);
  });
});
