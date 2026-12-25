import { describe, expect, it } from 'vitest';
import { simulateStrategy } from '../simulate';
import { calculateUndercut } from '../undercut';
import type { Strategy } from '../types';
import { makeConfig, oneStop, twoStop } from './fixtures';

describe('undercut / overcut calculator', () => {
  const config = makeConfig({ degMultiplier: 1.3 });

  it('evaluates offsets -3..+3 around the rival stop', () => {
    const r = calculateUndercut(config, oneStop, oneStop);
    expect(r.rivalPitLap).toBe(22);
    expect(r.options.map((o) => o.offset)).toEqual([-3, -2, -1, 0, 1, 2, 3]);
    expect(r.options.map((o) => o.pitLap)).toEqual([19, 20, 21, 22, 23, 24, 25]);
    expect(r.decisionLap).toBe(18);
    expect(r.evaluationLap).toBe(27);
  });

  it('mirroring an identical rival gains exactly zero', () => {
    const r = calculateUndercut(config, oneStop, oneStop);
    const mirror = r.options.find((o) => o.offset === 0)!;
    expect(mirror.timeGained).toBeCloseTo(0, 9);
    expect(mirror.gapDelta).toBe(0);
  });

  it('matches a manual window computation', () => {
    const r = calculateUndercut(config, oneStop, oneStop);
    const opt = r.options.find((o) => o.offset === -2)!;
    const rival = simulateStrategy(config, oneStop);
    const ours = simulateStrategy(config, { ...oneStop, stops: [{ lap: 20, compound: 'HARD' }] });
    const window = (s: typeof rival) => s.laps[r.evaluationLap - 1].cumulativeTime - s.laps[r.decisionLap - 1].cumulativeTime;
    expect(opt.timeGained).toBeCloseTo(window(rival) - window(ours), 9);
  });

  it('recommends the undercut when the rival degrades faster and warms tyres slowly', () => {
    const r = calculateUndercut(config, oneStop, oneStop, { rivalDegMultiplier: 1.4, rivalOutLapDelta: 0.8, currentGap: 0.5 });
    expect(r.recommendation).toBe('UNDERCUT');
    expect(r.best!.offset).toBeLessThan(0);
    expect(r.undercutGain!).toBeGreaterThan(0);
    expect(r.best!.gainsPosition).toBe(true);
    expect(r.best!.finalGap).toBeLessThan(0);
    expect(r.summary).toMatch(/Undercut: box \d laps? earlier/);
  });

  it('recommends the overcut when our old tyres are still faster than the new harder compound', () => {
    const lowDeg = makeConfig({ degMultiplier: 0.3 });
    const r = calculateUndercut(lowDeg, oneStop, oneStop, { rivalOutLapDelta: 1 });
    expect(r.recommendation).toBe('OVERCUT');
    expect(r.best!.offset).toBeGreaterThan(0);
    expect(r.overcutGain!).toBeGreaterThan(0);
  });

  it('reports finalGap = currentGap - timeGained', () => {
    const r = calculateUndercut(config, oneStop, oneStop, { currentGap: 3, rivalDegMultiplier: 1.2 });
    for (const o of r.options) expect(o.finalGap).toBeCloseTo(3 - o.timeGained, 9);
  });

  it('skips offsets that would break stop ordering', () => {
    const tight: Strategy = { name: 't', startCompound: 'SOFT', stops: [{ lap: 12, compound: 'MEDIUM' }, { lap: 14, compound: 'HARD' }] };
    const r = calculateUndercut(config, tight, tight, { stopIndex: 1 });
    expect(r.options.every((o) => o.pitLap > 12)).toBe(true);
    expect(r.options.map((o) => o.offset)).toEqual([-1, 0, 1, 2, 3]);
  });

  it('returns NONE when a strategy lacks the contested stop', () => {
    const noStop: Strategy = { name: 'n', startCompound: 'HARD', stops: [] };
    expect(calculateUndercut(config, noStop, oneStop).recommendation).toBe('NONE');
    expect(calculateUndercut(config, oneStop, twoStop, { stopIndex: 1 }).recommendation).toBe('NONE');
  });

  it('supports a custom offset range', () => {
    const r = calculateUndercut(config, oneStop, oneStop, { maxOffset: 1 });
    expect(r.options.map((o) => o.offset)).toEqual([-1, 0, 1]);
  });
});
