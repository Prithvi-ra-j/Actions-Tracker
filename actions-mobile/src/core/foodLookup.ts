export type OnlineFoodMatch = {
  id: string;
  title: string;
  brand: string;
  serving: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber: number;
  sodium: number;
  source: 'Open Food Facts (ODbL)';
};

type RawOFFProduct = {
  code?: unknown;
  product_name?: unknown;
  product_name_en?: unknown;
  brands?: unknown;
  serving_size?: unknown;
  nutriments?: Record<string, unknown>;
};

function roundOne(val: unknown): number {
  const num = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(num) || num < 0) return 0;
  return Math.round(num * 10) / 10;
}

/**
 * Pure parser for Open Food Facts products (ODbL open-data license).
 * Never invents missing macros — returns null if product name or energy is absent.
 */
export function normalizeOpenFoodFactsProduct(raw: RawOFFProduct): OnlineFoodMatch | null {
  const name =
    typeof raw.product_name_en === 'string' && raw.product_name_en.trim()
      ? raw.product_name_en.trim()
      : typeof raw.product_name === 'string' && raw.product_name.trim()
        ? raw.product_name.trim()
        : '';
  if (!name) return null;

  const n = raw.nutriments && typeof raw.nutriments === 'object' ? raw.nutriments : {};
  const hasEnergy = n['energy-kcal_100g'] !== undefined || n['energy-kcal'] !== undefined;
  if (!hasEnergy) return null;

  const rawSodium = Number(n.sodium_100g ?? n.sodium);
  const sodiumMg = Number.isFinite(rawSodium) && rawSodium >= 0 ? Math.round(rawSodium * 1000) : 0;

  return {
    id: typeof raw.code === 'string' && raw.code ? raw.code : name.toLowerCase(),
    title: name.slice(0, 80),
    brand: typeof raw.brands === 'string' ? raw.brands.split(',')[0]?.trim().slice(0, 40) ?? '' : '',
    serving: '100 g',
    calories: Math.round(roundOne(n['energy-kcal_100g'] ?? n['energy-kcal'])),
    protein: roundOne(n.proteins_100g ?? n.proteins),
    carbs: roundOne(n.carbohydrates_100g ?? n.carbohydrates),
    fat: roundOne(n.fat_100g ?? n.fat),
    fiber: roundOne(n.fiber_100g ?? n.fiber),
    sodium: Number.isFinite(sodiumMg) ? sodiumMg : 0,
    source: 'Open Food Facts (ODbL)',
  };
}

/**
 * Searches Open Food Facts (India-prioritized, free, no API key, ODbL license).
 * Gracefully throws a human-readable message when offline or empty.
 */
export async function searchOpenFoodFacts(query: string): Promise<OnlineFoodMatch[]> {
  const clean = query.trim();
  if (clean.length < 2) return [];
  const url =
    `https://world.openfoodfacts.org/cgi/search.pl?search_terms=${encodeURIComponent(clean)}` +
    `&search_simple=1&action=process&json=1&page_size=12&cc=in&lc=en` +
    `&fields=code,product_name,product_name_en,brands,serving_size,nutriments`;
  const response = await fetch(url, {
    headers: { 'User-Agent': 'ActionsMobile/1.6 (local-first habit & workout log)' },
  });
  if (!response.ok) throw new Error('Food lookup is unavailable right now.');
  const json = (await response.json()) as { products?: unknown };
  const rawProducts = Array.isArray(json.products) ? (json.products as RawOFFProduct[]) : [];
  const seen = new Set<string>();
  const matches: OnlineFoodMatch[] = [];
  for (const product of rawProducts) {
    const parsed = normalizeOpenFoodFactsProduct(product);
    if (!parsed) continue;
    const key = parsed.title.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    matches.push(parsed);
    if (matches.length >= 6) break;
  }
  return matches;
}
