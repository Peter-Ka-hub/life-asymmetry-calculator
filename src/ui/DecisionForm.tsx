import type { RefObject } from 'react';
import {
  createNewOptionFormState,
  removeOptionFromForm,
  setBaseOption,
  type DecisionFormState,
  type OptionFormState,
} from './formState';
import { OptionCard } from './OptionCard';

interface DecisionFormProps {
  form: DecisionFormState;
  errorsByPath: Readonly<Record<string, string>>;
  titleInputRef?: RefObject<HTMLInputElement | null>;
  onChange: (next: DecisionFormState) => void;
}

export function DecisionForm({
  form,
  errorsByPath,
  titleInputRef,
  onChange,
}: DecisionFormProps) {
  const activeLimitsCount =
    (form.maxBudgetText.trim() !== '' ? 1 : 0) +
    (form.maxAcceptableLossText.trim() !== '' ? 1 : 0);
  const horizonError = errorsByPath['horizonMonths'];
  const budgetError = errorsByPath['maxBudget'];
  const lossError = errorsByPath['maxAcceptableLoss'];
  const hasLimitsError = Boolean(budgetError || lossError);

  const parsedHorizon = Number(form.horizonMonthsText.trim());
  const showLongHorizonHint =
    !horizonError &&
    form.horizonMonthsText.trim() !== '' &&
    Number.isInteger(parsedHorizon) &&
    parsedHorizon > 24;

  function handleOptionChange(index: number, updated: OptionFormState) {
    const nextOptions = form.options.map((item, idx) => (idx === index ? updated : item));
    onChange({ ...form, options: nextOptions });
  }

  function handleAddOption() {
    if (form.options.length >= 4) {
      return;
    }
    const created = createNewOptionFormState(form.options);
    onChange({ ...form, options: [...form.options, created] });
  }

  const horizonDescribedBy = [
    horizonError ? 'decision-horizon-error' : null,
    showLongHorizonHint ? 'decision-horizon-hint' : null,
  ]
    .filter(Boolean)
    .join(' ');

  const budgetDescribedBy = [
    budgetError ? 'decision-max-budget-error' : null,
    'decision-max-budget-hint',
  ]
    .filter(Boolean)
    .join(' ');

  const lossDescribedBy = [
    lossError ? 'decision-max-loss-error' : null,
    'decision-max-loss-hint',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <section className="form-column" aria-label="Dane decyzji">
      <div className="panel">
        <div className="panel__head">
          <h2 className="panel__title">Kontekst decyzji</h2>
          <span className="panel__meta">Wszystkie kwoty w pełnych złotówkach (1 zł)</span>
        </div>

        <div className="context-grid">
          <div className="field">
            <label className="field__label" htmlFor="decision-title">
              Nazwa decyzji
            </label>
            <input
              ref={titleInputRef}
              id="decision-title"
              type="text"
              className="input"
              value={form.title}
              onChange={(event) => onChange({ ...form, title: event.target.value })}
              placeholder="Moja decyzja"
            />
          </div>

          <div className="field">
            <label className="field__label" htmlFor="decision-horizon">
              Horyzont (mies., opcjonalnie)
            </label>
            <input
              id="decision-horizon"
              type="text"
              inputMode="numeric"
              className={`input input--numeric${horizonError ? ' input--error' : ''}`}
              value={form.horizonMonthsText}
              onChange={(event) => onChange({ ...form, horizonMonthsText: event.target.value })}
              placeholder="np. 12"
              aria-invalid={Boolean(horizonError)}
              aria-describedby={horizonDescribedBy || undefined}
            />
            {horizonError && (
              <p id="decision-horizon-error" className="field__error">
                {horizonError}
              </p>
            )}
            {showLongHorizonHint && (
              <p id="decision-horizon-hint" className="field__hint field__hint--warn">
                Powyżej 24 mies. kalkulator nie uwzględnia inflacji ani wartości pieniądza w czasie.
              </p>
            )}
          </div>
        </div>

        <details className="disclosure">
          <summary className="disclosure__summary">
            <span>Limity finansowe (opcjonalne)</span>
            <span className="badge-row">
              {hasLimitsError && <span className="pill pill--danger">Wymaga poprawy</span>}
              {activeLimitsCount > 0 && (
                <span className="pill pill--info">
                  {activeLimitsCount === 1 ? '1 aktywny' : `${activeLimitsCount} aktywne`}
                </span>
              )}
            </span>
          </summary>

          <div className="disclosure__body">
            <div className="option-card__grid">
              <div className="field">
                <label className="field__label" htmlFor="decision-max-budget">
                  Maksymalny budżet (zł)
                </label>
                <input
                  id="decision-max-budget"
                  type="text"
                  inputMode="numeric"
                  className={`input input--numeric${budgetError ? ' input--error' : ''}`}
                  value={form.maxBudgetText}
                  onChange={(event) => onChange({ ...form, maxBudgetText: event.target.value })}
                  placeholder="Brak limitu"
                  aria-invalid={Boolean(budgetError)}
                  aria-describedby={budgetDescribedBy}
                />
                <p id="decision-max-budget-hint" className="field__hint">
                  Wyklucza opcje wymagające więcej gotówki na starcie lub w najgorszej gałęzi.
                </p>
                {budgetError && (
                  <p id="decision-max-budget-error" className="field__error">
                    {budgetError}
                  </p>
                )}
              </div>

              <div className="field">
                <label className="field__label" htmlFor="decision-max-loss">
                  Maksymalna akceptowalna strata (zł)
                </label>
                <input
                  id="decision-max-loss"
                  type="text"
                  inputMode="numeric"
                  className={`input input--numeric${lossError ? ' input--error' : ''}`}
                  value={form.maxAcceptableLossText}
                  onChange={(event) =>
                    onChange({ ...form, maxAcceptableLossText: event.target.value })
                  }
                  placeholder="Brak limitu"
                  aria-invalid={Boolean(lossError)}
                  aria-describedby={lossDescribedBy}
                />
                <p id="decision-max-loss-hint" className="field__hint">
                  Wyklucza opcje, których najgorszy wynik netto przekracza tę stratę.
                </p>
                {lossError && (
                  <p id="decision-max-loss-error" className="field__error">
                    {lossError}
                  </p>
                )}
              </div>
            </div>
          </div>
        </details>
      </div>

      <div className="options-section">
        <div className="options-section__head">
          <h2 className="panel__title">Opcje do porównania ({form.options.length}/4)</h2>
          <button
            type="button"
            className="btn btn--secondary"
            disabled={form.options.length >= 4}
            onClick={handleAddOption}
          >
            + Dodaj opcję
          </button>
        </div>

        {errorsByPath['options'] && (
          <p className="field__error" role="alert">
            {errorsByPath['options']}
          </p>
        )}

        <div className="options-list">
          {form.options.map((option, index) => (
            <OptionCard
              key={option.id}
              option={option}
              optionIndex={index}
              canRemove={form.options.length > 2}
              errorsByPath={errorsByPath}
              onChange={(updated) => handleOptionChange(index, updated)}
              onSetBase={() => onChange(setBaseOption(form, option.id))}
              onRemove={() => onChange(removeOptionFromForm(form, option.id))}
            />
          ))}
        </div>
      </div>
    </section>
  );
}
