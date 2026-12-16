import test from 'node:test';
import assert from 'node:assert/strict';
import {configureLocale} from '../src/i18n';
import {canonicalFoodName,resolveFood,catalogueMealDisplayName,suggestFoodNames} from '../src/domain/foods';
import {findIngredientRecord} from '../src/domain/ingredients';
import corrections from '../src/data/catalogueAliasCorrections.json';
import {databaseLabel,databaseExactKeys} from '../src/i18n/database';

test('obsolete English search links cannot silently restore their old ownership',()=>{
 configureLocale({language:'en-GB'});
 for(const {key,alias} of corrections){
  const owner=key.startsWith('m:')?'m:'+canonicalFoodName(alias):'i:'+findIngredientRecord(alias)?.id;
  assert.notEqual(owner,key,alias);
 }
 assert.equal(canonicalFoodName('whisky'),'whiskey');
 assert.equal(canonicalFoodName('gin'),'gin');
 assert.equal(canonicalFoodName('tequila'),'tequila');
 for(const name of ['green bean','orange juice','orange essential oil']){
  assert.equal(findIngredientRecord(name)?.id,'off-'+name.replaceAll(' ','-'));
 }
});

test('shared ingredient templates preserve the chosen meal name',()=>{
 try{
  for(const language of ['en-GB','fr','gu','or'] as const){
   configureLocale({language});
   for(const {alias,templateNames} of corrections){
    if(!templateNames)continue;
    const label=databaseLabel('m:'+alias);
    if(language!=='en-GB'){
     assert.ok(label,alias);
     assert.ok(databaseExactKeys('m',label).includes('m:'+alias),language+' '+alias);
     assert.equal(canonicalFoodName(catalogueMealDisplayName(alias)),alias);
    }
   }
   const name=catalogueMealDisplayName('cappuccino');
   const query=databaseLabel('m:cappuccino')??'cappuccino';
   assert.ok(suggestFoodNames(query).includes(name),language);
   if(databaseExactKeys('m',query).length>1)assert.notEqual(name,query);
   assert.equal(canonicalFoodName(name),'cappuccino');
   assert.ok(resolveFood(name).ingredients.some(x=>x.id==='coffee'));
  }
 } finally{configureLocale({language:'en-GB'});}
});
