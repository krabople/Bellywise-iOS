import test from 'node:test';
import assert from 'node:assert/strict';
import {equivalentCatalogueAlias} from '../scripts/database-alias-equivalence.mjs';
const row=(name,alias,source=alias)=>({kind:'ingredient',name,source:name,aliasSources:{[alias]:source}});
test('whole food forms keep preparation, animal source and exclusions',()=>{
 for(const [key,name,accepted,excluded] of [
  ['i:off-boiled-beef-oxtail','Boiled beef oxtail','beef oxtail cooked in water','raw beef oxtail'],
  ['i:off-free-range-pasteurised-egg','free range pasteurised egg','free range pasteurised whole egg','free range whole egg'],
  ['i:off-dehydrated-poultry-stock','dehydrated poultry stock','dehydrated poultry bouillon','dehydrated beef bouillon'],
  ['i:salt','Salt','cooking salt','low sodium salt']
 ]){
  for(const alias of [accepted,excluded]){
   assert.equal(equivalentCatalogueAlias({...row(name,alias),key},alias,alias),alias===accepted,alias);
  }
 }
});
test('catalogue synonyms stay scoped to the named crop, form or culture',()=>{
 for(const [key,name,alias,other] of [
  ['plavina','plavina','plavinac','plavac mali'],
  ['shiitake','shiitake','lentinula edodes','shiitake extract'],
  ['basella-leaves','basella leaves','malabar spinach','spinach'],
  ['kefir-ferment','kefir ferment','kefir cultures','active kefir cultures']
 ]){
  const check=s=>equivalentCatalogueAlias({...row(name,s),key:'i:off-'+key},s,s);
  assert.equal(check(alias),true,alias);
  assert.equal(check(other),false,other);
 }
});
test('meal shortcuts preserve the dish and its ingredients',()=>{
 for(const [name,yes,no] of [
  ['macaroni cheese','mac and cheese','vegan mac and cheese'],
  ['buttered toast','toast with butter','toast with margarine'],
  ['spaghetti bolognese','spag bol','pasta bolognese'],
  ['vegetarian sausages','veggie sausages','vegan sausages'],
  ['bacon and egg sandwich','egg and bacon sandwich','egg and bacon wrap'],
  ['dhal','daal','tarka dal']
 ]){
  for(const alias of [yes,no]){
   const meal={...row(name,alias),kind:'meal',key:'m:'+name};
   assert.equal(equivalentCatalogueAlias(meal,alias,alias),alias===yes,alias);
   assert.equal(equivalentCatalogueAlias({...meal,source:'gluten free '+name},alias,alias),false,alias);
  }
 }
});
test('reviewed whole-food synonyms preserve product form and milk fat grade',()=>{
 for(const [key,name,accepted,excluded] of [
  ['grade-a-nonfat-milk','grade a nonfat milk','grade a skim milk','grade a lowfat milk'],
  ['black-gram','black gram','urad bean','urad dal'],
  ['pistachio-nuts','pistachio nuts','pistachio','american pistachios'],
  ['light-tuna','light tuna','light meat tuna','chunk light tuna'],
  ['jaggery','jaggery','gur','cane jaggery'],
  ['heart-of-palm','heart of palm','palm heart','palm oil']
 ]){
  for(const alias of [accepted,excluded]){
   const food={...row(name,alias),key:'i:off-'+key};
   assert.equal(equivalentCatalogueAlias(food,alias,alias),alias===accepted,alias);
   assert.equal(equivalentCatalogueAlias({...food,source:name+' with salt'},alias,alias),false);
  }
 }
});
test('equivalent whole names preserve plurals and punctuation without translating extra content',()=>{
 for(const[name,alias]of [['pistachio','pistachios'],['tomato','tomatoes'],['strawberry','strawberries'],['bay leaf','bay leaves'],['bread loaf','bread loaves'],['gluten-free bread','gluten free breads'],['Fish, mackerel, raw','fish mackerel raw']]){
  assert.equal(equivalentCatalogueAlias(row(name,alias),alias,alias),true,name);
 }
});
test('qualifiers, negations, components and meaning-changing endings are never dropped',()=>{
 for(const[name,alias]of [['bread','gluten-free bread'],['milk','no added milk'],['almond','almond butter'],['milk','milk 1%'],['pepper','peppers'],['green','greens'],['sweet','sweets'],['flour','flower'],['garlic','garlic oil']])
  assert.equal(equivalentCatalogueAlias(row(name,alias),alias,alias),false,name+':'+alias);
 assert.equal(equivalentCatalogueAlias(row('milk','milk','milk powder'),'milk','milk powder'),false);
});
test('only declared food-name aliases can reuse the existing native name',()=>{
 const food=row('egg','eggs');
 assert.equal(equivalentCatalogueAlias(food,'eggs','eggs'),true);
 assert.equal(equivalentCatalogueAlias(food,'egg','egg'),false);
 assert.equal(equivalentCatalogueAlias({...food,kind:'description'},'eggs','eggs'),false);
 assert.equal(equivalentCatalogueAlias({...food,translationPolicy:'published-name'},'eggs','eggs'),false);
 const turkey={...row('Turkey','turkeys'),source:'Turkey poultry meat',aliasSources:{turkeys:'Turkey poultry meat'}};
 assert.equal(equivalentCatalogueAlias(turkey,'turkeys','Turkey poultry meat'),true);
});
test('punctuation-stripped inventory aliases require the full source label',()=>{
 const name='cream with 10% milk fat', alias='cream with 10 milk fat';
 assert.equal(equivalentCatalogueAlias(row(name,alias,name),alias,name),true);
 assert.equal(equivalentCatalogueAlias(row(name,alias),alias,alias),false);
 assert.equal(equivalentCatalogueAlias(row(name,'cream with 12 milk fat',name),'cream with 12 milk fat',name),false);
});
test('reviewed synonyms apply only to the intended catalogue record',()=>{
 const chickpeas={...row('Chickpeas','garbanzo beans'),key:'i:chickpea'};
 assert.equal(equivalentCatalogueAlias(chickpeas,'garbanzo beans','garbanzo beans'),true);
 assert.equal(equivalentCatalogueAlias({...chickpeas,key:'i:bean'},'garbanzo beans','garbanzo beans'),false);
 assert.equal(equivalentCatalogueAlias({...row('Chickpeas','chickpea flour'),key:'i:chickpea'},'chickpea flour','chickpea flour'),false);
});
test('regional spelling keeps the entire food and all qualifiers',()=>{
 const name='yogurt low fat milk plain', alias='yoghurt low fat milk plain';
 assert.equal(equivalentCatalogueAlias(row(name,alias),alias,alias),true);
 assert.equal(equivalentCatalogueAlias(row(name,'yoghurt plain'),'yoghurt plain','yoghurt plain'),false);
 assert.equal(equivalentCatalogueAlias(row(name,alias,'yoghurt without milk'),alias,'yoghurt without milk'),false);
 assert.equal(equivalentCatalogueAlias(row('palm oil','palmoil'),'palmoil','palmoil'),true);
 assert.equal(equivalentCatalogueAlias(row('palm oil','palmolein'),'palmolein','palmolein'),false);
});
test('generic meal aliases can omit NFS without dropping any food qualifier',()=>{
 const name='chocolate milk reduced sugar nfs';
 const alias='chocolate milk reduced sugar';
 const meal={...row(name,alias),kind:'meal',source:'Chocolate milk, reduced sugar, NFS'};
 assert.equal(equivalentCatalogueAlias(meal,alias,alias),true);
 assert.equal(equivalentCatalogueAlias({...meal,kind:'ingredient'},alias,alias),false);
 assert.equal(equivalentCatalogueAlias({...meal,aliasSources:{'chocolate milk':'chocolate milk'}},'chocolate milk','chocolate milk'),false);
 const method='egg white cooked ns as to fat', shortened='egg white cooked';
 assert.equal(equivalentCatalogueAlias({...row(method,shortened),kind:'meal'},shortened,shortened),true);
 const fatUnknownWithCheese='rice white with cheese ns as to fat';
 assert.equal(equivalentCatalogueAlias({...row(fatUnknownWithCheese,'rice white'),kind:'meal'},'rice white','rice white'),false);
});
test('food-guide spelling aliases preserve ingredients, preparation and exclusions',()=>{
 const meal=(name,original,alias,source=alias)=>({...row(name,alias,source),kind:'meal',source:original});
 const primary='cookie brownie reduced fat ns as to icing', original='Cookie, brownie, reduced fat, NS as to icing';
 for(const alias of ['biscuit brownie reduced fat ns as to icing','biscuit brownie reduced fat']){
  assert.equal(equivalentCatalogueAlias(meal(primary,original,alias),alias,alias),true);
 }
 for(const alias of ['biscuit brownie','biscuit brownie reduced fat without icing']){
  assert.equal(equivalentCatalogueAlias(meal(primary,original,alias),alias,alias),false);
 }
 const alias='biscuit made with oatmeal and coconut no bake';
 assert.equal(equivalentCatalogueAlias(meal('cookie made with oatmeal and coconut no bake','Cookie, made with oatmeal and coconut, no bake',alias),alias,alias),true);
 assert.equal(equivalentCatalogueAlias(meal('biscuit with butter','Biscuit, with butter','cookie with butter'),'cookie with butter','cookie with butter'),false);
});
test('flour grade abbreviations retain the grain and the whole grade number',()=>{
 const wheat='wheat flour type 55';
 assert.equal(equivalentCatalogueAlias(row(wheat,'wheat flour t55'),'wheat flour t55','wheat flour t55'),true);
 for(const alias of ['rye flour t55','wheat flour t550','flour t55','wheat flour t55 with yeast']){
  assert.equal(equivalentCatalogueAlias(row(wheat,alias),alias,alias),false);
 }
});
test('vitamin aliases recognise abbreviations while preserving specific forms',()=>{
 const b1={...row('Thiamin (vitamin B1)','b1'),key:'i:thiamin'};
 assert.equal(equivalentCatalogueAlias(b1,'b1','b1'),true);
 const salt={...row('Thiamin (vitamin B1)','thiamine mononitrate'),key:'i:thiamin'};
 assert.equal(equivalentCatalogueAlias(salt,'thiamine mononitrate','thiamine mononitrate'),false);
 const soya='soya milk powder';
 assert.equal(equivalentCatalogueAlias(row('soy milk powder',soya),soya,soya),true);
 assert.equal(equivalentCatalogueAlias(row('soy milk',soya),soya,soya),false);
});
