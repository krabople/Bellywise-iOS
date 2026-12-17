import { t } from '../i18n';
import { isSearchableCatalogueQuery, catalogueSearchWordsMatch, hasUnspacedScript } from '../i18n/database';
import {catalogueSearchQueries} from '../domain/catalogueSearch';
import products from '../data/brandedProducts.json';
import { brandInQuery } from '../domain/brands';
import { normalizeIngredientText } from '../domain/ingredients';
import { spellingDistance } from '../domain/catalogMatching';
import type { CatalogProduct } from './products';

function displayProduct(row: typeof products.records[number]): CatalogProduct {
  return { ...row, id: `usda-${row.fdcId}`, ingredients: [], allergens: [], traces: [], labels: [], sourceLabel: 'USDA', sourceUrl: `https://fdc.nal.usda.gov/food-details/${row.fdcId}/nutrients`, attribution: 'Published label data: USDA FoodData Central · public domain',
    warnings: [t("Label record for {0}, last updated {1}. Recipes can differ by country and change over time. Check the exact packet.", [row.country, row.updatedAt])] };
}
export const localProductCount = products.records.length;
const indexed = products.records.map(product => ({ product, name: normalizeIngredientText(product.name), brand: normalizeIngredientText(product.brands ?? '') }));
const byBrand = new Map<string, typeof indexed>();
for (const row of indexed) { const key = row.brand; const bucket = byBrand.get(key) ?? []; bucket.push(row); byBrand.set(key, bucket); }
export function searchLocalProducts(query: string, options: { limit?: number; country?: string } = {}): { products: CatalogProduct[]; total: number } {
  const key = normalizeIngredientText(query); if (!isSearchableCatalogueQuery(query)) return { products: [], total: 0 };
  const parsed = brandInQuery(query), terms = (parsed?.remaining ?? key).split(' ').filter(Boolean);
  const candidates = parsed ? byBrand.get(parsed.brand.key) ?? [] : indexed;
  const queries = catalogueSearchQueries(parsed?.remaining ?? query);
  const queryWords = queries.map(text => ({words:text.split(' ').filter(Boolean),unspaced:hasUnspacedScript(text)}));
  const hits = candidates.flatMap(row => {
    if (options.country && row.product.country !== options.country) return [];
    const words = row.name.split(' ');
    const matchTerms = (needles: string[], haystack: string[]) => !needles.length || needles.every(term => haystack.some(word => word.startsWith(term) || (term.length >= 5 && spellingDistance(term, word, 1) <= 1)));
    const matches = matchTerms(terms, words) || queryWords.some(query => catalogueSearchWordsMatch(query.words,words,query.unspaced));
    if (!matches) return [];
    return [{ product: row.product, score: (row.product.country === 'United Kingdom' ? 10 : 0) + (queries.includes(row.name) ? 4 : 0) }];
  }).sort((a, b) => b.score - a.score || a.product.name.localeCompare(b.product.name));
  return { products: hits.slice(0, options.limit ?? 12).map(hit => displayProduct(hit.product)), total: hits.length };
}
