import { t, getLocale, offLanguage } from '../i18n';
import { isPackagingText, ingredientPrefix } from '../domain/ingredientTextPolicy';
import { matchIngredientPhrases, findIngredientRecord, labelIngredientName, ingredientExclusions } from '../domain/ingredients';
import { brandInQuery } from '../domain/brands';
import { isSearchableCatalogueQuery, normalizeDatabaseName } from '../i18n/database';
import {catalogueSearchQueries} from '../domain/catalogueSearch';
/** Public product records only. Diary entries, symptoms and photographs never enter this API. */
export interface CatalogProduct {
  id?: string;
  barcode: string;
  name: string;
  brands?: string;
  ingredientsText?: string;
  /** Ingredient nodes parsed by Open Food Facts from the product's published label. */
  ingredients: { id: string; name: string }[];
  allergens: string[];
  traces: string[];
  labels: string[];
  sourceUrl: string;
  attribution: string;
  warnings: string[];
  country?: string;
  sourceLabel?: string;
  ingredientConfidence?: 'confirmed' | 'inferred';
}

export type CatalogErrorCode = 'invalid-input' | 'rate-limited' | 'timeout' | 'network' | 'unavailable';

export class CatalogError extends Error {
  constructor(public readonly code: CatalogErrorCode, message: string) {
    super(message);
    this.name = 'CatalogError';
  }
}

export const PRODUCT_ATTRIBUTION = 'Product data: Open Food Facts contributors · Open Database License (ODbL)';
const API_ROOT = 'https://world.openfoodfacts.org';
const FIELDS = 'code,lang,product_name,product_name_en,brands,ingredients_text,ingredients_text_en,ingredients,allergens_tags,traces_tags,labels_tags,countries_tags';
const localizedFields = () => `${FIELDS},product_name_${offLanguage(getLocale())},ingredients_text_${offLanguage(getLocale())}`;
const USER_AGENT = 'Bellywise/1.0';
const TIMEOUT_MS = 12000;
const CACHE_MS = 10 * 60 * 1000;
const cache = new Map<string, { savedAt: number; value: CatalogProduct[] }>();
const pending = new Map<string, Promise<CatalogProduct[]>>();
const nextRequestAt = { barcode: 0, search: 0 };

function stringField(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const text = value.replace(/<[^>]*>/g, '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').trim();
  return text || undefined;
}

function tagList(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string')
    .map(item => item.replace(/^[a-z]{2}:/, '').replace(/-/g, ' ')) : [];
}

function structuredIngredientList(value: unknown): { id: string; name: string }[] {
  const rows: { id: string; name: string }[] = [];
  const visit = (node: unknown, depth = 0) => {
    if (depth > 8 || rows.length >= 500) return;
    if (!node || typeof node !== 'object' || Array.isArray(node)) return;
    const item = node as Record<string, unknown>;
    const rawId = stringField(item.id)?.replace(/^[a-z]{2}:/, '').replace(/-/g, ' ');
    const originalName = stringField(item.text) ?? rawId;
    if (originalName && isPackagingText(originalName)) return;
    const name = originalName ? ingredientPrefix(originalName) : undefined;
    const canonical = rawId ? findIngredientRecord(rawId) : undefined;
    if (canonical && originalName && ingredientExclusions(originalName).includes(canonical.id)) return;
    if (name && name.length <= 300 && !isPackagingText(name) && (matchIngredientPhrases(name).length || canonical)) {
      const matchedName = matchIngredientPhrases(name).length ? name : canonical?.name ?? name;
      rows.push({ id: stringField(item.id) ?? name, name: labelIngredientName({ name: matchedName }, name) });
    }
    if (Array.isArray(item.ingredients)) item.ingredients.slice(0, 500).forEach(child => visit(child, depth + 1));
  };
  if (Array.isArray(value)) value.slice(0, 500).forEach(node => visit(node));
  const seen = new Set<string>();
  return rows.filter(item => {
    const key = `${item.id.toLowerCase()}|${item.name.toLowerCase()}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** Exported for deterministic schema tests. Untrusted server data never becomes executable markup. */
export function normalizeCatalogProduct(value: unknown, language = offLanguage(getLocale())): CatalogProduct | null {
  if (!value || typeof value !== 'object') return null;
  const product = value as Record<string, unknown>;
  const barcode = typeof product.code === 'number' ? String(product.code) : stringField(product.code);
  if (!barcode || !/^\d{4,24}$/.test(barcode)) return null;
  const ingredientsText = stringField(product[`ingredients_text_${language}`]) ?? stringField(product.ingredients_text) ?? stringField(product.ingredients_text_en);
  const warnings = ['Community product records may be incomplete or out of date. Check your exact product and its current packet. Packaging text and unrecognised phrases are left out; add any missing genuine ingredients.'];
  if (!ingredientsText) warnings.push('This record has no ingredient list. Scan the packet or enter its ingredients yourself.');
  if (!product[`ingredients_text_${language}`] && product.ingredients_text && product.lang !== language) warnings.push('The published label may use another language. Review the recognised ingredients and add anything missing.');
  return {
    barcode,
    name: stringField(product[`product_name_${language}`]) ?? stringField(product.product_name) ?? stringField(product.product_name_en) ?? t("Product {0}", [barcode]),
    brands: stringField(product.brands), ingredientsText, ingredients: structuredIngredientList(product.ingredients),
    allergens: tagList(product.allergens_tags), traces: tagList(product.traces_tags), labels: tagList(product.labels_tags),
    sourceUrl: `${API_ROOT}/product/${encodeURIComponent(barcode)}`,
    attribution: PRODUCT_ATTRIBUTION, warnings,
    country: tagList(product.countries_tags).map(country => country.replace(/\b\w/g, letter => letter.toUpperCase())).join(', ') || 'Market not provided', sourceLabel: 'Open Food Facts',
  };
}

async function requestJson(url: string, provider = 'Open Food Facts'): Promise<Record<string, unknown>> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetch(url, { headers: { Accept: 'application/json', 'User-Agent': USER_AGENT }, signal: controller.signal });
    if (response.status === 429) throw new CatalogError('rate-limited', t("{0} is receiving too many requests. Wait a minute and try again, or photograph the ingredients list.", [provider]));
    if (response.status === 404) return { status: 0 };
    if (!response.ok) throw new CatalogError('unavailable', 'The product catalog is temporarily unavailable. You can still enter or scan ingredients.');
    const body: unknown = await response.json();
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw new CatalogError('unavailable', 'The product catalog returned an unreadable response.');
    return body as Record<string, unknown>;
  } catch (error) {
    if (error instanceof CatalogError) throw error;
    if (controller.signal.aborted) throw new CatalogError('timeout', t("{0} took too long to respond. Photograph the ingredients list instead, or enter the ingredients manually.", [provider]));
    throw new CatalogError('network', t("Could not reach {0}. Photograph the ingredients list instead, or enter the ingredients manually.", [provider]));
  } finally {
    clearTimeout(timeout);
  }
}

async function cachedRequest(key: string, kind: 'barcode' | 'search', load: () => Promise<CatalogProduct[]>): Promise<CatalogProduct[]> {
  const cached = cache.get(key);
  if (cached && Date.now() - cached.savedAt < CACHE_MS) return cached.value;
  const existing = pending.get(key);
  if (existing) return existing;
  if (Date.now() < nextRequestAt[kind]) {
    throw new CatalogError('rate-limited', 'Please wait a few seconds before another product search.');
  }
  // OFF documents per-IP limits. Suggestions are local; remote searches are explicit.
  nextRequestAt[kind] = Date.now() + (kind === 'search' ? 6500 : 4500);
  const request = load().then(value => {
    if (cache.size >= 50) cache.delete(cache.keys().next().value!);
    cache.set(key, { savedAt: Date.now(), value });
    return value;
  }).finally(() => { pending.delete(key); });
  pending.set(key, request);
  return request;
}

/** Explicit user action only. Supports EAN-8, UPC-A, EAN-13 and GTIN-14. */
export async function lookupBarcode(barcode: string): Promise<CatalogProduct | null> {
  const code = barcode.replace(/[\s-]/g, '');
  if (!/^(?:\d{8}|\d{12}|\d{13}|\d{14})$/.test(code)) {
    throw new CatalogError('invalid-input', 'Enter the 8, 12, 13 or 14 digits printed beneath the barcode.');
  }
  const products = await cachedRequest(`barcode:${code}:${getLocale()}`, 'barcode', async () => {
    const body = await requestJson(`${API_ROOT}/api/v2/product/${encodeURIComponent(code)}.json?lc=${offLanguage(getLocale())}&fields=${encodeURIComponent(localizedFields())}`);
    if (body.status === 0) return [];
    const product = normalizeCatalogProduct(body.product);
    return product ? [product] : [];
  });
  return products[0] ?? null;
}

/** OFF v2 does not support plain-text search; use its documented legacy search endpoint. */
async function searchPublishedProducts(query: string, options: { page?: number; country?: string } = {}): Promise<CatalogProduct[]> {
  const terms = query.replace(/\s+/g, ' ').trim();
  if (!isSearchableCatalogueQuery(terms) || terms.length > 120) throw new CatalogError('invalid-input', 'Enter a product name between 2 and 120 characters.');
  const page = options.page ?? 1, brand = brandInQuery(terms);
  if (!Number.isInteger(page) || page < 1 || page > 100) throw new CatalogError('invalid-input', 'Choose a valid product page.');
  return cachedRequest(`search:${terms.toLocaleLowerCase()}:${page}:${options.country ?? ''}:${getLocale()}`, 'search', async () => {
    const params = new URLSearchParams({ search_terms: brand?.remaining ?? terms, search_simple: '1', action: 'process', json: '1', page_size: '50', page: String(page), fields: localizedFields(), lc: offLanguage(getLocale()) });
    if (brand) { params.set('tagtype_0', 'brands'); params.set('tag_contains_0', 'contains'); params.set('tag_0', brand.brand.key.replace(/ /g, '-')); }
    if (options.country) { params.set('tagtype_1', 'countries'); params.set('tag_contains_1', 'contains'); params.set('tag_1', options.country.toLowerCase().replace(/ /g, '-')); }
    const body = await requestJson(`${API_ROOT}/cgi/search.pl?${params.toString()}`);
    if (!Array.isArray(body.products)) throw new CatalogError('unavailable', 'The catalog could not return product results. Try again later.');
    return body.products.map(product => normalizeCatalogProduct(product)).filter((product): product is CatalogProduct => product !== null);
  });
}

/** Names always come from source records. Only a known generic query may fall back to English. */
export async function searchProducts(query: string, options: { page?: number; country?: string } = {}): Promise<CatalogProduct[]> {
  const products = await searchPublishedProducts(query, options);
  if (products.length || getLocale().startsWith('en')) return products;
  const brand = brandInQuery(query), descriptor = brand?.remaining ?? query;
  const fallback = catalogueSearchQueries(descriptor, false).find(text => text !== normalizeDatabaseName(descriptor));
  if (!fallback) return products;
  const terms = brand ? `${brand.brand.name} ${fallback}` : fallback;
  if (terms.length > 120) return products;
  return searchPublishedProducts(terms, options);
}

export const productSearchDelay = () => Math.max(0, nextRequestAt.search - Date.now());
