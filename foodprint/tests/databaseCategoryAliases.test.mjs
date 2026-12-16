import test from 'node:test';import assert from 'node:assert/strict';
import {selectCategoryMealNames} from '../scripts/database-categories.mjs';
test('a published complete food alias supplies a headword without renaming a qualified meal',()=>{
 const inventory={rows:[{key:'m:cracker',kind:'meal',name:'crackers nfs',source:'Crackers, NFS',aliases:['crackers']} ]};
 const result=selectCategoryMealNames(inventory,'en: crackers\nfr: craquelins\n');
 assert.equal(result.names.get('fr')?.has('m:cracker')??false,false);
 assert.deepEqual(result.queries.get('fr').get('craquelins'),['crackers']);
});
test('ambiguous aliases, undeclared words and protected products cannot supply generic food headwords',()=>{
 const inventory={rows:[
  {key:'m:food',kind:'meal',name:'green bell pepper',aliases:['pepper']},
  {key:'m:brand',kind:'meal',name:'Acme crackers',aliases:['brand cracker'],translationPolicy:'published-name'},
 ]};
 const result=selectCategoryMealNames(inventory,'en: pepper\nit: pepe\n\nen: brand cracker\nfr: biscuit Acme\n\nen: unrelated food\nfr: autre\n');
 assert.equal(result.queries.size,0);
});
