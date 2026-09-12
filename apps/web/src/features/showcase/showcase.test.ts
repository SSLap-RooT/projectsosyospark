import { describe, expect, it } from 'vitest';
import { formatPriceKurus } from './showcase-card';

describe('Showcase Web Feature', () => {
  it('formats kurus price to Turkish Lira string accurately', () => {
    expect(formatPriceKurus('100')).toBe('1 ₺');
    expect(formatPriceKurus('15050')).toBe('150,5 ₺');
    expect(formatPriceKurus('500000')).toBe('5.000 ₺');
    expect(formatPriceKurus('1250000')).toBe('12.500 ₺');
    expect(formatPriceKurus('0')).toBe('0 ₺');
    expect(formatPriceKurus(0)).toBe('0 ₺');
  });
});
