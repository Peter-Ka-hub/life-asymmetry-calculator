import Big from 'big.js';
import { describe, expect, it } from 'vitest';
import {
  evaluateDecision,
  formatGlRatio,
  formatPercent,
  formatPln,
  formatSummaryText,
  simulateDecision,
  validateDecisionInput,
  type DecisionInput,
  type OptionEvaluation,
  type ValidDecisionEvaluation,
} from '../src/engine';

function expectValid(input: DecisionInput): ValidDecisionEvaluation {
  const result = evaluateDecision(input);
  expect(result.ok, result.ok ? '' : result.errors.map((e) => `${e.code}: ${e.message}`).join('; ')).toBe(true);
  if (!result.ok) {
    throw new Error('Expected valid decision evaluation');
  }
  return result;
}

function getOption(evaluation: ValidDecisionEvaluation, id: string): OptionEvaluation {
  const found = evaluation.options.find((option) => option.id === id);
  expect(found, `Option ${id} not found`).toBeDefined();
  return found!;
}

function createT1Input(): DecisionInput {
  return {
    title: 'Projekt ryzykowny vs pewne usprawnienie',
    horizonMonths: 12,
    maxBudget: null,
    maxAcceptableLoss: null,
    options: [
      {
        id: 'C',
        name: 'Status quo',
        isBase: true,
        isSelectable: true,
        upfrontCost: 0,
        mode: 'certain',
        scenarios: [{ id: 'c-1', label: 'Bez zmian', outcome: 0, probability: null }],
        reversibility: 'easy',
        nonMonetaryNote: 'Brak dodatkowego wysiłku',
      },
      {
        id: 'A',
        name: 'Projekt ryzykowny',
        isBase: false,
        isSelectable: true,
        upfrontCost: 5000,
        mode: 'scenarios',
        scenarios: [
          { id: 'a-win', label: 'Sukces', outcome: 20000, probability: '40' },
          { id: 'a-loss', label: 'Porażka', outcome: 0, probability: '60' },
        ],
        reversibility: 'costly',
        nonMonetaryNote: 'Wyższy stres, wysoki potencjał',
      },
      {
        id: 'B',
        name: 'Pewne usprawnienie',
        isBase: false,
        isSelectable: true,
        upfrontCost: 5000,
        mode: 'certain',
        scenarios: [{ id: 'b-1', label: 'Pewny efekt', outcome: 10000, probability: null }],
        reversibility: 'easy',
        nonMonetaryNote: 'Przewidywalny nakład czasu',
      },
    ],
  };
}

function createT2Input(): DecisionInput {
  return {
    title: 'Decyzja bez podanych szans',
    horizonMonths: null,
    maxBudget: null,
    maxAcceptableLoss: null,
    options: [
      {
        id: 'B',
        name: 'Baza B',
        isBase: true,
        isSelectable: true,
        upfrontCost: 0,
        mode: 'certain',
        scenarios: [{ id: 'b-1', label: 'Bez zmian', outcome: 0, probability: null }],
      },
      {
        id: 'A',
        name: 'Opcja A',
        isBase: false,
        isSelectable: true,
        upfrontCost: 0,
        mode: 'scenarios',
        scenarios: [
          { id: 'a-gain', label: 'Zysk', outcome: 6000, probability: null },
          { id: 'a-loss', label: 'Strata', outcome: -1500, probability: null },
        ],
      },
    ],
  };
}

function createT3Input(maxAcceptableLoss: number | null = null): DecisionInput {
  return {
    title: 'Remis średnich z różnym ryzykiem straty',
    horizonMonths: null,
    maxBudget: null,
    maxAcceptableLoss,
    options: [
      {
        id: 'C',
        name: 'Baza C',
        isBase: true,
        isSelectable: true,
        upfrontCost: 0,
        mode: 'certain',
        scenarios: [{ id: 'c-1', label: 'Zero', outcome: 0, probability: null }],
      },
      {
        id: 'A',
        name: 'Opcja A',
        isBase: false,
        isSelectable: true,
        upfrontCost: 0,
        mode: 'certain',
        scenarios: [{ id: 'a-1', label: 'Pewny zysk', outcome: 6000, probability: null }],
      },
      {
        id: 'B',
        name: 'Opcja B',
        isBase: false,
        isSelectable: true,
        upfrontCost: 0,
        mode: 'scenarios',
        scenarios: [
          { id: 'b-win', label: 'Wygrana', outcome: 10000, probability: '80' },
          { id: 'b-loss', label: 'Strata', outcome: -10000, probability: '20' },
        ],
      },
    ],
  };
}

function createT4Input(maxBudget: number | null = null): DecisionInput {
  return {
    title: 'Zakup biletu dziś vs czekanie na promocję',
    horizonMonths: 1,
    maxBudget,
    maxAcceptableLoss: null,
    options: [
      {
        id: 'A',
        name: 'Kup dziś',
        isBase: true,
        isSelectable: true,
        upfrontCost: 180,
        mode: 'certain',
        scenarios: [{ id: 'a-1', label: 'Zakup natychmiast', outcome: 0, probability: null }],
      },
      {
        id: 'B',
        name: 'Czekaj',
        isBase: false,
        isSelectable: true,
        upfrontCost: 0,
        mode: 'scenarios',
        scenarios: [
          { id: 'b-promo', label: 'Promocja', outcome: -140, probability: '75' },
          { id: 'b-expensive', label: 'Droższy bilet', outcome: -300, probability: '25' },
        ],
      },
    ],
  };
}

function createT5Input(
  probabilities: [string | null, string | null] = ['98', '2'],
  maxAcceptableLoss: number | null = null,
): DecisionInput {
  return {
    title: 'Brak kopii vs kopia zapasowa',
    horizonMonths: 12,
    maxBudget: null,
    maxAcceptableLoss,
    options: [
      {
        id: 'B',
        name: 'Brak kopii',
        isBase: true,
        isSelectable: true,
        upfrontCost: 0,
        mode: 'scenarios',
        scenarios: [
          { id: 'b-ok', label: 'Brak awarii', outcome: 0, probability: probabilities[0] },
          { id: 'b-fail', label: 'Awaria', outcome: -5000, probability: probabilities[1] },
        ],
      },
      {
        id: 'A',
        name: 'Kopia',
        isBase: false,
        isSelectable: true,
        upfrontCost: 120,
        mode: 'certain',
        scenarios: [{ id: 'a-1', label: 'Abonament kopii', outcome: 0, probability: null }],
      },
    ],
  };
}

describe('Reference scenarios T1–T9', () => {
  it('T1: computes exact EV, risk profile, OC/Δ, thresholds, base switch C -> B, and near-threshold 49.998%', () => {
    const input = createT1Input();
    const result = expectValid(input);

    expect(result.verdict.type).toBe('leadsInEv');
    expect(result.verdict.leaderOptionIds).toEqual(['B']);
    expect(result.verdict.isNearThreshold).toBe(false);

    const optA = getOption(result, 'A');
    const optB = getOption(result, 'B');
    const optC = getOption(result, 'C');

    expect(optA.ev).toBe('3000');
    expect(optB.ev).toBe('5000');
    expect(optC.ev).toBe('0');

    expect(optA.lossProbability).toBe('60');
    expect(optA.maxRelativeLoss).toBe('5000');
    expect(optA.maxRelativeGain).toBe('15000');
    expect(optA.worstAbsoluteNet).toBe('-5000');
    expect(optA.glRatio).toEqual({ status: 'ok', value: '3' });

    expect(optA.opportunityCostStatus).toBe('computed');
    expect(optA.opportunityCost).toBe('5000');
    expect(optA.opportunityCostVsBase).toBe('5000');
    expect(optA.bestCompetitorIds).toEqual(['B']);
    expect(optA.bestCompetitorNames).toEqual(['Pewne usprawnienie']);
    expect(optA.advantageDelta).toBe('-2000');
    expect(optA.evVsBase).toBe('3000');

    expect(optA.thresholds.probabilityVsBase).toMatchObject({
      targetOptionId: 'C',
      scenarioId: 'a-win',
      status: 'inDomain',
      thresholdPercent: '25',
      complementThresholdPercent: '75',
      advantageDirection: 'above',
    });
    expect(optA.thresholds.probabilityVsBestCompetitor).toMatchObject({
      targetOptionId: 'B',
      scenarioId: 'a-win',
      status: 'inDomain',
      thresholdPercent: '50',
      complementThresholdPercent: '50',
      advantageDirection: 'above',
    });
    expect(optA.thresholds.upfrontCostVsBestCompetitor).toMatchObject({
      targetOptionId: 'B',
      algebraicTiePln: '3000',
      tieStatus: 'inDomain',
      firstStrictAdvantagePln: '2999',
      strictAdvantageStatus: 'inDomain',
    });

    // Switch base C -> B: G/L changes to 1, OC vs base to 0, absolute OC stays 5000, Δ invariant at -2000
    const switchedBase = createT1Input();
    switchedBase.options[0]!.isBase = false;
    switchedBase.options[2]!.isBase = true;
    const switchedResult = expectValid(switchedBase);
    const optASwitched = getOption(switchedResult, 'A');

    expect(optASwitched.glRatio).toEqual({ status: 'ok', value: '1' });
    expect(optASwitched.maxRelativeLoss).toBe('10000');
    expect(optASwitched.worstAbsoluteNet).toBe('-5000');
    expect(optASwitched.opportunityCost).toBe('5000');
    expect(optASwitched.opportunityCostVsBase).toBe('0');
    expect(optASwitched.evVsBase).toBe('-2000');
    expect(optASwitched.advantageDelta).toBe('-2000');

    // Near threshold: p = 49.998% / 50.002% => Δ = -0.4, B still leads (not a tie!), isNearThreshold = true
    const nearInput = createT1Input();
    nearInput.options[1]!.scenarios[0]!.probability = '49.998';
    nearInput.options[1]!.scenarios[1]!.probability = '50.002';
    const nearResult = expectValid(nearInput);
    const optANear = getOption(nearResult, 'A');
    const optBNear = getOption(nearResult, 'B');

    expect(nearResult.verdict.type).toBe('leadsInEv');
    expect(nearResult.verdict.leaderOptionIds).toEqual(['B']);
    expect(nearResult.verdict.isNearThreshold).toBe(true);
    expect(optANear.ev).toBe('4999.6');
    expect(optANear.advantageDelta).toBe('-0.4');
    expect(optBNear.advantageDelta).toBe('0.4');
    expect(optANear.isNearThreshold).toBe(true);
    expect(optANear.nearThresholdReasons).toContain('deltaRoundsToZero');
    expect(optANear.nearThresholdReasons).toContain('probabilityWithinTwoPoints');
    expect(optBNear.isNearThreshold).toBe(true);
  });

  it('T2: handles missing probabilities (null), exact p* = 20% and 100/3%, and rejects 85% sum without normalization', () => {
    const input = createT2Input();
    const result = expectValid(input);
    const optA = getOption(result, 'A');
    const optB = getOption(result, 'B');

    expect(result.verdict.type).toBe('undecidedMissingProbabilities');
    expect(optA.ev).toBeNull();
    expect(optA.lossProbability).toBeNull();
    expect(optA.minNet).toBe('-1500');
    expect(optA.maxNet).toBe('6000');
    expect(optA.opportunityCostStatus).toBe('unknown');
    expect(optB.opportunityCostStatus).toBe('unknown');
    expect(optA.thresholds.probabilityVsBase).toMatchObject({
      scenarioId: 'a-gain',
      status: 'inDomain',
      thresholdPercent: '20',
      complementThresholdPercent: '80',
      advantageDirection: 'above',
    });
    expect(optA.thresholds.probabilityVsBestCompetitor).toMatchObject({
      targetOptionId: 'B',
      thresholdPercent: '20',
    });

    // Variant +3000 / -1500 => p* = 100/3 = 33.33333333333333333333%
    const repeatingInput = createT2Input();
    repeatingInput.options[1]!.scenarios[0]!.outcome = 3000;
    const repeatingResult = expectValid(repeatingInput);
    const optARepeating = getOption(repeatingResult, 'A');
    const exactThirdPercent = Big(100).div(3).toFixed();

    expect(optARepeating.thresholds.probabilityVsBase?.thresholdPercent).toBe(exactThirdPercent);
    expect(optARepeating.thresholds.probabilityVsBase?.complementThresholdPercent).toBe(
      Big(100).minus(exactThirdPercent).toFixed(),
    );
    expect(formatPercent(optARepeating.thresholds.probabilityVsBase?.thresholdPercent ?? null)).toBe(
      '33,33%',
    );

    // Sum 40% + 45% = 85% => hard validation error indicating missing 15% without normalization
    const invalidSumInput = createT2Input();
    invalidSumInput.options[1]!.scenarios[0]!.probability = '40';
    invalidSumInput.options[1]!.scenarios[1]!.probability = '45';
    const invalidResult = evaluateDecision(invalidSumInput);

    expect(invalidResult.ok).toBe(false);
    expect(invalidResult.errors).toHaveLength(1);
    expect(invalidResult.errors[0]?.code).toBe('PROBABILITY_SUM_NOT_100');
    expect(invalidResult.errors[0]?.message).toContain('85%');
    expect(invalidResult.errors[0]?.message).toContain('15%');
  });

  it('T3: distinguishes equal EV by loss profile and enforces maxAcceptableLoss even for +1 000 000 upside', () => {
    const noLimitResult = expectValid(createT3Input(null));
    const optA = getOption(noLimitResult, 'A');
    const optB = getOption(noLimitResult, 'B');

    expect(noLimitResult.verdict.type).toBe('tieInEv');
    expect(noLimitResult.verdict.leaderOptionIds).toEqual(['A', 'B']);
    expect(optA.ev).toBe('6000');
    expect(optB.ev).toBe('6000');
    expect(optA.advantageDelta).toBe('0');
    expect(optB.advantageDelta).toBe('0');

    expect(optA.lossProbability).toBe('0');
    expect(optA.maxRelativeLoss).toBe('0');
    expect(optA.glRatio).toEqual({ status: 'notDefined', value: null });

    expect(optB.lossProbability).toBe('20');
    expect(optB.maxRelativeLoss).toBe('10000');
    expect(optB.glRatio).toEqual({ status: 'ok', value: '1' });

    // With maxAcceptableLoss = 2000 => B excluded with deficit -8000
    const limitedResult = expectValid(createT3Input(2000));
    const optBLimited = getOption(limitedResult, 'B');
    expect(optBLimited.status).toBe('excluded');
    expect(optBLimited.exclusionReasons).toEqual(['lossLimit']);
    expect(optBLimited.lossLimitDeficit).toBe('-8000');
    expect(optBLimited.thresholds.lossLimit).toEqual({
      currentLimit: '2000',
      requiredLimit: '10000',
      deficit: '-8000',
    });
    expect(limitedResult.verdict.type).toBe('leadsInEv');
    expect(limitedResult.verdict.leaderOptionIds).toEqual(['A']);

    // Raising upside to +1 000 000 still keeps B excluded
    const hugeUpsideInput = createT3Input(2000);
    hugeUpsideInput.options[2]!.scenarios[0]!.outcome = 1_000_000;
    const hugeUpsideResult = expectValid(hugeUpsideInput);
    const optBHuge = getOption(hugeUpsideResult, 'B');

    expect(optBHuge.ev).toBe('798000');
    expect(optBHuge.status).toBe('excluded');
    expect(optBHuge.lossLimitDeficit).toBe('-8000');
    expect(hugeUpsideResult.verdict.leaderOptionIds).toEqual(['A']);
  });

  it('T4: evaluates ticket wait vs buy today with relative G/L = 1/3 and maxBudget = 250 exclusion', () => {
    const noBudgetResult = expectValid(createT4Input(null));
    const optA = getOption(noBudgetResult, 'A');
    const optB = getOption(noBudgetResult, 'B');

    expect(noBudgetResult.verdict.type).toBe('tieInEv');
    expect(optA.ev).toBe('-180');
    expect(optB.ev).toBe('-180');
    expect(optB.lossProbability).toBe('25');
    expect(optB.maxRelativeLoss).toBe('120');
    expect(optB.maxRelativeGain).toBe('40');
    expect(optB.glRatio).toEqual({ status: 'ok', value: Big(1).div(3).toFixed() });
    expect(formatGlRatio(optB.glRatio)).toBe('0,33×');
    expect(optB.worstAbsoluteNet).toBe('-300');
    expect(optB.thresholds.probabilityVsBase).toMatchObject({
      scenarioId: 'b-promo',
      thresholdPercent: '75',
      complementThresholdPercent: '25',
      advantageDirection: 'above',
    });

    const budgetResult = expectValid(createT4Input(250));
    const optBBudget = getOption(budgetResult, 'B');

    expect(optBBudget.status).toBe('excluded');
    expect(optBBudget.exclusionReasons).toEqual(['budget']);
    expect(optBBudget.budgetDeficit).toBe('-50');
    expect(optBBudget.thresholds.budgetLimit).toEqual({
      currentLimit: '250',
      requiredLimit: '300',
      deficit: '-50',
    });
    expect(budgetResult.verdict.type).toBe('singleOrNoFeasible');
    expect(budgetResult.verdict.leaderOptionIds).toEqual(['A']);
  });

  it('T5: handles uncertain base, worst loss reduction, p* = 2.4% on loss branch, and rare risk 0.005%', () => {
    const result = expectValid(createT5Input(['98', '2'], null));
    const optB = getOption(result, 'B');
    const optA = getOption(result, 'A');

    expect(result.lossProfileReference.mode).toBe('zeroAbsolute');
    expect(optB.ev).toBe('-100');
    expect(optA.ev).toBe('-120');
    expect(optA.advantageDelta).toBe('-20');
    expect(optB.advantageDelta).toBe('20');
    expect(optB.worstNetLoss).toBe('5000');
    expect(optA.worstNetLoss).toBe('120');
    expect(optB.worstAbsoluteNet).toBe('-5000');
    expect(optA.worstAbsoluteNet).toBe('-120');

    // Missing probabilities: p* for loss branch (-5000) is 2.4%
    const missingProbResult = expectValid(createT5Input([null, null], null));
    const optBMissing = getOption(missingProbResult, 'B');

    expect(missingProbResult.verdict.type).toBe('undecidedMissingProbabilities');
    expect(optBMissing.thresholds.probabilityVsBase).toBeNull();
    expect(optBMissing.thresholds.probabilityVsBestCompetitor).toMatchObject({
      targetOptionId: 'A',
      scenarioId: 'b-fail',
      complementScenarioId: 'b-ok',
      status: 'inDomain',
      thresholdPercent: '2.4',
      complementThresholdPercent: '97.6',
      advantageDirection: 'below',
    });

    // Rare risk 0.005% / 99.995% with maxAcceptableLoss = 1000
    const rareRiskResult = expectValid(createT5Input(['99.995', '0.005'], 1000));
    const optBRare = getOption(rareRiskResult, 'B');

    expect(optBRare.lossProbability).toBe('0.005');
    expect(optBRare.hasTinyPositiveLossProb).toBe(true);
    expect(formatPercent(optBRare.lossProbability)).toBe('< 0,01%');
    expect(formatPercent(optBRare.scenarios[0]?.probability ?? null)).toBe('> 99,99%');
    expect(optBRare.status).toBe('excluded');
    expect(optBRare.lossLimitDeficit).toBe('-4000');
    expect(rareRiskResult.verdict.type).toBe('singleOrNoFeasible');
    expect(rareRiskResult.verdict.leaderOptionIds).toEqual(['A']);
  });

  it('T6: ignores sunk costs and computes forward-only EV, OC, and Δ', () => {
    const input: DecisionInput = {
      title: 'Rezygnacja vs kontynuacja (bez kosztów utopionych)',
      horizonMonths: 3,
      maxBudget: null,
      maxAcceptableLoss: null,
      options: [
        {
          id: 'B',
          name: 'Rezygnacja',
          isBase: true,
          isSelectable: true,
          upfrontCost: 0,
          mode: 'certain',
          scenarios: [{ id: 'b-1', label: 'Zwrot', outcome: 500, probability: null }],
        },
        {
          id: 'A',
          name: 'Kontynuacja',
          isBase: false,
          isSelectable: true,
          upfrontCost: 300,
          mode: 'certain',
          scenarios: [{ id: 'a-1', label: 'Korzyść przyszła', outcome: 1000, probability: null }],
        },
      ],
    };

    const result = expectValid(input);
    const optA = getOption(result, 'A');
    const optB = getOption(result, 'B');

    expect(optA.ev).toBe('700');
    expect(optB.ev).toBe('500');
    expect(optA.opportunityCost).toBe('500');
    expect(optA.bestCompetitorIds).toEqual(['B']);
    expect(optA.advantageDelta).toBe('200');
    expect(result.verdict.type).toBe('leadsInEv');
    expect(result.verdict.leaderOptionIds).toEqual(['A']);

    // Extra unrecognized sunk-cost property on runtime object has zero effect
    const withExtraField = {
      ...structuredClone(input),
      historicalSunkCost: 2000,
    } as DecisionInput;
    expect(evaluateDecision(withExtraField)).toEqual(result);
  });

  it('T7: excludes unacceptableHarm regardless of gain and keeps needsVerification out of OC', () => {
    const input: DecisionInput = {
      title: 'Szybka korzyść vs ryzyko dla innych',
      horizonMonths: null,
      maxBudget: null,
      maxAcceptableLoss: null,
      options: [
        {
          id: 'C',
          name: 'Baza C',
          isBase: true,
          isSelectable: true,
          upfrontCost: 0,
          mode: 'certain',
          scenarios: [{ id: 'c-1', label: 'Bezpiecznie', outcome: 0, probability: null }],
        },
        {
          id: 'A',
          name: 'Opcja szkodliwa',
          isBase: false,
          isSelectable: true,
          upfrontCost: 0,
          mode: 'certain',
          safetyFlag: 'unacceptableHarm',
          scenarios: [{ id: 'a-1', label: 'Duża korzyść', outcome: 10000, probability: null }],
        },
        {
          id: 'B',
          name: 'Wymaga sprawdzenia',
          isBase: false,
          isSelectable: true,
          upfrontCost: 0,
          mode: 'certain',
          safetyFlag: 'needsVerification',
          scenarios: [{ id: 'b-1', label: 'Korzyść niepotwierdzona', outcome: 8000, probability: null }],
        },
      ],
    };

    const result = expectValid(input);
    const optA = getOption(result, 'A');
    const optB = getOption(result, 'B');
    const optC = getOption(result, 'C');

    expect(optA.status).toBe('excluded');
    expect(optA.exclusionReasons).toEqual(['unacceptableHarm']);
    expect(optA.isFeasibleConfirmed).toBe(false);

    expect(optB.status).toBe('needsVerification');
    expect(optB.isFeasibleConfirmed).toBe(false);

    expect(result.feasibleConfirmedIds).toEqual(['C']);
    expect(optC.opportunityCostStatus).toBe('notApplicable');
    expect(optC.opportunityCost).toBeNull();
    expect(optC.advantageDelta).toBeNull();
    expect(result.verdict.type).toBe('singleOrNoFeasible');
    expect(result.verdict.leaderOptionIds).toEqual(['C']);

    // Still excluded even at max allowed gain +1 000 000 000
    const maxGainInput = structuredClone(input);
    maxGainInput.options[1]!.scenarios[0]!.outcome = 1_000_000_000;
    const maxGainResult = expectValid(maxGainInput);
    expect(getOption(maxGainResult, 'A').status).toBe('excluded');
    expect(maxGainResult.feasibleConfirmedIds).toEqual(['C']);
  });

  it('T8: keeps non-selectable hypothetical base out of selection and OC', () => {
    const input: DecisionInput = {
      title: 'Wybór mniejszej straty przy bazie hipotetycznej',
      horizonMonths: null,
      maxBudget: null,
      maxAcceptableLoss: null,
      options: [
        {
          id: 'H',
          name: 'Hipotetyczne zero',
          isBase: true,
          isSelectable: false,
          upfrontCost: 0,
          mode: 'certain',
          scenarios: [{ id: 'h-1', label: 'Punkt odniesienia', outcome: 0, probability: null }],
        },
        {
          id: 'A',
          name: 'Opcja A',
          isBase: false,
          isSelectable: true,
          upfrontCost: 400,
          mode: 'certain',
          scenarios: [{ id: 'a-1', label: 'Koszt A', outcome: 0, probability: null }],
        },
        {
          id: 'B',
          name: 'Opcja B',
          isBase: false,
          isSelectable: true,
          upfrontCost: 650,
          mode: 'certain',
          scenarios: [{ id: 'b-1', label: 'Koszt B', outcome: 0, probability: null }],
        },
      ],
    };

    const result = expectValid(input);
    const optH = getOption(result, 'H');
    const optA = getOption(result, 'A');
    const optB = getOption(result, 'B');

    expect(optH.isFeasibleConfirmed).toBe(false);
    expect(optH.opportunityCostStatus).toBe('notApplicable');
    expect(result.feasibleConfirmedIds).toEqual(['A', 'B']);

    expect(result.verdict.type).toBe('leadsInEv');
    expect(result.verdict.leaderOptionIds).toEqual(['A']);
    expect(optA.ev).toBe('-400');
    expect(optA.opportunityCost).toBe('-650');
    expect(optA.bestCompetitorIds).toEqual(['B']);
    expect(optA.advantageDelta).toBe('250');

    expect(optB.ev).toBe('-650');
    expect(optB.opportunityCost).toBe('-400');
    expect(optB.bestCompetitorIds).toEqual(['A']);
    expect(optB.advantageDelta).toBe('-250');
  });

  it('T9: evaluates 5-branch distribution (G/L notApplicable) and maxBudget exclusion with exact deficit and threshold', () => {
    const input: DecisionInput = {
      title: '5 gałęzi i limit budżetu',
      horizonMonths: 12,
      maxBudget: 35000,
      maxAcceptableLoss: null,
      options: [
        {
          id: 'C',
          name: 'Baza C',
          isBase: true,
          isSelectable: true,
          upfrontCost: 0,
          mode: 'certain',
          scenarios: [{ id: 'c-1', label: 'Zero', outcome: 0, probability: null }],
        },
        {
          id: 'M',
          name: 'Rozkład 5 gałęzi',
          isBase: false,
          isSelectable: true,
          upfrontCost: 0,
          mode: 'scenarios',
          scenarios: [
            { id: 'm-1', label: 'Duża strata', outcome: -2000, probability: '30' },
            { id: 'm-2', label: 'Mała strata', outcome: -500, probability: '30' },
            { id: 'm-3', label: 'Zero', outcome: 0, probability: '20' },
            { id: 'm-4', label: 'Zysk', outcome: 5000, probability: '15' },
            { id: 'm-5', label: 'Wysoki zysk', outcome: 30000, probability: '5' },
          ],
        },
        {
          id: 'X',
          name: 'Opcja za droga',
          isBase: false,
          isSelectable: true,
          upfrontCost: 54000,
          mode: 'certain',
          scenarios: [{ id: 'x-1', label: 'Duży wpływ', outcome: 100000, probability: null }],
        },
      ],
    };

    const result = expectValid(input);
    const optM = getOption(result, 'M');
    const optX = getOption(result, 'X');

    expect(optM.ev).toBe('1500');
    expect(optM.lossProbability).toBe('60');
    expect(optM.maxRelativeLoss).toBe('2000');
    expect(optM.glRatio).toEqual({ status: 'notApplicable', value: null });
    expect(optM.status).toBe('feasible');

    expect(optX.status).toBe('excluded');
    expect(optX.exclusionReasons).toEqual(['budget']);
    expect(optX.requiredCash).toBe('54000');
    expect(optX.budgetDeficit).toBe('-19000');
    expect(optX.thresholds.budgetLimit).toEqual({
      currentLimit: '35000',
      requiredLimit: '54000',
      deficit: '-19000',
    });
    expect(result.verdict.type).toBe('leadsInEv');
    expect(result.verdict.leaderOptionIds).toEqual(['M']);
  });
});

describe('Invariants (INV) and edge cases', () => {
  it('INV-monotonicity: higher upfrontCost never improves EV/Δ, higher outcome never worsens them, better competitor reduces Δ and raises p*', () => {
    const base = createT1Input();
    const baseEval = expectValid(base);
    const baseA = getOption(baseEval, 'A');

    // Increasing upfrontCost of A from 5000 to 6000
    const higherUpfront = createT1Input();
    higherUpfront.options[1]!.upfrontCost = 6000;
    const higherUpfrontA = getOption(expectValid(higherUpfront), 'A');

    expect(Big(higherUpfrontA.ev!).lte(baseA.ev!)).toBe(true);
    expect(Big(higherUpfrontA.advantageDelta!).lte(baseA.advantageDelta!)).toBe(true);
    expect(Big(higherUpfrontA.worstAbsoluteNet).lte(baseA.worstAbsoluteNet)).toBe(true);

    // Increasing outcome of A's win branch from 20000 to 25000
    const higherOutcome = createT1Input();
    higherOutcome.options[1]!.scenarios[0]!.outcome = 25000;
    const higherOutcomeA = getOption(expectValid(higherOutcome), 'A');

    expect(Big(higherOutcomeA.ev!).gte(baseA.ev!)).toBe(true);
    expect(Big(higherOutcomeA.advantageDelta!).gte(baseA.advantageDelta!)).toBe(true);

    // Improving competitor B from +10000 to +12000 lowers Δ(A) and increases p*(A vs B)
    const strongerCompetitor = createT1Input();
    strongerCompetitor.options[2]!.scenarios[0]!.outcome = 12000;
    const strongerA = getOption(expectValid(strongerCompetitor), 'A');

    expect(Big(strongerA.advantageDelta!).lt(baseA.advantageDelta!)).toBe(true);
    expect(
      Big(strongerA.thresholds.probabilityVsBestCompetitor!.thresholdPercent!).gt(
        baseA.thresholds.probabilityVsBestCompetitor!.thresholdPercent!,
      ),
    ).toBe(true);
  });

  it('INV-symmetry and order invariance: identical options tie equally; permuting options or scenarios preserves all evaluations', () => {
    const symmetric: DecisionInput = {
      title: 'Symetria',
      horizonMonths: null,
      maxBudget: null,
      maxAcceptableLoss: null,
      options: [
        {
          id: 'C',
          name: 'Baza',
          isBase: true,
          isSelectable: true,
          upfrontCost: 0,
          mode: 'certain',
          scenarios: [{ id: 'c-1', label: 'Zero', outcome: 0, probability: null }],
        },
        {
          id: 'A1',
          name: 'Klon 1',
          isBase: false,
          isSelectable: true,
          upfrontCost: 1000,
          mode: 'scenarios',
          scenarios: [
            { id: 's1', label: 'Dobry', outcome: 5000, probability: '50' },
            { id: 's2', label: 'Zły', outcome: 0, probability: '50' },
          ],
        },
        {
          id: 'A2',
          name: 'Klon 2',
          isBase: false,
          isSelectable: true,
          upfrontCost: 1000,
          mode: 'scenarios',
          scenarios: [
            { id: 's1', label: 'Dobry', outcome: 5000, probability: '50' },
            { id: 's2', label: 'Zły', outcome: 0, probability: '50' },
          ],
        },
      ],
    };

    const symEval = expectValid(symmetric);
    const a1 = getOption(symEval, 'A1');
    const a2 = getOption(symEval, 'A2');

    expect(symEval.verdict.type).toBe('tieInEv');
    expect(symEval.verdict.leaderOptionIds).toEqual(['A1', 'A2']);
    expect(a1.ev).toBe(a2.ev);
    expect(a1.lossProbability).toBe(a2.lossProbability);
    expect(a1.maxRelativeLoss).toBe(a2.maxRelativeLoss);
    expect(a1.maxRelativeGain).toBe(a2.maxRelativeGain);
    expect(a1.glRatio).toEqual(a2.glRatio);
    expect(a1.opportunityCost).toBe(a2.opportunityCost);
    expect(a1.advantageDelta).toBe('0');
    expect(a2.advantageDelta).toBe('0');

    // Permute options and scenarios in T1
    const original = createT1Input();
    const originalEval = expectValid(original);

    const permuted: DecisionInput = {
      ...createT1Input(),
      options: [
        createT1Input().options[2]!,
        {
          ...createT1Input().options[1]!,
          scenarios: [
            createT1Input().options[1]!.scenarios[1]!,
            createT1Input().options[1]!.scenarios[0]!,
          ],
        },
        createT1Input().options[0]!,
      ],
    };
    const permutedEval = expectValid(permuted);

    expect(permutedEval.verdict).toEqual(originalEval.verdict);
    expect(permutedEval.lossProfileReference).toEqual(originalEval.lossProfileReference);
    expect(permutedEval.thresholds).toEqual(originalEval.thresholds);

    for (const id of ['A', 'B', 'C']) {
      const origOpt = getOption(originalEval, id);
      const permOpt = getOption(permutedEval, id);
      expect({ ...permOpt, scenarios: [...permOpt.scenarios].sort((x, y) => x.id.localeCompare(y.id)) }).toEqual({
        ...origOpt,
        scenarios: [...origOpt.scenarios].sort((x, y) => x.id.localeCompare(y.id)),
      });
    }
  });

  it('INV-zero-probability branch: p = 0% does not affect EV or limits, whereas p = 0.0001% does', () => {
    const base = createT1Input();
    base.maxBudget = 10000;
    base.maxAcceptableLoss = 6000;

    const withoutZeroEval = expectValid(base);
    const optAWithout = getOption(withoutZeroEval, 'A');

    const withZeroBranch = structuredClone(base);
    withZeroBranch.options[1]!.scenarios.push({
      id: 'a-impossible',
      label: 'Katastrofa 0%',
      outcome: -500_000,
      probability: '0',
    });

    const withZeroEval = expectValid(withZeroBranch);
    const optAWithZero = getOption(withZeroEval, 'A');

    expect(optAWithZero.status).toBe('feasible');
    expect(optAWithZero.ev).toBe(optAWithout.ev);
    expect(optAWithZero.lossProbability).toBe(optAWithout.lossProbability);
    expect(optAWithZero.maxRelativeLoss).toBe(optAWithout.maxRelativeLoss);
    expect(optAWithZero.requiredCash).toBe(optAWithout.requiredCash);
    expect(optAWithZero.worstNetLoss).toBe(optAWithout.worstNetLoss);
    expect(optAWithZero.glRatio).toEqual(optAWithout.glRatio);

    // Same catastrophic branch with tiny positive p = 0.0001% now affects EV and both limits
    const withTinyBranch = structuredClone(base);
    withTinyBranch.options[1]!.scenarios[0]!.probability = '39.9999';
    withTinyBranch.options[1]!.scenarios.push({
      id: 'a-rare',
      label: 'Rzadka katastrofa',
      outcome: -500_000,
      probability: '0.0001',
    });

    const withTinyEval = expectValid(withTinyBranch);
    const optAWithTiny = getOption(withTinyEval, 'A');

    expect(optAWithTiny.status).toBe('excluded');
    expect(optAWithTiny.exclusionReasons).toEqual(['budget', 'lossLimit']);
    expect(optAWithTiny.hasTinyPositiveLossProb).toBe(true);
    expect(optAWithTiny.worstNetLoss).toBe('505000');
    expect(optAWithTiny.requiredCash).toBe('505000');
    expect(optAWithTiny.ev).not.toBe(optAWithout.ev);
  });

  it('handles out-of-domain p* (< 0% and > 100%) and upfrontCost* (<= 0 and fractional 2999.5 -> 2999)', () => {
    // p* < 0% (option always better than base) and p* > 100% (target always better)
    const dominanceInput: DecisionInput = {
      title: 'Progi poza dziedziną',
      horizonMonths: null,
      maxBudget: null,
      maxAcceptableLoss: null,
      options: [
        {
          id: 'C',
          name: 'Baza',
          isBase: true,
          isSelectable: true,
          upfrontCost: 0,
          mode: 'certain',
          scenarios: [{ id: 'c-1', label: 'Zero', outcome: 0, probability: null }],
        },
        {
          id: 'AlwaysWin',
          name: 'Zawsze wygrywa',
          isBase: false,
          isSelectable: true,
          upfrontCost: 0,
          mode: 'scenarios',
          scenarios: [
            { id: 'w-1', label: 'Wysoki', outcome: 5000, probability: '50' },
            { id: 'w-2', label: 'Niższy', outcome: 1000, probability: '50' },
          ],
        },
        {
          id: 'AlwaysLose',
          name: 'Zawsze przegrywa',
          isBase: false,
          isSelectable: true,
          upfrontCost: 0,
          mode: 'scenarios',
          scenarios: [
            { id: 'l-1', label: 'Lepszy', outcome: -100, probability: '50' },
            { id: 'l-2', label: 'Gorszy', outcome: -500, probability: '50' },
          ],
        },
      ],
    };

    const domEval = expectValid(dominanceInput);
    const optWin = getOption(domEval, 'AlwaysWin');
    const optLose = getOption(domEval, 'AlwaysLose');

    expect(optWin.thresholds.probabilityVsBase).toMatchObject({
      status: 'outOfDomain',
      thresholdPercent: null,
      complementThresholdPercent: null,
      outOfDomainDominance: 'optionAlwaysBetter',
    });
    expect(optLose.thresholds.probabilityVsBase).toMatchObject({
      status: 'outOfDomain',
      thresholdPercent: null,
      complementThresholdPercent: null,
      outOfDomainDominance: 'targetAlwaysBetter',
    });
    expect(optLose.thresholds.probabilityVsBestCompetitor).toMatchObject({
      status: 'outOfDomain',
      outOfDomainDominance: 'targetAlwaysBetter',
    });

    // upfrontCost* <= 0: algebraicTie = 0 and algebraicTie < 0 both yield strictAdvantageStatus = outOfDomain
    expect(optLose.thresholds.upfrontCostVsBestCompetitor).toMatchObject({
      algebraicTiePln: '-3300',
      tieStatus: 'outOfDomain',
      firstStrictAdvantagePln: null,
      strictAdvantageStatus: 'outOfDomain',
    });

    const tieAtZeroInput: DecisionInput = {
      horizonMonths: null,
      maxBudget: null,
      maxAcceptableLoss: null,
      options: [
        {
          id: 'B',
          name: 'Baza',
          isBase: true,
          isSelectable: true,
          upfrontCost: 0,
          mode: 'certain',
          scenarios: [{ id: 'b-1', label: 'Baza', outcome: 1000, probability: null }],
        },
        {
          id: 'A',
          name: 'Remis przy zerze',
          isBase: false,
          isSelectable: true,
          upfrontCost: 500,
          mode: 'certain',
          scenarios: [{ id: 'a-1', label: 'Wynik', outcome: 1000, probability: null }],
        },
      ],
    };
    const tieAtZeroA = getOption(expectValid(tieAtZeroInput), 'A');
    expect(tieAtZeroA.thresholds.upfrontCostVsBestCompetitor).toMatchObject({
      algebraicTiePln: '0',
      tieStatus: 'inDomain',
      firstStrictAdvantagePln: null,
      strictAdvantageStatus: 'outOfDomain',
    });

    // Fractional upfrontCost* = 2999.5 => firstStrictAdvantagePln = 2999
    const fractionalInput: DecisionInput = {
      horizonMonths: null,
      maxBudget: null,
      maxAcceptableLoss: null,
      options: [
        {
          id: 'B',
          name: 'Lider',
          isBase: true,
          isSelectable: true,
          upfrontCost: 0,
          mode: 'certain',
          scenarios: [{ id: 'b-1', label: 'Pewne', outcome: 7000, probability: null }],
        },
        {
          id: 'A',
          name: 'Ułamkowy próg',
          isBase: false,
          isSelectable: true,
          upfrontCost: 5000,
          mode: 'scenarios',
          scenarios: [
            { id: 'a-1', label: 'Wysoki', outcome: 20000, probability: '50' },
            { id: 'a-2', label: 'Niski', outcome: -1, probability: '50' },
          ],
        },
      ],
    };
    const fracEval = expectValid(fractionalInput);
    const fracA = getOption(fracEval, 'A');
    expect(fracA.ev).toBe('4999.5');
    expect(fracA.thresholds.upfrontCostVsBestCompetitor).toMatchObject({
      algebraicTiePln: '2999.5',
      tieStatus: 'inDomain',
      firstStrictAdvantagePln: '2999',
      strictAdvantageStatus: 'inDomain',
    });
  });

  it('emits non-blocking warnings for horizonMonths > 24 and >= 2 uncertain options', () => {
    const h24 = createT1Input();
    h24.horizonMonths = 24;
    expect(expectValid(h24).warnings.some((w) => w.code === 'LONG_HORIZON')).toBe(false);

    const h25 = createT1Input();
    h25.horizonMonths = 25;
    expect(expectValid(h25).warnings.some((w) => w.code === 'LONG_HORIZON')).toBe(true);

    // Only 1 uncertain option in T1 => no NO_SHARED_STATES warning
    expect(expectValid(h24).warnings.some((w) => w.code === 'NO_SHARED_STATES')).toBe(false);

    // 2 uncertain options => NO_SHARED_STATES warning
    const twoUncertain: DecisionInput = {
      horizonMonths: 12,
      maxBudget: null,
      maxAcceptableLoss: null,
      options: [
        {
          id: 'B',
          name: 'Niepewna baza',
          isBase: true,
          isSelectable: true,
          upfrontCost: 0,
          mode: 'scenarios',
          scenarios: [
            { id: 'b-1', label: 'W górę', outcome: 1000, probability: '50' },
            { id: 'b-2', label: 'W dół', outcome: -1000, probability: '50' },
          ],
        },
        {
          id: 'A',
          name: 'Niepewna alternatywa',
          isBase: false,
          isSelectable: true,
          upfrontCost: 0,
          mode: 'scenarios',
          scenarios: [
            { id: 'a-1', label: 'Sukces', outcome: 4000, probability: '40' },
            { id: 'a-2', label: 'Strata', outcome: -2000, probability: '60' },
          ],
        },
      ],
    };
    const twoUncertainEval = expectValid(twoUncertain);
    expect(twoUncertainEval.warnings.some((w) => w.code === 'NO_SHARED_STATES')).toBe(true);
  });

  it('detects ±2 percentage-point boundary for isNearThreshold and handles zero feasible options', () => {
    // T1 has p*(A vs B) = 50%: at 48% (|48 - 50| = 2) => near threshold; at 47.99% (2.01) => false
    const atBoundary = createT1Input();
    atBoundary.options[1]!.scenarios[0]!.probability = '48';
    atBoundary.options[1]!.scenarios[1]!.probability = '52';
    const atBoundaryA = getOption(expectValid(atBoundary), 'A');
    expect(atBoundaryA.isNearThreshold).toBe(true);
    expect(atBoundaryA.nearThresholdReasons).toEqual(['probabilityWithinTwoPoints']);

    const beyondBoundary = createT1Input();
    beyondBoundary.options[1]!.scenarios[0]!.probability = '47.99';
    beyondBoundary.options[1]!.scenarios[1]!.probability = '52.01';
    const beyondBoundaryA = getOption(expectValid(beyondBoundary), 'A');
    expect(beyondBoundaryA.isNearThreshold).toBe(false);

    // Zero feasible confirmed options (all exceed maxBudget = 100)
    const noFeasible: DecisionInput = {
      title: 'Brak wykonalnych',
      horizonMonths: null,
      maxBudget: 100,
      maxAcceptableLoss: null,
      options: [
        {
          id: 'B',
          name: 'Baza droga',
          isBase: true,
          isSelectable: true,
          upfrontCost: 200,
          mode: 'certain',
          scenarios: [{ id: 'b-1', label: 'Baza', outcome: 0, probability: null }],
        },
        {
          id: 'A',
          name: 'Alternatywa droga',
          isBase: false,
          isSelectable: true,
          upfrontCost: 300,
          mode: 'certain',
          scenarios: [{ id: 'a-1', label: 'Alt', outcome: 500, probability: null }],
        },
      ],
    };
    const noFeasibleEval = expectValid(noFeasible);
    expect(noFeasibleEval.feasibleConfirmedIds).toEqual([]);
    expect(noFeasibleEval.verdict.type).toBe('singleOrNoFeasible');
    expect(noFeasibleEval.verdict.feasibleConfirmedCount).toBe(0);
    expect(noFeasibleEval.verdict.leaderOptionIds).toEqual([]);
  });

  it('INV-determinism: repeated evaluations on the same input produce deeply equal results', () => {
    const input = createT1Input();
    const first = evaluateDecision(input);
    const second = evaluateDecision(input);
    expect(first).toEqual(second);
  });
});

describe('Hard input validation', () => {
  function expectErrorCode(input: DecisionInput, expectedCode: string) {
    const validation = validateDecisionInput(input);
    expect(validation.valid).toBe(false);
    expect(validation.errors.some((error) => error.code === expectedCode)).toBe(true);

    const evaluated = evaluateDecision(input);
    expect(evaluated.ok).toBe(false);
    expect(evaluated.options).toEqual([]);
    expect(evaluated.verdict).toBeNull();
    expect(evaluated.thresholds).toBeNull();
    expect(evaluated.errors.some((error) => error.code === expectedCode)).toBe(true);
    return evaluated.errors;
  }

  it('rejects fractional PLN, NaN, Infinity, out-of-range values, negative limits/upfront, and bad horizonMonths', () => {
    const fracUpfront = createT1Input();
    fracUpfront.options[1]!.upfrontCost = 10.5;
    expectErrorCode(fracUpfront, 'NON_INTEGER_PLN');

    const fracOutcome = createT1Input();
    fracOutcome.options[0]!.scenarios[0]!.outcome = 10.5;
    expectErrorCode(fracOutcome, 'NON_INTEGER_PLN');

    const nanBudget = createT1Input();
    nanBudget.maxBudget = Number.NaN;
    expectErrorCode(nanBudget, 'INVALID_NUMBER');

    const infLoss = createT1Input();
    infLoss.maxAcceptableLoss = Number.POSITIVE_INFINITY;
    expectErrorCode(infLoss, 'INVALID_NUMBER');

    const tooLargeOutcome = createT1Input();
    tooLargeOutcome.options[1]!.scenarios[0]!.outcome = 1_000_000_001;
    expectErrorCode(tooLargeOutcome, 'OUT_OF_RANGE_PLN');

    const tooSmallOutcome = createT1Input();
    tooSmallOutcome.options[1]!.scenarios[0]!.outcome = -1_000_000_001;
    expectErrorCode(tooSmallOutcome, 'OUT_OF_RANGE_PLN');

    const negUpfront = createT1Input();
    negUpfront.options[1]!.upfrontCost = -1;
    expectErrorCode(negUpfront, 'NEGATIVE_VALUE');

    const negBudget = createT1Input();
    negBudget.maxBudget = -100;
    expectErrorCode(negBudget, 'NEGATIVE_VALUE');

    const negLossLimit = createT1Input();
    negLossLimit.maxAcceptableLoss = -1;
    expectErrorCode(negLossLimit, 'NEGATIVE_VALUE');

    const zeroHorizon = createT1Input();
    zeroHorizon.horizonMonths = 0;
    expectErrorCode(zeroHorizon, 'INVALID_HORIZON_MONTHS');

    const fracHorizon = createT1Input();
    fracHorizon.horizonMonths = 1.5;
    expectErrorCode(fracHorizon, 'INVALID_HORIZON_MONTHS');
  });

  it('rejects invalid option counts, missing/multiple bases, duplicate/empty names, and non-selectable alternatives', () => {
    const oneOption = createT1Input();
    oneOption.options = [oneOption.options[0]!];
    expectErrorCode(oneOption, 'INVALID_OPTIONS_COUNT');

    const fiveOptions = createT1Input();
    fiveOptions.options.push(
      {
        id: 'D',
        name: 'Opcja D',
        isBase: false,
        isSelectable: true,
        upfrontCost: 0,
        mode: 'certain',
        scenarios: [{ id: 'd-1', label: 'D', outcome: 0, probability: null }],
      },
      {
        id: 'E',
        name: 'Opcja E',
        isBase: false,
        isSelectable: true,
        upfrontCost: 0,
        mode: 'certain',
        scenarios: [{ id: 'e-1', label: 'E', outcome: 0, probability: null }],
      },
    );
    expectErrorCode(fiveOptions, 'INVALID_OPTIONS_COUNT');

    const zeroBases = createT1Input();
    zeroBases.options[0]!.isBase = false;
    expectErrorCode(zeroBases, 'INVALID_BASE_COUNT');

    const twoBases = createT1Input();
    twoBases.options[1]!.isBase = true;
    expectErrorCode(twoBases, 'INVALID_BASE_COUNT');

    const duplicateNames = createT1Input();
    duplicateNames.options[1]!.name = '  status quo  ';
    expectErrorCode(duplicateNames, 'DUPLICATE_OPTION_NAME');

    const emptyName = createT1Input();
    emptyName.options[1]!.name = '   ';
    expectErrorCode(emptyName, 'EMPTY_OPTION_NAME');

    const nonSelectableAlt = createT1Input();
    nonSelectableAlt.options[1]!.isSelectable = false;
    expectErrorCode(nonSelectableAlt, 'NON_SELECTABLE_ALTERNATIVE');
  });

  it('rejects invalid scenario counts and probability errors, while accepting comma decimals and empty string as null', () => {
    const certainTwo = createT1Input();
    certainTwo.options[0]!.scenarios.push({ id: 'c-2', label: 'Extra', outcome: 100, probability: null });
    expectErrorCode(certainTwo, 'INVALID_SCENARIOS_COUNT');

    const scenariosOne = createT1Input();
    scenariosOne.options[1]!.scenarios = [scenariosOne.options[1]!.scenarios[0]!];
    expectErrorCode(scenariosOne, 'INVALID_SCENARIOS_COUNT');

    const scenariosSix = createT1Input();
    scenariosSix.options[1]!.scenarios = [
      { id: 's1', label: '1', outcome: 0, probability: '20' },
      { id: 's2', label: '2', outcome: 0, probability: '20' },
      { id: 's3', label: '3', outcome: 0, probability: '20' },
      { id: 's4', label: '4', outcome: 0, probability: '20' },
      { id: 's5', label: '5', outcome: 0, probability: '10' },
      { id: 's6', label: '6', outcome: 0, probability: '10' },
    ];
    expectErrorCode(scenariosSix, 'INVALID_SCENARIOS_COUNT');

    const negProb = createT1Input();
    negProb.options[1]!.scenarios[0]!.probability = '-1';
    negProb.options[1]!.scenarios[1]!.probability = '101';
    expectErrorCode(negProb, 'PROBABILITY_OUT_OF_RANGE');

    const overHundredProb = createT1Input();
    overHundredProb.options[1]!.scenarios[0]!.probability = '100.01';
    overHundredProb.options[1]!.scenarios[1]!.probability = '0';
    expectErrorCode(overHundredProb, 'PROBABILITY_OUT_OF_RANGE');

    const nonNumericProb = createT1Input();
    nonNumericProb.options[1]!.scenarios[0]!.probability = 'abc';
    expectErrorCode(nonNumericProb, 'INVALID_PROBABILITY');

    const sumAbove = createT1Input();
    sumAbove.options[1]!.scenarios[0]!.probability = '60';
    sumAbove.options[1]!.scenarios[1]!.probability = '50.5';
    const aboveErrors = expectErrorCode(sumAbove, 'PROBABILITY_SUM_NOT_100');
    expect(aboveErrors[0]?.message).toContain('110,5%');
    expect(aboveErrors[0]?.message).toContain('10,5%');

    const mixedNull = createT1Input();
    mixedNull.options[1]!.scenarios[0]!.probability = '50';
    mixedNull.options[1]!.scenarios[1]!.probability = null;
    expectErrorCode(mixedNull, 'MIXED_PROBABILITIES');

    // Accepts Polish decimal comma
    const commaInput = createT1Input();
    commaInput.options[1]!.scenarios[0]!.probability = '49,96';
    commaInput.options[1]!.scenarios[1]!.probability = '50,04';
    const commaEval = expectValid(commaInput);
    expect(getOption(commaEval, 'A').ev).toBe('4992');

    // Treats empty strings "" as null (missing probabilities)
    const blankStringsInput = createT2Input();
    blankStringsInput.options[1]!.scenarios[0]!.probability = '';
    blankStringsInput.options[1]!.scenarios[1]!.probability = '   ';
    const blankEval = expectValid(blankStringsInput);
    expect(getOption(blankEval, 'A').ev).toBeNull();
    expect(blankEval.verdict.type).toBe('undecidedMissingProbabilities');
  });
});

describe('What-if simulation and formatting / summary text', () => {
  it('simulateDecision does not mutate input, detects verdict changes, and rejects out-of-domain patches cleanly', () => {
    const input = createT1Input();
    const snapshot = structuredClone(input);

    // Probability change 40% -> 55% flips leader from B to A
    const simProbFlip = simulateDecision(input, {
      kind: 'probability',
      optionId: 'A',
      scenarioId: 'a-win',
      probability: '55',
    });
    expect(input).toEqual(snapshot);
    expect(simProbFlip.error).toBeNull();
    expect(simProbFlip.verdictChanged).toBe(true);
    expect(simProbFlip.base.ok && simProbFlip.base.verdict.leaderOptionIds).toEqual(['B']);
    expect(simProbFlip.simulated?.ok && simProbFlip.simulated.verdict.leaderOptionIds).toEqual(['A']);
    expect(
      simProbFlip.simulated?.ok && getOption(simProbFlip.simulated, 'A').scenarios[1]?.probability,
    ).toBe('45');

    // Upfront cost change 5000 -> 2500 flips leader from B to A
    const simUpfrontFlip = simulateDecision(input, {
      kind: 'upfrontCost',
      optionId: 'A',
      upfrontCost: 2500,
    });
    expect(input).toEqual(snapshot);
    expect(simUpfrontFlip.error).toBeNull();
    expect(simUpfrontFlip.verdictChanged).toBe(true);
    expect(simUpfrontFlip.simulated?.ok && simUpfrontFlip.simulated.verdict.leaderOptionIds).toEqual(['A']);

    // Probability change 40% -> 45% does not change verdict
    const simNoFlip = simulateDecision(input, {
      kind: 'probability',
      optionId: 'A',
      scenarioId: 'a-win',
      probability: '45',
    });
    expect(simNoFlip.error).toBeNull();
    expect(simNoFlip.verdictChanged).toBe(false);

    // Rejects invalid patches without breaking base result
    const invalidProb = simulateDecision(input, {
      kind: 'probability',
      optionId: 'A',
      scenarioId: 'a-win',
      probability: '105',
    });
    expect(invalidProb.base.ok).toBe(true);
    expect(invalidProb.simulated).toBeNull();
    expect(invalidProb.verdictChanged).toBe(false);
    expect(invalidProb.error?.code).toBe('PROBABILITY_OUT_OF_RANGE');

    const negUpfront = simulateDecision(input, {
      kind: 'upfrontCost',
      optionId: 'A',
      upfrontCost: -1,
    });
    expect(negUpfront.base.ok).toBe(true);
    expect(negUpfront.verdictChanged).toBe(false);
    expect(negUpfront.error?.code).toBe('NEGATIVE_VALUE');

    const fracUpfront = simulateDecision(input, {
      kind: 'upfrontCost',
      optionId: 'A',
      upfrontCost: 10.5,
    });
    expect(fracUpfront.base.ok).toBe(true);
    expect(fracUpfront.verdictChanged).toBe(false);
    expect(fracUpfront.error?.code).toBe('NON_INTEGER_PLN');

    const wrongMode = simulateDecision(input, {
      kind: 'probability',
      optionId: 'B',
      scenarioId: 'b-1',
      probability: '50',
    });
    expect(wrongMode.base.ok).toBe(true);
    expect(wrongMode.simulated).toBeNull();
    expect(wrongMode.error?.code).toBe('SIMULATION_REQUIRES_TWO_SCENARIOS');

    // Simulating probability on a base with null probabilities (T2) resolves verdict without mutating null base
    const t2 = createT2Input();
    const t2Snapshot = structuredClone(t2);
    const simFromNull = simulateDecision(t2, {
      kind: 'probability',
      optionId: 'A',
      scenarioId: 'a-gain',
      probability: '25',
    });
    expect(t2).toEqual(t2Snapshot);
    expect(simFromNull.error).toBeNull();
    expect(simFromNull.verdictChanged).toBe(true);
    expect(simFromNull.base.ok && simFromNull.base.verdict.type).toBe('undecidedMissingProbabilities');
    expect(simFromNull.simulated?.ok && simFromNull.simulated.verdict.type).toBe('leadsInEv');
    expect(simFromNull.simulated?.ok && simFromNull.simulated.verdict.leaderOptionIds).toEqual(['A']);

    expect(input).toEqual(snapshot);
  });

  it('formats Polish PLN, percentages, G/L ratios, and full plain-text summary report', () => {
    expect(formatPln('5000')).toBe('5 000 zł');
    expect(formatPln('3000', { signed: true })).toBe('+3 000 zł');
    expect(formatPln('-2000', { signed: true })).toBe('−2 000 zł');
    expect(formatPln('0', { signed: true })).toBe('0 zł');
    expect(formatPln('-0.4')).toBe('0 zł');
    expect(formatPln('-0.4', { signed: true, exactWhenSubUnit: true })).toBe('−0,40 zł');
    expect(formatPln('0.4', { signed: true, exactWhenSubUnit: true })).toBe('+0,40 zł');
    expect(formatPln('2999.5', { preserveFraction: true })).toBe('2 999,50 zł');
    expect(formatPln(null)).toBe('Nieznane');

    expect(formatPercent('0')).toBe('0%');
    expect(formatPercent('100')).toBe('100%');
    expect(formatPercent('2.4')).toBe('2,4%');
    expect(formatPercent('33.33333333333333333333')).toBe('33,33%');
    expect(formatPercent('0.005')).toBe('< 0,01%');
    expect(formatPercent('99.995')).toBe('> 99,99%');
    expect(formatPercent(null)).toBe('Nieznane');

    expect(formatGlRatio({ status: 'ok', value: '3' })).toBe('3×');
    expect(formatGlRatio({ status: 'ok', value: '0.33333333333333333333' })).toBe('0,33×');
    expect(formatGlRatio({ status: 'notDefined', value: null })).toBe('Nieokreślone');
    expect(formatGlRatio({ status: 'notApplicable', value: null })).toBe('Nie dotyczy');

    // Summary report for T1 at 49.998% preserves near-threshold detail, thresholds, base, limits, and disclaimer
    const nearT1 = createT1Input();
    nearT1.maxBudget = 10000;
    nearT1.options[1]!.scenarios[0]!.probability = '49.998';
    nearT1.options[1]!.scenarios[1]!.probability = '50.002';
    const nearEval = expectValid(nearT1);
    const summary = formatSummaryText(nearT1, nearEval);

    expect(summary).toContain('Decyzja: Projekt ryzykowny vs pewne usprawnienie');
    expect(summary).toContain('Punkt odniesienia: Status quo');
    expect(summary).toContain('maks. budżet 10 000 zł');
    expect(summary).toContain('Prowadzi w średniej: Pewne usprawnienie [Blisko progu]');
    expect(summary).toContain('−0,40 zł (Blisko progu)');
    expect(summary).toContain('Progi zmiany wniosku i limitów:');
    expect(summary).toContain('50%');
    expect(summary).toContain('25%');
    expect(summary).toContain('Zastrzeżenie:');
    expect(summary).toContain('nie stanowi porady finansowej, prawnej ani medycznej');

    // Summary report for T4 with maxBudget exclusion and for invalid input
    const t4Budget = createT4Input(250);
    const t4Summary = formatSummaryText(t4Budget, expectValid(t4Budget));
    expect(t4Summary).toContain('maks. budżet 250 zł');
    expect(t4Summary).toContain('Wykluczona (przekroczony budżet)');
    expect(t4Summary).toContain('wymagany budżet 300 zł (deficyt −50 zł)');

    const invalidInput = createT1Input();
    invalidInput.options[1]!.upfrontCost = -50;
    const invalidSummary = formatSummaryText(invalidInput, evaluateDecision(invalidInput));
    expect(invalidSummary).toContain('Błędy danych wejściowych:');
    expect(invalidSummary).toContain('Zastrzeżenie:');
  });
});
