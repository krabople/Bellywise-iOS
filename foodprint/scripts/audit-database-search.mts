import fs from 'node:fs/promises';
import {LOCALES,configureLocale} from '../src/i18n';
import {ingredientCatalog,findIngredientRecord,ingredientDisplayName} from '../src/domain/ingredients';
import {databaseLabel} from '../src/i18n/database';
configureLocale({language:'en-GB'});
const expected=new Map(ingredientCatalog.map(record=>[record.id,findIngredientRecord(record.name)?.id??record.id]));
const report=[];let problems=0;
for(const [locale]of LOCALES){
 if(locale.startsWith('en'))continue;
 configureLocale({language:locale});let checked=0;const errors=[];
 for(const record of ingredientCatalog){
  if(!databaseLabel('i:'+record.id))continue;
  checked++;const label=ingredientDisplayName(record.id,record.name),actual=findIngredientRecord(label)?.id;
  if(actual!==expected.get(record.id))errors.push({id:record.id,english:record.name,label,expected:expected.get(record.id),actual:actual??null});
 }
 problems+=errors.length;report.push({locale,checked,problems:errors.length,errors});
 console.log(JSON.stringify({locale,checked,problems:errors.length}));
}
configureLocale({language:'en-GB'});
await fs.writeFile('../artifacts/database-search-audit.json',JSON.stringify({checkedAt:new Date().toISOString(),problems,report},null,2)+'\n');
if(problems)process.exitCode=1;
