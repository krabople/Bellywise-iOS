import fs from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {ingredientCatalog} from '../src/domain/ingredients';
import {foodRecipeCatalog} from '../src/domain/foods';
import aliasCorrections from '../src/data/catalogueAliasCorrections.json';
import products from '../src/data/brandedProducts.json';
import {LOCALES} from '../src/i18n/locales';
import type {DatabaseBundle} from '../src/i18n/databaseTypes';
import {unpackDatabase} from '../src/i18n/databaseCodec';
import {publishedFoodName} from '../src/i18n/publishedFoodNames';
const target=(locale:string)=>({'zh-Hans':'zh-CN','zh-Hant':'zh-TW',nb:'no','pt-PT':'pt','pt-BR':'pt','fr-CA':'fr','es-MX':'es','es-ES':'es'} as Record<string,string>)[locale]??locale.split('-')[0];
const keys=new Set([
 ...ingredientCatalog.map(r=>'i:'+r.id),
 ...foodRecipeCatalog.map(r=>'m:'+r.names[0]),
 ...ingredientCatalog.filter(r=>r.description).map(r=>'d:'+r.id),
 ...ingredientCatalog.flatMap(r=>r.parents??[]).map(name=>'g:'+name),
]);
const failures:string[]=[],report=[];
// Shared recipes have independent search names. Require a real template
// and the original alias before accepting the additional catalogue key.
for(const {key,alias,templateNames} of aliasCorrections){
 if(!templateNames)continue;
 const id='m:'+alias;
 if(keys.has(id)||!foodRecipeCatalog.some(r=>'m:'+r.names[0]===key&&r.names.includes(alias))){
  failures.push('Invalid shared recipe name: '+id);
  continue;
 }
 keys.add(id);
}
const coverage=JSON.parse(await fs.readFile('localization/database/coverage.json','utf8'));
if(!coverage.releaseReady)failures.push('Database translation coverage is incomplete, including alternate search names.');
for(const lang of new Set(LOCALES.filter(([l])=>!l.startsWith('en')).map(([l])=>target(l)))){
 let data:DatabaseBundle;try{const bytes=await fs.readFile(`src/i18n/database/${lang}.json`),packed=JSON.parse(bytes.toString('utf8'));if(!packed.gzip)failures.push(`${lang}: uncompressed database`);data=unpackDatabase(packed);const declared=coverage.reports.find((r:{target:string})=>r.target===lang);if(!declared||declared.missingAliases||declared.sha256!==createHash('sha256').update(bytes).digest('hex'))failures.push(`${lang}: incomplete or stale search-alias coverage`);}catch{failures.push(`${lang}: no bundled database`);continue;}
 let missing=0;for(const key of keys)if(!data.labels[key]?.trim())missing++;
 if(missing)failures.push(`${lang}: ${missing} missing names`);
 for(const key of Object.keys(data.labels))if(!keys.has(key))failures.push(`${lang}: unknown key ${key}`);
 for(const recipe of foodRecipeCatalog){
  const published=publishedFoodName(recipe.names[0]);
  if(published&&data.labels['m:'+recipe.names[0]]!==published)failures.push(`${lang}: invented or altered published name for ${recipe.names[0]}`);
 }
 for(const [key,aliases]of Object.entries(data.aliases))if(!keys.has(key)||!Array.isArray(aliases)||aliases.some(a=>typeof a!=='string'||!a.trim()))failures.push(`${lang}: invalid aliases for ${key}`);
 for(const [alias,key]of Object.entries(data.preferredAliases??{}))if(!alias.trim()||!keys.has(key))failures.push(`${lang}: invalid preferred alias`);
 // Dutch “water” is the native word too; identical spelling alone is not a fallback.
 const reviewedIdenticalWord=(id:string)=>lang==='nl'&&id==='water';
 for(const [id,english]of [['milk','milk'],['water','water'],['garlic','garlic']])if(!reviewedIdenticalWord(id)&&data.labels['i:'+id]?.toLowerCase()===english)failures.push(`${lang}: common-food translation left in English: ${id}`);
 report.push({target:lang,expected:keys.size,translated:keys.size-missing,missing});
}
await fs.mkdir('../artifacts',{recursive:true});await fs.writeFile('../artifacts/database-localization-check.json',JSON.stringify({checkedAt:new Date().toISOString(),records:keys.size,releaseReady:!failures.length,report,failures},null,2)+'\n');
if(failures.length){console.error(failures.slice(0,50).join('\n'));process.exitCode=1;}
else console.log(`Complete database names: ${keys.size} records × ${report.length} language bundles; all 46 non-English locales covered.`);
