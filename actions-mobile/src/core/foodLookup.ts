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

const LOOKUP_TIMEOUT_MS = 10_000;
let nextLookupAt = 0;
class FoodLookupError extends Error {}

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
export async function searchOpenFoodFacts(query: string, signal?: AbortSignal): Promise<OnlineFoodMatch[]> {
  const clean = query.trim();
  if (clean.length < 2) return [];
  if (signal?.aborted) return [];
  if (Date.now() < nextLookupAt) {
    const seconds = Math.ceil((nextLookupAt - Date.now()) / 1000);
    throw new Error(`Try online search again in ${seconds} seconds.`);
  }
  // Open Food Facts allows ten text searches per minute.
  nextLookupAt = Date.now() + 6_100;
  const controller = new AbortController();
  const cancel = () => controller.abort();
  signal?.addEventListener('abort', cancel, { once: true });
  let timedOut = false;
  const timeout = setTimeout(() => {
    timedOut = true;
    cancel();
  }, LOOKUP_TIMEOUT_MS);
  let json: { products?: unknown } | null;
  try {
    const terms = encodeURIComponent(Array.from(clean).slice(0, 120).join(''));
    const url = `https://world.openfoodfacts.org/cgi/search.pl?search_terms=${terms}` +
      '&search_simple=1&action=process&json=1&page_size=12&cc=in&lc=en' +
      '&fields=code,product_name,product_name_en,brands,nutriments';
    const response = await fetch(url, {
      signal: controller.signal,
      headers: { 'User-Agent': 'ActionsMobile/1.6 (https://github.com/Prithvi-ra-j/Actions-Tracker)' },
    });
    if (response.status === 429) {
      const retryAfter = response.headers.get('Retry-After');
      const delay = retryAfter && /^\d+$/.test(retryAfter) ? Number(retryAfter) * 1000
        : Date.parse(retryAfter ?? '') - Date.now();
      nextLookupAt = Date.now() + (Number.isFinite(delay) && delay > 0 ? Math.max(6_100, delay) : 60_000);
      throw new FoodLookupError('Open Food Facts is limiting searches. Try again later or enter values manually.');
    }
    if (!response.ok) throw new FoodLookupError('Food lookup is unavailable right now. You can enter values manually.');
    json = await response.json() as typeof json;
  } catch (error) {
    if (signal?.aborted) return [];
    if (timedOut) throw new Error('Food lookup timed out. Try again or enter values manually.');
    if (error instanceof FoodLookupError) throw error;
    throw new Error('Could not reach Open Food Facts. Check your connection or enter values manually.');
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener('abort', cancel);
  }
  const rawProducts = Array.isArray(json?.products) ? (json.products as RawOFFProduct[]) : [];
  const seen = new Set<string>();
  const matches: OnlineFoodMatch[] = [];
  for (const product of rawProducts) {
    if (!product || typeof product !== 'object') continue;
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
