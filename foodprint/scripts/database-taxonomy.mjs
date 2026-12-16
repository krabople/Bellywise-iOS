import fs from 'node:fs/promises';
import {categoryMealCatalogue} from './database-categories.mjs';
import {splitTaxonomyNames} from './database-taxonomy-names.mjs';
import {reviewedPublishedIngredientNames,mergeReviewedPublishedNames} from './database-reviewed-published-names.mjs';
const normalize=value=>value.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[’']/g,'').replace(/[^\p{L}\p{M}\p{N}]+/gu,' ').trim().replace(/\s+/g,' ');
// Core display headings combine alternatives; prefer the base food over a
// specific preparation that happens to occur earlier in the source taxonomy.
const canonicalTaxonomyNames={
 'i:bread':['bread','toast'], 'i:maize':['maize','corn'],
 'i:plant-sausage':['vegetarian sausage','vegan sausage'],
 'i:hard-cheese':['hard cheese','aged cheese'],
};
/** Licensed names from the same immutable OFF taxonomy as the English records. */
export async function taxonomyCatalogue(inventory){
 const file='localization/database/cache/ingredients-taxonomy.txt';let text;
 try{text=await fs.readFile(file,'utf8');}catch{
  const meta=JSON.parse(await fs.readFile('src/data/openFoodFactsIngredients.json','utf8'));
  const response=await fetch(`https://raw.githubusercontent.com/openfoodfacts/openfoodfacts-server/${meta.revision}/taxonomies/food/ingredients.txt`);if(!response.ok)throw Error('Pinned taxonomy HTTP '+response.status);
  text=await response.text();await fs.mkdir('localization/database/cache',{recursive:true});await fs.writeFile(file,text);
 }
 const english=new Map();
 for(const row of inventory.rows.filter(r=>r.kind==='ingredient'))for(const name of [row.name,...row.aliases]){
  const key=normalize(name);if(!english.has(key))english.set(key,row.key);else if(english.get(key)!==row.key)english.set(key,null);
 }
 const result=new Map(),rankings=new Map(),queries=new Map();const byKey=new Map(inventory.rows.map(row=>[row.key,row]));
 for(const block of text.replace(/\r/g,'').split(/\n\s*\n/)){
  const lines=block.split('\n'),names=lines.find(l=>l.startsWith('en:'))?.slice(3).split(',').map(n=>n.trim())??[];
  const owners=[...new Set(names.map(n=>english.get(normalize(n))).filter(Boolean))];if(owners.length!==1)continue;
  const id=owners[0],canonical=normalize(byKey.get(id).name);
  const preferred=[canonical,...(canonicalTaxonomyNames[id]??[]).map(normalize)];let rank=1;
  for(let i=0;i<preferred.length;i++){const exact=names.findIndex(name=>normalize(name)===preferred[i]);if(exact>=0)rank=Math.max(rank,20-i*2-(exact?1:0));}
  for(const line of lines){const match=/^([a-z]{2,3}(?:_[a-z]{2})?):\s*(.+)$/.exec(line);if(!match||match[1]==='en')continue;
   const lang=match[1]==='zh'?'zh-CN':match[1]==='zh_tw'?'zh-TW':match[1]==='nb'?'no':match[1];
   // A single Han/Hangul character can be a complete food name (乳, 奶, 茶).
   // Dropping it can promote a broader fallback, such as dairy products for milk.
   const values=splitTaxonomyNames(match[2]).filter(s=>(s.length>1||/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u.test(s))&&!/https?:|@|\[BW/i.test(s));
   const phrases=queries.get(lang)??new Map();
   for(const value of values)phrases.set(value,[...new Set([...(phrases.get(value)??[]),...names])]);
   queries.set(lang,phrases);
   const byId=result.get(lang)??new Map(),ranks=rankings.get(lang)??new Map();const previous=byId.get(id)??[];
   byId.set(id,[...new Set(rank>(ranks.get(id)??0)?[...values,...previous]:[...previous,...values])]);
   ranks.set(id,Math.max(rank,ranks.get(id)??0));result.set(lang,byId);rankings.set(lang,ranks);
  }
 }
 // Later published native names retain the original whole English identity.
 // Keep existing official names unless a whole-concept correction rejects an
 // incorrect alias. Preserve other legitimate existing synonyms.
 async function applyPublishedReview(reviewFile){
 const publishedReview=JSON.parse(await fs.readFile('localization/database/'+reviewFile,'utf8'));
 for(const[key,record]of Object.entries(reviewedPublishedIngredientNames(inventory,publishedReview))){
  for(const[lang,values]of Object.entries(record.labels)){
   const byId=result.get(lang)??new Map(),merged=mergeReviewedPublishedNames(byId.get(key),record,lang);if(!merged.changed)continue;
   byId.set(key,merged.names);result.set(lang,byId);
   const phrases=queries.get(lang)??new Map();
   const ownedEnglish=new Set([record.name,...(byKey.get(key)?.aliases??[])].map(normalize));
   const nativeFold=value=>value.normalize('NFC').toLowerCase().replace(/\s+/g,' ').trim();
   const rejected=new Set(merged.rejected.map(nativeFold));
   for(const name of [...phrases.keys()].filter(name=>rejected.has(nativeFold(name)))){
    const remaining=(phrases.get(name)??[]).filter(english=>!ownedEnglish.has(normalize(english)));
    if(remaining.length)phrases.set(name,remaining);else phrases.delete(name);
   }
   for(const value of merged.names)phrases.set(value,[...new Set([...(phrases.get(value)??[]),record.name])]);
   queries.set(lang,phrases);
  }
 }
 }
 await applyPublishedReview('updated-published-ingredient-names.json');
 await applyPublishedReview('native-food-name-corrections.json');
 // Supplement missing native labels with public CC0 names from the exact
 // Wikidata entities linked by the pinned taxonomy. Never use product titles.
 let supplement={};try{supplement=JSON.parse(await fs.readFile('localization/database/wikidata-ingredient-names.json','utf8')).records??{};}catch(error){if(error.code!=='ENOENT')throw error;}
 for(const [key,record]of Object.entries(supplement)){
  const row=byKey.get(key);if(row?.kind!=='ingredient')continue;
  for(const [lang,label]of Object.entries(record.labels)){
   const byId=result.get(lang)??new Map();
   if(!byId.has(key)){byId.set(key,[label]);result.set(lang,byId);}
   const phrases=queries.get(lang)??new Map();phrases.set(label,[...new Set([...(phrases.get(label)??[]),row.name])]);queries.set(lang,phrases);
  }
 }
 // Final corrections also remove rejected aliases introduced by supplements.
 await applyPublishedReview('native-food-name-corrections-2.json');
 await applyPublishedReview('native-food-name-corrections-3.json');
 const meals=await categoryMealCatalogue(inventory);
 for(const [lang,rows]of meals.names){const names=result.get(lang)??new Map();for(const [key,values]of rows)names.set(key,values);result.set(lang,names);}
 for(const [lang,rows]of meals.queries){const phrases=queries.get(lang)??new Map();for(const [name,values]of rows)phrases.set(name,[...new Set([...(phrases.get(name)??[]),...values])]);queries.set(lang,phrases);}
 return {names:result,queries};
}
export async function taxonomyNames(inventory){return (await taxonomyCatalogue(inventory)).names;}
