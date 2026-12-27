import Big from 'big.js';
import type {
  DecisionEvaluation,
  DecisionInput,
  OptionMode,
  Reversibility,
  SafetyFlag,
} from '../engine';

export interface ScenarioFormState {
  id: string;
  label: string;
  outcomeText: string;
  probabilityText: string;
}

export interface OptionFormState {
  id: string;
  name: string;
  isBase: boolean;
  isSelectable: boolean;
  upfrontCostText: string;
  mode: OptionMode;
  scenarios: ScenarioFormState[];
  safetyFlag: SafetyFlag;
  reversibility: Reversibility | null;
  nonMonetaryNote: string;
}

export interface DecisionFormState {
  title: string;
  horizonMonthsText: string;
  maxBudgetText: string;
  maxAcceptableLossText: string;
  options: OptionFormState[];
}

export interface FormValidationIssue {
  path: string;
  contextLabel: string | null;
  message: string;
}

export type ProbabilityBarStatus =
  | { kind: 'empty'; label: string }
  | { kind: 'mixed'; label: string }
  | { kind: 'invalid'; label: string }
  | { kind: 'exact'; label: string }
  | { kind: 'under'; label: string }
  | { kind: 'over'; label: string };

const NUMBER_TOKEN_PATTERN = /^[+-]?(?:\d+(?:\.\d+)?|\.\d+)$/;
const PROBABILITY_PATTERN = /^[+-]?(?:\d+(?:[.,]\d+)?|[.,]\d+)$/;

function normalizeNumericInput(raw: string): string {
  return raw
    .trim()
    .replace(/[−–]/g, '-')
    .replace(/[\s\u00A0]+/g, '')
    .replace(',', '.');
}

function formatBigPolish(value: Big): string {
  if (value.eq(0)) {
    return '0';
  }
  return value.toFixed().replace('.', ',');
}

export function decisionInputToFormState(input: DecisionInput): DecisionFormState {
  return {
    title: input.title ?? '',
    horizonMonthsText: input.horizonMonths === null ? '' : String(input.horizonMonths),
    maxBudgetText: input.maxBudget === null ? '' : String(input.maxBudget),
    maxAcceptableLossText:
      input.maxAcceptableLoss === null ? '' : String(input.maxAcceptableLoss),
    options: input.options.map((option) => ({
      id: option.id,
      name: option.name,
      isBase: option.isBase,
      isSelectable: option.isSelectable,
      upfrontCostText: String(option.upfrontCost),
      mode: option.mode,
      scenarios: option.scenarios.map((scenario) => ({
        id: scenario.id,
        label: scenario.label,
        outcomeText: String(scenario.outcome),
        probabilityText: scenario.probability ?? '',
      })),
      safetyFlag: option.safetyFlag ?? 'ok',
      reversibility: option.reversibility ?? null,
      nonMonetaryNote: option.nonMonetaryNote ?? '',
    })),
  };
}

function parseOptionalNumberField(
  raw: string,
  path: string,
  fieldLabel: string,
  errors: FormValidationIssue[],
): number | null {
  const trimmed = raw.trim();
  if (trimmed === '') {
    return null;
  }

  const normalized = normalizeNumericInput(trimmed);
  if (normalized === '-' || normalized === '+') {
    errors.push({
      path,
      contextLabel: fieldLabel,
      message: 'Dokończ wpisywanie liczby całkowitej.',
    });
    return Number.NaN;
  }

  if (!NUMBER_TOKEN_PATTERN.test(normalized)) {
    errors.push({
      path,
      contextLabel: fieldLabel,
      message: 'Wpisz poprawną liczbę całkowitą.',
    });
    return Number.NaN;
  }

  return Number(normalized);
}

function parseRequiredNumberField(
  raw: string,
  path: string,
  contextLabel: string,
  errors: FormValidationIssue[],
): number {
  const trimmed = raw.trim();
  if (trimmed === '') {
    errors.push({
      path,
      contextLabel,
      message: 'Wpisz kwotę w pełnych złotówkach (np. 0 lub 1000).',
    });
    return Number.NaN;
  }

  const normalized = normalizeNumericInput(trimmed);
  if (normalized === '-' || normalized === '+') {
    errors.push({
      path,
      contextLabel,
      message: 'Dokończ wpisywanie kwoty w pełnych złotówkach.',
    });
    return Number.NaN;
  }

  if (!NUMBER_TOKEN_PATTERN.test(normalized)) {
    errors.push({
      path,
      contextLabel,
      message: 'Wpisz poprawną liczbę całkowitą w pełnych złotówkach.',
    });
    return Number.NaN;
  }

  return Number(normalized);
}

export function parseFormStateToDecisionInput(form: DecisionFormState): {
  input: DecisionInput;
  formErrors: FormValidationIssue[];
} {
  const formErrors: FormValidationIssue[] = [];

  const horizonMonths = parseOptionalNumberField(
    form.horizonMonthsText,
    'horizonMonths',
    'Horyzont (miesiące)',
    formErrors,
  );
  const maxBudget = parseOptionalNumberField(
    form.maxBudgetText,
    'maxBudget',
    'Maksymalny budżet',
    formErrors,
  );
  const maxAcceptableLoss = parseOptionalNumberField(
    form.maxAcceptableLossText,
    'maxAcceptableLoss',
    'Maksymalna akceptowalna strata',
    formErrors,
  );

  const options = form.options.map((option, optionIndex) => {
    const optionLabel = option.name.trim() || `Opcja ${optionIndex + 1}`;
    const upfrontCost = parseRequiredNumberField(
      option.upfrontCostText,
      `options[${optionIndex}].upfrontCost`,
      `${optionLabel} — Nakład na start`,
      formErrors,
    );

    const scenarios = option.scenarios.map((scenario, scenarioIndex) => {
      const scenarioLabel =
        scenario.label.trim() ||
        (option.mode === 'certain' ? 'Efekt w horyzoncie' : `Scenariusz ${scenarioIndex + 1}`);
      const outcome = parseRequiredNumberField(
        scenario.outcomeText,
        `options[${optionIndex}].scenarios[${scenarioIndex}].outcome`,
        `${optionLabel} — ${scenarioLabel}`,
        formErrors,
      );

      const trimmedProb = scenario.probabilityText.trim();
      const probability = option.mode === 'certain' || trimmedProb === '' ? null : trimmedProb;

      return {
        id: scenario.id,
        label: scenario.label,
        outcome,
        probability,
      };
    });

    return {
      id: option.id,
      name: option.name,
      isBase: option.isBase,
      isSelectable: option.isBase ? option.isSelectable : true,
      upfrontCost,
      mode: option.mode,
      scenarios,
      safetyFlag: option.safetyFlag,
      reversibility: option.reversibility,
      nonMonetaryNote: option.nonMonetaryNote,
    };
  });

  return {
    input: {
      title: form.title,
      horizonMonths,
      maxBudget,
      maxAcceptableLoss,
      options,
    },
    formErrors,
  };
}

function getContextLabelForPath(form: DecisionFormState, path: string): string | null {
  if (path === 'horizonMonths') return 'Horyzont (miesiące)';
  if (path === 'maxBudget') return 'Maksymalny budżet';
  if (path === 'maxAcceptableLoss') return 'Maksymalna akceptowalna strata';
  if (path === 'options') return 'Opcje decyzji';

  const optionMatch = /^options\[(\d+)\](?:\.(.*))?$/.exec(path);
  if (!optionMatch) {
    return null;
  }

  const optionIndex = Number(optionMatch[1]);
  const rest = optionMatch[2] ?? '';
  const option = form.options[optionIndex];
  const optionLabel = option?.name.trim() || `Opcja ${optionIndex + 1}`;

  if (rest === 'name') return `${optionLabel} — Nazwa`;
  if (rest === 'upfrontCost') return `${optionLabel} — Nakład na start`;
  if (rest === 'scenarios') return `${optionLabel} — Scenariusze`;
  if (rest === 'isSelectable') return `${optionLabel} — Dostępność`;

  const scenarioMatch = /^scenarios\[(\d+)\]\.(outcome|probability)$/.exec(rest);
  if (scenarioMatch) {
    const scenarioIndex = Number(scenarioMatch[1]);
    const field = scenarioMatch[2];
    const scenario = option?.scenarios[scenarioIndex];
    const scenarioLabel =
      scenario?.label.trim() ||
      (option?.mode === 'certain' ? 'Efekt w horyzoncie' : `Scenariusz ${scenarioIndex + 1}`);
    const fieldLabel = field === 'probability' ? 'Szansa %' : 'Efekt (zł)';
    return `${optionLabel} — ${scenarioLabel} (${fieldLabel})`;
  }

  return optionLabel;
}

export function collectValidationIssues(
  form: DecisionFormState,
  formErrors: readonly FormValidationIssue[],
  evaluation: DecisionEvaluation,
): {
  issues: FormValidationIssue[];
  errorsByPath: Record<string, string>;
} {
  const issues: FormValidationIssue[] = [];
  const errorsByPath: Record<string, string> = {};

  for (const error of formErrors) {
    issues.push(error);
    if (!(error.path in errorsByPath)) {
      errorsByPath[error.path] = error.message;
    }
  }

  if (!evaluation.ok) {
    for (const error of evaluation.errors) {
      if (error.path in errorsByPath) {
        continue;
      }
      const contextLabel = getContextLabelForPath(form, error.path);
      issues.push({
        path: error.path,
        contextLabel,
        message: error.message,
      });
      errorsByPath[error.path] = error.message;
    }
  }

  return { issues, errorsByPath };
}

export function computeScenarioProbabilitySummary(
  scenarios: readonly ScenarioFormState[],
): ProbabilityBarStatus {
  let emptyCount = 0;
  let filledCount = 0;
  let hasInvalid = false;
  let sum = new Big(0);

  for (const scenario of scenarios) {
    const trimmed = scenario.probabilityText.trim();
    if (trimmed === '') {
      emptyCount += 1;
      continue;
    }

    filledCount += 1;
    if (!PROBABILITY_PATTERN.test(trimmed)) {
      hasInvalid = true;
      continue;
    }

    try {
      const value = new Big(trimmed.replace(',', '.'));
      if (value.lt(0) || value.gt(100)) {
        hasInvalid = true;
      } else {
        sum = sum.plus(value);
      }
    } catch {
      hasInvalid = true;
    }
  }

  if (filledCount === 0) {
    return {
      kind: 'empty',
      label: 'Brak szans — policzę wymagany próg',
    };
  }

  if (emptyCount > 0) {
    return {
      kind: 'mixed',
      label: 'Uzupełnij szanse we wszystkich scenariuszach albo wyczyść wszystkie (bez dopełniania)',
    };
  }

  if (hasInvalid) {
    return {
      kind: 'invalid',
      label: 'Popraw nieprawidłowe wartości szans (dozwolone 0–100%)',
    };
  }

  if (sum.eq(100)) {
    return {
      kind: 'exact',
      label: 'Suma szans: 100% / 100%',
    };
  }

  const sumText = formatBigPolish(sum);
  if (sum.lt(100)) {
    const missingText = formatBigPolish(new Big(100).minus(sum));
    return {
      kind: 'under',
      label: `Suma szans: ${sumText}% / 100% (brakuje ${missingText}%)`,
    };
  }

  const excessText = formatBigPolish(sum.minus(100));
  return {
    kind: 'over',
    label: `Suma szans: ${sumText}% / 100% (nadmiar ${excessText}%)`,
  };
}

export function createNewOptionFormState(
  existingOptions: readonly OptionFormState[],
): OptionFormState {
  const existingIds = new Set(existingOptions.map((item) => item.id));
  const existingNames = new Set(existingOptions.map((item) => item.name.trim().toLowerCase()));

  let index = existingOptions.length + 1;
  while (existingIds.has(`opt-${index}`) || existingNames.has(`opcja ${index}`)) {
    index += 1;
  }

  const optionId = `opt-${index}`;
  return {
    id: optionId,
    name: `Opcja ${index}`,
    isBase: false,
    isSelectable: true,
    upfrontCostText: '0',
    mode: 'certain',
    scenarios: [
      {
        id: `${optionId}-s1`,
        label: 'Wynik pewny',
        outcomeText: '0',
        probabilityText: '',
      },
    ],
    safetyFlag: 'ok',
    reversibility: null,
    nonMonetaryNote: '',
  };
}

export function createNewScenarioFormState(
  optionId: string,
  existingScenarios: readonly ScenarioFormState[],
): ScenarioFormState {
  const existingIds = new Set(existingScenarios.map((item) => item.id));
  let index = existingScenarios.length + 1;
  while (existingIds.has(`${optionId}-s${index}`)) {
    index += 1;
  }

  return {
    id: `${optionId}-s${index}`,
    label: `Scenariusz ${index}`,
    outcomeText: '0',
    probabilityText: '',
  };
}

export function setBaseOption(
  form: DecisionFormState,
  targetOptionId: string,
): DecisionFormState {
  return {
    ...form,
    options: form.options.map((option) =>
      option.id === targetOptionId
        ? { ...option, isBase: true }
        : { ...option, isBase: false, isSelectable: true },
    ),
  };
}

export function removeOptionFromForm(
  form: DecisionFormState,
  targetOptionId: string,
): DecisionFormState {
  if (form.options.length <= 2) {
    return form;
  }

  const remaining = form.options.filter((option) => option.id !== targetOptionId);
  const hasBase = remaining.some((option) => option.isBase);

  if (!hasBase && remaining[0]) {
    remaining[0] = { ...remaining[0], isBase: true, isSelectable: true };
  }

  return {
    ...form,
    options: remaining,
  };
}

export function switchOptionMode(
  option: OptionFormState,
  nextMode: OptionMode,
): OptionFormState {
  if (option.mode === nextMode) {
    return option;
  }

  if (nextMode === 'certain') {
    const first = option.scenarios[0] ?? {
      id: `${option.id}-s1`,
      label: 'Wynik pewny',
      outcomeText: '0',
      probabilityText: '',
    };
    return {
      ...option,
      mode: 'certain',
      scenarios: [
        {
          ...first,
          label: first.label.trim() || 'Wynik pewny',
          probabilityText: '',
        },
      ],
    };
  }

  // Switching from 'certain' to 'scenarios': preserve first outcome and add a second blank-probability scenario
  const first = option.scenarios[0] ?? {
    id: `${option.id}-s1`,
    label: 'Scenariusz 1',
    outcomeText: '0',
    probabilityText: '',
  };
  const firstRenamed: ScenarioFormState = {
    ...first,
    label: first.label === 'Wynik pewny' ? 'Scenariusz korzystny' : first.label,
    probabilityText: '',
  };
  const second = createNewScenarioFormState(option.id, [firstRenamed]);
  second.label = 'Scenariusz ostrożny';

  return {
    ...option,
    mode: 'scenarios',
    scenarios: [firstRenamed, second],
  };
}
