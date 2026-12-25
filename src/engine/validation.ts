import { getCompoundSpec, isCompound, isCompoundAllowed, isDryCompound } from './compounds';
import { fuelForLaps, fuelRangeLaps } from './fuel';
import { conditionAtLap, isDryRace } from './simulate';
import { effectiveCliffAge } from './tyre';
import type {
  Compound,
  RaceConfig,
  Strategy,
  TwoCompoundRuleStatus,
  ValidationIssue,
  ValidationResult,
} from './types';

const COMPOUND_LABEL: Record<Compound, string> = {
  SOFT: 'Soft',
  MEDIUM: 'Medium',
  HARD: 'Hard',
  INTERMEDIATE: 'Intermediate',
  WET: 'Wet',
};

export function compoundSequence(strategy: Strategy): Compound[] {
  return [strategy.startCompound, ...strategy.stops.map((s) => s.compound)];
}

/** F1 sporting rule: in a dry race, at least two different dry compounds must be used. */
export function twoCompoundRuleStatus(config: RaceConfig, strategy: Strategy): TwoCompoundRuleStatus {
  const seq = compoundSequence(strategy);
  const dryCompoundsUsed = [...new Set(seq.filter(isDryCompound))];
  const usedWetTyres = seq.some((c) => !isDryCompound(c));
  const applies = config.category === 'F1' && isDryRace(config) && !usedWetTyres;
  return { applies, satisfied: !applies || dryCompoundsUsed.length >= 2, dryCompoundsUsed };
}

/** Validate race/track parameters. */
export function validateRaceConfig(config: RaceConfig): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const push = (code: string, message: string) => issues.push({ code, message });
  if (!Number.isInteger(config.laps) || config.laps < 2 || config.laps > 500)
    push('CONFIG_LAPS', 'Race laps must be a whole number between 2 and 500.');
  if (!(config.baseLapTime > 10 && config.baseLapTime < 1000))
    push('CONFIG_LAP_TIME', 'Base lap time must be between 10 s and 1000 s.');
  if (!(config.pitLaneLoss >= 0)) push('CONFIG_PIT_LOSS', 'Pit-lane loss cannot be negative.');
  if (!(config.stationaryTime >= 0)) push('CONFIG_STATIONARY', 'Stationary time cannot be negative.');
  if (!(config.fuelLoadKg >= 0) || !(config.fuelBurnKgPerLap >= 0) || !(config.fuelEffectPerKg >= 0))
    push('CONFIG_FUEL', 'Fuel load, burn rate and fuel effect must be non-negative.');
  if (config.refuelling && !(config.refuelRateKgPerSec > 0))
    push('CONFIG_REFUEL_RATE', 'Refuelling rate must be greater than zero when refuelling is enabled.');
  if (!config.refuelling && fuelForLaps(config, config.laps) > config.fuelLoadKg + 1e-6)
    push(
      'CONFIG_FUEL_SHORT',
      `Fuel load ${config.fuelLoadKg.toFixed(1)} kg is not enough for ${config.laps} laps ` +
        `(${fuelForLaps(config, config.laps).toFixed(1)} kg needed) and refuelling is disabled.`,
    );
  if (!(config.degMultiplier >= 0)) push('CONFIG_DEG', 'Degradation multiplier cannot be negative.');
  for (const [key, label] of [
    ['scProbability', 'Safety Car probability'],
    ['vscProbability', 'VSC probability'],
  ] as const) {
    if (!(config[key] >= 0 && config[key] <= 1)) push('CONFIG_PROBABILITY', `${label} must be between 0 and 1.`);
  }
  if (config.scWindowStart > config.scWindowEnd)
    push('CONFIG_SC_WINDOW', 'Safety Car window start must not be after the window end.');
  return issues;
}

/**
 * Validate a strategy against a race configuration.
 * Errors make a strategy illegal or impossible; warnings flag questionable choices.
 */
export function validateStrategy(config: RaceConfig, strategy: Strategy): ValidationResult {
  const errors: ValidationIssue[] = [];
  const warnings: ValidationIssue[] = [];

  if (!isCompound(strategy.startCompound)) {
    errors.push({ code: 'UNKNOWN_COMPOUND', message: `Unknown starting compound "${String(strategy.startCompound)}".` });
  } else if (!isCompoundAllowed(config.category, strategy.startCompound)) {
    errors.push({
      code: 'COMPOUND_NOT_ALLOWED',
      message: `${COMPOUND_LABEL[strategy.startCompound]} tyres are not available in ${config.category}.`,
    });
  }

  let prevLap = 0;
  strategy.stops.forEach((stop, i) => {
    const n = i + 1;
    if (!Number.isInteger(stop.lap)) {
      errors.push({ code: 'PIT_LAP_NOT_INTEGER', message: `Pit stop ${n}: lap must be a whole number.`, stopIndex: i });
    } else if (stop.lap < 1 || stop.lap > config.laps - 1) {
      errors.push({
        code: 'PIT_LAP_OUT_OF_RANGE',
        message: `Pit stop ${n}: lap ${stop.lap} is outside the race (must be between 1 and ${config.laps - 1}).`,
        stopIndex: i,
      });
    } else if (stop.lap <= prevLap) {
      errors.push({
        code: 'PIT_LAPS_NOT_ORDERED',
        message:
          stop.lap === prevLap
            ? `Pit stop ${n}: lap ${stop.lap} duplicates the previous stop.`
            : `Pit stop ${n}: lap ${stop.lap} comes before the previous stop on lap ${prevLap}; stops must be in increasing lap order.`,
        stopIndex: i,
      });
    }
    if (Number.isFinite(stop.lap)) prevLap = Math.max(prevLap, stop.lap);

    if (!isCompound(stop.compound)) {
      errors.push({ code: 'UNKNOWN_COMPOUND', message: `Pit stop ${n}: unknown compound "${String(stop.compound)}".`, stopIndex: i });
    } else if (!isCompoundAllowed(config.category, stop.compound)) {
      errors.push({
        code: 'COMPOUND_NOT_ALLOWED',
        message: `Pit stop ${n}: ${COMPOUND_LABEL[stop.compound]} tyres are not available in ${config.category}.`,
        stopIndex: i,
      });
    }
  });

  if (strategy.stops.length < config.minPitStops) {
    errors.push({
      code: 'MIN_PIT_STOPS',
      message: `At least ${config.minPitStops} mandatory pit stop${config.minPitStops === 1 ? '' : 's'} required (strategy has ${strategy.stops.length}).`,
    });
  }

  const rule = twoCompoundRuleStatus(config, strategy);
  if (!rule.satisfied) {
    errors.push({
      code: 'TWO_COMPOUND_RULE',
      message: 'F1 dry-race rule: at least two different dry compounds (Soft/Medium/Hard) must be used.',
    });
  }

  // Stint-level checks (only meaningful when the stop list is structurally valid).
  const structurallyValid = errors.every((e) => !e.code.startsWith('PIT_LAP') && e.code !== 'UNKNOWN_COMPOUND');
  if (structurallyValid) {
    const bounds = [0, ...strategy.stops.map((s) => s.lap), config.laps];
    const seq = compoundSequence(strategy);
    const range = fuelRangeLaps(config);
    for (let i = 0; i < seq.length; i++) {
      const start = bounds[i] + 1;
      const end = bounds[i + 1];
      const length = end - start + 1;
      if (config.refuelling && length > range) {
        errors.push({
          code: 'STINT_EXCEEDS_FUEL',
          message: `Stint ${i + 1} (${length} laps) exceeds the fuel range of ${range} laps on a full tank.`,
          stopIndex: i > 0 ? i - 1 : undefined,
        });
      }
      const compound = seq[i];
      const spec = getCompoundSpec(config.category, compound);
      const cliff = effectiveCliffAge(spec, conditionAtLap(config, start), config.degMultiplier);
      if (length > cliff + 4) {
        warnings.push({
          code: 'STINT_PAST_CLIFF',
          message: `Stint ${i + 1} on ${COMPOUND_LABEL[compound]} runs ${length} laps, well past the ~${Math.round(cliff)}-lap cliff.`,
          stopIndex: i > 0 ? i - 1 : undefined,
        });
      }
      let mismatched = 0;
      for (let lap = start; lap <= end; lap++) {
        const cond = conditionAtLap(config, lap);
        if ((cond === 'dry' && !spec.dry) || (cond !== 'dry' && spec.dry)) mismatched++;
      }
      if (mismatched > length / 2) {
        warnings.push({
          code: 'COMPOUND_CONDITION_MISMATCH',
          message: `Stint ${i + 1}: ${COMPOUND_LABEL[compound]} tyres are unsuited to the track conditions for most of the stint.`,
          stopIndex: i > 0 ? i - 1 : undefined,
        });
      }
    }
  }

  for (const issue of validateRaceConfig(config)) errors.push(issue);

  return { valid: errors.length === 0, errors, warnings, twoCompoundRule: rule };
}
