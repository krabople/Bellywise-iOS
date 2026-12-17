import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import taxonomy from '../src/data/openFoodFactsIngredients.json';
import {isPackagingText} from '../src/domain/ingredientTextPolicy';
import {ingredientCatalog,findIngredientRecord} from '../src/domain/ingredients';
import {searchLocalProducts,suggestBrands} from '../src/services/productLookup';
import {configureLocale} from '../src/i18n';

const modules=createRequire(import.meta.url);
test('a UK launch and an empty search do not load optional catalogues',()=>{
  configureLocale({language:'en-GB'});
  assert.equal(findIngredientRecord('milk')?.id,'milk');
  assert.equal(searchLocalProducts('').total,0);
  assert.deepEqual(suggestBrands(''),[]);
  for(const name of ['../src/data/brandedProducts.json','../src/data/brandCatalog.json','../src/data/internationalIngredients.json','../src/i18n/messages.json']){
    assert.equal(Boolean(modules.cache[modules.resolve(name)]),false,name);
  }
  assert.ok(searchLocalProducts('chocolate',{limit:1}).products.length);
  assert.ok(suggestBrands('Tesco').length);
});

test('every bundled taxonomy entry admitted at launch passes the full packaging check',()=>{
  const rejected = taxonomy.records.filter(row=>[row.name,...row.aliases].some(isPackagingText));
  assert.deepEqual(rejected.map(row=>row.id),['off-mango-imported-by-boat']);
  assert.ok(!ingredientCatalog.some(row=>rejected.some(r=>r.id===row.id)));
});
