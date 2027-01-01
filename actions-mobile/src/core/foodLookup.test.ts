import { afterEach, describe, expect, it, vi } from 'vitest';
import { normalizeOpenFoodFactsProduct, searchOpenFoodFacts } from './foodLookup';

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

  it('preserves measured zero and leaves missing or unscaled nutrients unknown', () => {
    const product = normalizeOpenFoodFactsProduct({
      product_name: 'Oats',
      nutriments: { 'energy-kcal_100g': 180, proteins: 20, fat_100g: 0, sodium_100g: null },
    });
    expect(product).toMatchObject({ calories: 180, fat: 0 });
    expect(product?.protein).toBeUndefined();
    expect(product?.sodium).toBeUndefined();
    expect(normalizeOpenFoodFactsProduct({ product_name: 'Oats', nutriments: { 'energy-kcal': 180 } })).toBeNull();
  });
});

describe('Open Food Facts requests', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('honors service Retry-After without sending another request during the cooldown', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2027-01-01T00:00:00Z'));
    const fetch = vi.fn().mockResolvedValue(new Response(null, { status: 503, headers: { 'Retry-After': '20' } }));
    vi.stubGlobal('fetch', fetch);
    await expect(searchOpenFoodFacts('oats')).rejects.toThrow('limiting searches');
    await expect(searchOpenFoodFacts('curd')).rejects.toThrow('20 seconds');
    expect(fetch).toHaveBeenCalledOnce();
  });

  it('aborts in-flight requests when cancelled or when the deadline elapses', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2027-01-02T00:00:00Z'));
    const fetch = vi.fn((_url: string, options: { signal: AbortSignal }) => new Promise<Response>((_resolve, reject) => {
      options.signal.addEventListener('abort', () => reject(new Error('Aborted')), { once: true });
    }));
    vi.stubGlobal('fetch', fetch);
    const controller = new AbortController();
    const cancelled = searchOpenFoodFacts('oats', controller.signal);
    controller.abort();
    await expect(cancelled).resolves.toEqual([]);
    vi.advanceTimersByTime(6100);
    const timedOut = expect(searchOpenFoodFacts('oats')).rejects.toThrow('timed out');
    await vi.advanceTimersByTimeAsync(10_000);
    await timedOut;
  });
});
