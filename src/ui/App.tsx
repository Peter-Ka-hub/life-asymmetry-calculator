import { useEffect, useMemo, useRef, useState } from 'react';
import {
  evaluateDecision,
  formatSummaryText,
  simulateDecision,
  type ValidDecisionEvaluation,
} from '../engine';
import {
  DECISION_PRESETS,
  createEmptyDecision,
  createPresetDecision,
  type PresetId,
} from '../examples/presets';
import { ConfirmResetDialog } from './ConfirmResetDialog';
import { DecisionForm } from './DecisionForm';
import {
  collectValidationIssues,
  decisionInputToFormState,
  parseFormStateToDecisionInput,
  type DecisionFormState,
} from './formState';
import { ResultsPanel, type SimulationPreviewInfo } from './ResultsPanel';
import {
  WhatIfPanel,
  buildWhatIfParameters,
  type ActiveSimulationDraft,
} from './WhatIfPanel';

type ActiveTemplate = 'empty' | PresetId | 'custom';
type MobileTab = 'form' | 'results';

const NUMBER_TOKEN_PATTERN = /^[+-]?(?:\d+(?:\.\d+)?|\.\d+)$/;

async function copyTextToClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback below
    }
  }

  if (typeof document === 'undefined') {
    return false;
  }

  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.setAttribute('readonly', '');
  textarea.style.position = 'fixed';
  textarea.style.opacity = '0';
  textarea.style.pointerEvents = 'none';
  document.body.appendChild(textarea);
  textarea.focus();
  textarea.select();

  let copied = false;
  try {
    copied = document.execCommand('copy');
  } catch {
    copied = false;
  }
  document.body.removeChild(textarea);
  return copied;
}

export function App() {
  const [form, setForm] = useState<DecisionFormState>(() =>
    decisionInputToFormState(createPresetDecision('t1-project')),
  );
  const [activeTemplate, setActiveTemplate] = useState<ActiveTemplate>('t1-project');
  const [selectedParamKey, setSelectedParamKey] = useState<string | null>(null);
  const [simulationDraft, setSimulationDraft] = useState<ActiveSimulationDraft | null>(null);
  const [mobileTab, setMobileTab] = useState<MobileTab>('form');
  const [isResetDialogOpen, setIsResetDialogOpen] = useState(false);
  const [copyFeedback, setCopyFeedback] = useState<string | null>(null);
  const [liveAnnouncement, setLiveAnnouncement] = useState('');

  const titleInputRef = useRef<HTMLInputElement>(null);
  const resetButtonRef = useRef<HTMLButtonElement>(null);
  const copyButtonRef = useRef<HTMLButtonElement>(null);
  const lastVerdictAnnouncementRef = useRef<string>('');

  const { baseInput, baseEvaluation, issues, errorsByPath } = useMemo(() => {
    const { input, formErrors } = parseFormStateToDecisionInput(form);
    const nextEvaluation = evaluateDecision(input);
    const collected = collectValidationIssues(form, formErrors, nextEvaluation);
    return {
      baseInput: input,
      baseEvaluation: nextEvaluation,
      issues: collected.issues,
      errorsByPath: collected.errorsByPath,
    };
  }, [form]);

  const whatIfParameters = useMemo(() => {
    if (issues.length > 0 || !baseEvaluation.ok) {
      return [];
    }
    return buildWhatIfParameters(baseInput, baseEvaluation);
  }, [baseInput, baseEvaluation, issues.length]);

  const selectedParam = useMemo(() => {
    if (whatIfParameters.length === 0) {
      return null;
    }
    if (selectedParamKey) {
      const match = whatIfParameters.find((param) => param.key === selectedParamKey);
      if (match) {
        return match;
      }
    }
    return whatIfParameters[0] ?? null;
  }, [whatIfParameters, selectedParamKey]);

  const simulationOutcome = useMemo((): {
    activeEvaluation: ValidDecisionEvaluation | null;
    simulationError: string | null;
    verdictChanged: boolean;
  } => {
    if (
      !simulationDraft ||
      !selectedParam ||
      simulationDraft.parameterKey !== selectedParam.key ||
      issues.length > 0 ||
      !baseEvaluation.ok
    ) {
      return { activeEvaluation: null, simulationError: null, verdictChanged: false };
    }

    const raw = simulationDraft.rawValueText.trim();
    if (selectedParam.kind === 'probability') {
      if (raw === '') {
        return {
          activeEvaluation: null,
          simulationError: 'Wpisz szansę z zakresu 0–100%.',
          verdictChanged: false,
        };
      }

      const simResult = simulateDecision(baseInput, {
        kind: 'probability',
        optionId: selectedParam.optionId,
        scenarioId: selectedParam.scenarioId,
        probability: raw,
      });

      if (simResult.error || !simResult.simulated || !simResult.simulated.ok) {
        return {
          activeEvaluation: null,
          simulationError:
            simResult.error?.message ?? 'Niepoprawna wartość szansy (dozwolone 0–100%).',
          verdictChanged: false,
        };
      }

      return {
        activeEvaluation: simResult.simulated,
        simulationError: null,
        verdictChanged: simResult.verdictChanged,
      };
    }

    // upfrontCost simulation
    if (raw === '') {
      return {
        activeEvaluation: null,
        simulationError: 'Wpisz nieujemną kwotę w pełnych złotówkach.',
        verdictChanged: false,
      };
    }

    const normalized = raw.replace(/[−–]/g, '-').replace(/[\s\u00A0]+/g, '').replace(',', '.');
    if (normalized === '-' || normalized === '+' || !NUMBER_TOKEN_PATTERN.test(normalized)) {
      return {
        activeEvaluation: null,
        simulationError: 'Wpisz poprawną liczbę całkowitą w pełnych złotówkach.',
        verdictChanged: false,
      };
    }

    const simResult = simulateDecision(baseInput, {
      kind: 'upfrontCost',
      optionId: selectedParam.optionId,
      upfrontCost: Number(normalized),
    });

    if (simResult.error || !simResult.simulated || !simResult.simulated.ok) {
      return {
        activeEvaluation: null,
        simulationError: simResult.error?.message ?? 'Niepoprawna kwota nakładu początkowego.',
        verdictChanged: false,
      };
    }

    return {
      activeEvaluation: simResult.simulated,
      simulationError: null,
      verdictChanged: simResult.verdictChanged,
    };
  }, [simulationDraft, selectedParam, issues.length, baseEvaluation, baseInput]);

  const isSimulationActive = simulationOutcome.activeEvaluation !== null;
  const displayedEvaluation = simulationOutcome.activeEvaluation ?? baseEvaluation;

  // Announce verdict changes during live what-if simulation
  useEffect(() => {
    if (!simulationOutcome.activeEvaluation) {
      lastVerdictAnnouncementRef.current = '';
      return;
    }

    const nextKey = `${simulationOutcome.verdictChanged ? 'changed' : 'same'}:${simulationOutcome.activeEvaluation.verdict.headline}`;
    if (nextKey !== lastVerdictAnnouncementRef.current) {
      lastVerdictAnnouncementRef.current = nextKey;
      if (simulationOutcome.verdictChanged) {
        setLiveAnnouncement(
          `Podgląd symulacji zmienił wniosek: ${simulationOutcome.activeEvaluation.verdict.headline}`,
        );
      }
    }
  }, [simulationOutcome.activeEvaluation, simulationOutcome.verdictChanged]);

  // Clear temporary copy badge after a short moment
  useEffect(() => {
    if (!copyFeedback) {
      return;
    }
    const timer = window.setTimeout(() => {
      setCopyFeedback(null);
    }, 3500);
    return () => window.clearTimeout(timer);
  }, [copyFeedback]);

  function clearSimulation() {
    setSimulationDraft(null);
  }

  function handleFormChange(nextForm: DecisionFormState) {
    setForm(nextForm);
    setActiveTemplate('custom');
    clearSimulation();
  }

  function handleLoadEmpty() {
    setForm(decisionInputToFormState(createEmptyDecision()));
    setActiveTemplate('empty');
    setSelectedParamKey(null);
    clearSimulation();
    setLiveAnnouncement('Załadowano nową pustą decyzję.');
  }

  function handleLoadPreset(presetId: PresetId) {
    const preset = DECISION_PRESETS.find((item) => item.id === presetId);
    setForm(decisionInputToFormState(createPresetDecision(presetId)));
    setActiveTemplate(presetId);
    setSelectedParamKey(null);
    clearSimulation();
    if (preset) {
      setLiveAnnouncement(`Załadowano przykład: ${preset.title}.`);
    }
  }

  function handleSelectWhatIfParam(key: string) {
    setSelectedParamKey(key);
    clearSimulation();
  }

  function handleWhatIfValueChange(rawValueText: string) {
    if (!selectedParam) {
      return;
    }
    setSimulationDraft({ parameterKey: selectedParam.key, rawValueText });
  }

  function handleResetSimulation() {
    clearSimulation();
    setLiveAnnouncement('Przywrócono dane bazowe.');
  }

  async function handleCopySummary() {
    if (issues.length > 0 || !baseEvaluation.ok) {
      return;
    }

    const summaryText = formatSummaryText(baseInput, baseEvaluation);
    const copied = await copyTextToClipboard(summaryText);
    copyButtonRef.current?.focus();

    if (copied) {
      const message = isSimulationActive
        ? 'Skopiowano podsumowanie danych bazowych (bez podglądu symulacji).'
        : 'Skopiowano podsumowanie.';
      setCopyFeedback(message);
      setLiveAnnouncement(message);
    } else {
      const failMessage = 'Nie udało się skopiować podsumowania do schowka.';
      setCopyFeedback(failMessage);
      setLiveAnnouncement(failMessage);
    }
  }

  function handleCancelReset() {
    setIsResetDialogOpen(false);
    resetButtonRef.current?.focus();
  }

  function handleConfirmReset() {
    setIsResetDialogOpen(false);
    setForm(decisionInputToFormState(createEmptyDecision()));
    setActiveTemplate('empty');
    setSelectedParamKey(null);
    clearSimulation();
    setMobileTab('form');
    setCopyFeedback(null);
    setLiveAnnouncement('Wyczyszczono dane bieżącej sesji.');
    window.requestAnimationFrame(() => {
      titleInputRef.current?.focus();
    });
  }

  const simulationPreview: SimulationPreviewInfo | null =
    baseEvaluation.ok && simulationOutcome.activeEvaluation && selectedParam
      ? {
          parameterLabel: selectedParam.label,
          optionId: selectedParam.optionId,
          optionName: selectedParam.optionName,
          baseEvaluation,
          simulatedEvaluation: simulationOutcome.activeEvaluation,
          verdictChanged: simulationOutcome.verdictChanged,
          onReset: handleResetSimulation,
        }
      : null;

  const canCopySummary = issues.length === 0 && baseEvaluation.ok;

  // Compact status badge for mobile Wynik tab
  let mobileResultBadge: { label: string; tone: string };
  if (issues.length > 0 || !displayedEvaluation.ok) {
    mobileResultBadge = {
      label: issues.length === 1 ? '1 błąd' : `${issues.length} błędy`,
      tone: 'danger',
    };
  } else if (isSimulationActive) {
    mobileResultBadge = { label: 'Podgląd', tone: 'info' };
  } else if (displayedEvaluation.verdict.type === 'leadsInEv') {
    mobileResultBadge = {
      label: displayedEvaluation.verdict.leaderOptionNames[0] ?? 'Lider',
      tone: 'positive',
    };
  } else if (displayedEvaluation.verdict.type === 'tieInEv') {
    mobileResultBadge = { label: 'Remis', tone: 'info' };
  } else if (displayedEvaluation.verdict.type === 'undecidedMissingProbabilities') {
    mobileResultBadge = { label: 'Brak %', tone: 'info' };
  } else {
    mobileResultBadge = {
      label:
        displayedEvaluation.verdict.feasibleConfirmedCount === 0 ? '0 opcji' : '1 opcja',
      tone: 'warn',
    };
  }

  const whatIfSlot =
    issues.length === 0 && baseEvaluation.ok ? (
      <WhatIfPanel
        parameters={whatIfParameters}
        selectedParam={selectedParam}
        draft={simulationDraft}
        isSimulationActive={isSimulationActive}
        simulationError={simulationOutcome.simulationError}
        simulatedEvaluation={simulationOutcome.activeEvaluation}
        onSelectParameter={handleSelectWhatIfParam}
        onValueChange={handleWhatIfValueChange}
        onReset={handleResetSimulation}
      />
    ) : null;

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content">
        Przejdź do treści
      </a>

      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {liveAnnouncement}
      </div>

      <header className="topbar">
        <div className="topbar__top">
          <div className="topbar__brand">
            <div className="topbar__title-row">
              <h1 className="topbar__title">Life Asymmetry Calculator</h1>
              <span className="pill pill--local">100% lokalnie w przeglądarce</span>
            </div>
            <p className="topbar__subtitle">
              Porównaj 2–4 opcje w pełnych złotówkach (1 zł), sprawdź ryzyko straty, twarde limity i
              dokładne progi zmiany decyzji.
            </p>
          </div>

          <div className="topbar__actions">
            <button
              ref={copyButtonRef}
              type="button"
              className="btn btn--secondary"
              disabled={!canCopySummary}
              title={
                isSimulationActive
                  ? 'Kopiuje podsumowanie danych bazowych (bez podglądu symulacji)'
                  : 'Skopiuj czyste podsumowanie tekstowe decyzji'
              }
              onClick={() => void handleCopySummary()}
            >
              Kopiuj podsumowanie
            </button>
            <button
              ref={resetButtonRef}
              type="button"
              className="btn btn--ghost"
              onClick={() => setIsResetDialogOpen(true)}
            >
              Wyczyść sesję
            </button>
          </div>
        </div>

        {copyFeedback && (
          <p className="copy-feedback" role="status">
            {copyFeedback}
          </p>
        )}

        <nav className="preset-bar" aria-label="Szablony startowe">
          <button
            type="button"
            className={`preset-btn${activeTemplate === 'empty' ? ' preset-btn--active' : ''}`}
            onClick={handleLoadEmpty}
          >
            Nowa decyzja
          </button>
          {DECISION_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              className={`preset-btn${activeTemplate === preset.id ? ' preset-btn--active' : ''}`}
              title={preset.description}
              onClick={() => handleLoadPreset(preset.id)}
            >
              {preset.shortLabel}
            </button>
          ))}
        </nav>
      </header>

      <nav className="mobile-switcher" aria-label="Przełącznik widoku mobilnego">
        <button
          type="button"
          className={`mobile-switcher__btn${
            mobileTab === 'form' ? ' mobile-switcher__btn--active' : ''
          }`}
          aria-pressed={mobileTab === 'form'}
          onClick={() => setMobileTab('form')}
        >
          <span>Dane</span>
          {issues.length > 0 && (
            <span className="pill pill--danger">{issues.length}</span>
          )}
        </button>
        <button
          type="button"
          className={`mobile-switcher__btn${
            mobileTab === 'results' ? ' mobile-switcher__btn--active' : ''
          }`}
          aria-pressed={mobileTab === 'results'}
          onClick={() => setMobileTab('results')}
        >
          <span>Wynik</span>
          <span className={`pill pill--${mobileResultBadge.tone} mobile-switcher__badge`}>
            {mobileResultBadge.label}
          </span>
        </button>
      </nav>

      <main
        id="main-content"
        tabIndex={-1}
        className={`split-view split-view--mobile-${mobileTab}`}
      >
        <DecisionForm
          form={form}
          errorsByPath={errorsByPath}
          titleInputRef={titleInputRef}
          onChange={handleFormChange}
        />
        <ResultsPanel
          evaluation={displayedEvaluation}
          issues={issues}
          simulationPreview={simulationPreview}
          whatIfSlot={whatIfSlot}
        />
      </main>

      <footer className="app-footer">
        <p>
          Wszystkie obliczenia działają w 100% lokalnie w pamięci przeglądarki — bez backendu,
          kont, analityki, plików cookie i zapisu w pamięci trwałej.
        </p>
        <p>
          Narzędzie porządkuje założenia użytkownika i nie stanowi porady finansowej, prawnej ani
          medycznej.
        </p>
      </footer>

      <ConfirmResetDialog
        open={isResetDialogOpen}
        onCancel={handleCancelReset}
        onConfirm={handleConfirmReset}
      />
    </div>
  );
}
