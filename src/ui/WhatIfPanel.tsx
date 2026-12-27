import {
  formatPercent,
  formatPln,
  type DecisionInput,
  type ProbabilityThreshold,
  type UpfrontCostThreshold,
  type ValidDecisionEvaluation,
} from '../engine';

export type WhatIfParameter =
  | {
      key: string;
      kind: 'probability';
      optionId: string;
      optionName: string;
      scenarioId: string;
      scenarioLabel: string;
      complementScenarioLabel: string;
      label: string;
      baseValueText: string;
      baseComplementValueText: string;
      threshold: ProbabilityThreshold | null;
    }
  | {
      key: string;
      kind: 'upfrontCost';
      optionId: string;
      optionName: string;
      label: string;
      baseUpfrontCost: number;
      baseValueText: string;
      sliderMax: number;
      sliderStep: number;
      threshold: UpfrontCostThreshold | null;
    };

export interface ActiveSimulationDraft {
  parameterKey: string;
  rawValueText: string;
}

const MAX_SLIDER_PLN = 1_000_000_000;

function roundUpNice(value: number): number {
  if (value <= 500) {
    return Math.max(100, Math.ceil(value / 50) * 50);
  }
  if (value <= 2000) {
    return Math.ceil(value / 250) * 250;
  }
  if (value <= 10000) {
    return Math.ceil(value / 1000) * 1000;
  }
  if (value <= 50000) {
    return Math.ceil(value / 5000) * 5000;
  }
  if (value <= 250000) {
    return Math.ceil(value / 10000) * 10000;
  }
  const magnitude = 10 ** Math.floor(Math.log10(value));
  const step = magnitude / 2;
  return Math.min(MAX_SLIDER_PLN, Math.ceil(value / step) * step);
}

function chooseUpfrontSliderStep(max: number): number {
  if (max <= 500) return 5;
  if (max <= 2500) return 25;
  if (max <= 15000) return 100;
  if (max <= 100000) return 500;
  return 1000;
}

export function buildWhatIfParameters(
  baseInput: DecisionInput,
  baseEvaluation: ValidDecisionEvaluation,
): WhatIfParameter[] {
  const params: WhatIfParameter[] = [];
  const evalById = new Map(baseEvaluation.options.map((opt) => [opt.id, opt]));

  // 1. Probability parameters for all 2-branch options first
  for (const option of baseInput.options) {
    if (option.mode !== 'scenarios' || option.scenarios.length !== 2) {
      continue;
    }

    const optEval = evalById.get(option.id);
    if (!optEval) {
      continue;
    }

    const primaryThreshold =
      optEval.thresholds.probabilityVsBestCompetitor ?? optEval.thresholds.probabilityVsBase;
    const primaryScenario =
      option.scenarios.find((s) => s.id === primaryThreshold?.scenarioId) ?? option.scenarios[0]!;
    const complementScenario =
      option.scenarios.find((s) => s.id !== primaryScenario.id) ?? option.scenarios[1]!;

    const primaryLabel = primaryScenario.label.trim() || 'Scenariusz 1';
    const complementLabel = complementScenario.label.trim() || 'Scenariusz 2';

    const primaryEvalScenario = optEval.scenarios.find((s) => s.id === primaryScenario.id);
    const complementEvalScenario = optEval.scenarios.find((s) => s.id === complementScenario.id);

    params.push({
      key: `prob:${option.id}:${primaryScenario.id}`,
      kind: 'probability',
      optionId: option.id,
      optionName: optEval.name,
      scenarioId: primaryScenario.id,
      scenarioLabel: primaryLabel,
      complementScenarioLabel: complementLabel,
      label: `${optEval.name} — Szansa: ${primaryLabel} (%)`,
      baseValueText: primaryEvalScenario?.probability ?? '',
      baseComplementValueText: complementEvalScenario?.probability ?? '',
      threshold: primaryThreshold,
    });
  }

  // 2. Upfront cost parameters for every option
  for (const option of baseInput.options) {
    const optEval = evalById.get(option.id);
    if (!optEval) {
      continue;
    }

    const threshold = optEval.thresholds.upfrontCostVsBestCompetitor;
    const tieNum =
      threshold && threshold.tieStatus === 'inDomain' ? Number(threshold.algebraicTiePln) : 0;
    const maxBudgetNum = baseInput.maxBudget !== null && baseInput.maxBudget > 0 ? baseInput.maxBudget : 0;

    const referenceMax = Math.max(option.upfrontCost, tieNum, maxBudgetNum, 500);
    const sliderMax = roundUpNice(Math.min(MAX_SLIDER_PLN, Math.max(referenceMax * 1.6, option.upfrontCost + 1000)));
    const sliderStep = chooseUpfrontSliderStep(sliderMax);

    params.push({
      key: `upfront:${option.id}`,
      kind: 'upfrontCost',
      optionId: option.id,
      optionName: optEval.name,
      label: `${optEval.name} — Nakład na start (zł)`,
      baseUpfrontCost: option.upfrontCost,
      baseValueText: String(option.upfrontCost),
      sliderMax,
      sliderStep,
      threshold,
    });
  }

  return params;
}

function clampPercent(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, value));
}

interface WhatIfPanelProps {
  parameters: readonly WhatIfParameter[];
  selectedParam: WhatIfParameter | null;
  draft: ActiveSimulationDraft | null;
  isSimulationActive: boolean;
  simulationError: string | null;
  simulatedEvaluation: ValidDecisionEvaluation | null;
  onSelectParameter: (key: string) => void;
  onValueChange: (rawValueText: string) => void;
  onReset: () => void;
}

export function WhatIfPanel({
  parameters,
  selectedParam,
  draft,
  isSimulationActive,
  simulationError,
  simulatedEvaluation,
  onSelectParameter,
  onValueChange,
  onReset,
}: WhatIfPanelProps) {
  if (!selectedParam || parameters.length === 0) {
    return null;
  }

  const inputText =
    draft && draft.parameterKey === selectedParam.key
      ? draft.rawValueText
      : selectedParam.baseValueText;

  // Numeric value for the range slider visual thumb
  let sliderValue: number;
  if (selectedParam.kind === 'probability') {
    const parsed = Number(inputText.trim().replace(',', '.'));
    if (inputText.trim() !== '' && Number.isFinite(parsed)) {
      sliderValue = clampPercent(parsed);
    } else if (
      selectedParam.threshold?.status === 'inDomain' &&
      selectedParam.threshold.thresholdPercent !== null
    ) {
      sliderValue = clampPercent(Number(selectedParam.threshold.thresholdPercent));
    } else {
      sliderValue = 50;
    }
  } else {
    const normalized = inputText.trim().replace(/[−–]/g, '-').replace(/[\s\u00A0]+/g, '').replace(',', '.');
    const parsed = Number(normalized);
    if (normalized !== '' && Number.isFinite(parsed) && parsed >= 0) {
      sliderValue = Math.min(selectedParam.sliderMax, Math.round(parsed));
    } else {
      sliderValue = selectedParam.baseUpfrontCost;
    }
  }

  // Complement display for 2-branch probability
  let complementLiveText: string | null = null;
  if (selectedParam.kind === 'probability' && !simulationError) {
    const activeEval = isSimulationActive && simulatedEvaluation ? simulatedEvaluation : null;
    if (activeEval) {
      const simOption = activeEval.options.find((opt) => opt.id === selectedParam.optionId);
      const complementScenario = simOption?.scenarios.find((s) => s.id !== selectedParam.scenarioId);
      if (complementScenario?.probability !== null && complementScenario?.probability !== undefined) {
        complementLiveText = `${selectedParam.complementScenarioLabel}: ${formatPercent(complementScenario.probability)}`;
      }
    } else if (selectedParam.baseComplementValueText !== '') {
      complementLiveText = `${selectedParam.complementScenarioLabel}: ${formatPercent(selectedParam.baseComplementValueText)}`;
    }
  }

  // Threshold visualization bar data (only when an in-domain threshold exists)
  let thresholdBar: {
    thresholdPct: number;
    basePct: number | null;
    currentPct: number | null;
    advantageSide: 'left' | 'right';
    thresholdCaption: string;
    screenReaderSummary: string;
    minLabel: string;
    maxLabel: string;
  } | null = null;

  if (
    selectedParam.kind === 'probability' &&
    selectedParam.threshold?.status === 'inDomain' &&
    selectedParam.threshold.thresholdPercent !== null
  ) {
    const thresholdPct = clampPercent(Number(selectedParam.threshold.thresholdPercent));
    const basePct =
      selectedParam.baseValueText !== ''
        ? clampPercent(Number(selectedParam.baseValueText.replace(',', '.')))
        : null;
    const parsedCurrent = Number(inputText.trim().replace(',', '.'));
    const currentPct =
      !simulationError && inputText.trim() !== '' && Number.isFinite(parsedCurrent)
        ? clampPercent(parsedCurrent)
        : basePct;

    const advantageSide = selectedParam.threshold.advantageDirection === 'above' ? 'right' : 'left';
    const dirWord =
      selectedParam.threshold.advantageDirection === 'above' ? 'powyżej' : 'poniżej';
    const currentText =
      currentPct !== null && inputText.trim() !== ''
        ? formatPercent(inputText.trim().replace(',', '.'), { maxFractionDigits: 4 })
        : 'nieznana';

    thresholdBar = {
      thresholdPct,
      basePct,
      currentPct,
      advantageSide,
      thresholdCaption: `Próg: ${formatPercent(selectedParam.threshold.thresholdPercent)} (przewaga ${dirWord})`,
      screenReaderSummary: `Położenie względem progu szansy dla „${selectedParam.scenarioLabel}”: próg wynosi ${formatPercent(selectedParam.threshold.thresholdPercent)} (przewaga ${dirWord} progu), bieżąca wartość to ${currentText}.`,
      minLabel: '0%',
      maxLabel: '100%',
    };
  } else if (
    selectedParam.kind === 'upfrontCost' &&
    selectedParam.threshold?.tieStatus === 'inDomain'
  ) {
    const tieNum = Number(selectedParam.threshold.algebraicTiePln);
    const normalizedInput = inputText
      .trim()
      .replace(/[−–]/g, '-')
      .replace(/[\s\u00A0]+/g, '')
      .replace(',', '.');
    const currentNum =
      !simulationError && normalizedInput !== '' && Number.isFinite(Number(normalizedInput)) && Number(normalizedInput) >= 0
        ? Number(normalizedInput)
        : selectedParam.baseUpfrontCost;

    const scaleMax = Math.max(selectedParam.sliderMax, currentNum, Math.ceil(tieNum * 1.15), 100);
    const thresholdPct = clampPercent((tieNum / scaleMax) * 100);
    const basePct = clampPercent((selectedParam.baseUpfrontCost / scaleMax) * 100);
    const currentPct = clampPercent((currentNum / scaleMax) * 100);

    const strictPart =
      selectedParam.threshold.strictAdvantageStatus === 'inDomain' &&
      selectedParam.threshold.firstStrictAdvantagePln !== null
        ? `, ścisła przewaga od ${formatPln(selectedParam.threshold.firstStrictAdvantagePln)}`
        : ', ścisła przewaga poza zakresem ≥ 0 zł';

    thresholdBar = {
      thresholdPct,
      basePct,
      currentPct,
      advantageSide: 'left',
      thresholdCaption: `Remis: ${formatPln(selectedParam.threshold.algebraicTiePln, { preserveFraction: true })}${strictPart}`,
      screenReaderSummary: `Położenie nakładu na start względem progu dla „${selectedParam.optionName}”: remis przy ${formatPln(selectedParam.threshold.algebraicTiePln, { preserveFraction: true })}${strictPart}, bieżący nakład to ${formatPln(String(currentNum))}.`,
      minLabel: '0 zł',
      maxLabel: formatPln(String(scaleMax)),
    };
  }

  const inputId = 'whatif-value-input';
  const errorId = 'whatif-value-error';
  const hintId = 'whatif-value-hint';

  return (
    <section className="panel whatif-panel" aria-label="Symulacja Co jeśli">
      <div className="panel__head">
        <div>
          <h3 className="panel__title">Co jeśli? (podgląd na żywo)</h3>
          <p className="field__hint">
            Sprawdź 1 parametr bez nadpisywania wpisanych danych bazowych.
          </p>
        </div>
        {isSimulationActive && (
          <button type="button" className="btn btn--secondary btn--sm" onClick={onReset}>
            Przywróć bazę
          </button>
        )}
      </div>

      <div className="field">
        <label className="field__label" htmlFor="whatif-param-select">
          Testowany parametr
        </label>
        <select
          id="whatif-param-select"
          className="input"
          value={selectedParam.key}
          onChange={(event) => onSelectParameter(event.target.value)}
        >
          {parameters.map((param) => (
            <option key={param.key} value={param.key}>
              {param.label}
            </option>
          ))}
        </select>
      </div>

      <div className="whatif-controls">
        <div className="whatif-slider-wrap">
          <input
            type="range"
            className="whatif-slider"
            aria-label={`Suwak: ${selectedParam.label}`}
            min={0}
            max={selectedParam.kind === 'probability' ? 100 : selectedParam.sliderMax}
            step={selectedParam.kind === 'probability' ? 0.5 : selectedParam.sliderStep}
            value={sliderValue}
            onChange={(event) => onValueChange(event.target.value)}
          />
          <div className="whatif-range-labels" aria-hidden="true">
            <span>{selectedParam.kind === 'probability' ? '0%' : '0 zł'}</span>
            <span>
              {selectedParam.kind === 'probability'
                ? '100%'
                : formatPln(String(selectedParam.sliderMax))}
            </span>
          </div>
        </div>

        <div className="field whatif-input-box">
          <label className="field__label" htmlFor={inputId}>
            {selectedParam.kind === 'probability' ? 'Wartość (%)' : 'Kwota (zł)'}
          </label>
          <input
            id={inputId}
            type="text"
            inputMode={selectedParam.kind === 'probability' ? 'decimal' : 'numeric'}
            className={`input input--numeric${simulationError ? ' input--error' : ''}`}
            value={inputText}
            placeholder={selectedParam.kind === 'probability' ? 'np. 49,998' : '0'}
            onChange={(event) => onValueChange(event.target.value)}
            aria-invalid={Boolean(simulationError)}
            aria-describedby={simulationError ? `${errorId} ${hintId}` : hintId}
          />
        </div>
      </div>

      <p id={hintId} className="field__hint">
        {selectedParam.kind === 'probability' ? (
          <>
            Wartość bazowa:{' '}
            <strong>
              {selectedParam.baseValueText === ''
                ? 'Nieznane'
                : formatPercent(selectedParam.baseValueText.replace(',', '.'))}
            </strong>
            {complementLiveText ? ` · ${complementLiveText}` : ''}
          </>
        ) : (
          <>
            Nakład bazowy: <strong>{formatPln(String(selectedParam.baseUpfrontCost))}</strong> (możesz
            wpisać dowolną pełną kwotę w zł z klawiatury).
          </>
        )}
      </p>

      {simulationError && (
        <p id={errorId} className="field__error" role="alert">
          {simulationError} (wyświetlane są niezmienione wyniki bazowe).
        </p>
      )}

      {thresholdBar && (
        <div className="threshold-meter">
          <div className="threshold-meter__head">
            <span className="threshold-meter__caption">{thresholdBar.thresholdCaption}</span>
          </div>
          <div
            className="threshold-meter__track"
            role="img"
            aria-label={thresholdBar.screenReaderSummary}
          >
            <div
              className="threshold-meter__zone"
              style={
                thresholdBar.advantageSide === 'right'
                  ? { left: `${thresholdBar.thresholdPct}%`, right: '0%' }
                  : { left: '0%', width: `${thresholdBar.thresholdPct}%` }
              }
            />
            <div
              className="threshold-meter__threshold-line"
              style={{ left: `${thresholdBar.thresholdPct}%` }}
            />
            {thresholdBar.basePct !== null && (
              <div
                className="threshold-meter__marker threshold-meter__marker--base"
                style={{ left: `${thresholdBar.basePct}%` }}
                title="Wartość bazowa"
              />
            )}
            {thresholdBar.currentPct !== null && (
              <div
                className="threshold-meter__marker threshold-meter__marker--current"
                style={{ left: `${thresholdBar.currentPct}%` }}
                title="Wartość podglądu"
              />
            )}
          </div>
          <div className="threshold-meter__legend" aria-hidden="true">
            <span>{thresholdBar.minLabel}</span>
            <span className="threshold-meter__legend-keys">
              <span>○ baza</span>
              <span>● podgląd</span>
              <span>│ próg</span>
            </span>
            <span>{thresholdBar.maxLabel}</span>
          </div>
        </div>
      )}
    </section>
  );
}
