import fs from 'node:fs/promises';
const fold=value=>value.normalize('NFC').toLowerCase().replace(/\s+/g,' ').trim();
export function dictionaryAliasIndex(queries){
 const result=new Map();
 for(const [local,englishNames]of Object.entries(queries))for(const english of englishNames){
  const key=fold(english);result.set(key,[...new Set([...(result.get(key)??[]),local])]);
 }
 return result;
}
export async function dictionaryCatalogue(inventory){
 let data={};try{data=JSON.parse(await fs.readFile('localization/database/wiktionary-food-names.json','utf8'));}catch(error){if(error.code!=='ENOENT')throw error;}
 const records=data.records??{},queries=data.queries??{};
 const rows=new Map(inventory.rows.map(row=>[row.key,row]));
 for(const [key,record]of Object.entries(records)){
  const row=rows.get(key);
  if(!row||row.translationPolicy==='published-name'||!['ingredient','meal','group'].includes(row.kind)||row.source!==record.source||fold(row.name)!==fold(record.word))throw Error('Dictionary record no longer matches catalogue: '+key);
 }
 const queryHeadwords=new Set(inventory.rows.filter(row=>['ingredient','meal'].includes(row.kind)&&row.translationPolicy!=='published-name').flatMap(row=>[row.name,...row.aliases]).map(fold));
 for(const names of Object.values(queries))for(const englishNames of Object.values(names))if(!englishNames.every(name=>queryHeadwords.has(fold(name))))throw Error('Dictionary query no longer matches a complete catalogue name.');
 return {records,queries};
}
export async function dictionaryNames(inventory){return (await dictionaryCatalogue(inventory)).records;}
