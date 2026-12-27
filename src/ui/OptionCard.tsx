import type { OptionMode, Reversibility, SafetyFlag } from '../engine';
import {
  computeScenarioProbabilitySummary,
  createNewScenarioFormState,
  switchOptionMode,
  type OptionFormState,
  type ScenarioFormState,
} from './formState';

interface OptionCardProps {
  option: OptionFormState;
  optionIndex: number;
  canRemove: boolean;
  errorsByPath: Readonly<Record<string, string>>;
  onChange: (updated: OptionFormState) => void;
  onSetBase: () => void;
  onRemove: () => void;
}

export function OptionCard({
  option,
  optionIndex,
  canRemove,
  errorsByPath,
  onChange,
  onSetBase,
  onRemove,
}: OptionCardProps) {
  const pathPrefix = `options[${optionIndex}]`;
  const nameError = errorsByPath[`${pathPrefix}.name`];
  const upfrontError = errorsByPath[`${pathPrefix}.upfrontCost`];
  const scenariosError = errorsByPath[`${pathPrefix}.scenarios`];
  const selectabilityError = errorsByPath[`${pathPrefix}.isSelectable`];
  const certainOutcomeError = errorsByPath[`${pathPrefix}.scenarios[0].outcome`];

  const extraSettingsCount =
    (option.safetyFlag !== 'ok' ? 1 : 0) +
    (option.reversibility !== null ? 1 : 0) +
    (option.nonMonetaryNote.trim().length > 0 ? 1 : 0);

  const probSummary =
    option.mode === 'scenarios' ? computeScenarioProbabilitySummary(option.scenarios) : null;

  function updateScenario(scenarioIndex: number, patch: Partial<ScenarioFormState>) {
    const nextScenarios = option.scenarios.map((scenario, idx) =>
      idx === scenarioIndex ? { ...scenario, ...patch } : scenario,
    );
    onChange({ ...option, scenarios: nextScenarios });
  }

  function handleAddScenario() {
    if (option.scenarios.length >= 5) {
      return;
    }
    const next = createNewScenarioFormState(option.id, option.scenarios);
    onChange({ ...option, scenarios: [...option.scenarios, next] });
  }

  function handleRemoveScenario(scenarioIndex: number) {
    if (option.scenarios.length <= 2) {
      return;
    }
    onChange({
      ...option,
      scenarios: option.scenarios.filter((_, idx) => idx !== scenarioIndex),
    });
  }

  function handleModeSwitch(mode: OptionMode) {
    onChange(switchOptionMode(option, mode));
  }

  const firstScenario = option.scenarios[0];
  const nameErrorId = `opt-name-${option.id}-error`;
  const upfrontHintId = `opt-upfront-${option.id}-hint`;
  const upfrontErrorId = `opt-upfront-${option.id}-error`;
  const certainHintId = `opt-outcome-${option.id}-hint`;
  const certainErrorId = `opt-outcome-${option.id}-error`;
  const probBarId = `opt-prob-bar-${option.id}`;
  const scenariosErrorId = `opt-scenarios-${option.id}-error`;

  return (
    <article
      className={`option-card${option.isBase ? ' option-card--base' : ''}`}
      aria-label={`Opcja ${optionIndex + 1}: ${option.name || 'bez nazwy'}`}
    >
      <div className="option-card__header">
        <div className="field field--grow">
          <label className="field__label" htmlFor={`opt-name-${option.id}`}>
            Nazwa opcji {optionIndex + 1}
          </label>
          <input
            id={`opt-name-${option.id}`}
            type="text"
            className={`input${nameError ? ' input--error' : ''}`}
            value={option.name}
            onChange={(event) => onChange({ ...option, name: event.target.value })}
            placeholder={`np. Opcja ${optionIndex + 1}`}
            aria-invalid={Boolean(nameError)}
            aria-describedby={nameError ? nameErrorId : undefined}
          />
          {nameError && (
            <p id={nameErrorId} className="field__error">
              {nameError}
            </p>
          )}
        </div>

        <div className="option-card__header-actions">
          <label className={`base-toggle${option.isBase ? ' base-toggle--active' : ''}`}>
            <input
              type="radio"
              name="decision-base-option"
              checked={option.isBase}
              onChange={onSetBase}
            />
            <span>Punkt odniesienia (baza)</span>
          </label>

          {canRemove && (
            <button
              type="button"
              className="btn btn--ghost btn--sm"
              onClick={onRemove}
              aria-label={`Usuń opcję ${option.name || optionIndex + 1}`}
            >
              Usuń
            </button>
          )}
        </div>
      </div>

      {option.isBase && (
        <div className="base-selectability">
          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={option.isSelectable}
              onChange={(event) => onChange({ ...option, isSelectable: event.target.checked })}
            />
            <span>Dostępna do wyboru</span>
          </label>
          {!option.isSelectable && (
            <p className="field__hint">
              Hipotetyczny punkt odniesienia — nie może wygrać ani tworzyć kosztu alternatywnego.
            </p>
          )}
          {selectabilityError && <p className="field__error">{selectabilityError}</p>}
        </div>
      )}

      <div className="option-card__grid">
        <div className="field">
          <label className="field__label" htmlFor={`opt-upfront-${option.id}`}>
            Nakład na start od dziś (zł)
          </label>
          <input
            id={`opt-upfront-${option.id}`}
            type="text"
            inputMode="numeric"
            className={`input input--numeric${upfrontError ? ' input--error' : ''}`}
            value={option.upfrontCostText}
            onChange={(event) => onChange({ ...option, upfrontCostText: event.target.value })}
            placeholder="0"
            aria-invalid={Boolean(upfrontError)}
            aria-describedby={upfrontError ? `${upfrontErrorId} ${upfrontHintId}` : upfrontHintId}
          />
          <p id={upfrontHintId} className="field__hint">
            Wpisz wyłącznie przyszłe kwoty od dziś.
          </p>
          {upfrontError && (
            <p id={upfrontErrorId} className="field__error">
              {upfrontError}
            </p>
          )}
        </div>

        <div className="field">
          <span className="field__label">Charakter wyniku</span>
          <div className="segmented" role="group" aria-label="Tryb wyniku opcji">
            <button
              type="button"
              className={`segmented__btn${option.mode === 'certain' ? ' segmented__btn--active' : ''}`}
              aria-pressed={option.mode === 'certain'}
              onClick={() => handleModeSwitch('certain')}
            >
              Pewny wynik
            </button>
            <button
              type="button"
              className={`segmented__btn${option.mode === 'scenarios' ? ' segmented__btn--active' : ''}`}
              aria-pressed={option.mode === 'scenarios'}
              onClick={() => handleModeSwitch('scenarios')}
            >
              Scenariusze (2–5)
            </button>
          </div>
          <p className="field__hint">
            {option.mode === 'certain'
              ? 'Jeden pewny rezultat bez podawania szans.'
              : 'Rozłączne gałęzie z opcjonalnym % (puste = Nieznane).'}
          </p>
        </div>
      </div>

      {option.mode === 'certain' && firstScenario ? (
        <div className="certain-box">
          <div className="field">
            <label className="field__label" htmlFor={`opt-outcome-${option.id}`}>
              Efekt w horyzoncie (zł)
            </label>
            <input
              id={`opt-outcome-${option.id}`}
              type="text"
              inputMode="numeric"
              className={`input input--numeric${certainOutcomeError ? ' input--error' : ''}`}
              value={firstScenario.outcomeText}
              onChange={(event) => updateScenario(0, { outcomeText: event.target.value })}
              placeholder="0"
              aria-invalid={Boolean(certainOutcomeError)}
              aria-describedby={
                certainOutcomeError ? `${certainErrorId} ${certainHintId}` : certainHintId
              }
            />
            <p id={certainHintId} className="field__hint">
              Wpisz korzyść ze znakiem + (lub bez znaku) albo dodatkowy koszt/stratę ze znakiem −.
            </p>
            {certainOutcomeError && (
              <p id={certainErrorId} className="field__error">
                {certainOutcomeError}
              </p>
            )}
          </div>
        </div>
      ) : (
        <div className="scenarios-box">
          <div className="scenarios-table-head" aria-hidden="true">
            <span>Scenariusz</span>
            <span>Szansa %</span>
            <span>Efekt (zł)</span>
            <span />
          </div>

          <div className="scenarios-list">
            {option.scenarios.map((scenario, scenarioIndex) => {
              const probError = errorsByPath[`${pathPrefix}.scenarios[${scenarioIndex}].probability`];
              const outcomeError = errorsByPath[`${pathPrefix}.scenarios[${scenarioIndex}].outcome`];
              const probErrorId = `opt-${option.id}-s-${scenario.id}-prob-err`;
              const outcomeErrorId = `opt-${option.id}-s-${scenario.id}-out-err`;
              const probDescribedBy = [
                probError ? probErrorId : null,
                scenariosError ? scenariosErrorId : null,
                probSummary ? probBarId : null,
              ]
                .filter(Boolean)
                .join(' ');

              return (
                <div key={scenario.id} className="scenario-row-wrap">
                  <div className="scenario-row">
                    <div className="scenario-cell scenario-cell--label">
                      <span className="scenario-mobile-label" aria-hidden="true">
                        Scenariusz
                      </span>
                      <input
                        type="text"
                        className="input"
                        aria-label={`Nazwa scenariusza ${scenarioIndex + 1}`}
                        value={scenario.label}
                        onChange={(event) =>
                          updateScenario(scenarioIndex, { label: event.target.value })
                        }
                        placeholder={`Scenariusz ${scenarioIndex + 1}`}
                      />
                    </div>
                    <div className="scenario-cell">
                      <span className="scenario-mobile-label" aria-hidden="true">
                        Szansa %
                      </span>
                      <input
                        type="text"
                        inputMode="decimal"
                        className={`input input--numeric${probError ? ' input--error' : ''}`}
                        aria-label={`Szansa procentowa dla ${scenario.label || `scenariusza ${scenarioIndex + 1}`}`}
                        value={scenario.probabilityText}
                        onChange={(event) =>
                          updateScenario(scenarioIndex, { probabilityText: event.target.value })
                        }
                        placeholder="Nieznane"
                        aria-invalid={Boolean(probError || scenariosError)}
                        aria-describedby={probDescribedBy || undefined}
                      />
                    </div>
                    <div className="scenario-cell">
                      <span className="scenario-mobile-label" aria-hidden="true">
                        Efekt (zł)
                      </span>
                      <input
                        type="text"
                        inputMode="numeric"
                        className={`input input--numeric${outcomeError ? ' input--error' : ''}`}
                        aria-label={`Efekt w złotówkach dla ${scenario.label || `scenariusza ${scenarioIndex + 1}`}`}
                        value={scenario.outcomeText}
                        onChange={(event) =>
                          updateScenario(scenarioIndex, { outcomeText: event.target.value })
                        }
                        placeholder="0"
                        aria-invalid={Boolean(outcomeError)}
                        aria-describedby={outcomeError ? outcomeErrorId : undefined}
                      />
                    </div>
                    <div className="scenario-cell scenario-cell--action">
                      <button
                        type="button"
                        className="btn btn--ghost btn--sm"
                        disabled={option.scenarios.length <= 2}
                        onClick={() => handleRemoveScenario(scenarioIndex)}
                        aria-label={`Usuń scenariusz ${scenario.label || scenarioIndex + 1}`}
                      >
                        Usuń
                      </button>
                    </div>
                  </div>
                  {(probError || outcomeError) && (
                    <div className="scenario-row-errors">
                      {probError && (
                        <p id={probErrorId} className="field__error">
                          {probError}
                        </p>
                      )}
                      {outcomeError && (
                        <p id={outcomeErrorId} className="field__error">
                          {outcomeError}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div className="scenarios-footer">
            {probSummary && (
              <p id={probBarId} className={`prob-bar prob-bar--${probSummary.kind}`} role="status">
                {probSummary.label}
              </p>
            )}
            <button
              type="button"
              className="btn btn--secondary btn--sm"
              disabled={option.scenarios.length >= 5}
              onClick={handleAddScenario}
            >
              + Dodaj scenariusz ({option.scenarios.length}/5)
            </button>
          </div>
          {scenariosError && (
            <p id={scenariosErrorId} className="field__error">
              {scenariosError}
            </p>
          )}
        </div>
      )}

      <details className="disclosure">
        <summary className="disclosure__summary">
          <span>Bezpieczeństwo, wyjście i notatka</span>
          {extraSettingsCount > 0 && (
            <span className="pill pill--info">
              {extraSettingsCount === 1 ? '1 ustawienie' : `${extraSettingsCount} ustawienia`}
            </span>
          )}
        </summary>

        <div className="disclosure__body">
          <div className="option-card__grid">
            <div className="field">
              <label className="field__label" htmlFor={`opt-safety-${option.id}`}>
                Blokada bezpieczeństwa
              </label>
              <select
                id={`opt-safety-${option.id}`}
                className="input"
                value={option.safetyFlag}
                onChange={(event) =>
                  onChange({ ...option, safetyFlag: event.target.value as SafetyFlag })
                }
              >
                <option value="ok">Brak blokady</option>
                <option value="unacceptableHarm">Nieakceptowalna szkoda (wyklucza opcję)</option>
                <option value="needsVerification">Wymaga sprawdzenia</option>
              </select>
            </div>

            <div className="field">
              <label className="field__label" htmlFor={`opt-rev-${option.id}`}>
                Odwracalność decyzji
              </label>
              <select
                id={`opt-rev-${option.id}`}
                className="input"
                value={option.reversibility ?? ''}
                onChange={(event) =>
                  onChange({
                    ...option,
                    reversibility:
                      event.target.value === '' ? null : (event.target.value as Reversibility),
                  })
                }
              >
                <option value="">Nie określono</option>
                <option value="easy">Łatwa</option>
                <option value="costly">Kosztowna</option>
                <option value="hard">Trudna / nieodwracalna</option>
              </select>
            </div>
          </div>

          <div className="field">
            <label className="field__label" htmlFor={`opt-note-${option.id}`}>
              Notatka pozafinansowa (czas, stres, relacje)
            </label>
            <textarea
              id={`opt-note-${option.id}`}
              className="input input--textarea"
              rows={2}
              value={option.nonMonetaryNote}
              onChange={(event) => onChange({ ...option, nonMonetaryNote: event.target.value })}
              placeholder="Opisowo, bez przeliczania na punkty — np. wpływ na spokój, relacje lub czas."
            />
          </div>
        </div>
      </details>
    </article>
  );
}
