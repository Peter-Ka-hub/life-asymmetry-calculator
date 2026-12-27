import type { ReactNode } from 'react';
import {
  formatGlRatio,
  formatPercent,
  formatPln,
  type DecisionEvaluation,
  type ExclusionReason,
  type OptionEvaluation,
  type ProbabilityThreshold,
  type Reversibility,
  type ValidDecisionEvaluation,
  type VerdictType,
} from '../engine';
import type { FormValidationIssue } from './formState';

export interface SimulationPreviewInfo {
  parameterLabel: string;
  optionId: string;
  optionName: string;
  baseEvaluation: ValidDecisionEvaluation;
  simulatedEvaluation: ValidDecisionEvaluation;
  verdictChanged: boolean;
  onReset: () => void;
}

interface ResultsPanelProps {
  evaluation: DecisionEvaluation;
  issues: readonly FormValidationIssue[];
  simulationPreview: SimulationPreviewInfo | null;
  whatIfSlot?: ReactNode;
}

function formatReversibility(reversibility: Reversibility): string {
  switch (reversibility) {
    case 'easy':
      return 'Łatwa';
    case 'costly':
      return 'Kosztowna';
    case 'hard':
      return 'Trudna / nieodwracalna';
  }
}

function formatExclusionReason(reason: ExclusionReason): string {
  switch (reason) {
    case 'budget':
      return 'Przekroczony budżet';
    case 'lossLimit':
      return 'Przekroczony limit straty';
    case 'unacceptableHarm':
      return 'Nieakceptowalna szkoda';
  }
}

function getVerdictBadge(type: VerdictType): { label: string; tone: string } {
  switch (type) {
    case 'leadsInEv':
      return { label: 'Prowadzenie w średniej', tone: 'positive' };
    case 'tieInEv':
      return { label: 'Remis w średniej', tone: 'info' };
    case 'singleOrNoFeasible':
      return { label: 'Ograniczony wybór', tone: 'warn' };
    case 'undecidedMissingProbabilities':
      return { label: 'Brak podanych szans (%)', tone: 'info' };
  }
}

function renderProbabilityThresholdDescription(
  optionName: string,
  threshold: ProbabilityThreshold,
  isBaseComparison: boolean,
): string {
  const targetLabel = isBaseComparison
    ? `baza (${threshold.targetOptionName})`
    : threshold.targetOptionNames.join(', ');

  if (threshold.status === 'inDomain' && threshold.thresholdPercent !== null) {
    const directionText =
      threshold.advantageDirection === 'above' ? 'powyżej progu' : 'poniżej progu';
    const complementText =
      threshold.complementThresholdPercent !== null
        ? ` (${threshold.complementScenarioLabel}: ${formatPercent(threshold.complementThresholdPercent)})`
        : '';
    return `${optionName} vs ${targetLabel} — wymagana szansa dla „${threshold.scenarioLabel}”: ${formatPercent(threshold.thresholdPercent)} (przewaga ${directionText})${complementText}`;
  }

  const dominanceText =
    threshold.outOfDomainDominance === 'optionAlwaysBetter'
      ? `${optionName} prowadzi w całym zakresie 0–100%`
      : `${targetLabel} prowadzi w całym zakresie 0–100%`;
  return `${optionName} vs ${targetLabel} — próg poza zakresem 0–100% (${dominanceText})`;
}

export function ResultsPanel({
  evaluation,
  issues,
  simulationPreview,
  whatIfSlot,
}: ResultsPanelProps) {
  if (issues.length > 0 || !evaluation.ok) {
    return (
      <aside className="results-column" aria-label="Wyniki obliczeń">
        <div className="panel panel--error" role="alert">
          <div className="panel__head">
            <h2 className="panel__title">Popraw dane, aby policzyć wynik</h2>
            <span className="pill pill--danger">
              {issues.length === 1 ? '1 błąd' : `Błędy: ${issues.length}`}
            </span>
          </div>
          <p className="muted-copy">
            Twoje wpisane dane zostały zachowane — popraw wskazane pola w formularzu.
          </p>
          <ul className="issue-list">
            {issues.map((issue, index) => (
              <li key={`${issue.path}-${index}`} className="issue-list__item">
                {issue.contextLabel && <strong>{issue.contextLabel}: </strong>}
                <span>{issue.message}</span>
              </li>
            ))}
          </ul>
        </div>
      </aside>
    );
  }

  const validEval = evaluation;
  const verdictBadge = getVerdictBadge(validEval.verdict.type);
  const leaderSet = new Set(validEval.verdict.leaderOptionIds);

  const confirmedOptions = validEval.options.filter((option) => option.isFeasibleConfirmed);
  const hypotheticalBase = validEval.options.find(
    (option) => option.isBase && !option.isSelectable && option.status === 'feasible',
  );
  const verificationOptions = validEval.options.filter(
    (option) => option.status === 'needsVerification',
  );
  const excludedOptions = validEval.options.filter((option) => option.status === 'excluded');

  const thresholdEntries: Array<{ key: string; kind: string; text: string }> = [];
  for (const option of validEval.options) {
    const {
      probabilityVsBestCompetitor,
      probabilityVsBase,
      upfrontCostVsBestCompetitor,
      budgetLimit,
      lossLimit,
    } = option.thresholds;

    if (probabilityVsBestCompetitor) {
      thresholdEntries.push({
        key: `${option.id}-prob-comp`,
        kind: 'Wymagana szansa',
        text: renderProbabilityThresholdDescription(
          option.name,
          probabilityVsBestCompetitor,
          false,
        ),
      });
    }

    if (
      probabilityVsBase &&
      (!probabilityVsBestCompetitor ||
        probabilityVsBase.targetOptionId !== probabilityVsBestCompetitor.targetOptionId)
    ) {
      thresholdEntries.push({
        key: `${option.id}-prob-base`,
        kind: 'Wymagana szansa',
        text: renderProbabilityThresholdDescription(option.name, probabilityVsBase, true),
      });
    }

    if (upfrontCostVsBestCompetitor) {
      const targetName = upfrontCostVsBestCompetitor.targetOptionNames.join(', ');
      const tieText = formatPln(upfrontCostVsBestCompetitor.algebraicTiePln, {
        preserveFraction: true,
      });
      const strictText =
        upfrontCostVsBestCompetitor.strictAdvantageStatus === 'inDomain' &&
        upfrontCostVsBestCompetitor.firstStrictAdvantagePln !== null
          ? `ścisła przewaga od ${formatPln(upfrontCostVsBestCompetitor.firstStrictAdvantagePln)}`
          : 'ścisła przewaga poza zakresem ≥ 0 zł';
      thresholdEntries.push({
        key: `${option.id}-upfront`,
        kind: 'Maks. nakład na start',
        text: `${option.name} vs ${targetName} — remis przy ${tieText}, ${strictText}`,
      });
    }

    if (budgetLimit) {
      thresholdEntries.push({
        key: `${option.id}-budget`,
        kind: 'Próg budżetu',
        text: `${option.name} — wymagany budżet: ${formatPln(budgetLimit.requiredLimit)} (deficyt ${formatPln(budgetLimit.deficit, { signed: true })})`,
      });
    }

    if (lossLimit) {
      thresholdEntries.push({
        key: `${option.id}-loss`,
        kind: 'Próg straty',
        text: `${option.name} — wymagany limit straty: ${formatPln(lossLimit.requiredLimit)} (deficyt ${formatPln(lossLimit.deficit, { signed: true })})`,
      });
    }
  }

  let simulationDeltaComparison: string | null = null;
  if (simulationPreview) {
    const baseOpt = simulationPreview.baseEvaluation.options.find(
      (opt) => opt.id === simulationPreview.optionId,
    );
    const simOpt = simulationPreview.simulatedEvaluation.options.find(
      (opt) => opt.id === simulationPreview.optionId,
    );
    if (baseOpt && simOpt && (baseOpt.advantageDelta !== null || simOpt.advantageDelta !== null)) {
      const baseText =
        baseOpt.advantageDelta !== null
          ? formatPln(baseOpt.advantageDelta, { signed: true, exactWhenSubUnit: true })
          : baseOpt.opportunityCostStatus === 'unknown'
            ? 'Nieznane'
            : 'Nie dotyczy';
      const simText =
        simOpt.advantageDelta !== null
          ? formatPln(simOpt.advantageDelta, { signed: true, exactWhenSubUnit: true })
          : simOpt.opportunityCostStatus === 'unknown'
            ? 'Nieznane'
            : 'Nie dotyczy';
      simulationDeltaComparison = `Przewaga „${simulationPreview.optionName}”: ${baseText} → ${simText}`;
    }
  }

  function renderConfirmedCard(option: OptionEvaluation) {
    const isLeader =
      (validEval.verdict.type === 'leadsInEv' || validEval.verdict.type === 'tieInEv') &&
      leaderSet.has(option.id);
    const primaryLabel =
      option.ev === null
        ? 'Zakres wyników'
        : option.isUncertain
          ? 'Średni wynik'
          : 'Pewny wynik';
    const primaryValue =
      option.ev === null
        ? `od ${formatPln(option.minNet, { signed: true })} do ${formatPln(option.maxNet, { signed: true })}`
        : formatPln(option.ev, { signed: true });

    const showRelativeLossNote =
      validEval.lossProfileReference.mode === 'certainBase' &&
      (validEval.lossProfileReference.baseValue !== '0' ||
        option.maxRelativeLoss !== option.worstNetLoss);

    return (
      <article
        key={option.id}
        className={`result-card${isLeader ? ' result-card--leader' : ''}`}
      >
        <div className="result-card__head">
          <h4 className="result-card__title">{option.name}</h4>
          <div className="badge-row">
            {isLeader && (
              <span className="pill pill--positive">
                {validEval.verdict.type === 'tieInEv'
                  ? 'Remis na prowadzeniu'
                  : 'Prowadzi w średniej'}
              </span>
            )}
            {option.isBase && <span className="pill pill--info">Punkt odniesienia</span>}
            {option.isNearThreshold && <span className="pill pill--warn">Blisko progu</span>}
          </div>
        </div>

        <dl className="metrics-grid">
          <div className="metric">
            <dt className="metric__label">{primaryLabel}</dt>
            <dd className="metric__value metric__value--strong">{primaryValue}</dd>
            {option.ev === null && <span className="metric__sub">Średni wynik: Nieznane</span>}
          </div>

          <div className="metric">
            <dt className="metric__label">Szansa straty</dt>
            <dd className="metric__value">{formatPercent(option.lossProbability)}</dd>
            {option.hasTinyPositiveLossProb && (
              <span className="metric__sub">Niezerowe rzadkie ryzyko</span>
            )}
          </div>

          <div className="metric">
            <dt className="metric__label">Najgorszy wynik</dt>
            <dd className="metric__value">
              {formatPln(option.worstAbsoluteNet, { signed: true })}
            </dd>
            {showRelativeLossNote && (
              <span className="metric__sub">
                Strata wzgl. bazy: {formatPln(option.maxRelativeLoss)}
              </span>
            )}
          </div>

          <div className="metric">
            <dt className="metric__label">Najlepsza inna opcja</dt>
            <dd className="metric__value">
              {option.opportunityCostStatus === 'computed'
                ? formatPln(option.opportunityCost, { signed: true })
                : option.opportunityCostStatus === 'unknown'
                  ? 'Nieznane'
                  : 'Nie dotyczy'}
            </dd>
            {option.opportunityCostStatus === 'computed' && option.bestCompetitorNames.length > 0 && (
              <span className="metric__sub">{option.bestCompetitorNames.join(', ')}</span>
            )}
          </div>

          <div className="metric">
            <dt className="metric__label">Przewaga</dt>
            <dd className="metric__value">
              {option.opportunityCostStatus === 'computed'
                ? formatPln(option.advantageDelta, { signed: true, exactWhenSubUnit: true })
                : option.opportunityCostStatus === 'unknown'
                  ? 'Nieznane'
                  : 'Nie dotyczy'}
            </dd>
            {option.isNearThreshold && <span className="metric__sub">Blisko progu zmiany</span>}
          </div>

          {option.glRatio.status === 'ok' && (
            <div className="metric">
              <dt className="metric__label">Asymetria zysk/strata</dt>
              <dd className="metric__value">{formatGlRatio(option.glRatio)}</dd>
              <span className="metric__sub">
                zysk {formatPln(option.maxRelativeGain)} vs strata {formatPln(option.maxRelativeLoss)}
              </span>
            </div>
          )}
        </dl>

        {(option.reversibility !== null || option.nonMonetaryNote.length > 0) && (
          <div className="result-card__meta">
            {option.reversibility !== null && (
              <span>
                <strong>Odwracalność:</strong> {formatReversibility(option.reversibility)}
              </span>
            )}
            {option.nonMonetaryNote.length > 0 && (
              <span>
                <strong>Notatka:</strong> {option.nonMonetaryNote}
              </span>
            )}
          </div>
        )}
      </article>
    );
  }

  return (
    <aside className="results-column" aria-label="Wyniki na żywo">
      {simulationPreview && (
        <section className="banner banner--simulation" aria-label="Podgląd symulacji">
          <div className="sim-banner__head">
            <div className="badge-row">
              <strong>Podgląd symulacji (dane bazowe bez zmian)</strong>
              <span
                className={`pill ${
                  simulationPreview.verdictChanged ? 'pill--warn' : 'pill--info'
                }`}
              >
                {simulationPreview.verdictChanged ? 'Zmiana wniosku' : 'Wniosek bez zmian'}
              </span>
            </div>
            <button
              type="button"
              className="btn btn--secondary btn--sm"
              onClick={simulationPreview.onReset}
            >
              Przywróć dane bazowe
            </button>
          </div>

          <div className="sim-banner__compare">
            <div>
              <span className="sim-banner__label">Baza:</span>{' '}
              <span>{simulationPreview.baseEvaluation.verdict.headline}</span>
            </div>
            <div>
              <span className="sim-banner__label">Symulacja:</span>{' '}
              <strong>{simulationPreview.simulatedEvaluation.verdict.headline}</strong>
            </div>
            {simulationDeltaComparison && (
              <div className="sim-banner__delta">{simulationDeltaComparison}</div>
            )}
          </div>
        </section>
      )}

      {validEval.warnings.length > 0 && (
        <div className="banner banner--warn" role="status">
          <strong>Uwagi do założeń:</strong>
          <ul className="banner__list">
            {validEval.warnings.map((warning) => (
              <li key={warning.code}>{warning.message}</li>
            ))}
          </ul>
        </div>
      )}

      <section
        className={`panel verdict-card${simulationPreview ? ' verdict-card--simulated' : ''}`}
        aria-label="Podsumowanie wyniku"
      >
        <div className="badge-row">
          <span className={`pill pill--${verdictBadge.tone}`}>{verdictBadge.label}</span>
          {simulationPreview && <span className="pill pill--info">Podgląd Co jeśli</span>}
          {validEval.verdict.isNearThreshold && (
            <span className="pill pill--warn">Blisko progu</span>
          )}
        </div>

        <h2 className="verdict-card__headline">{validEval.verdict.headline}</h2>
        <p className="verdict-card__detail">{validEval.verdict.detail}</p>

        <p className="verdict-card__ref">
          {validEval.lossProfileReference.mode === 'certainBase'
            ? `Profil straty liczony względem punktu odniesienia „${validEval.lossProfileReference.baseOptionName}” (${formatPln(validEval.lossProfileReference.baseValue, { signed: true })}).`
            : `Punkt odniesienia „${validEval.lossProfileReference.baseOptionName}” jest niepewny — profil straty każdej opcji liczony względem 0 zł.`}
        </p>
      </section>

      {whatIfSlot}

      {confirmedOptions.length > 0 && (
        <section className="results-group" aria-label="Opcje dostępne do wyboru">
          <h3 className="results-group__title">
            Opcje dostępne do wyboru ({confirmedOptions.length})
          </h3>
          <div className="results-stack">{confirmedOptions.map(renderConfirmedCard)}</div>
        </section>
      )}

      {hypotheticalBase && (
        <section className="results-group" aria-label="Punkt odniesienia niedostępny do wyboru">
          <h3 className="results-group__title">Punkt odniesienia (niedostępny do wyboru)</h3>
          <article className="result-card result-card--muted">
            <div className="result-card__head">
              <h4 className="result-card__title">{hypotheticalBase.name}</h4>
              <span className="pill pill--info">Tylko odniesienie</span>
            </div>
            <p className="muted-copy">
              Wynik:{' '}
              <strong>
                {hypotheticalBase.ev === null
                  ? `od ${formatPln(hypotheticalBase.minNet, { signed: true })} do ${formatPln(hypotheticalBase.maxNet, { signed: true })}`
                  : formatPln(hypotheticalBase.ev, { signed: true })}
              </strong>
              . Ten wariant nie może wygrać ani tworzyć kosztu alternatywnego.
            </p>
          </article>
        </section>
      )}

      {verificationOptions.length > 0 && (
        <section className="results-group" aria-label="Opcje wymagające sprawdzenia">
          <h3 className="results-group__title">
            Wymaga sprawdzenia ({verificationOptions.length})
          </h3>
          <p className="muted-copy">
            Opcje wymagające sprawdzenia nie wpływają na koszt alternatywny (najlepszą inną opcję)
            wariantów potwierdzonych.
          </p>
          <div className="results-stack">
            {verificationOptions.map((option) => (
              <article key={option.id} className="result-card result-card--warn">
                <div className="result-card__head">
                  <h4 className="result-card__title">{option.name}</h4>
                  <span className="pill pill--warn">Wymaga sprawdzenia</span>
                </div>
                <dl className="metrics-grid metrics-grid--compact">
                  <div className="metric">
                    <dt className="metric__label">
                      {option.ev === null ? 'Zakres wyników' : 'Szacowany wynik'}
                    </dt>
                    <dd className="metric__value">
                      {option.ev === null
                        ? `od ${formatPln(option.minNet, { signed: true })} do ${formatPln(option.maxNet, { signed: true })}`
                        : formatPln(option.ev, { signed: true })}
                    </dd>
                  </div>
                  <div className="metric">
                    <dt className="metric__label">Szansa straty</dt>
                    <dd className="metric__value">{formatPercent(option.lossProbability)}</dd>
                  </div>
                  <div className="metric">
                    <dt className="metric__label">Najgorszy wynik</dt>
                    <dd className="metric__value">
                      {formatPln(option.worstAbsoluteNet, { signed: true })}
                    </dd>
                  </div>
                </dl>
                {(option.reversibility !== null || option.nonMonetaryNote.length > 0) && (
                  <div className="result-card__meta">
                    {option.reversibility !== null && (
                      <span>
                        <strong>Odwracalność:</strong> {formatReversibility(option.reversibility)}
                      </span>
                    )}
                    {option.nonMonetaryNote.length > 0 && (
                      <span>
                        <strong>Notatka:</strong> {option.nonMonetaryNote}
                      </span>
                    )}
                  </div>
                )}
              </article>
            ))}
          </div>
        </section>
      )}

      {excludedOptions.length > 0 && (
        <section className="results-group" aria-label="Opcje wykluczone">
          <h3 className="results-group__title">Opcje wykluczone ({excludedOptions.length})</h3>
          <div className="results-stack">
            {excludedOptions.map((option) => (
              <article key={option.id} className="result-card result-card--danger">
                <div className="result-card__head">
                  <h4 className="result-card__title">{option.name}</h4>
                  <div className="badge-row">
                    <span className="pill pill--danger">Wykluczona</span>
                    {option.exclusionReasons.map((reason) => (
                      <span key={reason} className="pill pill--neutral">
                        {formatExclusionReason(reason)}
                      </span>
                    ))}
                  </div>
                </div>

                <ul className="exclusion-details">
                  {option.thresholds.budgetLimit && (
                    <li>
                      Przekroczony budżet: wymagany budżet{' '}
                      <strong>{formatPln(option.thresholds.budgetLimit.requiredLimit)}</strong>{' '}
                      (deficyt {formatPln(option.thresholds.budgetLimit.deficit, { signed: true })}).
                    </li>
                  )}
                  {option.thresholds.lossLimit && (
                    <li>
                      Przekroczony limit straty: wymagany limit{' '}
                      <strong>{formatPln(option.thresholds.lossLimit.requiredLimit)}</strong>{' '}
                      (deficyt {formatPln(option.thresholds.lossLimit.deficit, { signed: true })}).
                    </li>
                  )}
                  {option.exclusionReasons.includes('unacceptableHarm') && (
                    <li>
                      Opcja oznaczona jako niosąca nieakceptowalną szkodę — wykluczona niezależnie
                      od potencjalnego zysku.
                    </li>
                  )}
                </ul>

                {(option.reversibility !== null || option.nonMonetaryNote.length > 0) && (
                  <div className="result-card__meta">
                    {option.reversibility !== null && (
                      <span>
                        <strong>Odwracalność:</strong> {formatReversibility(option.reversibility)}
                      </span>
                    )}
                    {option.nonMonetaryNote.length > 0 && (
                      <span>
                        <strong>Notatka:</strong> {option.nonMonetaryNote}
                      </span>
                    )}
                  </div>
                )}
              </article>
            ))}
          </div>
        </section>
      )}

      {thresholdEntries.length > 0 && (
        <section className="panel" aria-label="Progi zmiany decyzji">
          <div className="panel__head">
            <h3 className="panel__title">Progi zmiany decyzji</h3>
          </div>
          <ul className="threshold-list">
            {thresholdEntries.map((entry) => (
              <li key={entry.key} className="threshold-list__item">
                <span className="pill pill--neutral">{entry.kind}</span>
                <span>{entry.text}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </aside>
  );
}
