/** Public CC0 labels only. No product names, diary data or translated claims. */
import fs from 'node:fs/promises';
import {createHash} from 'node:crypto';
const root='localization/database',cache=root+'/cache';
const inventory=JSON.parse(await fs.readFile(root+'/inventory.json','utf8'));
const text=await fs.readFile(cache+'/ingredients-taxonomy.txt','utf8');
const fold=s=>s.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[’']/g,'').replace(/[^\p{L}\p{M}\p{N}]+/gu,' ').trim();
const owners=new Map();
for(const row of inventory.rows.filter(r=>r.kind==='ingredient'))for(const name of [row.name,...row.aliases]){
 const key=fold(name);if(!owners.has(key))owners.set(key,row);else if(owners.get(key)?.key!==row.key)owners.set(key,null);
}
const candidates=[];
for(const block of text.replace(/\r/g,'').split(/\n\s*\n/)){
 const names=block.match(/^en:\s*(.+)$/m)?.[1].split(',').map(s=>s.trim())??[];
 const id=block.match(/^wikidata:en:\s*(Q\d+)\s*$/m)?.[1];
 const rows=[...new Map(names.map(n=>owners.get(fold(n))).filter(Boolean).map(r=>[r.key,r])).values()];
 // A broad parent block is not evidence for a more specific ingredient.
 if(id&&rows.length===1&&names.some(name=>fold(name)===fold(rows[0].name)))candidates.push({id,row:rows[0]});
}
// Reviewed whole-food article link for a curated ingredient absent from OFF.
const reviewedLinks={'i:gravy':{id:'Q945934',source:'https://en.wikipedia.org/wiki/Gravy'}};
for(const [key,link]of Object.entries(reviewedLinks)){const row=inventory.rows.find(r=>r.key===key&&r.kind==='ingredient');if(row)candidates.push({id:link.id,row,linkSource:link.source});}
const entities={};const ids=[...new Set(candidates.map(r=>r.id))];
for(let i=0;i<ids.length;i+=40){
 const group=ids.slice(i,i+40),file=cache+'/wikidata-'+createHash('sha256').update(group.join('|')).digest('hex').slice(0,20)+'.json';let data;
 try{data=JSON.parse(await fs.readFile(file,'utf8'));}catch{
  const url=new URL('https://www.wikidata.org/w/api.php');url.search=new URLSearchParams({action:'wbgetentities',ids:group.join('|'),props:'labels|aliases|info',format:'json',maxlag:'5'});
  const response=await fetch(url,{headers:{'User-Agent':'BellywiseCatalogue/1.0 (https://github.com/krabople/Bellywise-iOS)'},signal:AbortSignal.timeout(45000)});
  if(!response.ok)throw Error('Wikidata HTTP '+response.status);
  data=await response.json();if(data.error||!data.entities)throw Error(JSON.stringify(data.error??'No entities'));
  await fs.writeFile(file,JSON.stringify(data)+'\n');await new Promise(r=>setTimeout(r,1100));
 }
 Object.assign(entities,data.entities);console.log(JSON.stringify({fetched:Math.min(i+40,ids.length),total:ids.length}));
}
const records={},conflicts=new Set();let rejected=0;
for(const {id,row,linkSource}of candidates){
 const entity=entities[id];if(!entity)continue;
 const english=[entity.labels?.en?.value,...(entity.aliases?.en??[]).map(a=>a.value)].filter(Boolean);
 // A changed or incorrect external link must not silently relabel an ingredient.
 if(!english.some(name=>fold(name)===fold(row.name))){rejected++;continue;}
 const labels={};
 for(const [lang,label]of Object.entries(entity.labels??{})){
  const target=({'zh-hans':'zh-CN','zh-hant':'zh-TW',nb:'no'}[lang]??lang);
  if(lang==='en'||lang==='zh'||/^(?:en-|mul$)/.test(lang))continue;
  if(label.value?.trim()&&!/https?:|@|[\r\n]/.test(label.value))labels[target]=label.value.trim();
 }
 const old=records[row.key];
 // Conflicting entities require review, rather than choosing the last record.
 if(conflicts.has(row.key))continue;
 if(old&&old.entity!==id){delete records[row.key];conflicts.add(row.key);rejected++;continue;}
 records[row.key]={entity:id,revision:entity.lastrevid,...(linkSource?{linkSource}:{}),labels};
}
await fs.writeFile(root+'/wikidata-ingredient-names.json',JSON.stringify({schema:1,license:'CC0-1.0',source:'https://www.wikidata.org/',records})+'\n');
console.log(JSON.stringify({accepted:Object.keys(records).length,rejected,labels:Object.values(records).reduce((n,r)=>n+Object.keys(r.labels).length,0)}));
