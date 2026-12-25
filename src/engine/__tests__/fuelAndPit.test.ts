import { describe, expect, it } from 'vitest';
import { fuelBurnLapDelta, fuelForLaps, fuelLapDelta, fuelRangeLaps, refuelAmount, startingFuel } from '../fuel';
import { pitLaneFactor, pitStopLoss } from '../pit';
import { makeConfig, makeGT3Config } from './fixtures';

describe('fuel model', () => {
  const config = makeConfig();

  it('computes the fuel mass lap-time penalty', () => {
    expect(fuelLapDelta(config, 100)).toBeCloseTo(3.0);
    expect(fuelLapDelta(config, 0)).toBe(0);
    expect(fuelLapDelta(config, -10)).toBe(0);
  });

  it('computes the per-lap fuel-burn lap-time delta', () => {
    expect(fuelBurnLapDelta(config)).toBeCloseTo(1.8 * 0.03);
  });

  it('computes fuel needed and range', () => {
    expect(fuelForLaps(config, 10)).toBeCloseTo(18);
    expect(fuelRangeLaps(config)).toBe(55);
    expect(fuelRangeLaps(makeConfig({ fuelBurnKgPerLap: 0 }))).toBe(Number.POSITIVE_INFINITY);
  });

  it('starts with the full load without refuelling, just enough with refuelling', () => {
    expect(startingFuel(config, 20)).toBe(100);
    const gt3 = makeGT3Config();
    expect(startingFuel(gt3, 20)).toBeCloseTo(60);
    expect(startingFuel(gt3, 40)).toBe(90); // capped by tank
  });

  it('refuels only what the next stint needs', () => {
    const gt3 = makeGT3Config();
    expect(refuelAmount(gt3, 5, 20)).toBeCloseTo(55);
    expect(refuelAmount(gt3, 80, 20)).toBe(0);
    expect(refuelAmount(gt3, 0, 50)).toBe(90);
    expect(refuelAmount(config, 0, 20)).toBe(0);
  });
});

describe('pit-loss calculation', () => {
  const config = makeConfig();

  it('adds pit-lane loss and stationary time under green flag', () => {
    const loss = pitStopLoss(config);
    expect(loss.pitLaneTime).toBe(20);
    expect(loss.stationaryTime).toBe(2.5);
    expect(loss.total).toBeCloseTo(22.5);
  });

  it('reduces pit-lane loss under SC and VSC', () => {
    expect(pitLaneFactor(config, 'SC')).toBe(0.5);
    expect(pitLaneFactor(config, 'VSC')).toBe(0.6);
    expect(pitLaneFactor(config, null)).toBe(1);
    expect(pitStopLoss(config, { event: 'SC' }).total).toBeCloseTo(12.5);
    expect(pitStopLoss(config, { event: 'VSC' }).total).toBeCloseTo(14.5);
  });

  it('respects the regulatory minimum stationary time', () => {
    const c = makeConfig({ minStationaryTime: 65 });
    expect(pitStopLoss(c).stationaryTime).toBe(65);
    expect(pitStopLoss(c, { stationaryNoise: -10 }).stationaryTime).toBe(65);
  });

  it('uses refuelling time when it exceeds the tyre change', () => {
    const gt3 = makeGT3Config();
    expect(pitStopLoss(gt3, { fuelAddedKg: 60 }).stationaryTime).toBeCloseTo(30);
    expect(pitStopLoss(gt3, { fuelAddedKg: 10 }).stationaryTime).toBeCloseTo(20);
  });

  it('applies stationary noise but never below a sane floor', () => {
    expect(pitStopLoss(config, { stationaryNoise: 1.5 }).stationaryTime).toBeCloseTo(4.0);
    expect(pitStopLoss(config, { stationaryNoise: -5 }).stationaryTime).toBeCloseTo(2.5 * 0.75);
  });
});
