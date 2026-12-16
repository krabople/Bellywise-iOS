import {createHash} from 'node:crypto';
import fs from 'node:fs/promises';
const fold=value=>value.normalize('NFC').toLowerCase().replace(/\s+/g,' ').trim();
const hash=value=>createHash('sha256').update(value).digest('hex');

/** Published native paragraphs for the SAME whole ingredient and English
 * description. Candidates are not accepted until the actual text is reviewed.
 * These are reference information only, never ingredient/exposure evidence.
 */
export function publishedDescriptionCandidates(inventory,taxonomy){
 const names=new Map(inventory.rows.filter(r=>r.kind==='ingredient').map(r=>[r.key.slice(2),r.name]));
 const descriptions=new Map();
 for(const row of inventory.rows.filter(r=>r.kind==='description')){
  const key=fold(row.source),list=descriptions.get(key)??[];list.push(row);descriptions.set(key,list);
 }
 const candidates=[];
 for(const block of taxonomy.replace(/\r/g,'').split(/\n\s*\n/)){
  const english=block.match(/^en:\s*(.+)$/m)?.[1]?.split(',').map(fold)??[];
  const source=block.match(/^description:en:\s*(.+)$/m)?.[1];if(!source)continue;
  const labels=[...block.matchAll(/^description:([^:]+):\s*(.+)$/gm)].filter(m=>m[1]!=='en');
  for(const row of descriptions.get(fold(source))??[]){
   const name=names.get(row.key.slice(2));if(!name||!english.includes(fold(name)))continue;
   for(const[,language,text]of labels){const lang=language==='nb'?'no':language;
    candidates.push({key:row.key,name,source:row.source,lang,text,textSha256:hash(text)});
   }
  }
 }
 return candidates;
}

export function selectPublishedDescriptions(inventory,taxonomy,review,targets){
 if(hash(taxonomy)!==review.taxonomySha256)throw Error('Published description snapshot changed; review required.');
 const candidates=publishedDescriptionCandidates(inventory,taxonomy),records={};
 for(const choice of review.selections){
  const matches=candidates.filter(r=>r.key===choice.key&&r.lang===choice.lang&&r.textSha256===choice.textSha256);
  if(matches.length!==1||!targets.has(choice.lang))throw Error('Reviewed published description no longer matches: '+choice.key+'/'+choice.lang);
  const row=matches[0];if(!/[\p{L}\p{N}]/u.test(row.text)||/https?:|[<>]/.test(row.text))throw Error('Invalid published paragraph.');
  const record=records[row.key]??={englishName:row.name,source:row.source,labels:{}};
  if(record.labels[row.lang])throw Error('Duplicate reviewed published paragraph.');
  record.labels[row.lang]=row.text;records[row.key]=record;
 }
 return records;
}

export async function publishedDescriptionCatalogue(inventory){
 let data;try{data=JSON.parse(await fs.readFile('localization/database/published-descriptions.json','utf8'));}catch(error){if(error.code==='ENOENT')return {};throw error;}
 const rows=new Map(inventory.rows.map(row=>[row.key,row]));
 for(const[key,record]of Object.entries(data.records??{})){
  const row=rows.get(key),ingredient=rows.get('i:'+key.slice(2));
  if(!row||row.kind!=='description'||row.source!==record.source||ingredient?.name!==record.englishName)throw Error('Published background no longer matches the ingredient: '+key);
  if(Object.values(record.labels).some(value=>typeof value!=='string'||!value.trim()))throw Error('Empty published background: '+key);
 }
 return data.records??{};
}
