import fs from 'node:fs/promises';
import {splitTaxonomyNames} from './database-taxonomy-names.mjs';
const fold=value=>value.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[’']/g,'').replace(/[^\p{L}\p{M}\p{N}]+/gu,' ').trim().replace(/\s+/g,' ');
/** Published dish/category names. Whole canonical English names must match. */
export async function categoryMealCatalogue(inventory){
 const file='localization/database/cache/categories-taxonomy.txt';let text;
 try{text=await fs.readFile(file,'utf8');}catch(error){
  if(error.code!=='ENOENT')throw error;
  const meta=JSON.parse(await fs.readFile('src/data/openFoodFactsIngredients.json','utf8'));
  const response=await fetch(`https://raw.githubusercontent.com/openfoodfacts/openfoodfacts-server/${meta.revision}/taxonomies/food/categories.txt`);
  if(!response.ok)throw Error('Pinned food categories HTTP '+response.status);
  text=await response.text();await fs.writeFile(file,text);
 }
 return selectCategoryMealNames(inventory,text);
}

export function selectCategoryMealNames(inventory,text){
 const english=new Map(inventory.rows.filter(row=>row.kind==='meal'&&row.translationPolicy!=='published-name').map(row=>[fold(row.name),row.key]));
 const headwords=new Set(inventory.rows.filter(row=>['ingredient','meal'].includes(row.kind)&&row.translationPolicy!=='published-name').flatMap(row=>[row.name,...(row.aliases??[])]).map(fold));
 const ambiguous=new Set(['biscuit','biscuits','pepper','peppers','roll','rolls','mint','nuts','nut','green','greens','sweet','sweets','chips']);
 const names=new Map(),queries=new Map(),ranks=new Map();
 for(const block of text.replace(/\r/g,'').split(/\n\s*\n/)){
  const originals=block.match(/^en:\s*(.+)$/m)?.[1].split(',').map(name=>name.trim())??[];
  const primary=english.get(fold(originals[0]??''));
  const candidates=[...new Set(originals.map(name=>english.get(fold(name))).filter(Boolean))];
  const key=primary??(candidates.length===1?candidates[0]:undefined);
  const completeAliases=originals.filter(name=>headwords.has(fold(name))&&!ambiguous.has(fold(name)));
  if(!key&&!completeAliases.length)continue;
  const rank=primary?2:1;
  for(const line of block.split('\n')){
   const match=/^([a-z]{2,3}(?:[_-][a-z]{2,4})?):\s*(.+)$/.exec(line);if(!match||match[1]==='en')continue;
   const lang=({'zh':'zh-CN','zh_tw':'zh-TW','zh-hans':'zh-CN','zh-hant':'zh-TW',nb:'no'}[match[1]]??match[1]);
   const values=splitTaxonomyNames(match[2]).filter(name=>/[\p{L}\p{N}]/u.test(name)&&!/https?:|@|\[BW/i.test(name));if(!values.length)continue;
   if(key){
    const byId=names.get(lang)??new Map(),rankById=ranks.get(lang)??new Map(),previous=byId.get(key)??[];
    byId.set(key,[...new Set(rank>(rankById.get(key)??0)?[...values,...previous]:[...previous,...values])]);
    rankById.set(key,Math.max(rank,rankById.get(key)??0));names.set(lang,byId);ranks.set(lang,rankById);
   }
   const phrases=queries.get(lang)??new Map();for(const value of values)phrases.set(value,[...new Set([...(phrases.get(value)??[]),...(key?originals:completeAliases)])]);queries.set(lang,phrases);
  }
 }
 return {names,queries};
}
