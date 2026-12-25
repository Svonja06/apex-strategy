import { describe, expect, it } from 'vitest';
import { getCompoundSpec } from '../compounds';
import { effectiveCliffAge, tyreDeltaBreakdown, tyreLapDelta } from '../tyre';

const soft = getCompoundSpec('F1', 'SOFT');
const medium = getCompoundSpec('F1', 'MEDIUM');
const hard = getCompoundSpec('F1', 'HARD');

describe('tyre degradation model', () => {
  it('applies a warm-up penalty only on the first lap of a set', () => {
    const first = tyreDeltaBreakdown(medium, 0, 1, 'dry', 1);
    const second = tyreDeltaBreakdown(medium, 1, 2, 'dry', 1);
    expect(first.warmup).toBeCloseTo(medium.warmupPenalty);
    expect(second.warmup).toBe(0);
  });

  it('degrades linearly before the cliff', () => {
    const d5 = tyreLapDelta(medium, 5, 6, 'dry', 1);
    const d10 = tyreLapDelta(medium, 10, 11, 'dry', 1);
    const d15 = tyreLapDelta(medium, 15, 16, 'dry', 1);
    expect(d10 - d5).toBeCloseTo(medium.wearRate * 5, 10);
    expect(d15 - d10).toBeCloseTo(d10 - d5, 10);
    expect(tyreDeltaBreakdown(medium, 15, 16, 'dry', 1).cliff).toBe(0);
  });

  it('accelerates past the cliff (convex lap-time drop-off)', () => {
    const cliff = effectiveCliffAge(soft, 'dry', 1);
    expect(cliff).toBe(soft.cliffAge);
    const deltas = [0, 2, 4, 6].map((k) => tyreLapDelta(soft, cliff + k, cliff + k + 1, 'dry', 1));
    const steps = deltas.slice(1).map((d, i) => d - deltas[i]);
    expect(steps[1]).toBeGreaterThan(steps[0]);
    expect(steps[2]).toBeGreaterThan(steps[1]);
    // quadratic term
    const b = tyreDeltaBreakdown(soft, cliff + 4, cliff + 5, 'dry', 1);
    expect(b.cliff).toBeCloseTo(soft.cliffRate * 16, 10);
  });

  it('reaches the cliff earlier on high-degradation tracks', () => {
    expect(effectiveCliffAge(medium, 'dry', 1.5)).toBeCloseTo(medium.cliffAge / 1.5);
    expect(tyreLapDelta(medium, 20, 21, 'dry', 1.5)).toBeGreaterThan(tyreLapDelta(medium, 20, 21, 'dry', 1));
  });

  it('has no wear with zero degradation multiplier', () => {
    expect(effectiveCliffAge(medium, 'dry', 0)).toBe(Number.POSITIVE_INFINITY);
    expect(tyreLapDelta(medium, 40, 41, 'dry', 0)).toBeCloseTo(medium.gripOffset);
  });

  it('orders compounds: soft fastest when fresh, hard most durable', () => {
    expect(tyreLapDelta(soft, 2, 3, 'dry', 1)).toBeLessThan(tyreLapDelta(medium, 2, 3, 'dry', 1));
    expect(tyreLapDelta(medium, 2, 3, 'dry', 1)).toBeLessThan(tyreLapDelta(hard, 2, 3, 'dry', 1));
    expect(tyreLapDelta(hard, 30, 31, 'dry', 1)).toBeLessThan(tyreLapDelta(soft, 30, 31, 'dry', 1));
  });

  it('penalises slicks on a damp track and inters on a dry track', () => {
    const inter = getCompoundSpec('F1', 'INTERMEDIATE');
    expect(tyreLapDelta(inter, 3, 4, 'damp', 1)).toBeLessThan(tyreLapDelta(medium, 3, 4, 'damp', 1));
    expect(tyreLapDelta(medium, 3, 4, 'dry', 1)).toBeLessThan(tyreLapDelta(inter, 3, 4, 'dry', 1));
    const wet = getCompoundSpec('F1', 'WET');
    expect(tyreLapDelta(wet, 3, 4, 'wet', 1)).toBeLessThan(tyreLapDelta(inter, 3, 4, 'wet', 1));
  });

  it('treats negative wear as fresh', () => {
    expect(tyreLapDelta(medium, -5, 2, 'dry', 1)).toBeCloseTo(tyreLapDelta(medium, 0, 2, 'dry', 1));
  });
});
