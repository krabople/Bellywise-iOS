import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import {gunzipSync} from 'node:zlib';
import {fileURLToPath} from 'node:url';
import {makeTranslationBatches,parseBrowserTranslation,validateCandidateScript,pendingTranslationRows} from './database-browser-batches.mjs';

const app=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const output=path.resolve(app,'../artifacts/browser-translation-candidates');
const inventory=JSON.parse(await fs.readFile(path.join(app,'localization/database/inventory.json'),'utf8'));
const direct=JSON.parse(await fs.readFile(path.join(app,'localization/database/direct-translations.json'),'utf8')).translations;
// Providers and languages are explicit, so a second capture cannot silently
// relabel an older provider's output. No captured file is an approved import.
const language=process.argv[2]??'gu',provider=process.argv[3]??'google-text',port=8094;
const providers={'google-text':'Google Translate text UI',gemini:'Google Gemini web UI'};
if(!direct[language]||!providers[provider])throw Error('Unsupported capture language or provider');
const packed=JSON.parse(await fs.readFile(path.join(app,`src/i18n/database/${language}.json`),'utf8'));
const bundle=JSON.parse(gunzipSync(Buffer.from(packed.gzip,'base64')));
const reviews=JSON.parse(await fs.readFile(path.join(app,'localization/database/browser-translation-review.json'),'utf8'));
const held=process.argv.includes('--retry-held')?[]:reviews.batches.filter(batch=>batch.language===language).flatMap(batch=>batch.held??[]);
let sourceRows=pendingTranslationRows(inventory.rows,{labels:bundle.labels,translations:direct[language],held});
if(process.argv.includes('--bases-first')||process.argv.includes('--bases-only')){
 const spec=JSON.parse(await fs.readFile(path.join(app,'localization/database/qualified-foods.json'),'utf8'));
 const bases=new Set(Object.values(spec.foods).map(rule=>rule.baseRecord).filter(Boolean));
 const fold=s=>s.normalize('NFC').toLowerCase().replace(/\s+/g,' ').trim();
 const headwords=new Set(Object.values(spec.foods).map(rule=>rule.baseHeadword).filter(Boolean).map(fold));
 const isBase=row=>bases.has(row.key)||(headwords.has(fold(row.name))&&fold(row.source)===fold(row.name));
 // Same whole sources and owners; only request order changes. Translating a
 // shared base can unlock its already-reviewed complete food variations.
 if(process.argv.includes('--bases-only'))sourceRows=sourceRows.filter(isBase);
 else sourceRows.sort((a,b)=>Number(isBase(b))-Number(isBase(a)));
}
const batches=makeTranslationBatches(sourceRows);
await fs.mkdir(path.join(output,language,provider),{recursive:true});
let completed=0,lastMessage='No translated output has been imported into the app.';
const filename=batch=>path.join(output,language,provider,batch.hash+'.json');
async function next(){for(const batch of batches){try{await fs.access(filename(batch));}catch{return batch;}}return null;}
const escape=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
async function page(){const batch=await next();return `<!doctype html><html lang="en"><meta charset="utf-8"><title>Bellywise translation candidates</title><style>body{font:16px system-ui;max-width:900px;margin:36px auto;padding:20px;background:#f7f7f2;color:#203c32}textarea{box-sizing:border-box;width:100%;height:230px;margin:8px 0 20px;padding:12px}button{padding:12px 24px}label{display:block;font-weight:600}output{display:block;margin:20px 0}</style><h1>Public catalogue translation candidates</h1><p>Language: ${escape(language)}. Provider: ${escape(providers[provider])}. Saved candidates remain unreviewed and are excluded from app data.</p><output role="status">${escape(lastMessage)} Saved this session: ${completed}.</output>${batch?`<form method="post" action="/save"><input type="hidden" name="hash" value="${batch.hash}"><label for="source">Source text</label><textarea id="source" readonly>${escape(batch.text)}</textarea><p>${batch.rows.length} complete source phrases · ${batch.text.length} characters · ${batches.length} batches in this queue.</p><label for="translation">Translated text</label><textarea id="translation" name="translation" required></textarea><button>Save unreviewed candidate</button></form>`:'<p>All candidate batches have been saved. Linguistic review is still required.</p>'}</html>`;}
const server=http.createServer(async(req,res)=>{try{
 if(req.method==='GET'&&req.url==='/'){res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'});res.end(await page());return;}
 if(req.method==='POST'&&req.url==='/save'){
  if(req.headers.origin!==`http://127.0.0.1:${port}`)throw Error('Translation form origin does not match this local review page');
  let body='';for await(const part of req){body+=part;if(body.length>200000)throw Error('Translation form is too large');}
  const form=new URLSearchParams(body),batch=await next();if(!batch||form.get('hash')!==batch.hash)throw Error('Source batch changed; reload before saving');
  const raw=form.get('translation'),rows=parseBrowserTranslation(batch,raw);
  validateCandidateScript(rows,language);
  await fs.writeFile(filename(batch),JSON.stringify({schema:1,status:'unreviewed',language,sourceHash:batch.hash,provider:providers[provider],capturedAt:new Date().toISOString(),raw,rows},null,2)+'\n',{flag:'wx'});
  completed++;lastMessage=`Saved ${rows.length} structurally valid candidates. Linguistic review remains required.`;
  res.writeHead(303,{Location:'/'});res.end();return;
 }
 res.writeHead(404);res.end('Not found');
 }catch(error){res.writeHead(400,{'Content-Type':'text/plain; charset=utf-8'});res.end(error.message);}});
server.listen(port,'127.0.0.1',()=>console.log(JSON.stringify({url:`http://127.0.0.1:${port}/`,language,batches:batches.length,sourcePhrases:sourceRows.length,automaticImports:false})));
