import { describe, expect, it } from 'vitest';
import { parseCompound } from '../compounds';
import {
  BUNDLE_FORMAT,
  csvEscape,
  parseCSV,
  parseStrategyJSON,
  resultsToJSON,
  serializeBundle,
  serializeStrategy,
  STRATEGY_FORMAT,
  TELEMETRY_HEADER,
  telemetryToCSV,
  toCSV,
} from '../serialization';
import { simulateStrategy } from '../simulate';
import { makeConfig, oneStop, twoStop } from './fixtures';

describe('JSON serialization', () => {
  it('round-trips a strategy file', () => {
    const json = serializeStrategy(twoStop, 'F1');
    const data = JSON.parse(json);
    expect(data.format).toBe(STRATEGY_FORMAT);
    expect(data.version).toBe(1);
    const parsed = parseStrategyJSON(json);
    expect(parsed).toEqual({ ok: true, strategies: [twoStop], category: 'F1' });
  });

  it('round-trips a bundle with config', () => {
    const config = makeConfig();
    const json = serializeBundle(config, [oneStop, twoStop]);
    expect(JSON.parse(json).format).toBe(BUNDLE_FORMAT);
    const parsed = parseStrategyJSON(json);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.strategies).toEqual([oneStop, twoStop]);
      expect(parsed.config).toEqual(config);
      expect(parsed.category).toBe('F1');
    }
  });

  it('accepts bare strategy objects, arrays and lenient compound names', () => {
    const bare = parseStrategyJSON(JSON.stringify({ name: 'Bare', startCompound: 'soft', stops: [{ lap: '20', compound: 'H' }] }));
    expect(bare).toEqual({ ok: true, strategies: [{ name: 'Bare', startCompound: 'SOFT', stops: [{ lap: 20, compound: 'HARD' }] }] });
    const arr = parseStrategyJSON(JSON.stringify([oneStop, { startCompound: 'Inter' }]));
    expect(arr.ok && arr.strategies[1]).toEqual({ name: 'Imported strategy', startCompound: 'INTERMEDIATE', stops: [] });
  });

  it('rejects malformed input with clear errors', () => {
    const cases: [string, RegExp][] = [
      ['{not json', /Invalid JSON/],
      ['42', /Expected a JSON object/],
      ['[]', /No strategies/],
      [JSON.stringify({ startCompound: 'SUPERSOFT' }), /startCompound/],
      [JSON.stringify({ startCompound: 'SOFT', stops: 'x' }), /"stops" must be an array/],
      [JSON.stringify({ startCompound: 'SOFT', stops: [{ lap: 'abc', compound: 'HARD' }] }), /invalid "lap"/],
      [JSON.stringify({ startCompound: 'SOFT', stops: [{ lap: 3, compound: 'PURPLE' }] }), /unknown compound "PURPLE"/],
      [JSON.stringify({ format: BUNDLE_FORMAT, strategies: [] }), /no strategies/],
      [JSON.stringify({ format: STRATEGY_FORMAT, version: 99, strategy: oneStop }), /Unsupported file version 99/],
    ];
    for (const [text, re] of cases) {
      const r = parseStrategyJSON(text);
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.error).toMatch(re);
    }
  });

  it('ignores an invalid config in a bundle but keeps strategies', () => {
    const r = parseStrategyJSON(JSON.stringify({ format: BUNDLE_FORMAT, version: 1, config: { category: 'F1' }, strategies: [oneStop] }));
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.config).toBeUndefined();
  });

  it('exports full simulation results as JSON', () => {
    const config = makeConfig();
    const res = simulateStrategy(config, oneStop);
    const data = JSON.parse(resultsToJSON(config, [res], { note: 'x' }));
    expect(data.format).toBe('apex-strategy/results');
    expect(data.results[0].laps).toHaveLength(config.laps);
    expect(data.results[0].totalTime).toBeCloseTo(res.totalTime);
    expect(data.note).toBe('x');
  });
});

describe('CSV serialization', () => {
  it('escapes fields per RFC 4180', () => {
    expect(csvEscape('plain')).toBe('plain');
    expect(csvEscape('a,b')).toBe('"a,b"');
    expect(csvEscape('say "hi"')).toBe('"say ""hi"""');
    expect(csvEscape('line\nbreak')).toBe('"line\nbreak"');
    expect(csvEscape(null)).toBe('');
    expect(csvEscape(3)).toBe('3');
    expect(csvEscape(1.23456)).toBe('1.235');
    expect(csvEscape(Number.NaN)).toBe('');
  });

  it('round-trips through the parser', () => {
    const rows = [['a', 'b,c', 'd "e"'], ['1', '', 'x\ny']];
    expect(parseCSV(toCSV(rows))).toEqual(rows);
    expect(parseCSV('a,b\nc,d')).toEqual([['a', 'b'], ['c', 'd']]);
  });

  it('exports lap-by-lap telemetry with a header and one row per lap', () => {
    const config = makeConfig();
    const res = simulateStrategy(config, oneStop);
    const rows = parseCSV(telemetryToCSV(res));
    expect(rows[0]).toEqual([...TELEMETRY_HEADER]);
    expect(rows).toHaveLength(config.laps + 1);
    const inLap = rows[22];
    expect(inLap[1]).toBe('22');
    expect(inLap[3]).toBe('MEDIUM');
    expect(inLap[10]).toBe('1');
    expect(Number(inLap[13])).toBeCloseTo(22.5, 3);
    expect(Number(rows[config.laps][6])).toBeCloseTo(res.totalTime, 2);
  });

  it('concatenates multiple strategies with a strategy column', () => {
    const config = makeConfig();
    const csv = telemetryToCSV([simulateStrategy(config, oneStop), simulateStrategy(config, twoStop)]);
    const rows = parseCSV(csv);
    expect(rows).toHaveLength(2 * config.laps + 1);
    expect(rows[1][0]).toBe(oneStop.name);
    expect(rows[config.laps + 1][0]).toBe(twoStop.name);
  });
});

describe('compound parsing', () => {
  it('maps aliases', () => {
    expect(parseCompound('s')).toBe('SOFT');
    expect(parseCompound(' Medium ')).toBe('MEDIUM');
    expect(parseCompound('inters')).toBe('INTERMEDIATE');
    expect(parseCompound('rain')).toBe('WET');
    expect(parseCompound('C5')).toBeNull();
    expect(parseCompound(3)).toBeNull();
  });
});
