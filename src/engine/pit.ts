import type { NeutralizationType, RaceConfig } from './types';

export interface PitLossInput {
  /** Neutralisation active on the in-lap, if any. */
  event?: NeutralizationType | null;
  /** Fuel added during the stop (refuelling categories). */
  fuelAddedKg?: number;
  /** Random stationary-time perturbation (s), e.g. a slow wheel nut. */
  stationaryNoise?: number;
}

export interface PitLoss {
  pitLaneTime: number;
  stationaryTime: number;
  total: number;
}

/** Multiplier applied to the pit-lane loss under a neutralisation. */
export function pitLaneFactor(config: RaceConfig, event: NeutralizationType | null | undefined): number {
  if (event === 'SC') return config.scPitLossFactor;
  if (event === 'VSC') return config.vscPitLossFactor;
  return 1;
}

/**
 * Pit-stop time loss relative to staying on track.
 * total = pitLaneLoss * neutralisationFactor + stationary, where stationary is the max of tyre-change
 * time, the regulatory minimum and the refuelling time.
 */
export function pitStopLoss(config: RaceConfig, input: PitLossInput = {}): PitLoss {
  const pitLaneTime = config.pitLaneLoss * pitLaneFactor(config, input.event);
  const refuelTime =
    config.refuelling && config.refuelRateKgPerSec > 0 ? (input.fuelAddedKg ?? 0) / config.refuelRateKgPerSec : 0;
  const nominal = Math.max(config.stationaryTime, config.minStationaryTime, refuelTime);
  const noise = input.stationaryNoise ?? 0;
  // Regulatory minimum cannot be undercut by luck; noise can only slow a stop below that floor.
  const floor = Math.max(config.minStationaryTime, refuelTime, config.stationaryTime * 0.75);
  const stationaryTime = Math.max(floor, nominal + noise);
  return { pitLaneTime, stationaryTime, total: pitLaneTime + stationaryTime };
}
