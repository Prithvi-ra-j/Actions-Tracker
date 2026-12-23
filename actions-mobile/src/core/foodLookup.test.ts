import { describe, expect, it } from 'vitest';
import { normalizeOpenFoodFactsProduct } from './foodLookup';

describe('Open Food Facts normalization', () => {
  it('extracts per-100g macros cleanly and converts sodium grams to mg', () => {
    const parsed = normalizeOpenFoodFactsProduct({
      code: '8901234',
      product_name: 'Amul Paneer',
      brands: 'Amul, Gujarat',
      nutriments: {
        'energy-kcal_100g': 265,
        proteins_100g: 18.3,
        carbohydrates_100g: 1.2,
        fat_100g: 20.8,
        fiber_100g: 0,
        sodium_100g: 0.04,
      },
    });
    expect(parsed).toEqual({
      id: '8901234',
      title: 'Amul Paneer',
      brand: 'Amul',
      serving: '100 g',
      calories: 265,
      protein: 18.3,
      carbs: 1.2,
      fat: 20.8,
      fiber: 0,
      sodium: 40,
      source: 'Open Food Facts (ODbL)',
    });
  });

  it('rejects products missing energy or name instead of inventing values', () => {
    expect(normalizeOpenFoodFactsProduct({ product_name: 'Mystery food', nutriments: {} })).toBeNull();
    expect(normalizeOpenFoodFactsProduct({ nutriments: { 'energy-kcal_100g': 120 } })).toBeNull();
  });
});
