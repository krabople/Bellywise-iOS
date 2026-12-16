import fs from 'node:fs/promises';
import {taxonomyNames} from './database-taxonomy.mjs';
import {reuseSourceCapitalisation} from './database-source-reuse.mjs';
import {dictionaryNames} from './database-dictionary.mjs';
import {cnfFoodNames} from './database-cnf.mjs';
import {frenchDictionaryCatalogue} from './database-french-dictionary.mjs';
const inventory=JSON.parse(await fs.readFile('localization/database/inventory.json','utf8'));
const official=await taxonomyNames(inventory);let seeded=0;
for(const [lang,rows]of official){let cache={};try{cache=JSON.parse(await fs.readFile(`localization/database/cache/${lang}.json`,'utf8'));}catch{}
 for(const row of inventory.rows.filter(r=>['ingredient','meal'].includes(r.kind)&&r.translationPolicy!=='published-name')){const label=rows.get(row.key)?.[0];if(label){cache[row.source]=label;seeded++;}}
 await fs.writeFile(`localization/database/cache/${lang}.json`,JSON.stringify(cache)+'\n');
}
const messages=JSON.parse(await fs.readFile('src/i18n/messages.json','utf8'));
const overrides=JSON.parse(await fs.readFile('localization/terminology-overrides.json','utf8'));
const sources=new Set(inventory.rows.filter(row=>row.translationPolicy!=='published-name').flatMap(row=>[row.source,...Object.values(row.aliasSources??{})]));
let reused=0;
for(const [locale,rows]of Object.entries(messages)){
 if(locale.startsWith('en')||['fr-CA','es-MX','pt-PT'].includes(locale))continue;
 const lang=({'zh-Hans':'zh-CN','zh-Hant':'zh-TW',nb:'no','pt-BR':'pt','es-ES':'es'}[locale]??locale);
 let cache={};try{cache=JSON.parse(await fs.readFile(`localization/database/cache/${lang}.json`,'utf8'));}catch{}
 for(const source of sources){const existing=overrides[locale]?.[source]??rows[source];if(!cache[source]&&existing?.trim()){cache[source]=existing;reused++;}}
 await fs.writeFile(`localization/database/cache/${lang}.json`,JSON.stringify(cache)+'\n');
}
let direct={};try{direct=JSON.parse(await fs.readFile('localization/database/direct-translations.json','utf8')).translations??{};}catch(error){if(error.code!=='ENOENT')throw error;}
const dictionary=await dictionaryNames(inventory);
const frenchDictionary=(await frenchDictionaryCatalogue(inventory)).records;
const bilingual=await cnfFoodNames(inventory);
let directlyPrepared=0,reusedCapitalisation=0,reviewedDictionarySeeded=0,publishedBilingualSeeded=0;
const targets=new Set([...Object.keys(messages)].filter(locale=>!locale.startsWith('en')).map(locale=>({'zh-Hans':'zh-CN','zh-Hant':'zh-TW',nb:'no','pt-BR':'pt','pt-PT':'pt','es-ES':'es','es-MX':'es','fr-CA':'fr'}[locale]??locale)));
for(const lang of targets){
 let cache={};try{cache=JSON.parse(await fs.readFile(`localization/database/cache/${lang}.json`,'utf8'));}catch{}
 for(const record of Object.values(bilingual)){const value=record.labels[lang]?.[0];if(value&&!cache[record.source]){cache[record.source]=value;publishedBilingualSeeded++;}}
 for(const record of Object.values(dictionary)){const value=record.labels[lang]?.[0];if(value&&!cache[record.source]){cache[record.source]=value;reviewedDictionarySeeded++;}}
 for(const record of Object.values(frenchDictionary)){const value=record.labels[lang]?.[0];if(value&&!cache[record.source]){cache[record.source]=value;reviewedDictionarySeeded++;}}
 for(const [source,value]of Object.entries(direct[lang]??{})){if(!sources.has(source)||typeof value!=='string'||!/[\p{L}\p{N}]/u.test(value))throw Error('Invalid directly prepared public source in '+lang);cache[source]=value;directlyPrepared++;}
 const additions=reuseSourceCapitalisation(cache,sources);Object.assign(cache,additions);reusedCapitalisation+=Object.keys(additions).length;
 await fs.writeFile(`localization/database/cache/${lang}.json`,JSON.stringify(cache)+'\n');
}
console.log(JSON.stringify({officialCatalogueLabelsSeeded:seeded,languages:official.size,reusedBundledPublicTranslations:reused,directlyPrepared,reusedCapitalisation,reviewedDictionarySeeded,publishedBilingualSeeded}));
