/** Published bilingual names only: exact complete English descriptions. */
import fs from 'node:fs/promises';
import {createHash} from 'node:crypto';
const root='localization/database',file=root+'/cache/cnf-food-name.csv';
const url='https://open.canada.ca/data/dataset/1b6139bd-ed7e-4043-bc28-ff00e10f3109/resource/e1ffee62-58cb-4e3e-b359-115c658388ad/download/food_name.csv';
const expectedSha='ee75a3208e8b79ee523ec5adffcf149f3f21806ac5d9942a9449077efe414c6c';
let bytes;try{bytes=await fs.readFile(file);}catch(error){
 if(error.code!=='ENOENT')throw error;
 const response=await fetch(url,{signal:AbortSignal.timeout(45000)});
 if(!response.ok)throw Error('CNF HTTP '+response.status);
 bytes=Buffer.from(await response.arrayBuffer());
 await fs.mkdir(root+'/cache',{recursive:true});await fs.writeFile(file,bytes);
}
const sha=createHash('sha256').update(bytes).digest('hex');
if(sha!==expectedSha)throw Error('CNF snapshot changed; inspect the new bilingual data before accepting its hash.');
const text=bytes.toString('utf8').replace(/^\uFEFF/,''),rows=[];
let row=[],field='',quoted=false;
for(let i=0;i<text.length;i++){
 const c=text[i];
 if(c==='"'){if(quoted&&text[i+1]==='"'){field+='"';i++;}else quoted=!quoted;}
 else if(c===','&&!quoted){row.push(field);field='';}
 else if((c==='\n'||c==='\r')&&!quoted){
  if(c==='\r'&&text[i+1]==='\n')i++;
  row.push(field);if(row.some(Boolean))rows.push(row);row=[];field='';
 }else field+=c;
}
if(quoted)throw Error('Unterminated quoted CNF field.');
if(field||row.length){row.push(field);rows.push(row);}
const header=rows.shift();
for(const name of ['Food_Code','Food_Description_EN','Food_Description_FR','USDA_NDB_Code'])if(!header.includes(name))throw Error('Missing CNF column '+name);
const foods=rows.map(values=>Object.fromEntries(header.map((key,i)=>[key,values[i]??''])));
const fold=value=>value.normalize('NFC').toLowerCase().replace(/\s+/g,' ').trim(),english=new Map();
for(const food of foods){const key=fold(food.Food_Description_EN),matches=english.get(key)??[];matches.push(food);english.set(key,matches);}
const inventory=JSON.parse(await fs.readFile(root+'/inventory.json','utf8')),records={};
for(const row of inventory.rows){
 if(row.translationPolicy==='published-name'||!['ingredient','meal','group'].includes(row.kind))continue;
 const matches=english.get(fold(row.source));if(matches?.length!==1)continue;
 const food=matches[0],label=food.Food_Description_FR.trim();if(!label||!/[\p{L}\p{N}]/u.test(label))continue;
 records[row.key]={source:row.source,english:food.Food_Description_EN,labels:{fr:[label]},
  foodCode:food.Food_Code,usdaNdbCode:food.USDA_NDB_Code||undefined};
}
const output={schema:1,license:'Open Government Licence - Canada 2.0',
 attribution:'Contains information licensed under the Open Government Licence – Canada.',
 author:'Health Canada, Canadian Nutrient File 2026',licenseUrl:'https://open.canada.ca/en/open-government-licence-canada',
 source:url,sourceSha256:sha,resource:'https://open.canada.ca/data/en/dataset/1b6139bd-ed7e-4043-bc28-ff00e10f3109',
 modifications:'Selected complete English descriptions matching existing generic catalogue sources. Published French descriptions preserved verbatim. No nutritional values or ingredient mappings imported.',records};
await fs.writeFile(root+'/cnf-food-names.json',JSON.stringify(output)+'\n');
console.log(JSON.stringify({publishedFoods:foods.length,exactMatchedRows:Object.keys(records).length}));
