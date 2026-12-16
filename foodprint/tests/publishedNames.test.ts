import test from 'node:test';
import assert from 'node:assert/strict';
import {configureLocale} from '../src/i18n';
import {catalogueSearchQueries} from '../src/domain/catalogueSearch';
import {searchLocalProducts} from '../src/services/localProducts';
import {normalizeCatalogProduct} from '../src/services/products';
import {isPublishedProductName} from '../scripts/database-name-policy.mjs';
import originalProducts from '../src/data/brandedProducts.json';
import {catalogueMealDisplayName} from '../src/domain/foods';

test('generic food names are not mistaken for companies with similar names',()=>{
 for(const name of ['fudge','toast','gravy','Alfredo sauce','bison','Swiss cheese','gluten free bread','pad thai'])assert.equal(isPublishedProductName(name),false,name);
 for(const name of ["McDonald's cheeseburger",'KFC original chicken','BURGER KING WHOPPER','Cereals ready-to-eat, KELLOGGS, corn flakes'])assert.equal(isPublishedProductName(name),true,name);
});

test('older guide products keep their published brand names without hiding generic descriptions',()=>{
 for(const name of ['Archway Home Style Cookies, Oatmeal',"Nabisco, Nabisco Snackwell’s Fat Free Devil’s Food Cookie Cakes",'Keebler, Chocolate Graham Selects','Nutritional drink or shake, ready-to-drink (Boost Plus)','Nutritional drink or shake, ready-to-drink (Ensure High Protein)','Protein supplement, milk based, Muscle Milk, powder','Sports drink, low calorie (Powerade Zero)','Pie Crust, Cookie-type, Chocolate, Ready Crust','Kraft, Stove Top Stuffing Mix Chicken Flavor'])assert.equal(isPublishedProductName(name),true,name);
 for(const name of ['protein boost smoothie','ready to bake pie crust','home style oatmeal cookies','chocolate graham crackers'])assert.equal(isPublishedProductName(name),false,name);
});

test('a localized guide displays an older branded product with its published original name',()=>{
 try{
  configureLocale({language:'fr'});
  assert.equal(catalogueMealDisplayName('archway home style cookies oatmeal'),'Archway Home Style Cookies, Oatmeal');
  assert.equal(catalogueMealDisplayName('nutritional drink or shake ready to drink boost plus'),'Nutritional drink or shake, ready-to-drink (Boost Plus)');
 }finally{configureLocale({language:'en-GB'});}
});

test('a French ingredient query finds real saved products without translating their names or labels',()=>{
 try{
  configureLocale({language:'fr'});
  assert.ok(catalogueSearchQueries('lait',false).includes('milk'));
  const found=searchLocalProducts('lait',{country:'United States',limit:8}).products;
  assert.ok(found.length>0);
  const originals=new Map(originalProducts.records.map(row=>['usda-'+row.fdcId,row]));
  for(const product of found){const original=originals.get(product.id!);assert.ok(original);assert.equal(product.name,original.name);assert.equal(product.ingredientsText,original.ingredientsText);assert.equal('displayName' in product,false);}
 }finally{configureLocale({language:'en-GB'});}
});

test('only published local name fields can supply a local-language product name',()=>{
 const source={code:'21106521',product_name:'Published original product',ingredients_text:'Tomato, water',machine_translated_name:'Invented translation'};
 assert.equal(normalizeCatalogProduct(source,'fr')?.name,'Published original product');
 assert.equal(normalizeCatalogProduct({...source,product_name_fr:'Nom local publié'},'fr')?.name,'Nom local publié');
 assert.equal(normalizeCatalogProduct({...source,product_name_fr:'Nom local publié'},'fr')?.ingredientsText,'Tomato, water');
});

test('generic search translation keeps lactose-free context instead of broadening to ordinary milk',()=>{
 try{
  configureLocale({language:'fr'});
  const original='lait sans lactose';
  const variants=catalogueSearchQueries(original,false).slice(1);
  assert.ok(variants.length>0);
  assert.ok(variants.every(query=>query.includes('lactose free')),variants.join(' / '));
 }finally{configureLocale({language:'en-GB'});}
});
