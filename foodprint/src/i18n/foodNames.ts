import names from './foodNames.json';
import { canonicalLabelContext } from './labelContext';
import { databaseExactKeys } from './database';
import {publishedFoodName} from './publishedFoodNames';
import {getLocale} from './index';
import reviewedLocaleNames from './reviewedLocaleFoodNames.json';
const key = (value: string) => value.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[’']/g, '').replace(/[-–—]/g, ' ').replace(/\s+/g,' ').trim();
const index = new Map(Object.entries(names as Record<string, string>).filter(([,original])=>!publishedFoodName(original)).map(([local, original]) => [key(local), original]));
/** Whole dish names only: never pick an ingredient out of a negated claim. */
export function canonicalMealName(value: string, englishOwner?: (name:string)=>string|undefined, ingredientClassification?: (name:string)=>boolean): string {
  const contextual = canonicalLabelContext(value);
  // A verified whole native name can differ from an English lookalike:
  // Italian peperoni are vegetables; American pepperoni is a sausage.
  const local= (reviewedLocaleNames as Record<string,Record<string,string>>)[getLocale()];
  const reviewed=local?.[key(value)]??local?.[key(contextual)];
  if(reviewed)return reviewed;
  const databaseMatches = [...new Set([...databaseExactKeys('m', value), ...databaseExactKeys('m', contextual)])];
  // A translated catalogue heading such as "Spices, fennel seed" can share
  // its label with the actual fennel ingredient. Keep a precise ingredient
  // lookup instead of routing it to a generic nutrition-catalogue recipe.
  // Ordinary meal recipes (bread, pasta, etc.) retain their existing priority.
  if(databaseMatches.length&&databaseMatches.every(name=>ingredientClassification?.(name.slice(2)))
    &&(databaseExactKeys('i',value).length||databaseExactKeys('i',contextual).length)
    &&!englishOwner?.(value)&&!englishOwner?.(contextual))return contextual;
  if (databaseMatches.length === 1) {const original=databaseMatches[0].slice(2);return englishOwner?.(original)??original;}
  if (databaseMatches.length > 1) return contextual;
  // Existing English recipe aliases keep their owner. A word in another
  // language must not reinterpret English pasta as Portuguese "cake".
  const known=englishOwner?.(contextual)??englishOwner?.(value);if(known)return known;
  const exact = index.get(key(value)) ?? index.get(key(contextual));
  if (exact) return exact;
  const claims = contextual.match(/\b(?:(?:gluten|lactose|dairy|milk|sugar|alcohol|caffeine)[ -]free|vegan|vegetarian)\b/gi) ?? [];
  if (claims.length) {
    const base = contextual.replace(/\b(?:(?:gluten|lactose|dairy|milk|sugar|alcohol|caffeine)[ -]free|vegan|vegetarian)\b/gi, '').trim();
    const local = databaseExactKeys('m', base);
    const food = local.length === 1 ? local[0].slice(2) : local.length > 1 ? undefined : englishOwner?.(base)??index.get(key(base));
    if (food) return [...claims, food].join(' ');
  }
  return contextual;
}
