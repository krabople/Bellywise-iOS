import fs from 'node:fs/promises';
const fold=value=>value.normalize('NFC').toLowerCase().replace(/\s+/g,' ').trim();
export async function cnfFoodNames(inventory){
 let records={};try{records=JSON.parse(await fs.readFile('localization/database/cnf-food-names.json','utf8')).records??{};}catch(error){if(error.code!=='ENOENT')throw error;}
 const rows=new Map(inventory.rows.map(row=>[row.key,row]));
 for(const [key,record]of Object.entries(records)){
  const row=rows.get(key);
  if(!row||row.translationPolicy==='published-name'||!['ingredient','meal','group'].includes(row.kind)||row.source!==record.source||fold(record.source)!==fold(record.english))throw Error('CNF record no longer matches complete catalogue description: '+key);
 }
 return records;
}
