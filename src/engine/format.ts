import Big from 'big.js';
import {
  Decimal,
  HALF,
  HUNDRED,
  TINY_PROBABILITY_THRESHOLD,
  ZERO,
  isWholeNumber,
  toDecimalString,
  type DecimalValue,
} from './decimal';
import type {
  DecisionEvaluation,
  DecisionInput,
  ExclusionReason,
  FormatPercentOptions,
  FormatPlnOptions,
  GlRatioResult,
  OptionEvaluation,
  Reversibility,
} from './types';

const MINUS_SIGN = '−';
const MULTIPLY_SIGN = '×';
const NEAR_MAX_PERCENT = new Decimal('99.99');

function groupThousands(digits: string): string {
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}

function formatTrimmedDecimal(
  absValue: DecimalValue,
  maxFractionDigits: number,
  minFractionDigits = 0,
): string {
  const fixed = absValue.toFixed(maxFractionDigits, Big.roundHalfUp);
  const [intPart = '0', rawFracPart = ''] = fixed.split('.');

  let fracPart = rawFracPart;
  while (fracPart.length > minFractionDigits && fracPart.endsWith('0')) {
    fracPart = fracPart.slice(0, -1);
  }

  const groupedInt = groupThousands(intPart);
  return fracPart.length > 0 ? `${groupedInt},${fracPart}` : groupedInt;
}

function formatSubUnitDecimal(absValue: DecimalValue): string {
  if (absValue.gte(TINY_PROBABILITY_THRESHOLD)) {
    return formatTrimmedDecimal(absValue, 2, 2);
  }

  const exact = toDecimalString(absValue);
  const [, rawFracPart = ''] = exact.split('.');
  if (rawFracPart.length <= 6) {
    return exact.replace('.', ',');
  }

  return absValue.prec(1, Big.roundUp).toFixed().replace('.', ',');
}

/**
 * Formats an exact decimal string as Polish PLN using space as thousands separator
 * and typographic minus (−). Rounds to whole 1 zł by default, unless exactWhenSubUnit
 * is enabled for non-zero values with |v| < 0.5 or preserveFraction is requested.
 */
export function formatPln(value: string | null, options: FormatPlnOptions = {}): string {
  if (value === null) {
    return 'Nieznane';
  }

  const decimal = new Decimal(value);
  if (decimal.eq(ZERO)) {
    return '0 zł';
  }

  const { signed = false, exactWhenSubUnit = false, preserveFraction = false } = options;

  if (exactWhenSubUnit && decimal.abs().lt(HALF)) {
    const sign = decimal.lt(ZERO) ? MINUS_SIGN : signed ? '+' : '';
    return `${sign}${formatSubUnitDecimal(decimal.abs())} zł`;
  }

  if (preserveFraction && !isWholeNumber(decimal)) {
    const sign = decimal.lt(ZERO) ? MINUS_SIGN : signed ? '+' : '';
    return `${sign}${formatTrimmedDecimal(decimal.abs(), 2, 2)} zł`;
  }

  const rounded = decimal.round(0, Big.roundHalfUp);
  if (rounded.eq(ZERO)) {
    return '0 zł';
  }

  const sign = rounded.lt(ZERO) ? MINUS_SIGN : signed ? '+' : '';
  return `${sign}${groupThousands(rounded.abs().toFixed(0))} zł`;
}

/**
 * Formats an exact decimal percent string (0..100).
 * Never rounds positive probabilities < 0.01% down to 0% — displays "< 0,01%".
 */
export function formatPercent(
  value: string | null,
  options: FormatPercentOptions = {},
): string {
  if (value === null) {
    return 'Nieznane';
  }

  const decimal = new Decimal(value);
  if (decimal.eq(ZERO)) {
    return '0%';
  }

  const maxFractionDigits = options.maxFractionDigits ?? 2;

  if (decimal.gt(ZERO) && decimal.lt(TINY_PROBABILITY_THRESHOLD)) {
    return '< 0,01%';
  }

  if (maxFractionDigits <= 2 && decimal.gt(NEAR_MAX_PERCENT) && decimal.lt(HUNDRED)) {
    return '> 99,99%';
  }

  const sign = decimal.lt(ZERO) ? MINUS_SIGN : '';
  return `${sign}${formatTrimmedDecimal(decimal.abs(), maxFractionDigits)}%`;
}

export function formatGlRatio(ratio: GlRatioResult): string {
  if (ratio.status === 'notDefined') {
    return 'Nieokreślone';
  }
  if (ratio.status === 'notApplicable' || ratio.value === null) {
    return 'Nie dotyczy';
  }

  const decimal = new Decimal(ratio.value);
  if (decimal.gt(ZERO) && decimal.lt(TINY_PROBABILITY_THRESHOLD)) {
    return `< 0,01${MULTIPLY_SIGN}`;
  }

  return `${formatTrimmedDecimal(decimal.abs(), 2)}${MULTIPLY_SIGN}`;
}

function formatStatusLabel(option: OptionEvaluation): string {
  if (option.status === 'feasible') {
    return option.isSelectable ? 'Wykonalna (potwierdzona)' : 'Punkt odniesienia (niedostępny do wyboru)';
  }
  if (option.status === 'needsVerification') {
    return 'Wymaga sprawdzenia';
  }

  const reasonLabels: Record<ExclusionReason, string> = {
    budget: 'przekroczony budżet',
    lossLimit: 'przekroczony limit straty',
    unacceptableHarm: 'niedopuszczalna szkoda',
  };
  const reasons = option.exclusionReasons.map((reason) => reasonLabels[reason]).join(', ');
  return `Wykluczona (${reasons})`;
}

function formatReversibilityLabel(reversibility: Reversibility): string {
  switch (reversibility) {
    case 'easy':
      return 'Łatwa';
    case 'costly':
      return 'Kosztowna';
    case 'hard':
      return 'Trudna / nieodwracalna';
  }
}

export function formatSummaryText(
  input: DecisionInput,
  evaluation: DecisionEvaluation,
): string {
  const lines: string[] = [];

  lines.push(`Decyzja: ${evaluation.title}`);
  if (input.horizonMonths !== null) {
    lines.push(`Horyzont: ${input.horizonMonths} mies.`);
  }

  const baseOption = input.options.find((option) => option.isBase);
  if (baseOption) {
    const baseName = baseOption.name.trim() || 'Bez nazwy';
    const selectabilityText = baseOption.isSelectable
      ? 'dostępny do wyboru'
      : 'wyłącznie hipotetyczny (niedostępny do wyboru)';
    lines.push(`Punkt odniesienia: ${baseName} (${selectabilityText})`);
  }

  const limitsParts: string[] = [];
  if (input.maxBudget !== null && Number.isSafeInteger(input.maxBudget) && input.maxBudget >= 0) {
    limitsParts.push(`maks. budżet ${formatPln(String(input.maxBudget))}`);
  }
  if (
    input.maxAcceptableLoss !== null &&
    Number.isSafeInteger(input.maxAcceptableLoss) &&
    input.maxAcceptableLoss >= 0
  ) {
    limitsParts.push(`maks. strata ${formatPln(String(input.maxAcceptableLoss))}`);
  }
  lines.push(`Twarde limity: ${limitsParts.length > 0 ? limitsParts.join(', ') : 'brak'}`);

  if (!evaluation.ok) {
    lines.push('');
    lines.push('Błędy danych wejściowych:');
    for (const error of evaluation.errors) {
      lines.push(`- ${error.message}`);
    }
    lines.push('');
    lines.push(
      'Zastrzeżenie: Obliczenia działają w 100% lokalnie w przeglądarce (bez zapisu i wysyłki). Narzędzie porządkuje założenia użytkownika i nie stanowi porady finansowej, prawnej ani medycznej.',
    );
    return lines.join('\n');
  }

  lines.push('');
  const nearSuffix = evaluation.verdict.isNearThreshold ? ' [Blisko progu]' : '';
  lines.push(`Wniosek: ${evaluation.verdict.headline}${nearSuffix}`);
  lines.push(evaluation.verdict.detail);

  if (evaluation.warnings.length > 0) {
    lines.push('');
    lines.push('Uwagi:');
    for (const warning of evaluation.warnings) {
      lines.push(`- ${warning.message}`);
    }
  }

  lines.push('');
  lines.push('Ocena opcji:');

  for (const option of evaluation.options) {
    const baseTag = option.isBase ? ' [Punkt odniesienia]' : '';
    lines.push(`- ${option.name}${baseTag} — ${formatStatusLabel(option)}`);

    const evDisplay =
      option.ev !== null
        ? formatPln(option.ev, { signed: true })
        : `Nieznane (zakres od ${formatPln(option.minNet, { signed: true })} do ${formatPln(option.maxNet, { signed: true })})`;

    const lossProbDisplay = formatPercent(option.lossProbability);
    const worstRelDisplay = formatPln(option.maxRelativeLoss);
    const worstAbsDisplay = formatPln(option.worstAbsoluteNet, { signed: true });
    const glDisplay = formatGlRatio(option.glRatio);

    const lossReferenceLabel =
      evaluation.lossProfileReference.mode === 'certainBase'
        ? 'Maks. strata wzgl. bazy'
        : 'Maks. strata (wzgl. 0 zł)';

    lines.push(
      `  Średni wynik: ${evDisplay} | Szansa straty: ${lossProbDisplay} | ${lossReferenceLabel}: ${worstRelDisplay} | Najgorszy wynik: ${worstAbsDisplay} | Relacja zysk/strata: ${glDisplay}`,
    );

    if (option.opportunityCostStatus === 'computed') {
      const compNames = option.bestCompetitorNames.join(', ');
      const ocDisplay = formatPln(option.opportunityCost, { signed: true });
      const deltaDisplay = formatPln(option.advantageDelta, {
        signed: true,
        exactWhenSubUnit: true,
      });
      const nearBadge = option.isNearThreshold ? ' (Blisko progu)' : '';
      lines.push(
        `  Najlepsza inna opcja: ${ocDisplay} (${compNames}) | Przewaga: ${deltaDisplay}${nearBadge}`,
      );
    } else if (option.opportunityCostStatus === 'unknown') {
      lines.push('  Najlepsza inna opcja: Nieznane | Przewaga: Nieznane');
    } else if (option.isFeasibleConfirmed) {
      lines.push('  Najlepsza inna opcja: Nie dotyczy | Przewaga: Nie dotyczy');
    }

    if (option.reversibility !== null) {
      lines.push(`  Odwracalność: ${formatReversibilityLabel(option.reversibility)}`);
    }

    if (option.nonMonetaryNote.length > 0) {
      lines.push(`  Notatka pozafinansowa: ${option.nonMonetaryNote}`);
    }
  }

  // Thresholds section
  const thresholdLines: string[] = [];
  for (const option of evaluation.options) {
    const {
      probabilityVsBase,
      probabilityVsBestCompetitor,
      upfrontCostVsBestCompetitor,
      budgetLimit,
      lossLimit,
    } = option.thresholds;

    if (probabilityVsBestCompetitor !== null) {
      const targetName = probabilityVsBestCompetitor.targetOptionNames.join(', ');
      if (
        probabilityVsBestCompetitor.status === 'inDomain' &&
        probabilityVsBestCompetitor.thresholdPercent !== null
      ) {
        const directionWord =
          probabilityVsBestCompetitor.advantageDirection === 'above' ? 'powyżej' : 'poniżej';
        thresholdLines.push(
          `- ${option.name} vs ${targetName}: próg szansy dla „${probabilityVsBestCompetitor.scenarioLabel}” = ${formatPercent(probabilityVsBestCompetitor.thresholdPercent)} (przewaga ${directionWord} progu)`,
        );
      } else {
        thresholdLines.push(
          `- ${option.name} vs ${targetName}: próg szansy poza zakresem 0–100%`,
        );
      }
    }

    if (
      probabilityVsBase !== null &&
      (probabilityVsBestCompetitor === null ||
        probabilityVsBase.targetOptionId !== probabilityVsBestCompetitor.targetOptionId)
    ) {
      if (
        probabilityVsBase.status === 'inDomain' &&
        probabilityVsBase.thresholdPercent !== null
      ) {
        const directionWord =
          probabilityVsBase.advantageDirection === 'above' ? 'powyżej' : 'poniżej';
        thresholdLines.push(
          `- ${option.name} vs baza (${probabilityVsBase.targetOptionName}): próg szansy dla „${probabilityVsBase.scenarioLabel}” = ${formatPercent(probabilityVsBase.thresholdPercent)} (przewaga ${directionWord} progu)`,
        );
      } else {
        thresholdLines.push(
          `- ${option.name} vs baza (${probabilityVsBase.targetOptionName}): próg szansy poza zakresem 0–100%`,
        );
      }
    }

    if (upfrontCostVsBestCompetitor !== null) {
      const targetName = upfrontCostVsBestCompetitor.targetOptionNames.join(', ');
      const tieDisplay = formatPln(upfrontCostVsBestCompetitor.algebraicTiePln, {
        preserveFraction: true,
      });
      const strictDisplay =
        upfrontCostVsBestCompetitor.strictAdvantageStatus === 'inDomain' &&
        upfrontCostVsBestCompetitor.firstStrictAdvantagePln !== null
          ? `ścisła przewaga od ${formatPln(upfrontCostVsBestCompetitor.firstStrictAdvantagePln)}`
          : 'ścisła przewaga poza zakresem ≥ 0 zł';
      thresholdLines.push(
        `- ${option.name} vs ${targetName}: próg nakładu (remis ${tieDisplay}, ${strictDisplay})`,
      );
    }

    if (budgetLimit !== null) {
      thresholdLines.push(
        `- ${option.name}: wymagany budżet ${formatPln(budgetLimit.requiredLimit)} (deficyt ${formatPln(budgetLimit.deficit, { signed: true })})`,
      );
    }

    if (lossLimit !== null) {
      thresholdLines.push(
        `- ${option.name}: wymagany limit straty ${formatPln(lossLimit.requiredLimit)} (deficyt ${formatPln(lossLimit.deficit, { signed: true })})`,
      );
    }
  }

  if (thresholdLines.length > 0) {
    lines.push('');
    lines.push('Progi zmiany wniosku i limitów:');
    lines.push(...thresholdLines);
  }

  lines.push('');
  lines.push(
    'Zastrzeżenie: Obliczenia działają w 100% lokalnie w przeglądarce (bez zapisu i wysyłki). Narzędzie porządkuje założenia użytkownika i nie stanowi porady finansowej, prawnej ani medycznej.',
  );

  return lines.join('\n');
}
