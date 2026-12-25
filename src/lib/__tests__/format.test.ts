import { describe, expect, it } from 'vitest';
import { slugify } from '../download';
import { formatDelta, formatLapTime, formatNumber, formatPercent, formatRaceTime } from '../format';

describe('format helpers', () => {
  it('formats lap times with millisecond precision', () => {
    expect(formatLapTime(94.512)).toBe('1:34.512');
    expect(formatLapTime(60.005)).toBe('1:00.005');
    expect(formatLapTime(NaN)).toBe('--');
  });

  it('formats race times with hours when >= 1 hour', () => {
    expect(formatRaceTime(5582.41)).toBe('1:33:02.410');
    expect(formatRaceTime(125.5)).toBe('2:05.500');
    expect(formatRaceTime(Infinity)).toBe('--');
  });

  it('formats signed deltas and clamps near-zero to ±', () => {
    expect(formatDelta(1.234)).toBe('+1.234s');
    expect(formatDelta(-2.5, 2)).toBe('−2.50s');
    expect(formatDelta(0.0001, 3)).toBe('±0.000s');
  });

  it('formats percentages and fixed numbers', () => {
    expect(formatPercent(0.625, 1)).toBe('62.5%');
    expect(formatNumber(12.345, 2)).toBe('12.35');
  });

  it('slugifies filenames safely', () => {
    expect(slugify('Two-stop S-M-H (Bahrain)')).toBe('two-stop-s-m-h-bahrain');
    expect(slugify('   ')).toBe('export');
  });
});
