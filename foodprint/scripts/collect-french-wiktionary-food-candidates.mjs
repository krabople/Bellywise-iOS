/** Public reference names only; this collector never imports translations. */
import fs from 'node:fs/promises';
import {Readable,Transform} from 'node:stream';
import {createGunzip,gunzipSync} from 'node:zlib';
import {createInterface} from 'node:readline';
import {createHash} from 'node:crypto';

const root='localization/database/cache';
const inventory=JSON.parse(await fs.readFile('localization/database/inventory.json','utf8'));
const packed=JSON.parse(await fs.readFile('src/i18n/database/fr.json','utf8'));
const french=JSON.parse(gunzipSync(Buffer.from(packed.gzip,'base64')));
const fold=value=>value.normalize('NFC').toLowerCase().replace(/\s+/g,' ').trim();
const names=new Map();
for(const row of inventory.rows){
 if(!['ingredient','meal','group'].includes(row.kind)||row.translationPolicy==='published-name')continue;
 for(const name of [french.labels[row.key],...(french.aliases[row.key]??[])]){
  if(!name||/[()·]/.test(name))continue;
  const key=fold(name);names.set(key,[...new Set([...(names.get(key)??[]),row.key])]);
 }
}
await fs.mkdir(root,{recursive:true});
await fs.writeFile(root+'/fr-wiktionary-candidate-owners.json',JSON.stringify(Object.fromEntries(names))+'\n');
const url='https://kaikki.org/frwiktionary/raw-wiktextract-data.jsonl.gz';
const response=await fetch(url,{headers:{'User-Agent':'BellywiseCatalogue/1.0 (https://github.com/krabople/Bellywise-iOS)'},signal:AbortSignal.timeout(3600000)});
if(!response.ok||!response.body)throw Error('French dictionary HTTP '+response.status);
const file=root+'/fr-wiktionary-food-candidates.jsonl',output=await fs.open(file+'.next','w');
const hash=createHash('sha256');let bytes=0,nextProgress=16*1024*1024,entries=0,matched=0,invalidCandidates=0;const words=new Set(),invalidWords=new Set();
const meter=new Transform({transform(chunk,encoding,callback){bytes+=chunk.length;hash.update(chunk);if(bytes>=nextProgress){console.log(JSON.stringify({compressedMiB:Math.round(bytes/1048576),entries,matched}));nextProgress+=16*1024*1024;}callback(null,chunk);}});
const source=Readable.fromWeb(response.body),decoded=createGunzip();
source.on('error',error=>meter.destroy(error));meter.on('error',error=>decoded.destroy(error));source.pipe(meter).pipe(decoded);
try{
 for await(const line of createInterface({input:decoded,crlfDelay:Infinity})){
  if(!line.trim())continue;
  // Some raw export quotations contain literal line controls. Never repair or
  // import a damaged candidate; skip it and report it for source-quality review.
  // Inspect the complete JSON string header before parsing irrelevant entries.
  const header=/^\{"word":\s*("(?:\\.|[^"\\])*"),\s*"lang_code":\s*"([^"]+)"/.exec(line);
  if(!header)continue;entries++;
  if(header[2]!=='fr')continue;
  let word;try{word=JSON.parse(header[1]);}catch{continue;}
  if(!names.has(fold(word)))continue;
  let entry;try{entry=JSON.parse(line);}catch{invalidCandidates++;invalidWords.add(word);continue;}
  if(!entry.translations?.length&&!entry.senses?.some(sense=>sense.translations?.length))continue;
  await output.write(JSON.stringify(entry)+'\n');matched++;words.add(entry.word);
 }
}finally{await output.close();}
await fs.rename(file+'.next',file);
const metadata={schema:1,source:url,sourceEdition:'frwiktionary',sourceLanguage:'fr',
 license:'CC-BY-SA-4.0',licenseSource:'https://fr.wiktionary.org/wiki/Wiktionnaire:Copyright',
 collectedAt:new Date().toISOString(),lastModified:response.headers.get('last-modified'),etag:response.headers.get('etag'),
 sourceSha256:hash.digest('hex'),hashScope:'compressed source bytes',compressedBytes:bytes,entries,candidateEntries:matched,candidateWords:words.size,invalidCandidates,invalidWords:[...invalidWords],
 status:'UNREVIEWED. Names matched only as whole French reference phrases. French food senses and English catalogue owners require review before export. No quotations or definitions may be exported.'};
await fs.writeFile(root+'/fr-wiktionary-food-candidates.meta.json',JSON.stringify(metadata,null,2)+'\n');
console.log(JSON.stringify(metadata));
