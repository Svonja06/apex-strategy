import { describe, expect, it } from 'vitest';
import { analyzePitWindow, reactionCandidates } from '../safetyCar';
import { simulateStrategy } from '../simulate';
import { makeConfig, oneStop } from './fixtures';

describe('Safety Car / VSC pit-window analyser', () => {
  const config = makeConfig();

  it('returns one point per candidate lap', () => {
    const pts = analyzePitWindow(config, oneStop, { type: 'SC' });
    expect(pts).toHaveLength(config.laps - 1);
    expect(pts[0].lap).toBe(1);
    expect(pts.every((p) => p.gain >= 0)).toBe(true);
  });

  it('recommends boxing under a Safety Car close to the planned stop', () => {
    const [p] = analyzePitWindow(config, oneStop, { type: 'SC', fromLap: 19, toLap: 19 });
    expect(p.action).toBe('BOX');
    expect(p.bestStrategy.stops.some((s) => s.lap === 19)).toBe(true);
    const events = [{ type: 'SC' as const, startLap: 19, endLap: 22 }];
    expect(p.stayOutTime).toBeCloseTo(simulateStrategy(config, oneStop, { events }).totalTime, 9);
    expect(p.boxTime).toBeCloseTo(simulateStrategy(config, p.bestStrategy, { events }).totalTime, 9);
    expect(p.gain).toBeCloseTo(p.stayOutTime - p.boxTime, 9);
  });

  it('SC gains exceed VSC gains on the same lap', () => {
    const [sc] = analyzePitWindow(config, oneStop, { type: 'SC', fromLap: 16, toLap: 16 });
    const [vsc] = analyzePitWindow(config, oneStop, { type: 'VSC', fromLap: 16, toLap: 16 });
    expect(vsc.gain).toBeGreaterThan(0);
    expect(sc.gain).toBeGreaterThan(vsc.gain);
  });

  it('stays out when the neutralisation covers the planned stop already', () => {
    const [p] = analyzePitWindow(config, oneStop, { type: 'SC', fromLap: 22, toLap: 22, duration: 3 });
    expect(p.action).toBe('STAY_OUT');
    expect(p.bestStrategy).toBe(oneStop);
  });

  it('generates move-stop and extra-stop candidates', () => {
    const c = reactionCandidates(config, oneStop, 15);
    expect(c).toHaveLength(2);
    expect(c[0].stops).toEqual([{ lap: 15, compound: 'HARD' }]);
    expect(c[1].stops).toEqual([{ lap: 15, compound: 'MEDIUM' }, { lap: 22, compound: 'HARD' }]);
    expect(reactionCandidates(config, oneStop, config.laps)).toEqual([]);
  });

  it('respects the threshold option', () => {
    const pts = analyzePitWindow(config, oneStop, { type: 'VSC', threshold: 1e6 });
    expect(pts.every((p) => p.action === 'STAY_OUT')).toBe(true);
  });
});
