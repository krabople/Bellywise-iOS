import fs from 'node:fs/promises';
import { ingredientCatalog } from '../src/domain/ingredients';
import { foodRecipeCatalog } from '../src/domain/foods';
import products from '../src/data/brandedProducts.json';
import {isPublishedProductName} from './database-name-policy.mts';

// Only public catalogue text. Never import storage, user diaries or photographs.
const contextual: Record<string,string> = {
 'date':'Date fruit', 'dates':'Date fruits', 'lime':'Lime citrus fruit',
 'orange':'Orange citrus fruit', 'turkey':'Turkey poultry meat',
 'sage':'Sage culinary herb', 'clove':'Clove spice', 'cloves':'Cloves spice',
 'iron':'Iron dietary mineral', 'calcium':'Calcium dietary mineral',
 'mace':'Mace spice', 'mint':'Mint culinary herb', 'honey':'Honey from bees',
 'ghee':'Ghee clarified butter', 'caffeine':'Caffeine stimulant',
 'cream of tartar':'Cream of tartar potassium bitartrate',
 'fudge':'Fudge confectionery', 'toast':'Toasted bread',
 'stock':'Cooking stock broth', 'gravy':'Gravy sauce', 'jam':'Fruit jam preserve',
};
export const foodTranslationSource = (name:string) => contextual[name.toLowerCase()] ?? name;
const rows: {key:string;name:string;source:string;aliases:string[];kind:string;brand?:string}[]=[];
for(const record of ingredientCatalog)rows.push({key:'i:'+record.id,name:record.name,source:foodTranslationSource(record.name),aliases:record.aliases,kind:'ingredient'});
const mealKeys=new Set<string>();
for(const recipe of foodRecipeCatalog){
 const name=recipe.names[0];if(mealKeys.has(name))continue;mealKeys.add(name);
 rows.push({key:'m:'+name,name,source:foodTranslationSource('name' in recipe?String(recipe.name):name),aliases:recipe.names,kind:'meal'});
}
// Manufacturer product/brand names are NOT machine-translated. Local names
// may only come from the actual published product record.
for(const record of ingredientCatalog)if(record.description)rows.push({key:'d:'+record.id,name:record.name,source:record.description,aliases:[],kind:'description'});
for(const parent of new Set(ingredientCatalog.flatMap(record=>record.parents??[])))rows.push({key:'g:'+parent,name:parent,source:foodTranslationSource(parent),aliases:[],kind:'group'});
const fold=(s:string)=>s.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[^\p{L}\p{M}\p{N}]+/gu,' ').trim();
const canonicalSources=new Map(rows.filter(r=>['ingredient','meal'].includes(r.kind)).map(r=>[fold(r.name),r.source]));
const aliasOwners=new Set<string>();
const publishedFoodNames:Record<string,string>={};
const translatedRows=rows.map(row=>{
 const published=row.kind==='meal'&&isPublishedProductName(row.source);
 if(published)for(const alias of [row.name,...row.aliases])publishedFoodNames[alias]=row.source;
 return {...row,...(published?{translationPolicy:'published-name'}:{}),aliasSources:Object.fromEntries(row.aliases.filter(alias=>{
 if(published||row.kind==='meal'&&isPublishedProductName(alias))return false;
 const key=row.kind+':'+fold(alias);if(aliasOwners.has(key))return false;aliasOwners.add(key);return true;
}).map(alias=>[alias,canonicalSources.get(fold(alias))??foodTranslationSource(alias)]))};});
await fs.writeFile('src/i18n/publishedFoodNames.json',JSON.stringify(publishedFoodNames)+'\n');
await fs.mkdir('localization/database',{recursive:true});
await fs.writeFile('localization/database/inventory.json',JSON.stringify({schema:1,rows:translatedRows})+'\n');
console.log(JSON.stringify({ingredients:rows.filter(r=>r.kind==='ingredient').length,meals:mealKeys.size,preservedProducts:products.records.length,preservedBrandedMeals:translatedRows.filter(r=>r.translationPolicy).length,uniqueSources:new Set(rows.map(r=>r.source)).size}));
