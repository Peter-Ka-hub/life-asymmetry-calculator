import Big from 'big.js';
import {
  HUNDRED,
  ONE,
  ZERO,
  isWholeNumber,
  toDecimalString,
  type DecimalValue,
} from './decimal';
import type {
  LimitThreshold,
  OutOfDomainDominance,
  ProbabilityAdvantageDirection,
  ProbabilityThreshold,
  ThresholdDomainStatus,
  UpfrontCostThreshold,
} from './types';

export interface ThresholdScenarioBranch {
  id: string;
  label: string;
  net: DecimalValue;
}

export interface ThresholdTarget {
  optionIds: string[];
  optionNames: string[];
  ev: DecimalValue;
}

/**
 * Computes the single-parameter probability threshold p* for a 2-branch option
 * with two distinct net outcomes against a comparison target EV.
 *
 * Primary branch selection rule:
 * - max(net) > 0 => higher-net branch is primary
 * - max(net) === 0 (and min(net) < 0) => loss branch (< 0) is primary (e.g. T5)
 * - max(net) < 0 => higher-net (smaller-loss) branch is primary (e.g. T4)
 */
export function computeProbabilityThreshold(
  branches: readonly [ThresholdScenarioBranch, ThresholdScenarioBranch],
  target: ThresholdTarget,
): ProbabilityThreshold | null {
  const [branchA, branchB] = branches;
  if (branchA.net.eq(branchB.net)) {
    return null;
  }

  const high = branchA.net.gt(branchB.net) ? branchA : branchB;
  const low = high === branchA ? branchB : branchA;

  const primary = high.net.eq(ZERO) ? low : high;
  const complement = primary === high ? low : high;

  const advantageDirection: ProbabilityAdvantageDirection = primary.net.gt(complement.net)
    ? 'above'
    : 'below';

  // Solve p * primary.net + (1 - p) * complement.net = target.ev
  // => p = (target.ev - complement.net) / (primary.net - complement.net)
  const numerator = target.ev.minus(complement.net);
  const denominator = primary.net.minus(complement.net);

  let inDomain: boolean;
  let outOfDomainDominance: OutOfDomainDominance | null = null;

  if (denominator.gt(ZERO)) {
    inDomain = numerator.gte(ZERO) && numerator.lte(denominator);
    if (!inDomain) {
      // p* < 0 => every p in [0, 100] is above p*; p* > 100 => none is above p*
      outOfDomainDominance = numerator.lt(ZERO) ? 'optionAlwaysBetter' : 'targetAlwaysBetter';
    }
  } else {
    inDomain = numerator.lte(ZERO) && numerator.gte(denominator);
    if (!inDomain) {
      // p* < 0 => no p in [0, 100] is below p*; p* > 100 => every p in [0, 100] is below p*
      outOfDomainDominance = numerator.gt(ZERO) ? 'targetAlwaysBetter' : 'optionAlwaysBetter';
    }
  }

  let thresholdPercent: string | null = null;
  let complementThresholdPercent: string | null = null;

  if (inDomain) {
    let pPercent: DecimalValue;
    if (numerator.eq(ZERO)) {
      pPercent = ZERO;
    } else if (numerator.eq(denominator)) {
      pPercent = HUNDRED;
    } else {
      pPercent = numerator.times(HUNDRED).div(denominator);
    }

    const complementPercent = HUNDRED.minus(pPercent);
    thresholdPercent = toDecimalString(pPercent);
    complementThresholdPercent = toDecimalString(complementPercent);
  }

  const targetOptionId = target.optionIds[0] ?? '';
  const targetOptionName = target.optionNames[0] ?? '';

  return {
    targetOptionId,
    targetOptionName,
    targetOptionIds: [...target.optionIds],
    targetOptionNames: [...target.optionNames],
    targetEv: toDecimalString(target.ev),
    scenarioId: primary.id,
    scenarioLabel: primary.label,
    complementScenarioId: complement.id,
    complementScenarioLabel: complement.label,
    status: inDomain ? 'inDomain' : 'outOfDomain',
    thresholdPercent,
    complementThresholdPercent,
    advantageDirection,
    outOfDomainDominance,
  };
}

/**
 * Computes the upfrontCost* threshold against a target EV.
 * EV(a; U) = (EV(a; U_curr) + U_curr) - U
 * Algebraic tie: U* = U_curr + EV(a) - EV(target)
 * First strict advantage in whole non-negative PLN: largest integer U >= 0 with U < U*.
 */
export function computeUpfrontCostThreshold(
  optionEv: DecimalValue,
  optionUpfrontCost: DecimalValue,
  target: ThresholdTarget,
): UpfrontCostThreshold {
  const algebraicTie = optionUpfrontCost.plus(optionEv.minus(target.ev));
  const tieStatus: ThresholdDomainStatus = algebraicTie.gte(ZERO) ? 'inDomain' : 'outOfDomain';

  let strictAdvantageStatus: ThresholdDomainStatus;
  let firstStrictAdvantagePln: string | null;

  if (algebraicTie.lte(ZERO)) {
    strictAdvantageStatus = 'outOfDomain';
    firstStrictAdvantagePln = null;
  } else {
    const strictInteger = isWholeNumber(algebraicTie)
      ? algebraicTie.minus(ONE)
      : algebraicTie.round(0, Big.roundDown);
    strictAdvantageStatus = 'inDomain';
    firstStrictAdvantagePln = toDecimalString(strictInteger);
  }

  const targetOptionId = target.optionIds[0] ?? '';
  const targetOptionName = target.optionNames[0] ?? '';

  return {
    targetOptionId,
    targetOptionName,
    targetOptionIds: [...target.optionIds],
    targetOptionNames: [...target.optionNames],
    targetEv: toDecimalString(target.ev),
    algebraicTiePln: toDecimalString(algebraicTie),
    tieStatus,
    firstStrictAdvantagePln,
    strictAdvantageStatus,
  };
}

export function computeLimitThresholds(
  maxBudget: DecimalValue | null,
  requiredCash: DecimalValue,
  maxAcceptableLoss: DecimalValue | null,
  worstNetLoss: DecimalValue,
): { budgetLimit: LimitThreshold | null; lossLimit: LimitThreshold | null } {
  const budgetLimit: LimitThreshold | null =
    maxBudget !== null && requiredCash.gt(maxBudget)
      ? {
          currentLimit: toDecimalString(maxBudget),
          requiredLimit: toDecimalString(requiredCash),
          deficit: toDecimalString(maxBudget.minus(requiredCash)),
        }
      : null;

  const lossLimit: LimitThreshold | null =
    maxAcceptableLoss !== null && worstNetLoss.gt(maxAcceptableLoss)
      ? {
          currentLimit: toDecimalString(maxAcceptableLoss),
          requiredLimit: toDecimalString(worstNetLoss),
          deficit: toDecimalString(maxAcceptableLoss.minus(worstNetLoss)),
        }
      : null;

  return { budgetLimit, lossLimit };
}
