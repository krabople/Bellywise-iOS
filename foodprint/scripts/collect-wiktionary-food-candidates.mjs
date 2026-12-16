/** Collect public dictionary candidates for review. Does NOT seed app translations. */
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import {Readable,Transform} from 'node:stream';
import {createInterface} from 'node:readline';
import {createHash} from 'node:crypto';
const root='localization/database/cache';
const inventory=JSON.parse(await fsp.readFile('localization/database/inventory.json','utf8'));
const fold=value=>value.normalize('NFC').toLowerCase().replace(/\s+/g,' ').trim();
const names=new Set(inventory.rows.filter(row=>['ingredient','meal','group'].includes(row.kind)&&row.translationPolicy!=='published-name')
 .flatMap(row=>[row.name,row.source,...row.aliases]).map(fold));
const url='https://kaikki.org/dictionary/English/kaikki.org-dictionary-English.jsonl';
const response=await fetch(url,{headers:{'User-Agent':'BellywiseCatalogue/1.0 (https://github.com/krabople/Bellywise-iOS)'},signal:AbortSignal.timeout(3600000)});
if(!response.ok||!response.body)throw Error('Dictionary HTTP '+response.status);
await fsp.mkdir(root,{recursive:true});
const file=root+'/wiktionary-food-candidates.jsonl',temporary=file+'.next';
const output=await fsp.open(temporary,'w'),hash=createHash('sha256');
let bytes=0,nextProgress=32*1024*1024,entries=0,matched=0;const words=new Set();
const meter=new Transform({transform(chunk,encoding,callback){
 bytes+=chunk.length;hash.update(chunk);
 if(bytes>=nextProgress){console.log(JSON.stringify({MiB:Math.round(bytes/1048576),matched}));nextProgress+=32*1024*1024;}
 callback(null,chunk);
}});
const input=Readable.fromWeb(response.body);input.on('error',error=>meter.destroy(error));input.pipe(meter);
try{
 for await(const line of createInterface({input:meter,crlfDelay:Infinity})){
  if(!line.trim())continue;const entry=JSON.parse(line);entries++;
  if(entry.lang_code!=='en'||typeof entry.word!=='string'||!names.has(fold(entry.word)))continue;
  if(!entry.translations?.length&&!entry.senses?.some(sense=>sense.translations?.length))continue;
  await output.write(JSON.stringify(entry)+'\n');matched++;words.add(entry.word);
 }
}finally{await output.close();}
await fsp.rename(temporary,file);
const metadata={schema:1,source:url,extractedFrom:'https://en.wiktionary.org/',
 license:'CC-BY-SA-4.0',licenseSource:'https://en.wiktionary.org/wiki/Wiktionary:Copyrights',
 collectedAt:new Date().toISOString(),etag:response.headers.get('etag'),lastModified:response.headers.get('last-modified'),
 sourceSha256:hash.digest('hex'),bytes,entries,candidateEntries:matched,candidateWords:words.size,
 status:'UNREVIEWED; not imported into app data; exact whole names only; senses require review'};
await fsp.writeFile(root+'/wiktionary-food-candidates.meta.json',JSON.stringify(metadata,null,2)+'\n');
console.log(JSON.stringify(metadata));
