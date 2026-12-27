import {
  HUNDRED,
  MAX_ABS_PLN,
  ZERO,
  fromInteger,
  parseDecimalString,
  toDecimalString,
  type DecimalValue,
} from './decimal';
import type {
  DecisionInput,
  DecisionWarning,
  OptionMode,
  Reversibility,
  SafetyFlag,
  ValidationError,
  ValidationResult,
} from './types';

export const DEFAULT_DECISION_TITLE = 'Moja decyzja';

const VALID_MODES: ReadonlySet<string> = new Set<OptionMode>(['certain', 'scenarios']);
const VALID_SAFETY_FLAGS: ReadonlySet<string> = new Set<SafetyFlag>([
  'ok',
  'unacceptableHarm',
  'needsVerification',
]);
const VALID_REVERSIBILITIES: ReadonlySet<string> = new Set<Reversibility>([
  'easy',
  'costly',
  'hard',
]);

export interface NormalizedScenario {
  id: string;
  label: string;
  outcome: DecimalValue;
  probability: DecimalValue | null;
}

export interface NormalizedOption {
  id: string;
  name: string;
  isBase: boolean;
  isSelectable: boolean;
  upfrontCost: DecimalValue;
  mode: OptionMode;
  safetyFlag: SafetyFlag;
  reversibility: Reversibility | null;
  nonMonetaryNote: string;
  hasProbabilities: boolean;
  scenarios: NormalizedScenario[];
}

export interface NormalizedDecision {
  title: string;
  horizonMonths: number | null;
  maxBudget: DecimalValue | null;
  maxAcceptableLoss: DecimalValue | null;
  options: NormalizedOption[];
  baseOptionIndex: number;
}

export interface InternalValidationResult {
  errors: ValidationError[];
  warnings: DecisionWarning[];
  normalized: NormalizedDecision | null;
}

function formatExactPolishDecimal(value: DecimalValue): string {
  return toDecimalString(value).replace('.', ',');
}

function validateIntegerPln(
  value: number,
  path: string,
  fieldLabel: string,
  allowNegative: boolean,
  errors: ValidationError[],
): DecimalValue | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    errors.push({
      code: 'INVALID_NUMBER',
      path,
      message: `${fieldLabel} musi być poprawną liczbą.`,
    });
    return null;
  }

  if (!Number.isInteger(value)) {
    errors.push({
      code: 'NON_INTEGER_PLN',
      path,
      message: `${fieldLabel} musi być liczbą całkowitą w pełnych złotówkach (bez groszy).`,
    });
    return null;
  }

  if (!Number.isSafeInteger(value) || Math.abs(value) > MAX_ABS_PLN) {
    errors.push({
      code: 'OUT_OF_RANGE_PLN',
      path,
      message: `${fieldLabel} przekracza dopuszczalny zakres ±1 000 000 000 zł.`,
    });
    return null;
  }

  if (!allowNegative && value < 0) {
    errors.push({
      code: 'NEGATIVE_VALUE',
      path,
      message: `${fieldLabel} nie może być ujemna.`,
    });
    return null;
  }

  return fromInteger(value);
}

export function normalizeDecisionTitle(title: string | undefined): string {
  const trimmed = typeof title === 'string' ? title.trim() : '';
  return trimmed.length > 0 ? trimmed : DEFAULT_DECISION_TITLE;
}

export function validateAndNormalizeDecision(input: DecisionInput): InternalValidationResult {
  const errors: ValidationError[] = [];
  const warnings: DecisionWarning[] = [];

  const title = normalizeDecisionTitle(input.title);

  // Horizon validation
  let horizonMonths: number | null = null;
  if (input.horizonMonths !== null) {
    if (
      typeof input.horizonMonths !== 'number' ||
      !Number.isFinite(input.horizonMonths) ||
      !Number.isSafeInteger(input.horizonMonths) ||
      input.horizonMonths <= 0
    ) {
      errors.push({
        code: 'INVALID_HORIZON_MONTHS',
        path: 'horizonMonths',
        message: 'Horyzont czasowy musi być liczbą całkowitą większą od 0 miesięcy.',
      });
    } else {
      horizonMonths = input.horizonMonths;
      if (horizonMonths > 24) {
        warnings.push({
          code: 'LONG_HORIZON',
          path: 'horizonMonths',
          message:
            'Horyzont przekracza 24 miesiące — kalkulator nie uwzględnia inflacji ani wartości pieniądza w czasie.',
        });
      }
    }
  }

  // Limits validation
  const maxBudget =
    input.maxBudget === null
      ? null
      : validateIntegerPln(input.maxBudget, 'maxBudget', 'Maksymalny budżet', false, errors);

  const maxAcceptableLoss =
    input.maxAcceptableLoss === null
      ? null
      : validateIntegerPln(
          input.maxAcceptableLoss,
          'maxAcceptableLoss',
          'Maksymalna akceptowalna strata',
          false,
          errors,
        );

  // Options collection validation
  if (!Array.isArray(input.options) || input.options.length < 2 || input.options.length > 4) {
    errors.push({
      code: 'INVALID_OPTIONS_COUNT',
      path: 'options',
      message: 'Decyzja musi zawierać od 2 do 4 opcji.',
    });
  }

  const options = Array.isArray(input.options) ? input.options : [];
  let baseCount = 0;
  let baseOptionIndex = -1;
  const seenOptionIds = new Set<string>();
  const seenNormalizedNames = new Set<string>();
  const normalizedOptions: NormalizedOption[] = [];

  for (let i = 0; i < options.length; i += 1) {
    const option = options[i];
    if (!option) {
      continue;
    }

    const optionPath = `options[${i}]`;

    // Option ID
    const id = typeof option.id === 'string' ? option.id.trim() : '';
    if (id.length === 0) {
      errors.push({
        code: 'EMPTY_OPTION_ID',
        path: `${optionPath}.id`,
        message: 'Identyfikator opcji nie może być pusty.',
      });
    } else if (seenOptionIds.has(id)) {
      errors.push({
        code: 'DUPLICATE_OPTION_ID',
        path: `${optionPath}.id`,
        message: `Identyfikator opcji „${id}” jest zduplikowany.`,
      });
    } else {
      seenOptionIds.add(id);
    }

    // Option name
    const trimmedName = typeof option.name === 'string' ? option.name.trim() : '';
    if (trimmedName.length === 0) {
      errors.push({
        code: 'EMPTY_OPTION_NAME',
        path: `${optionPath}.name`,
        message: 'Nazwa opcji nie może być pusta.',
      });
    } else {
      const canonicalName = trimmedName.toLowerCase();
      if (seenNormalizedNames.has(canonicalName)) {
        errors.push({
          code: 'DUPLICATE_OPTION_NAME',
          path: `${optionPath}.name`,
          message: `Nazwa opcji „${trimmedName}” jest zduplikowana.`,
        });
      } else {
        seenNormalizedNames.add(canonicalName);
      }
    }

    // Base & selectability
    if (option.isBase) {
      baseCount += 1;
      baseOptionIndex = i;
    } else if (!option.isSelectable) {
      errors.push({
        code: 'NON_SELECTABLE_ALTERNATIVE',
        path: `${optionPath}.isSelectable`,
        message:
          'Tylko punkt odniesienia (baza) może być oznaczony jako niedostępny do wyboru.',
      });
    }

    // Upfront cost
    const upfrontCost = validateIntegerPln(
      option.upfrontCost,
      `${optionPath}.upfrontCost`,
      'Nakład początkowy',
      false,
      errors,
    );

    // Safety flag
    const rawSafetyFlag = option.safetyFlag ?? 'ok';
    if (!VALID_SAFETY_FLAGS.has(rawSafetyFlag)) {
      errors.push({
        code: 'INVALID_SAFETY_FLAG',
        path: `${optionPath}.safetyFlag`,
        message: 'Nieprawidłowa flaga bezpieczeństwa opcji.',
      });
    }

    // Reversibility
    const rawReversibility = option.reversibility ?? null;
    if (rawReversibility !== null && !VALID_REVERSIBILITIES.has(rawReversibility)) {
      errors.push({
        code: 'INVALID_REVERSIBILITY',
        path: `${optionPath}.reversibility`,
        message: 'Nieprawidłowa klasa odwracalności opcji.',
      });
    }

    // Mode & scenarios count
    const isModeValid = VALID_MODES.has(option.mode);
    if (!isModeValid) {
      errors.push({
        code: 'INVALID_OPTION_MODE',
        path: `${optionPath}.mode`,
        message: 'Tryb opcji musi mieć wartość „certain” lub „scenarios”.',
      });
    }

    const scenarios = Array.isArray(option.scenarios) ? option.scenarios : [];
    if (option.mode === 'certain' && scenarios.length !== 1) {
      errors.push({
        code: 'INVALID_SCENARIOS_COUNT',
        path: `${optionPath}.scenarios`,
        message: 'Opcja w trybie pewnego wyniku musi mieć dokładnie 1 scenariusz.',
      });
    } else if (option.mode === 'scenarios' && (scenarios.length < 2 || scenarios.length > 5)) {
      errors.push({
        code: 'INVALID_SCENARIOS_COUNT',
        path: `${optionPath}.scenarios`,
        message: 'Opcja w trybie scenariuszy musi mieć od 2 do 5 gałęzi.',
      });
    }

    // Scenarios validation
    const seenScenarioIds = new Set<string>();
    const normalizedScenarios: NormalizedScenario[] = [];
    let missingProbCount = 0;
    let presentProbCount = 0;
    let probabilityParseOrRangeError = false;
    let probSum = ZERO;

    for (let j = 0; j < scenarios.length; j += 1) {
      const scenario = scenarios[j];
      if (!scenario) {
        continue;
      }

      const scenarioPath = `${optionPath}.scenarios[${j}]`;
      const scenarioId = typeof scenario.id === 'string' ? scenario.id.trim() : '';
      if (scenarioId.length === 0) {
        errors.push({
          code: 'EMPTY_SCENARIO_ID',
          path: `${scenarioPath}.id`,
          message: 'Identyfikator scenariusza nie może być pusty.',
        });
      } else if (seenScenarioIds.has(scenarioId)) {
        errors.push({
          code: 'DUPLICATE_SCENARIO_ID',
          path: `${scenarioPath}.id`,
          message: `Identyfikator scenariusza „${scenarioId}” jest zduplikowany.`,
        });
      } else {
        seenScenarioIds.add(scenarioId);
      }

      const trimmedLabel = typeof scenario.label === 'string' ? scenario.label.trim() : '';
      const label =
        trimmedLabel.length > 0
          ? trimmedLabel
          : option.mode === 'certain'
            ? 'Wynik pewny'
            : `Scenariusz ${j + 1}`;

      const outcome = validateIntegerPln(
        scenario.outcome,
        `${scenarioPath}.outcome`,
        'Wynik scenariusza',
        true,
        errors,
      );

      let parsedProb: DecimalValue | null = null;
      if (option.mode === 'certain') {
        parsedProb = HUNDRED;
      } else if (option.mode === 'scenarios') {
        const isBlank =
          scenario.probability === null ||
          (typeof scenario.probability === 'string' && scenario.probability.trim() === '');

        if (isBlank) {
          missingProbCount += 1;
          parsedProb = null;
        } else if (typeof scenario.probability !== 'string') {
          presentProbCount += 1;
          probabilityParseOrRangeError = true;
          errors.push({
            code: 'INVALID_PROBABILITY',
            path: `${scenarioPath}.probability`,
            message: 'Szansa musi być poprawną liczbą dziesiętną z zakresu 0–100%.',
          });
        } else {
          presentProbCount += 1;
          const decimalProb = parseDecimalString(scenario.probability);
          if (decimalProb === null) {
            probabilityParseOrRangeError = true;
            errors.push({
              code: 'INVALID_PROBABILITY',
              path: `${scenarioPath}.probability`,
              message: 'Szansa musi być poprawną liczbą dziesiętną (np. 25 lub 33,5).',
            });
          } else if (decimalProb.lt(ZERO) || decimalProb.gt(HUNDRED)) {
            probabilityParseOrRangeError = true;
            errors.push({
              code: 'PROBABILITY_OUT_OF_RANGE',
              path: `${scenarioPath}.probability`,
              message: 'Szansa w scenariuszu musi mieścić się w przedziale od 0% do 100%.',
            });
          } else {
            parsedProb = decimalProb;
            probSum = probSum.plus(decimalProb);
          }
        }
      }

      if (outcome !== null) {
        normalizedScenarios.push({
          id: scenarioId,
          label,
          outcome,
          probability: parsedProb,
        });
      }
    }

    if (option.mode === 'scenarios' && scenarios.length >= 2 && scenarios.length <= 5) {
      if (missingProbCount > 0 && presentProbCount > 0) {
        errors.push({
          code: 'MIXED_PROBABILITIES',
          path: `${optionPath}.scenarios`,
          message:
            'W jednej opcji podaj szanse dla wszystkich scenariuszy albo zostaw wszystkie puste (bez automatycznego dopełniania).',
        });
      } else if (
        missingProbCount === 0 &&
        presentProbCount === scenarios.length &&
        !probabilityParseOrRangeError &&
        !probSum.eq(HUNDRED)
      ) {
        const diff = probSum.minus(HUNDRED);
        const sumText = formatExactPolishDecimal(probSum);
        const deltaText = formatExactPolishDecimal(diff.abs());
        const detail = diff.lt(ZERO)
          ? `brakuje ${deltaText}% do 100%`
          : `przekroczono 100% o ${deltaText}%`;
        errors.push({
          code: 'PROBABILITY_SUM_NOT_100',
          path: `${optionPath}.scenarios`,
          message: `Suma szans wynosi ${sumText}% — ${detail} (bez automatycznej normalizacji).`,
        });
      }
    }

    if (upfrontCost !== null && isModeValid) {
      normalizedOptions.push({
        id,
        name: trimmedName,
        isBase: option.isBase,
        isSelectable: option.isSelectable,
        upfrontCost,
        mode: option.mode,
        safetyFlag: rawSafetyFlag,
        reversibility: rawReversibility,
        nonMonetaryNote: typeof option.nonMonetaryNote === 'string' ? option.nonMonetaryNote.trim() : '',
        hasProbabilities: option.mode === 'certain' || missingProbCount === 0,
        scenarios: normalizedScenarios,
      });
    }
  }

  if (options.length > 0 && baseCount !== 1) {
    errors.push({
      code: 'INVALID_BASE_COUNT',
      path: 'options',
      message:
        baseCount === 0
          ? 'Wskaż dokładnie jedną opcję jako punkt odniesienia (bazę).'
          : 'Tylko jedna opcja może być punktem odniesienia (bazą).',
    });
  }

  if (errors.length > 0) {
    return {
      errors,
      warnings,
      normalized: null,
    };
  }

  // Non-blocking warning: comparing two uncertain options without shared states
  let uncertainOptionsCount = 0;
  for (const option of normalizedOptions) {
    const reachableNets: DecimalValue[] = [];
    for (const scenario of option.scenarios) {
      if (scenario.probability === null || scenario.probability.gt(ZERO)) {
        reachableNets.push(scenario.outcome.minus(option.upfrontCost));
      }
    }
    const firstNet = reachableNets[0];
    if (firstNet !== undefined && reachableNets.some((net) => !net.eq(firstNet))) {
      uncertainOptionsCount += 1;
    }
  }

  if (uncertainOptionsCount >= 2) {
    warnings.push({
      code: 'NO_SHARED_STATES',
      path: 'options',
      message:
        'Porównujesz co najmniej dwie opcje niepewne — model nie zakłada wspólnych stanów świata i nie wylicza prawdopodobieństwa przewagi P(A < B).',
    });
  }

  return {
    errors,
    warnings,
    normalized: {
      title,
      horizonMonths,
      maxBudget,
      maxAcceptableLoss,
      options: normalizedOptions,
      baseOptionIndex,
    },
  };
}

export function validateDecisionInput(input: DecisionInput): ValidationResult {
  const result = validateAndNormalizeDecision(input);
  return {
    valid: result.errors.length === 0,
    errors: result.errors,
    warnings: result.warnings,
  };
}
