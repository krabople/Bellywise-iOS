import fs from 'node:fs/promises';
import {LOCALES,configureLocale} from '../src/i18n';
import {foodRecipeCatalog,canonicalFoodName,catalogueMealDisplayName} from '../src/domain/foods';
import {databaseLabel,databaseExactKeys,normalizeDatabaseName} from '../src/i18n/database';
const names=[...new Set(foodRecipeCatalog.map(row=>row.names[0]))];
configureLocale({language:'en-GB'});
const expected=new Map(names.map(name=>[name,normalizeDatabaseName(canonicalFoodName(name))]));
const report=[];let problems=0;
for(const [locale]of LOCALES){
 if(locale.startsWith('en'))continue;
 configureLocale({language:locale});let checked=0;const errors=[];
 for(const name of names){
  const local=databaseLabel('m:'+name);if(!local)continue;
  const display=catalogueMealDisplayName(name);
  const actual=normalizeDatabaseName(canonicalFoodName(display));checked++;
  if(actual!==expected.get(name))errors.push({name,display,expected:expected.get(name),actual});
 }
 problems+=errors.length;report.push({locale,checked,problems:errors.length,errors});
 console.log(JSON.stringify({locale,checked,problems:errors.length}));
}
configureLocale({language:'en-GB'});
await fs.writeFile('../artifacts/database-meal-search-audit.json',JSON.stringify({checkedAt:new Date().toISOString(),problems,report},null,2)+'\n');
if(problems)process.exitCode=1;
