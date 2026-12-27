import {
  Decimal,
  HALF,
  HUNDRED,
  NEAR_THRESHOLD_PERCENT_POINTS,
  TINY_PROBABILITY_THRESHOLD,
  ZERO,
  maxDecimal,
  minDecimal,
  toDecimalString,
  type DecimalValue,
} from './decimal';
import {
  computeLimitThresholds,
  computeProbabilityThreshold,
  computeUpfrontCostThreshold,
  type ThresholdScenarioBranch,
  type ThresholdTarget,
} from './thresholds';
import type {
  DecisionEvaluation,
  DecisionInput,
  DecisionVerdict,
  ExclusionReason,
  GlRatioResult,
  LossProfileReference,
  NearThresholdReason,
  OpportunityCostStatus,
  OptionEvaluation,
  OptionStatus,
  OptionThresholds,
  ScenarioEvaluation,
} from './types';
import {
  normalizeDecisionTitle,
  validateAndNormalizeDecision,
  type NormalizedOption,
} from './validate';

interface PreliminaryScenario {
  id: string;
  label: string;
  outcome: DecimalValue;
  net: DecimalValue;
  probability: DecimalValue | null;
  isReachable: boolean;
  isTinyPositiveProbability: boolean;
}

interface PreliminaryOption {
  option: NormalizedOption;
  scenarios: PreliminaryScenario[];
  reachableScenarios: PreliminaryScenario[];
  minNet: DecimalValue;
  maxNet: DecimalValue;
  worstAbsoluteNet: DecimalValue;
  requiredCash: DecimalValue;
  worstNetLoss: DecimalValue;
  ev: DecimalValue | null;
  isUncertain: boolean;
  exclusionReasons: ExclusionReason[];
  budgetDeficit: DecimalValue | null;
  lossLimitDeficit: DecimalValue | null;
  status: OptionStatus;
  isFeasibleConfirmed: boolean;
}

function findBestTarget(candidates: readonly PreliminaryOption[]): ThresholdTarget | null {
  let bestEv: DecimalValue | null = null;
  const bestOptions: PreliminaryOption[] = [];

  for (const candidate of candidates) {
    if (candidate.ev === null) {
      continue;
    }

    if (bestEv === null || candidate.ev.gt(bestEv)) {
      bestEv = candidate.ev;
      bestOptions.length = 0;
      bestOptions.push(candidate);
    } else if (candidate.ev.eq(bestEv)) {
      bestOptions.push(candidate);
    }
  }

  if (bestEv === null || bestOptions.length === 0) {
    return null;
  }

  bestOptions.sort((a, b) => a.option.id.localeCompare(b.option.id));

  return {
    optionIds: bestOptions.map((item) => item.option.id),
    optionNames: bestOptions.map((item) => item.option.name),
    ev: bestEv,
  };
}

function buildVerdict(
  feasibleConfirmed: readonly OptionEvaluation[],
  allConfirmedHaveEv: boolean,
): DecisionVerdict {
  const count = feasibleConfirmed.length;

  if (count === 0) {
    return {
      type: 'singleOrNoFeasible',
      feasibleConfirmedCount: 0,
      leaderOptionIds: [],
      leaderOptionNames: [],
      isNearThreshold: false,
      headline: 'Brak wykonalnych opcji spełniających przyjęte limity.',
      detail:
        'Wszystkie dostępne opcje zostały wykluczone przez twarde limity, flagę szkody lub wymagają weryfikacji.',
    };
  }

  if (count === 1) {
    const only = feasibleConfirmed[0];
    const onlyId = only ? [only.id] : [];
    const onlyName = only ? [only.name] : [];
    return {
      type: 'singleOrNoFeasible',
      feasibleConfirmedCount: 1,
      leaderOptionIds: onlyId,
      leaderOptionNames: onlyName,
      isNearThreshold: false,
      headline: only
        ? `Jedna potwierdzona opcja: ${only.name}.`
        : 'Jedna potwierdzona opcja.',
      detail:
        'Pozostałe opcje są niedostępne do wyboru, wykluczone przez limity lub wymagają weryfikacji — koszt alternatywny nie dotyczy.',
    };
  }

  if (!allConfirmedHaveEv) {
    return {
      type: 'undecidedMissingProbabilities',
      feasibleConfirmedCount: count,
      leaderOptionIds: [],
      leaderOptionNames: [],
      isNearThreshold: false,
      headline: 'Dane nie rozstrzygają — brak podanych szans (%).',
      detail:
        'Co najmniej jedna potwierdzona opcja nie ma podanych prawdopodobieństw. Porównaj zakresy wyników oraz progi wymaganej szansy p*.',
    };
  }

  let bestEv: DecimalValue | null = null;
  const leaders: OptionEvaluation[] = [];

  for (const option of feasibleConfirmed) {
    if (option.ev === null) {
      continue;
    }
    const evValue = new Decimal(option.ev);
    if (bestEv === null || evValue.gt(bestEv)) {
      bestEv = evValue;
      leaders.length = 0;
      leaders.push(option);
    } else if (evValue.eq(bestEv)) {
      leaders.push(option);
    }
  }

  const isNearThreshold = feasibleConfirmed.some((option) => option.isNearThreshold);

  if (leaders.length === 1) {
    const leader = leaders[0]!;
    const detail = isNearThreshold
      ? 'Przewaga w średniej jest bardzo niewielka (blisko progu zmiany wniosku) — sprawdź profil straty, progi oraz czynniki pozafinansowe.'
      : 'Wynik warunkowy na podstawie wpisanych założeń — zawsze oceń go razem z szansą straty, najgorszym scenariuszem i odwracalnością.';
    return {
      type: 'leadsInEv',
      feasibleConfirmedCount: count,
      leaderOptionIds: [leader.id],
      leaderOptionNames: [leader.name],
      isNearThreshold,
      headline: `Prowadzi w średniej: ${leader.name}`,
      detail,
    };
  }

  leaders.sort((a, b) => a.id.localeCompare(b.id));
  const leaderIds = leaders.map((leader) => leader.id);
  const leaderNames = leaders.map((leader) => leader.name);

  return {
    type: 'tieInEv',
    feasibleConfirmedCount: count,
    leaderOptionIds: leaderIds,
    leaderOptionNames: leaderNames,
    isNearThreshold,
    headline: 'Remis w średniej — decyduje ryzyko i preferencje.',
    detail: `Najwyższą średnią współdzielą: ${leaderNames.join(', ')}. Porównaj szansę straty, najgorszy wynik, odwracalność i notatki pozafinansowe.`,
  };
}

export function evaluateDecision(input: DecisionInput): DecisionEvaluation {
  const validation = validateAndNormalizeDecision(input);

  if (validation.errors.length > 0 || validation.normalized === null) {
    return {
      ok: false,
      title: normalizeDecisionTitle(input.title),
      errors: validation.errors,
      warnings: validation.warnings,
      baseOptionId: null,
      lossProfileReference: null,
      options: [],
      feasibleConfirmedIds: [],
      verdict: null,
      thresholds: null,
    };
  }

  const { title, maxBudget, maxAcceptableLoss, options, baseOptionIndex } = validation.normalized;

  // Pass 1: option-level net values, EV, reachability, limits and status
  const prelims: PreliminaryOption[] = options.map((option) => {
    const scenarios: PreliminaryScenario[] = option.scenarios.map((scenario) => {
      const net = scenario.outcome.minus(option.upfrontCost);
      const isReachable = scenario.probability === null || scenario.probability.gt(ZERO);
      const isTinyPositiveProbability =
        scenario.probability !== null &&
        scenario.probability.gt(ZERO) &&
        scenario.probability.lt(TINY_PROBABILITY_THRESHOLD);

      return {
        id: scenario.id,
        label: scenario.label,
        outcome: scenario.outcome,
        net,
        probability: scenario.probability,
        isReachable,
        isTinyPositiveProbability,
      };
    });

    const reachableScenarios = scenarios.filter((scenario) => scenario.isReachable);
    const firstReachable = reachableScenarios[0]!;

    let minNet = firstReachable.net;
    let maxNet = firstReachable.net;
    let requiredCash = maxDecimal(option.upfrontCost, firstReachable.net.neg());

    for (let i = 1; i < reachableScenarios.length; i += 1) {
      const scenario = reachableScenarios[i]!;
      minNet = minDecimal(minNet, scenario.net);
      maxNet = maxDecimal(maxNet, scenario.net);
      const cashNeed = maxDecimal(option.upfrontCost, scenario.net.neg());
      requiredCash = maxDecimal(requiredCash, cashNeed);
    }

    const worstAbsoluteNet = minNet;
    const worstNetLoss = maxDecimal(ZERO, minNet.neg());
    const isUncertain = !minNet.eq(maxNet);

    let ev: DecimalValue | null = null;
    if (option.hasProbabilities) {
      let weightedSum = ZERO;
      for (const scenario of reachableScenarios) {
        if (scenario.probability !== null) {
          weightedSum = weightedSum.plus(scenario.net.times(scenario.probability));
        }
      }
      ev = weightedSum.div(HUNDRED);
    }

    const exclusionReasons: ExclusionReason[] = [];
    let budgetDeficit: DecimalValue | null = null;
    let lossLimitDeficit: DecimalValue | null = null;

    if (maxBudget !== null && requiredCash.gt(maxBudget)) {
      exclusionReasons.push('budget');
      budgetDeficit = maxBudget.minus(requiredCash);
    }

    if (maxAcceptableLoss !== null && worstNetLoss.gt(maxAcceptableLoss)) {
      exclusionReasons.push('lossLimit');
      lossLimitDeficit = maxAcceptableLoss.minus(worstNetLoss);
    }

    if (option.safetyFlag === 'unacceptableHarm') {
      exclusionReasons.push('unacceptableHarm');
    }

    let status: OptionStatus;
    if (exclusionReasons.length > 0) {
      status = 'excluded';
    } else if (option.safetyFlag === 'needsVerification') {
      status = 'needsVerification';
    } else {
      status = 'feasible';
    }

    const isFeasibleConfirmed = status === 'feasible' && option.isSelectable;

    return {
      option,
      scenarios,
      reachableScenarios,
      minNet,
      maxNet,
      worstAbsoluteNet,
      requiredCash,
      worstNetLoss,
      ev,
      isUncertain,
      exclusionReasons,
      budgetDeficit,
      lossLimitDeficit,
      status,
      isFeasibleConfirmed,
    };
  });

  const basePrelim = prelims[baseOptionIndex]!;
  const baseHasCertainValue =
    basePrelim.option.hasProbabilities && !basePrelim.isUncertain && basePrelim.ev !== null;

  const referenceValue: DecimalValue = baseHasCertainValue ? basePrelim.ev! : ZERO;
  const lossProfileReference: LossProfileReference = baseHasCertainValue
    ? {
        mode: 'certainBase',
        baseOptionId: basePrelim.option.id,
        baseOptionName: basePrelim.option.name,
        baseValue: toDecimalString(basePrelim.ev!),
      }
    : {
        mode: 'zeroAbsolute',
        baseOptionId: basePrelim.option.id,
        baseOptionName: basePrelim.option.name,
        reason: 'uncertainBase',
      };

  const feasibleConfirmedPrelims = prelims.filter((item) => item.isFeasibleConfirmed);
  const allConfirmedHaveEv = feasibleConfirmedPrelims.every((item) => item.ev !== null);

  const baseTarget: ThresholdTarget | null =
    basePrelim.ev !== null
      ? {
          optionIds: [basePrelim.option.id],
          optionNames: [basePrelim.option.name],
          ev: basePrelim.ev,
        }
      : null;

  const thresholdsByOptionId: Record<string, OptionThresholds> = {};

  // Pass 2: loss profile, OC/Δ, thresholds and near-threshold detection
  const evaluatedOptions: OptionEvaluation[] = prelims.map((item) => {
    const { option, scenarios, reachableScenarios } = item;

    const evaluatedScenarios: ScenarioEvaluation[] = scenarios.map((scenario) => {
      const relative = scenario.net.minus(referenceValue);
      return {
        id: scenario.id,
        label: scenario.label,
        outcome: toDecimalString(scenario.outcome),
        net: toDecimalString(scenario.net),
        relativeToReference: toDecimalString(relative),
        probability: scenario.probability === null ? null : toDecimalString(scenario.probability),
        isReachable: scenario.isReachable,
        isTinyPositiveProbability: scenario.isTinyPositiveProbability,
      };
    });

    // Loss profile on reachable branches
    const firstRelative = reachableScenarios[0]!.net.minus(referenceValue);
    let minRelative = firstRelative;
    let maxRelative = firstRelative;
    let lossProbSum = ZERO;
    let hasTinyLossOrBlockingBranch = false;
    let positiveRelativeBranches = 0;
    let negativeRelativeBranches = 0;

    for (const scenario of reachableScenarios) {
      const relative = scenario.net.minus(referenceValue);
      minRelative = minDecimal(minRelative, relative);
      maxRelative = maxDecimal(maxRelative, relative);

      if (relative.gt(ZERO)) {
        positiveRelativeBranches += 1;
      } else if (relative.lt(ZERO)) {
        negativeRelativeBranches += 1;
        if (option.hasProbabilities && scenario.probability !== null) {
          lossProbSum = lossProbSum.plus(scenario.probability);
        }
      }

      if (scenario.isTinyPositiveProbability) {
        const cashNeed = maxDecimal(option.upfrontCost, scenario.net.neg());
        const branchLoss = maxDecimal(ZERO, scenario.net.neg());
        const blocksBudget = maxBudget !== null && cashNeed.gt(maxBudget);
        const blocksLoss = maxAcceptableLoss !== null && branchLoss.gt(maxAcceptableLoss);

        if (relative.lt(ZERO) || scenario.net.lt(ZERO) || blocksBudget || blocksLoss) {
          hasTinyLossOrBlockingBranch = true;
        }
      }
    }

    const maxRelativeLoss = maxDecimal(ZERO, minRelative.neg());
    const maxRelativeGain = maxDecimal(ZERO, maxRelative);
    const lossProbability: DecimalValue | null = option.hasProbabilities ? lossProbSum : null;
    const hasTinyPositiveLossProb =
      hasTinyLossOrBlockingBranch ||
      (lossProbability !== null &&
        lossProbability.gt(ZERO) &&
        lossProbability.lt(TINY_PROBABILITY_THRESHOLD));

    let glRatio: GlRatioResult;
    if (reachableScenarios.length >= 3) {
      glRatio = { status: 'notApplicable', value: null };
    } else if (maxRelativeLoss.eq(ZERO)) {
      glRatio = { status: 'notDefined', value: null };
    } else if (
      reachableScenarios.length === 2 &&
      positiveRelativeBranches === 1 &&
      negativeRelativeBranches === 1
    ) {
      glRatio = {
        status: 'ok',
        value: toDecimalString(maxRelativeGain.div(maxRelativeLoss)),
      };
    } else {
      glRatio = { status: 'notApplicable', value: null };
    }

    // Best other confirmed competitor with known EV (used for OC/Δ and thresholds)
    const otherConfirmed = feasibleConfirmedPrelims.filter(
      (candidate) => candidate.option.id !== option.id,
    );
    const bestKnownCompetitor = findBestTarget(otherConfirmed);

    const evVsBase: DecimalValue | null =
      item.ev !== null && basePrelim.ev !== null ? item.ev.minus(basePrelim.ev) : null;

    let opportunityCostStatus: OpportunityCostStatus;
    let opportunityCost: DecimalValue | null = null;
    let opportunityCostVsBase: DecimalValue | null = null;
    let advantageDelta: DecimalValue | null = null;
    let bestCompetitorIds: string[] = [];
    let bestCompetitorNames: string[] = [];

    if (!item.isFeasibleConfirmed || feasibleConfirmedPrelims.length < 2) {
      opportunityCostStatus = 'notApplicable';
    } else if (!allConfirmedHaveEv || bestKnownCompetitor === null || item.ev === null) {
      opportunityCostStatus = 'unknown';
    } else {
      opportunityCostStatus = 'computed';
      opportunityCost = bestKnownCompetitor.ev;
      opportunityCostVsBase =
        basePrelim.ev !== null ? bestKnownCompetitor.ev.minus(basePrelim.ev) : null;
      advantageDelta = item.ev.minus(bestKnownCompetitor.ev);
      bestCompetitorIds = bestKnownCompetitor.optionIds;
      bestCompetitorNames = bestKnownCompetitor.optionNames;
    }

    // Thresholds
    let probabilityVsBase = null;
    let probabilityVsBestCompetitor = null;

    if (option.mode === 'scenarios' && scenarios.length === 2) {
      const twoBranches: readonly [ThresholdScenarioBranch, ThresholdScenarioBranch] = [
        { id: scenarios[0]!.id, label: scenarios[0]!.label, net: scenarios[0]!.net },
        { id: scenarios[1]!.id, label: scenarios[1]!.label, net: scenarios[1]!.net },
      ];

      if (option.id !== basePrelim.option.id && baseTarget !== null) {
        probabilityVsBase = computeProbabilityThreshold(twoBranches, baseTarget);
      }

      if (bestKnownCompetitor !== null) {
        probabilityVsBestCompetitor = computeProbabilityThreshold(
          twoBranches,
          bestKnownCompetitor,
        );
      }
    }

    const upfrontCostVsBestCompetitor =
      item.ev !== null && bestKnownCompetitor !== null
        ? computeUpfrontCostThreshold(item.ev, option.upfrontCost, bestKnownCompetitor)
        : null;

    const { budgetLimit, lossLimit } = computeLimitThresholds(
      maxBudget,
      item.requiredCash,
      maxAcceptableLoss,
      item.worstNetLoss,
    );

    const optionThresholds: OptionThresholds = {
      probabilityVsBase,
      probabilityVsBestCompetitor,
      upfrontCostVsBestCompetitor,
      budgetLimit,
      lossLimit,
    };
    thresholdsByOptionId[option.id] = optionThresholds;

    // Near-threshold flag
    const nearThresholdReasons: NearThresholdReason[] = [];
    if (advantageDelta !== null && !advantageDelta.eq(ZERO) && advantageDelta.abs().lt(HALF)) {
      nearThresholdReasons.push('deltaRoundsToZero');
    }

    if (
      item.isFeasibleConfirmed &&
      option.mode === 'scenarios' &&
      scenarios.length === 2 &&
      option.hasProbabilities &&
      probabilityVsBestCompetitor !== null &&
      probabilityVsBestCompetitor.status === 'inDomain' &&
      probabilityVsBestCompetitor.thresholdPercent !== null
    ) {
      const primaryScenario = scenarios.find(
        (scenario) => scenario.id === probabilityVsBestCompetitor.scenarioId,
      );
      if (primaryScenario?.probability !== null && primaryScenario?.probability !== undefined) {
        const thresholdDecimal = new Decimal(probabilityVsBestCompetitor.thresholdPercent);
        if (
          primaryScenario.probability
            .minus(thresholdDecimal)
            .abs()
            .lte(NEAR_THRESHOLD_PERCENT_POINTS)
        ) {
          nearThresholdReasons.push('probabilityWithinTwoPoints');
        }
      }
    }

    return {
      id: option.id,
      name: option.name,
      isBase: option.isBase,
      isSelectable: option.isSelectable,
      mode: option.mode,
      upfrontCost: toDecimalString(option.upfrontCost),
      safetyFlag: option.safetyFlag,
      reversibility: option.reversibility,
      nonMonetaryNote: option.nonMonetaryNote,
      status: item.status,
      isFeasibleConfirmed: item.isFeasibleConfirmed,
      exclusionReasons: item.exclusionReasons,
      requiredCash: toDecimalString(item.requiredCash),
      budgetDeficit: item.budgetDeficit === null ? null : toDecimalString(item.budgetDeficit),
      worstNetLoss: toDecimalString(item.worstNetLoss),
      lossLimitDeficit:
        item.lossLimitDeficit === null ? null : toDecimalString(item.lossLimitDeficit),
      hasProbabilities: option.hasProbabilities,
      isUncertain: item.isUncertain,
      scenarios: evaluatedScenarios,
      ev: item.ev === null ? null : toDecimalString(item.ev),
      evVsBase: evVsBase === null ? null : toDecimalString(evVsBase),
      minNet: toDecimalString(item.minNet),
      maxNet: toDecimalString(item.maxNet),
      worstAbsoluteNet: toDecimalString(item.worstAbsoluteNet),
      lossProbability: lossProbability === null ? null : toDecimalString(lossProbability),
      hasTinyPositiveLossProb,
      maxRelativeLoss: toDecimalString(maxRelativeLoss),
      maxRelativeGain: toDecimalString(maxRelativeGain),
      glRatio,
      opportunityCostStatus,
      opportunityCost: opportunityCost === null ? null : toDecimalString(opportunityCost),
      opportunityCostVsBase:
        opportunityCostVsBase === null ? null : toDecimalString(opportunityCostVsBase),
      advantageDelta: advantageDelta === null ? null : toDecimalString(advantageDelta),
      bestCompetitorIds,
      bestCompetitorNames,
      isNearThreshold: nearThresholdReasons.length > 0,
      nearThresholdReasons,
      thresholds: optionThresholds,
    };
  });

  const feasibleConfirmedEvaluations = evaluatedOptions.filter(
    (option) => option.isFeasibleConfirmed,
  );
  const verdict = buildVerdict(feasibleConfirmedEvaluations, allConfirmedHaveEv);

  return {
    ok: true,
    title,
    errors: [],
    warnings: validation.warnings,
    baseOptionId: basePrelim.option.id,
    lossProfileReference,
    options: evaluatedOptions,
    feasibleConfirmedIds: feasibleConfirmedEvaluations.map((option) => option.id),
    verdict,
    thresholds: thresholdsByOptionId,
  };
}
