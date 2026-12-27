import { HUNDRED, ZERO, parseDecimalString, toDecimalString } from './decimal';
import { evaluateDecision } from './evaluate';
import type {
  DecisionEvaluation,
  DecisionInput,
  SimulationPatch,
  SimulationResult,
} from './types';

function cloneDecisionInput(input: DecisionInput): DecisionInput {
  return {
    ...(input.title !== undefined ? { title: input.title } : {}),
    horizonMonths: input.horizonMonths,
    maxBudget: input.maxBudget,
    maxAcceptableLoss: input.maxAcceptableLoss,
    options: input.options.map((option) => ({
      ...option,
      scenarios: option.scenarios.map((scenario) => ({ ...scenario })),
    })),
  };
}

function sameSortedIds(a: readonly string[], b: readonly string[]): boolean {
  if (a.length !== b.length) {
    return false;
  }
  const sortedA = [...a].sort();
  const sortedB = [...b].sort();
  for (let i = 0; i < sortedA.length; i += 1) {
    if (sortedA[i] !== sortedB[i]) {
      return false;
    }
  }
  return true;
}

function hasVerdictChanged(
  base: DecisionEvaluation,
  simulated: DecisionEvaluation,
): boolean {
  if (!base.ok || !simulated.ok) {
    return false;
  }

  return (
    base.verdict.type !== simulated.verdict.type ||
    base.verdict.feasibleConfirmedCount !== simulated.verdict.feasibleConfirmedCount ||
    !sameSortedIds(base.verdict.leaderOptionIds, simulated.verdict.leaderOptionIds)
  );
}

/**
 * Evaluates a single-parameter "what-if" patch on a deep clone of DecisionInput
 * without mutating the original input object.
 */
export function simulateDecision(
  input: DecisionInput,
  patch: SimulationPatch,
): SimulationResult {
  const base = evaluateDecision(input);
  const cloned = cloneDecisionInput(input);

  const targetOption = cloned.options.find((option) => option.id === patch.optionId);
  if (!targetOption) {
    return {
      base,
      simulated: null,
      verdictChanged: false,
      error: {
        code: 'SIMULATION_OPTION_NOT_FOUND',
        path: 'patch.optionId',
        message: `Nie znaleziono opcji o identyfikatorze „${patch.optionId}” do symulacji.`,
      },
    };
  }

  if (patch.kind === 'upfrontCost') {
    targetOption.upfrontCost = patch.upfrontCost;
    const simulated = evaluateDecision(cloned);
    return {
      base,
      simulated,
      verdictChanged: hasVerdictChanged(base, simulated),
      error: simulated.ok ? null : (simulated.errors[0] ?? null),
    };
  }

  // patch.kind === 'probability'
  if (targetOption.mode !== 'scenarios' || targetOption.scenarios.length !== 2) {
    return {
      base,
      simulated: null,
      verdictChanged: false,
      error: {
        code: 'SIMULATION_REQUIRES_TWO_SCENARIOS',
        path: 'patch.optionId',
        message: 'Symulacja szansy (%) jest dostępna wyłącznie dla opcji z dokładnie 2 scenariuszami.',
      },
    };
  }

  const scenarioIndex = targetOption.scenarios.findIndex(
    (scenario) => scenario.id === patch.scenarioId,
  );
  if (scenarioIndex === -1) {
    return {
      base,
      simulated: null,
      verdictChanged: false,
      error: {
        code: 'SIMULATION_SCENARIO_NOT_FOUND',
        path: 'patch.scenarioId',
        message: `Nie znaleziono scenariusza o identyfikatorze „${patch.scenarioId}” do symulacji.`,
      },
    };
  }

  const parsedProb = parseDecimalString(patch.probability);
  if (parsedProb === null) {
    return {
      base,
      simulated: null,
      verdictChanged: false,
      error: {
        code: 'INVALID_PROBABILITY',
        path: 'patch.probability',
        message: 'Symulowana szansa musi być poprawną liczbą dziesiętną z zakresu 0–100%.',
      },
    };
  }

  if (parsedProb.lt(ZERO) || parsedProb.gt(HUNDRED)) {
    return {
      base,
      simulated: null,
      verdictChanged: false,
      error: {
        code: 'PROBABILITY_OUT_OF_RANGE',
        path: 'patch.probability',
        message: 'Symulowana szansa musi mieścić się w przedziale od 0% do 100%.',
      },
    };
  }

  const otherIndex = scenarioIndex === 0 ? 1 : 0;
  const complementProb = HUNDRED.minus(parsedProb);
  targetOption.scenarios[scenarioIndex]!.probability = toDecimalString(parsedProb);
  targetOption.scenarios[otherIndex]!.probability = toDecimalString(complementProb);

  const simulated = evaluateDecision(cloned);

  return {
    base,
    simulated,
    verdictChanged: hasVerdictChanged(base, simulated),
    error: simulated.ok ? null : (simulated.errors[0] ?? null),
  };
}
