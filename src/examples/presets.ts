import type { DecisionInput } from '../engine';

export type PresetId = 't1-project' | 't4-ticket' | 't7-safety';

export interface DecisionPreset {
  id: PresetId;
  shortLabel: string;
  title: string;
  description: string;
  create: () => DecisionInput;
}

/**
 * Returns a fresh minimal decision ready to edit without initial validation errors.
 */
export function createEmptyDecision(): DecisionInput {
  return {
    title: 'Nowa decyzja',
    horizonMonths: null,
    maxBudget: null,
    maxAcceptableLoss: null,
    options: [
      {
        id: 'base',
        name: 'Bez zmian',
        isBase: true,
        isSelectable: true,
        upfrontCost: 0,
        mode: 'certain',
        scenarios: [{ id: 'base-1', label: 'Wynik pewny', outcome: 0, probability: null }],
        safetyFlag: 'ok',
        reversibility: null,
        nonMonetaryNote: '',
      },
      {
        id: 'opt-1',
        name: 'Nowa opcja',
        isBase: false,
        isSelectable: true,
        upfrontCost: 0,
        mode: 'certain',
        scenarios: [{ id: 'opt-1-1', label: 'Wynik pewny', outcome: 0, probability: null }],
        safetyFlag: 'ok',
        reversibility: null,
        nonMonetaryNote: '',
      },
    ],
  };
}

function createT1ProjectPreset(): DecisionInput {
  return {
    title: 'Projekt ryzykowny vs pewne usprawnienie',
    horizonMonths: 12,
    maxBudget: null,
    maxAcceptableLoss: null,
    options: [
      {
        id: 'C',
        name: 'Bez zmian',
        isBase: true,
        isSelectable: true,
        upfrontCost: 0,
        mode: 'certain',
        scenarios: [{ id: 'c-1', label: 'Status quo', outcome: 0, probability: null }],
        safetyFlag: 'ok',
        reversibility: 'easy',
        nonMonetaryNote: 'Brak dodatkowego wysiłku ani ryzyka.',
      },
      {
        id: 'A',
        name: 'Projekt ryzykowny',
        isBase: false,
        isSelectable: true,
        upfrontCost: 5000,
        mode: 'scenarios',
        scenarios: [
          { id: 'a-win', label: 'Sukces projektu', outcome: 20000, probability: '40' },
          { id: 'a-loss', label: 'Brak zwrotu', outcome: 0, probability: '60' },
        ],
        safetyFlag: 'ok',
        reversibility: 'costly',
        nonMonetaryNote: 'Wyższy stres i większy potencjał wzrostu przy powodzeniu.',
      },
      {
        id: 'B',
        name: 'Pewne usprawnienie',
        isBase: false,
        isSelectable: true,
        upfrontCost: 5000,
        mode: 'certain',
        scenarios: [{ id: 'b-1', label: 'Pewny efekt', outcome: 10000, probability: null }],
        safetyFlag: 'ok',
        reversibility: 'easy',
        nonMonetaryNote: 'Przewidywalny nakład czasu i spokojna realizacja.',
      },
    ],
  };
}

function createT4TicketPreset(): DecisionInput {
  return {
    title: 'Zakup biletu dziś vs czekanie na promocję',
    horizonMonths: 1,
    maxBudget: null,
    maxAcceptableLoss: null,
    options: [
      {
        id: 'A',
        name: 'Kup dziś',
        isBase: true,
        isSelectable: true,
        upfrontCost: 180,
        mode: 'certain',
        scenarios: [{ id: 'a-1', label: 'Zakup od razu', outcome: 0, probability: null }],
        safetyFlag: 'ok',
        reversibility: 'easy',
        nonMonetaryNote: 'Spokój i pewne miejsce bez pilnowania cen.',
      },
      {
        id: 'B',
        name: 'Czekaj na promocję',
        isBase: false,
        isSelectable: true,
        upfrontCost: 0,
        mode: 'scenarios',
        scenarios: [
          { id: 'b-promo', label: 'Trafisz na promocję', outcome: -140, probability: '75' },
          { id: 'b-high', label: 'Cena wzrośnie', outcome: -300, probability: '25' },
        ],
        safetyFlag: 'ok',
        reversibility: 'costly',
        nonMonetaryNote: 'Konieczność monitorowania oferty i ryzyko droższego zakupu.',
      },
    ],
  };
}

function createT7SafetyPreset(): DecisionInput {
  return {
    title: 'Szybka korzyść vs ryzyko dla innych',
    horizonMonths: 6,
    maxBudget: null,
    maxAcceptableLoss: null,
    options: [
      {
        id: 'C',
        name: 'Bez publikacji',
        isBase: true,
        isSelectable: true,
        upfrontCost: 0,
        mode: 'certain',
        scenarios: [{ id: 'c-1', label: 'Brak działania', outcome: 0, probability: null }],
        safetyFlag: 'ok',
        reversibility: 'easy',
        nonMonetaryNote: 'Pełne bezpieczeństwo i brak szkody dla innych.',
      },
      {
        id: 'A',
        name: 'Szybka korzyść z ryzykiem szkody',
        isBase: false,
        isSelectable: true,
        upfrontCost: 0,
        mode: 'certain',
        scenarios: [{ id: 'a-1', label: 'Krótkoterminowy zysk', outcome: 10000, probability: null }],
        safetyFlag: 'unacceptableHarm',
        reversibility: 'hard',
        nonMonetaryNote: 'Ryzyko poważnej szkody dla osób trzecich i reputacji.',
      },
      {
        id: 'B',
        name: 'Wariant do weryfikacji',
        isBase: false,
        isSelectable: true,
        upfrontCost: 0,
        mode: 'certain',
        scenarios: [{ id: 'b-1', label: 'Szacowana korzyść', outcome: 8000, probability: null }],
        safetyFlag: 'needsVerification',
        reversibility: 'costly',
        nonMonetaryNote: 'Wymaga sprawdzenia zgodności i potencjalnych skutków ubocznych.',
      },
    ],
  };
}

export const DECISION_PRESETS: readonly DecisionPreset[] = [
  {
    id: 't1-project',
    shortLabel: 'Projekt ryzykowny vs pewny',
    title: 'Projekt ryzykowny vs pewne usprawnienie',
    description: 'Porównanie opcji ryzykownej (40%/60%), pewnego zysku i status quo.',
    create: createT1ProjectPreset,
  },
  {
    id: 't4-ticket',
    shortLabel: 'Bilet dziś vs promocja',
    title: 'Zakup biletu dziś vs czekanie na promocję',
    description: 'Remis średnich z różnym najgorszym scenariuszem i asymetrią 0,33×.',
    create: createT4TicketPreset,
  },
  {
    id: 't7-safety',
    shortLabel: 'Korzyść vs ryzyko szkody',
    title: 'Szybka korzyść vs ryzyko dla innych',
    description: 'Blokada szkody oraz oddzielenie opcji wymagających sprawdzenia.',
    create: createT7SafetyPreset,
  },
];

export function createPresetDecision(presetId: PresetId): DecisionInput {
  const preset = DECISION_PRESETS.find((item) => item.id === presetId);
  if (!preset) {
    return createEmptyDecision();
  }
  return preset.create();
}
