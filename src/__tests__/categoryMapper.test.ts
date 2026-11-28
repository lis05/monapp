import { describe, expect, it } from 'vitest';
import { mapExternalCategories } from '../services/categoryMapper';

describe('mapExternalCategories', () => {
  it('maps chocolate tags to snacks', () => {
    expect(mapExternalCategories(['en:chocolates', 'en:sweet-snacks'], 'food')).toBe('snacks');
  });

  it('maps dairy tags and Polish product names to food', () => {
    expect(mapExternalCategories(['en:dairies'], 'food', 'Mleko Łaciate')).toBe('food');
  });

  it('maps energy drinks to drinks', () => {
    expect(mapExternalCategories(['en:beverages', 'en:energy-drinks'], 'food')).toBe('drinks');
  });

  it('falls back to personal for beauty DB', () => {
    expect(mapExternalCategories([], 'beauty')).toBe('personal');
  });

  it('falls back to other for unknown products DB', () => {
    expect(mapExternalCategories([], 'products')).toBe('other');
  });
});
