import Big from 'big.js';
import { describe, expect, it } from 'vitest';

describe('smoke', () => {
  it('verifies Vitest and exact decimal arithmetic with big.js', () => {
    expect(Big('0.1').plus('0.2').eq('0.3')).toBe(true);
  });
});
