/** Public CC0 background candidates only. Never imports text into app bundles. */
import fs from 'node:fs/promises';
import {createHash} from 'node:crypto';
const root='localization/database',cache=root+'/cache';
const inventory=JSON.parse(await fs.readFile(root+'/inventory.json','utf8'));
const names=JSON.parse(await fs.readFile(root+'/wikidata-ingredient-names.json','utf8'));
const descriptions=inventory.rows.filter(row=>row.kind==='description');
const ingredientNames=new Map(inventory.rows.filter(row=>row.kind==='ingredient').map(row=>[row.key,row.name]));
const matched=descriptions.map(row=>({row,entity:names.records['i:'+row.key.slice(2)]?.entity,name:ingredientNames.get('i:'+row.key.slice(2))})).filter(row=>row.entity&&row.name);
const ids=[...new Set(matched.map(row=>row.entity))],entities={},snapshots=[];
const fold=value=>value.normalize('NFC').toLowerCase().replace(/\s+/g,' ').trim();
for(let n=0;n<ids.length;n+=40){
 const group=ids.slice(n,n+40),hash=createHash('sha256').update(group.join('|')).digest('hex').slice(0,20);
 const path=cache+'/wikidata-background-'+hash+'.json';let bytes;
 try{bytes=await fs.readFile(path);}catch(error){
  if(error.code!=='ENOENT')throw error;
  const url=new URL('https://www.wikidata.org/w/api.php');
  url.search=new URLSearchParams({action:'wbgetentities',ids:group.join('|'),props:'labels|aliases|descriptions|info',format:'json',maxlag:'5'});
  const response=await fetch(url,{headers:{'User-Agent':'BellywiseCatalogue/1.0 (https://github.com/krabople/Bellywise-iOS)'},signal:AbortSignal.timeout(45000)});
  if(!response.ok)throw Error('Wikidata public background request HTTP '+response.status);
  bytes=Buffer.from(await response.arrayBuffer());
  const check=JSON.parse(bytes.toString('utf8'));if(check.error||!check.entities)throw Error('Wikidata returned no entity data; no candidates imported.');
  await fs.writeFile(path,bytes);await new Promise(resolve=>setTimeout(resolve,1100));
 }
 const data=JSON.parse(bytes.toString('utf8'));if(data.error||!data.entities)throw Error('Invalid public background snapshot.');
 Object.assign(entities,data.entities);snapshots.push({file:path,sha256:createHash('sha256').update(bytes).digest('hex')});
 console.log(JSON.stringify({fetched:Math.min(n+40,ids.length),total:ids.length}));
}
const records={},rejected=[];
for(const {row,entity:id,name}of matched){
 const entity=entities[id];const english=[entity?.labels?.en?.value,...(entity?.aliases?.en??[]).map(a=>a.value)].filter(Boolean);
 if(!entity||!english.some(value=>fold(value)===fold(name))){rejected.push({key:row.key,entity:id,reason:'Entity English identity no longer matches exact ingredient name.'});continue;}
 records[row.key]={englishName:name,source:row.source,entity:id,revision:entity.lastrevid,url:'https://www.wikidata.org/wiki/'+id,
  englishDescription:entity.descriptions?.en?.value??null,
  descriptions:Object.fromEntries(Object.entries(entity.descriptions??{}).filter(([,v])=>typeof v.value==='string'&&v.value.trim()).map(([lang,v])=>[lang,v.value]))};
}
const data={schema:1,status:'UNREVIEWED: candidates only; no app content or coverage changed',license:'CC0-1.0',source:'https://www.wikidata.org/',snapshots,records,rejected};
await fs.writeFile('../artifacts/wikidata-background-candidates.json',JSON.stringify(data,null,2)+'\n');
console.log(JSON.stringify({candidates:Object.keys(records).length,rejected:rejected.length}));
