import fs from 'node:fs/promises';
const fold=value=>value.normalize('NFC').toLowerCase().replace(/\s+/g,' ').trim();
export async function frenchDictionaryCatalogue(inventory){
 let data={};try{data=JSON.parse(await fs.readFile('localization/database/fr-wiktionary-food-names.json','utf8'));}catch(error){if(error.code!=='ENOENT')throw error;}
 const rows=new Map(inventory.rows.map(row=>[row.key,row]));
 for(const [key,record]of Object.entries(data.records??{})){
  const row=rows.get(key);
  if(!row||row.translationPolicy==='published-name'||!['ingredient','meal','group'].includes(row.kind)||record.source!==row.source||fold(record.englishName)!==fold(row.name))throw Error('French dictionary record no longer matches catalogue: '+key);
 }
 const queryWords=new Set(inventory.rows.filter(r=>['ingredient','meal'].includes(r.kind)&&r.translationPolicy!=='published-name').flatMap(r=>[r.name,...r.aliases]).map(fold));
 for(const names of Object.values(data.queries??{}))for(const anchors of Object.values(names))if(!anchors.every(a=>queryWords.has(fold(a))))throw Error('French dictionary query no longer matches a complete catalogue name.');
 return {records:data.records??{},queries:data.queries??{}};
}
