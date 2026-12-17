import { isSearchableCatalogueQuery } from '../i18n/database';

// Metro resolves literal requires at build time and evaluates each module
// once, on the first real query. Opening a blank form must stay cheap.
export const searchLocalProducts: typeof import('./localProducts').searchLocalProducts = (query, options) => {
  if (!isSearchableCatalogueQuery(query)) return { products: [], total: 0 };
  return (require('./localProducts') as typeof import('./localProducts')).searchLocalProducts(query, options);
};
export const suggestBrands: typeof import('../domain/brands').suggestBrands = (query, limit) => {
  if (query.trim().length < 2) return [];
  return (require('../domain/brands') as typeof import('../domain/brands')).suggestBrands(query, limit);
};
export const brandInQuery: typeof import('../domain/brands').brandInQuery = query =>
  (require('../domain/brands') as typeof import('../domain/brands')).brandInQuery(query);
