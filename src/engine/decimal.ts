import Big from 'big.js';

/**
 * Isolated big.js constructor with deterministic division precision and rounding mode.
 * DP = 20 matches big.js default precision without mutating global Big settings.
 */
export const Decimal = Big();
Decimal.DP = 20;
Decimal.RM = Big.roundHalfUp;

export type DecimalValue = Big;

export const ZERO = new Decimal(0);
export const ONE = new Decimal(1);
export const TWO = new Decimal(2);
export const HALF = new Decimal('0.5');
export const HUNDRED = new Decimal(100);
export const TINY_PROBABILITY_THRESHOLD = new Decimal('0.01');
export const NEAR_THRESHOLD_PERCENT_POINTS = new Decimal(2);
export const MAX_ABS_PLN = 1_000_000_000;

const DECIMAL_INPUT_PATTERN = /^[+-]?(?:\d+(?:[.,]\d+)?|[.,]\d+)$/;

/**
 * Parses a decimal string accepting both '.' and ',' as decimal separator.
 * Rejects scientific notation, whitespace inside numbers, percent signs, NaN and Infinity.
 */
export function parseDecimalString(raw: string): DecimalValue | null {
  const trimmed = raw.trim();
  if (!DECIMAL_INPUT_PATTERN.test(trimmed)) {
    return null;
  }

  const normalized = trimmed.replace(',', '.');
  try {
    return new Decimal(normalized);
  } catch {
    return null;
  }
}

export function fromInteger(value: number): DecimalValue {
  return new Decimal(value);
}

/**
 * Converts a DecimalValue to an exact, non-exponential canonical decimal string
 * (without "-0" and without redundant trailing decimal zeros).
 */
export function toDecimalString(value: DecimalValue): string {
  if (value.eq(ZERO)) {
    return '0';
  }
  return value.toFixed();
}

export function minDecimal(a: DecimalValue, b: DecimalValue): DecimalValue {
  return a.lte(b) ? a : b;
}

export function maxDecimal(a: DecimalValue, b: DecimalValue): DecimalValue {
  return a.gte(b) ? a : b;
}

export function isWholeNumber(value: DecimalValue): boolean {
  return value.round(0, Big.roundDown).eq(value);
}
