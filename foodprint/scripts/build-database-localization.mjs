import fs from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {gzip} from 'node:zlib';
import {promisify} from 'node:util';
import {taxonomyCatalogue} from './database-taxonomy.mjs';
import {dictionaryCatalogue,dictionaryAliasIndex} from './database-dictionary.mjs';
import {frenchDictionaryCatalogue} from './database-french-dictionary.mjs';
import {cnfFoodNames} from './database-cnf.mjs';
import {reviewedRowAliases,scopedAliasIndex} from './database-row-overrides.mjs';
import {qualifiedFoodCatalogue,checkWholeLabels} from './database-qualified-foods.mjs';
import {publishedDescriptionCatalogue} from './database-published-descriptions.mjs';
import {eligibleCachedTranslations} from './database-cache-review.mjs';
import {ingredientFormCatalogue} from './database-ingredient-forms.mjs';
import {equivalentCatalogueAlias} from './database-alias-equivalence.mjs';
const pack=promisify(gzip);
const queryKey=value=>value.toLowerCase().normalize('NFC').trim().replace(/\s+/g,' ');
async function writeGenerated(file,bytes){
 const temporary=file+'.next';await fs.writeFile(temporary,bytes);
 for(let attempt=0;;attempt++){try{await fs.rename(temporary,file);return;}catch(error){if(attempt>=20)throw error;await new Promise(r=>setTimeout(r,100+attempt*50));}}
}
const inventory=JSON.parse(await fs.readFile('localization/database/inventory.json','utf8'));
// Retain the upstream inventory for reproducibility. Reject only reviewed
// source/owner pairs, including in languages with an older translation.
const rejectedLinks=new Set(),templateLinks=new Map();
for(const {key,alias,reason,templateNames} of JSON.parse(await fs.readFile('src/data/catalogueAliasCorrections.json','utf8'))){
 const row=inventory.rows.find(r=>r.key===key),id=key+'\t'+alias;
 if(!reason||!row||!Object.hasOwn(row.aliasSources,alias)||queryKey(row.name)===queryKey(alias)||rejectedLinks.has(id))throw Error('Stale alias correction '+id);
 rejectedLinks.add(id);
 if(templateNames){
  if(!key.startsWith('m:')||inventory.rows.some(r=>r.key==='m:'+alias))throw Error('Invalid shared recipe '+alias);
  templateLinks.set(id,templateNames);
 }
}
const scopedAliases=scopedAliasIndex(inventory.rows,JSON.parse(await fs.readFile('localization/database/scoped-aliases.json','utf8')));
const localeText=await fs.readFile('src/i18n/locales.ts','utf8');
const locales=[...localeText.split('] as const')[0].matchAll(/\['([^']+)', '/g)].map(m=>m[1]);
const target=locale=>({'zh-Hans':'zh-CN','zh-Hant':'zh-TW',nb:'no','pt-PT':'pt','pt-BR':'pt','fr-CA':'fr','es-MX':'es','es-ES':'es'}[locale]??locale.split('-')[0]);
const allowPartial=process.argv.includes('--allow-partial');
const taxonomy=await taxonomyCatalogue(inventory),official=taxonomy.names;
const {records:dictionary,queries:dictionaryQueries}=await dictionaryCatalogue(inventory);
const frenchDictionary=await frenchDictionaryCatalogue(inventory);
for(const [lang,names]of Object.entries(frenchDictionary.queries))for(const [local,anchors]of Object.entries(names)){
 const merged=dictionaryQueries[lang]??={};merged[local]=[...new Set([...(merged[local]??[]),...anchors])];
}
const bilingual=await cnfFoodNames(inventory);
const nativeDescriptions=await publishedDescriptionCatalogue(inventory);
const qualifiedSpec=JSON.parse(await fs.readFile('localization/database/qualified-foods.json','utf8'));
const ingredientFormSpec=JSON.parse(await fs.readFile('localization/database/ingredient-forms.json','utf8'));
await fs.mkdir('src/i18n/database',{recursive:true});
let overrides={};try{overrides=JSON.parse(await fs.readFile('localization/database/overrides.json','utf8'));}catch{}
let direct={};try{direct=JSON.parse(await fs.readFile('localization/database/direct-translations.json','utf8')).translations??{};}catch(error){if(error.code!=='ENOENT')throw error;}
const reports=[],bundles=new Map();
const cacheReviewPolicy=JSON.parse(await fs.readFile('localization/database/cache-review-policy.json','utf8'));
const foodBases=inventory.rows.filter(row=>row.kind==='ingredient'||row.kind==='meal'&&row.translationPolicy!=='published-name');
const qualifiedHeadwords=new Set(Object.values(qualifiedSpec.foods).map(rule=>rule.baseHeadword).filter(Boolean));
const aliasedRows=new Map(inventory.rows.map(row=>[row.key,Object.entries(row.aliasSources??{}).map(([alias,source])=>({
 alias,source,equivalent:equivalentCatalogueAlias(row,alias,source),
}))]));
for(const lang of new Set(locales.filter(l=>!l.startsWith('en')).map(target))){
 const dictionaryAliases=dictionaryAliasIndex(dictionaryQueries[lang]??{});
 const foodHeadwords=new Map(dictionaryAliases);
 for(const[word,names]of dictionaryAliasIndex(Object.fromEntries(taxonomy.queries.get(lang)??[])))if(!foodHeadwords.has(word))foodHeadwords.set(word,names);
 for(const word of qualifiedHeadwords){
  const local=direct[lang]?.[word];
  if(!foodHeadwords.has(word)&&typeof local==='string'&&/[\p{L}\p{N}]/u.test(local))foodHeadwords.set(word,[local]);
 }
 let cache={};try{cache=JSON.parse(await fs.readFile(`localization/database/cache/${lang}.json`,'utf8'));}catch{}
 const heldCacheEntries=cacheReviewPolicy.holdUnreviewedLanguages.includes(lang)?Object.keys(cache).length:0;
 cache=eligibleCachedTranslations(cache,lang,cacheReviewPolicy);
 const trustedBaseLabels=Object.fromEntries(foodBases.map(row=>{
  const override=overrides[lang]?.[row.key];
  // Some reviewed names describe a particular row without supplying wording
  // for other catalogue entries derived from it.
  const baseOverride=typeof override==='string'?override:override?.useAsBase===false?undefined:override?.label;
  return [row.key,baseOverride??official.get(lang)?.get(row.key)?.[0]??direct[lang]?.[row.source]??bilingual[row.key]?.labels[lang]?.[0]??dictionary[row.key]?.labels[lang]?.[0]??frenchDictionary.records[row.key]?.labels[lang]?.[0]];
 }));
 const ingredientForms=ingredientFormCatalogue(inventory,ingredientFormSpec,lang,trustedBaseLabels);
 const baseLabels=Object.fromEntries(foodBases.map(row=>[row.key,trustedBaseLabels[row.key]??(row.kind==='ingredient'?ingredientForms[row.key]?.label??cache[row.source]:undefined)]));
 checkWholeLabels(inventory,qualifiedSpec,lang,direct[lang],overrides[lang]);
 const qualified=qualifiedFoodCatalogue(inventory,qualifiedSpec,lang,baseLabels,foodHeadwords);
 const labels={},aliases={},preferredAliases={},queries=Object.fromEntries(taxonomy.queries.get(lang)??[]),missing=[],missingAliases=[];
 const rejectedQueries=new Map();
 for(const [name,english]of Object.entries(dictionaryQueries[lang]??{}))queries[name]=[...new Set([...(queries[name]??[]),...english])];
 const queryAlias=(local,english)=>{queries[local]=[...new Set([...(queries[local]??[]),english])];};
 let expectedAliases=0,qualifiedDescriptions=0,publishedDescriptions=0,derivedFormNames=0,equivalentAliasReuses=0;
 for(const row of inventory.rows){
  if(row.translationPolicy==='published-name'){
   labels[row.key]=row.source;aliases[row.key]=[...new Set([row.name,...row.aliases])];continue;
  }
  const override=overrides[lang]?.[row.key],published=official.get(lang)?.get(row.key),reviewed=[...(dictionary[row.key]?.labels[lang]??[]),...(frenchDictionary.records[row.key]?.labels[lang]??[])],bilingualNames=bilingual[row.key]?.labels[lang]??[];
  const replacementAliases=reviewedRowAliases(row,override);
  if(override?.rejectedSearchLabels?.length){
   if(!replacementAliases||override.useAsBase!==false)throw Error('Rejected search labels require a reviewed exact row scope: '+row.key);
   const knownAnchors=[row.name,...Object.keys(row.aliasSources??{})];
   const rejectedAnchors=override.rejectedSourceQueries??knownAnchors;
   if(!Array.isArray(rejectedAnchors)||!rejectedAnchors.length||rejectedAnchors.some(anchor=>!knownAnchors.includes(anchor)))throw Error('Rejected search query is outside the reviewed row scope: '+row.key);
   for(const name of override.rejectedSearchLabels){
    const rejected=rejectedQueries.get(queryKey(name))??new Set();
    for(const anchor of rejectedAnchors)rejected.add(queryKey(anchor));
    rejectedQueries.set(queryKey(name),rejected);
   }
  }
  const value=typeof override==='string'?override:override?.label??published?.[0]??direct[lang]?.[row.source]??nativeDescriptions[row.key]?.labels[lang]??bilingualNames[0]??reviewed[0]??ingredientForms[row.key]?.label??qualified[row.key]?.label??cache[row.source];
  if(typeof value!=='string'||!/[\p{L}\p{N}]/u.test(value)){missing.push(row.key);continue;}
  if(value===qualified[row.key]?.label)qualifiedDescriptions++;
  if(value===ingredientForms[row.key]?.label)derivedFormNames++;
  if(row.kind==='description'&&value===nativeDescriptions[row.key]?.labels[lang])publishedDescriptions++;
  const translatedAliases=[];
  for(const {alias:english,source,equivalent} of aliasedRows.get(row.key)){
   const link=row.key+'\t'+english;
   if(templateLinks.has(link)){
    // A shared ingredient list does not make two dishes synonyms.
    expectedAliases++;
    const key='m:'+english, names=templateLinks.get(link);
    let local=names[lang]??direct[lang]?.[source]??cache[source];
    if(!names[lang]&&english==='flat white')local='Flat White';
    if(!names[lang]&&english==='oat flat white')local='Flat White · '+labels['i:oats'];
    if(!local||local.includes('undefined'))throw Error('Missing recipe name '+lang+' '+english);
    labels[key]=local;
    aliases[key]=[local+' ('+english+')'];
    queryAlias(local,english);
    queryAlias(aliases[key][0],english);
    continue;
   }
   if(rejectedLinks.has(link))continue;
   expectedAliases++;
   if(replacementAliases&&override.acceptedSourceAliases&&!override.acceptedSourceAliases.includes(english)){
    missingAliases.push(row.key+':'+english);
    continue;
   }
   const reviewedAliases=replacementAliases??dictionaryAliases.get(english.normalize('NFC').toLowerCase().replace(/\s+/g,' ').trim())??[];
   const qualifiedAlias=qualified[row.key]?.aliases.includes(english)?qualified[row.key].label:undefined;
   const formAlias=ingredientForms[row.key]?.aliases.includes(english)?ingredientForms[row.key].label:undefined;
   const equivalentName=equivalent?value:undefined;
   const scoped=scopedAliases.get(row.key)?.get(english)?.[lang];
   const local=(replacementAliases?[scoped,...replacementAliases]:[scoped,direct[lang]?.[source],equivalentName,formAlias,qualifiedAlias,cache[source],...reviewedAliases]).find(value=>typeof value==='string'&&/[\p{L}\p{N}]/u.test(value));
   if(scoped&&override?.rejectedSearchLabels?.some(x=>queryKey(x)===queryKey(scoped)))throw Error('Rejected alias resurfaced: '+row.key);
   if(equivalentName&&local===equivalentName&&!direct[lang]?.[source])equivalentAliasReuses++;
   if(local){translatedAliases.push(local.trim(),...reviewedAliases);if(['ingredient','meal'].includes(row.kind))for(const name of [local.trim(),...reviewedAliases])queryAlias(name,english);}else missingAliases.push(row.key+':'+english);
  }
  const formNames=ingredientForms[row.key]&&!override?.rejectedSearchLabels?.length
   ?[ingredientForms[row.key].label,...ingredientForms[row.key].nativeAliases]:[];
  labels[row.key]=value.trim();const synonyms=[...(row.kind==='product'?[]:[`${value.trim()} (${row.name})`]),...translatedAliases,...(override?.aliases??[]),...formNames,...(replacementAliases?[]:[...(published??[]),...reviewed,...bilingualNames])].filter(s=>s!==value);if(synonyms.length)aliases[row.key]=[...new Set(synonyms)];
  if(['ingredient','meal'].includes(row.kind))queryAlias(value.trim(),row.name);
  if(row.kind==='ingredient')for(const name of formNames)queryAlias(name,row.name);
  if(!replacementAliases&&['ingredient','meal'].includes(row.kind))for(const name of reviewed)queryAlias(name,row.name);
  if(!replacementAliases&&['ingredient','meal'].includes(row.kind))for(const name of bilingualNames)queryAlias(name,row.name);
  if(override?.preferAliases!==false)for(const name of override?.aliases??[])preferredAliases[name]=row.key;
 }
 if(rejectedQueries.size)for(const [name,anchors]of Object.entries(queries)){
  const rejected=rejectedQueries.get(queryKey(name));
  if(!rejected)continue;
  const kept=anchors.filter(anchor=>!rejected.has(queryKey(anchor)));
  if(kept.length)queries[name]=kept;
  else delete queries[name];
 }
 if((missing.length||missingAliases.length)&&!allowPartial)throw Error(`${lang}: ${missing.length} untranslated records; ${missingAliases.length} untranslated search aliases. Complete the reviewed public/direct database translations; no incomplete release bundle was written.`);
 bundles.set(lang,{schema:1,labels,aliases,preferredAliases,queries});
 const publishedNames=inventory.rows.filter(r=>r.translationPolicy==='published-name').length;
 reports.push({target:lang,expected:inventory.rows.length,translated:Object.keys(labels).length-publishedNames,publishedNames,qualifiedDescriptions,publishedDescriptions,derivedFormNames,equivalentAliasReuses,heldCacheEntries,missing:missing.length,expectedAliases,missingAliases:missingAliases.length,byKind:Object.fromEntries(['i','m','d','g'].map(kind=>[kind,Object.keys(labels).filter(k=>k.startsWith(kind+':')).length]))});
 const report=reports.at(-1);
 report.rejectedSourceLinks=rejectedLinks.size-templateLinks.size;
 report.independentRecipeNames=templateLinks.size;
 report.translated-=templateLinks.size;
}
// Validate all languages before writing any release files.
const pendingBundles=[...bundles];
const compressionConcurrency=4;
for(let offset=0;offset<pendingBundles.length;offset+=compressionConcurrency){
 const packed=await Promise.all(pendingBundles.slice(offset,offset+compressionConcurrency).map(async ([lang,data])=>{
  const raw=JSON.stringify(data);
  const compressed=await pack(raw,{level:9});
  const bytes=JSON.stringify({schema:1,gzip:compressed.toString('base64')})+'\n';
  return {lang,bytes,rawBytes:Buffer.byteLength(raw)};
 }));
 for(const {lang,bytes,rawBytes} of packed){
  await writeGenerated(`src/i18n/database/${lang}.json`,bytes);
  Object.assign(reports.find(report=>report.target===lang),{sha256:createHash('sha256').update(bytes).digest('hex'),rawBytes,packedBytes:Buffer.byteLength(bytes)});
 }
}
let loader="// Generated by scripts/build-database-localization.mjs. Load only the selected language.\nimport type { DatabaseBundle } from './databaseTypes';\nimport {unpackDatabase} from './databaseCodec';\nexport function loadDatabase(locale: string): DatabaseBundle | null {\n switch(locale){\n";
for(const [lang]of bundles){for(const locale of locales.filter(l=>!l.startsWith('en')&&target(l)===lang))loader+=` case ${JSON.stringify(locale)}:\n`;loader+=` return unpackDatabase(require('./database/${lang}.json'));\n`;}
loader+=' default: return null;\n }\n}\n';await writeGenerated('src/i18n/databaseLoaders.ts',loader);
const report={schema:1,inventoryHash:createHash('sha256').update(JSON.stringify(inventory)).digest('hex'),generatedAt:new Date().toISOString(),releaseReady:reports.every(r=>!r.missing&&!r.missingAliases),locales:46,targets:reports.length,records:inventory.rows.length,reports};
await writeGenerated('localization/database/coverage.json',JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({releaseReady:report.releaseReady,targets:reports.length,translated:reports.reduce((n,r)=>n+r.translated,0),missing:reports.reduce((n,r)=>n+r.missing,0)}));
