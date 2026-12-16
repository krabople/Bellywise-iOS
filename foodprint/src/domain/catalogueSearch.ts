import {getLocale} from '../i18n';
import {databaseExactKeys,databaseSuggestions,normalizeDatabaseName,databaseSourceQueries} from '../i18n/database';
import {canonicalLabelContext} from '../i18n/labelContext';
import {ingredientCatalog} from './ingredients';
import {foodRecipeCatalog} from './foods';
const ingredients=new Map(ingredientCatalog.map(record=>['i:'+record.id,record]));
const meals=new Map(foodRecipeCatalog.map(record=>['m:'+record.names[0],record]));
/** Translate a known generic search concept, never a manufacturer's product title. */
export function catalogueSearchQueries(input:string,predict=true):string[]{
 const original=normalizeDatabaseName(input);if(!original||getLocale().startsWith('en'))return [original];
 const result=new Set([original]);
 const context=normalizeDatabaseName(canonicalLabelContext(input));
 const qualifiers=['gluten free','lactose free','dairy free','milk free','sugar free','no added sugar','caffeine free','alcohol free','vegan','vegetarian'].filter(qualifier=>context.includes(qualifier));
 const add=(name:string)=>{
  let query=normalizeDatabaseName(canonicalLabelContext(name)).replace(/\b(?:and|with)\b/g,' ').replace(/\s+/g,' ').trim();
  for(const qualifier of qualifiers)if(!query.includes(qualifier))query=qualifier+' '+query;
  if(query&&query.length<=120)result.add(query);
 };
 const descriptors=databaseSourceQueries(input);
 for(const descriptor of descriptors)add(descriptor);
 if(descriptors.length)return [...result].slice(0,8);
 const exact=[...databaseExactKeys('i',input),...databaseExactKeys('m',input)];
 const choices=exact.length?exact:predict?[...databaseSuggestions('i',input,3),...databaseSuggestions('m',input,3)]:[];
 for(const key of choices){
  const ingredient=ingredients.get(key),meal=meals.get(key);
  const names=ingredient?[ingredient.name,...ingredient.aliases]:meal?meal.names:[];
  for(const name of names.slice(0,6)){
   add(name);
  }
 }
 return [...result].slice(0,8);
}
