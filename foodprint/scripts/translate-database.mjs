/** Build-time translation of PUBLIC catalogue names only. Resumable per language. */
import fs from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {createHostedTranslator,hostedModel,hostedProbeHash,validateHostedApproval} from './database-hosted-translator.mjs';
const inventory=JSON.parse(await fs.readFile('localization/database/inventory.json','utf8'));
const localeText=await fs.readFile('src/i18n/locales.ts','utf8');
const allLocales=[...localeText.split('] as const')[0].matchAll(/\['([^']+)', '/g)].map(m=>m[1]);
const target=locale=>({'zh-Hans':'zh-CN','zh-Hant':'zh-TW',nb:'no','pt-PT':'pt','pt-BR':'pt','fr-CA':'fr','es-MX':'es','es-ES':'es'}[locale]??locale.split('-')[0]);
const requested=process.argv.find(x=>x.startsWith('--locales='))?.slice(10).split(',');
if(requested?.some(locale=>!allLocales.includes(locale)))throw Error('Use supported App Store locale codes, such as fr, ar or zh-Hans.');
const locales=(requested??allLocales).filter(l=>!l.startsWith('en'));
const targets=[...new Set(locales.map(target))];
const cacheRoot='localization/database/cache';await fs.mkdir(cacheRoot,{recursive:true});
const provider=process.argv.find(x=>x.startsWith('--provider='))?.slice(11)??'gtx';
if(!['gtx','openai'].includes(provider))throw Error('Unknown translation provider.');
let hosted=null;
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const hash=createHash('sha256').update(JSON.stringify(inventory)).digest('hex');
let nextRequest=0,gate=Promise.resolve(),blockedUntil=0;
try{blockedUntil=JSON.parse(await fs.readFile(`${cacheRoot}/cooldown.json`,'utf8')).until??0;}catch{}
async function pace(){let release;const before=gate;gate=new Promise(r=>release=r);await before;try{while(Math.max(nextRequest,blockedUntil)>Date.now())await sleep(Math.max(nextRequest,blockedUntil)-Date.now());nextRequest=Date.now()+8000;}finally{release();}}
async function atomic(file,value){const temp=file+'.next';await fs.writeFile(temp,JSON.stringify(value)+'\n');for(let n=0;;n++){try{await fs.rename(temp,file);return;}catch(e){if(n>20)throw e;await sleep(150+n*50);}}}
const caches=new Map();
for(const lang of targets){let cache={};try{cache=JSON.parse(await fs.readFile(`${cacheRoot}/${lang}.json`,'utf8'));}catch{}caches.set(lang,Object.fromEntries(Object.entries(cache).filter(([,value])=>typeof value==='string'&&/[\p{L}\p{N}]/u.test(value))));}
let requests=0,cooldownQueue=Promise.resolve();
async function translate(sources,lang,depth=0){
 if(hosted){requests++;return hosted.translate(sources,lang);}
 const single=sources.length===1;
 const q=single?sources[0]:'Food ingredients and generic meals:\n'+sources.map((s,i)=>`[BW${String(i).padStart(5,'0')}] ${s.replace(/[\r\n]+/g,' ')}`).join('\n');
 for(let attempt=0;attempt<5;attempt++){
  try{
   await pace();requests++;
   // Use the same GET request shape as the established interface translator.
   // Keep requests small and preserve the shared provider cooldown on restarts.
   const url=new URL('https://translate.googleapis.com/translate_a/single');url.search=new URLSearchParams({client:'gtx',sl:'en',tl:lang,dt:'t',q});
   const response=await fetch(url,{signal:AbortSignal.timeout(55000)});
   if(response.status===429||response.status===503){
    blockedUntil=Math.max(blockedUntil,Date.now()+Math.max(60000,Number(response.headers.get('retry-after')??0)*1000,Math.min(3600000,60000*2**attempt)));
    cooldownQueue=cooldownQueue.then(()=>atomic(`${cacheRoot}/cooldown.json`,{until:blockedUntil}));await cooldownQueue;
    console.log(JSON.stringify({event:'provider-backoff',lang,status:response.status,until:new Date(blockedUntil).toISOString()}));await sleep(Math.max(0,blockedUntil-Date.now()));
    if(attempt===4)attempt=3;continue;
   }
   if(!response.ok)throw Error(`Translation HTTP ${response.status}`);
   const body=await response.json();if(!Array.isArray(body[0]))throw Error('No translated segments');
   const text=body[0].map(r=>r[0]??'').join('').replace(/<\/?span\b[^>]*>/gi,'');
   if(single){const value=text.trim();if(!/[\p{L}\p{N}]/u.test(value)||value.length>sources[0].length*12+300)throw Error('Invalid single catalogue label');return {[sources[0]]:value};}
   const marks=[...text.matchAll(/\[\s*BW\s*(\d{5})\s*\]/gi)];
   if(marks.length!==sources.length||new Set(marks.map(m=>m[1])).size!==sources.length||marks.some(m=>Number(m[1])>=sources.length))throw Error('Missing or duplicate translation boundaries');
   const result={},retry=[];
   for(let i=0;i<marks.length;i++){
    const original=sources[Number(marks[i][1])],value=text.slice(marks[i].index+marks[i][0].length,marks[i+1]?.index??text.length).trim();
    if(!/[\p{L}\p{N}]/u.test(value)||value.length>original.length*12+300||/\[\s*BW|<\/?(?:html|body|script)\b/i.test(value))retry.push(original);
    else result[original]=value;
   }
   if(retry.length){
    Object.assign(caches.get(lang),result);await atomic(`${cacheRoot}/${lang}.json`,caches.get(lang));
    console.log(JSON.stringify({event:'partial-saved',lang,saved:Object.keys(result).length,retry:retry.length}));
    for(const original of retry)Object.assign(result,await translate([original],lang,depth+1));
   }
   return result;
  }catch(error){
   console.log(JSON.stringify({event:'batch-retry',lang,items:sources.length,attempt:attempt+1,error:error.message}));
   if(attempt>=1&&sources.length>1&&depth<12){const mid=Math.ceil(sources.length/2);return {...await translate(sources.slice(0,mid),lang,depth+1),...await translate(sources.slice(mid),lang,depth+1)};}
   if(attempt===4){await fs.appendFile('localization/database/needs-review.jsonl',JSON.stringify({lang,source:sources[0],error:error.message})+'\n');return {};}
   await sleep(1500*(attempt+1));
  }
 }
 throw Error('Provider remains rate limited; progress is saved.');
}
const stages=process.argv.find(x=>x.startsWith('--stages='))?.slice(9).split(',')??['ingredient','ingredient-alias','group','description','meal','meal-alias'];
if(stages.some(stage=>/product|brand/.test(stage)))throw Error('Product and brand names must come from published source records, never machine translation.');
if(stages.some(stage=>!['ingredient','ingredient-alias','group','description','meal','meal-alias'].includes(stage)))throw Error('Unknown public catalogue translation stage.');
if(process.argv.includes('--dry-run')){
 const sources=[...new Set(inventory.rows.filter(row=>row.translationPolicy!=='published-name').flatMap(row=>[...(stages.includes(row.kind)?[row.source]:[]),...(stages.includes(row.kind+'-alias')?Object.values(row.aliasSources??{}):[])]))];
 const plan=targets.map(lang=>{const missing=sources.filter(source=>!caches.get(lang)[source]);return {lang,missing:missing.length,characters:missing.reduce((n,source)=>n+[...source].length,0)};});
 console.log(JSON.stringify({provider,model:provider==='openai'?hostedModel:undefined,networkRequests:0,plan},null,2));process.exit(0);
}
if(provider==='openai'){
 if(!process.argv.includes('--execute'))throw Error('Hosted translation requires --execute and --max-cost-usd; --dry-run makes no network requests.');
 const keyFile=process.argv.find(x=>x.startsWith('--api-key-file='))?.slice(15);
 const key=keyFile?await fs.readFile(keyFile,'utf8'):process.env.OPENAI_API_KEY;
 const maxCostUSD=Number(process.argv.find(x=>x.startsWith('--max-cost-usd='))?.slice(15));
 hosted=await createHostedTranslator({key,maxCostUSD});
 if(process.argv.includes('--probe')){
  const sources=['Garlic','Peanut butter','Chickpea flour','Buckwheat flour','Gluten free bread','Lactose free yoghurt','Honey from bees','Niacin vitamin B3','Butter beans (lima beans)','Macaroni and cheese','Fish sauce','Water','Dried dates','Fresh lime','Black pepper','Celery','Celeriac','Vegan sausages','Vegetarian sausages','No added sugar syrup','Sugar free syrup'];
  const results=[];for(const lang of targets){results.push({lang,translations:await hosted.translate(sources,lang)});const probe={model:hostedModel,approved:false,reviewRequired:true,results};await atomic('localization/database/hosted-quality-probe.json',{...probe,reviewHash:hostedProbeHash(probe)});}
  console.log('Quality probe saved for review. No catalogue cache entries were replaced.');process.exit(0);
 }
 const probe=JSON.parse(await fs.readFile('localization/database/hosted-quality-probe.json','utf8'));
 const approval=JSON.parse(await fs.readFile('localization/database/hosted-quality-approval.json','utf8'));
 validateHostedApproval(probe,approval,targets);
}
const status={schema:1,provider,inventoryHash:hash,startedAt:new Date().toISOString(),stages,targets:targets.length,completed:{}};
for(const kind of stages){
 const aliases=kind.endsWith('-alias'),recordKind=kind.replace(/-alias$/,'');
 const sources=[...new Set(inventory.rows.filter(r=>r.kind===recordKind&&r.translationPolicy!=='published-name').flatMap(r=>aliases?Object.values(r.aliasSources??{}):[r.source]))];let cursor=0;
 await Promise.all(Array.from({length:2},async()=>{while(cursor<targets.length){
  const lang=targets[cursor++],cache=caches.get(lang),missing=sources.filter(s=>!cache[s]);
  const chunks=[];let batch=[],chars=0,encoded=0;
  for(const source of missing){const cost=encodeURIComponent(source).length+24;if(batch.length&&(chars+source.length+12>3800||encoded+cost>6500||batch.length>=150)){chunks.push(batch);batch=[];chars=0;encoded=0;}batch.push(source);chars+=source.length+12;encoded+=cost;}if(batch.length)chunks.push(batch);
  console.log(JSON.stringify({event:'start',kind,lang,missing:missing.length,batches:chunks.length}));
  for(let i=0;i<chunks.length;i++){
   Object.assign(cache,await translate(chunks[i],lang));await atomic(`${cacheRoot}/${lang}.json`,cache);
   status.completed[`${kind}:${lang}`]={done:sources.filter(s=>Boolean(cache[s])).length,total:sources.length,batch:i+1,batches:chunks.length};status.updatedAt=new Date().toISOString();
   // One status writer: JavaScript mutation and JSON serialization happen before yielding.
   await fs.writeFile('localization/database/progress.json',JSON.stringify(status,null,2)+'\n');
   console.log(JSON.stringify({event:'saved',kind,lang,batch:i+1,batches:chunks.length,totalTranslated:Object.keys(cache).length,requests}));
  }
 }}));
}
console.log(JSON.stringify({event:'complete',inventoryHash:hash,targets:targets.length,requests}));
