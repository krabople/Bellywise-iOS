import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {ingredientFormCatalogue} from '../scripts/database-ingredient-forms.mjs';

const ingredient=(key,name)=>({key,kind:'ingredient',name,source:name,aliasSources:{[name]:name}});
const almond=ingredient('i:almond','Almond');
const oil=ingredient('i:almond-oil','almond oil');
const flour=ingredient('i:almond-flour','almond flour');
const flavouring=ingredient('i:almond-flavouring','almond flavouring');
const rule=(row,base,form)=>({kind:row.kind,name:row.name,source:row.source,baseRecord:base.key,recordName:base.name,recordSource:base.source,form});
const spec=(records)=>({schema:1,maxDepth:4,forms:{oil:{},flour:{},flavouring:{},juice:{},juiceFromConcentrate:{},powder:{}},records,translations:{fr:{oil:'huile',flour:'farine',flavouring:'arôme',juice:'jus',juiceFromConcentrate:'jus à base de concentré',powder:'poudre'}},searchTemplates:{fr:{default:'{form} de {base}'}},preferNativeTemplates:['fr']});

test('whole ingredient forms keep oil, flour and flavouring separate from the base food',()=>{
 const inventory={rows:[almond,oil,flour,flavouring]};
 const data=spec({[oil.key]:rule(oil,almond,'oil'),[flour.key]:rule(flour,almond,'flour'),[flavouring.key]:rule(flavouring,almond,'flavouring')});
 const labels=ingredientFormCatalogue(inventory,data,'fr',{'i:almond':'amande'});
 assert.equal(labels[oil.key].label,'huile d’amande');
 assert.equal(labels[flour.key].label,'farine d’amande');
 assert.equal(labels[flavouring.key].label,'arôme d’amande');
 assert.equal(labels[almond.key],undefined);
 assert.ok(labels[oil.key].nativeAliases.includes('amande · huile'));
 assert.deepEqual(labels[oil.key].aliases,['almond oil']);
});

test('concentrate qualifications and nested whole forms are retained',()=>{
 const apple=ingredient('i:apple','Apple'),juice=ingredient('i:juice','apple juice'),concentrate=ingredient('i:concentrate','apple juice from concentrate'),powder=ingredient('i:powder','apple juice powder');
 const inventory={rows:[apple,powder,juice,concentrate]};
 const data=spec({[powder.key]:rule(powder,juice,'powder'),[juice.key]:rule(juice,apple,'juice'),[concentrate.key]:rule(concentrate,apple,'juiceFromConcentrate')});
 const labels=ingredientFormCatalogue(inventory,data,'fr',{'i:apple':'pomme'});
 assert.equal(labels[juice.key].label,'jus de pomme');
 assert.equal(labels[concentrate.key].label,'jus à base de concentré de pomme');
 assert.equal(labels[powder.key].label,'poudre de jus de pomme');
 assert.notEqual(labels[juice.key].label,labels[concentrate.key].label);
});

test('unreviewed phrases, missing native roots and held concepts produce no partial translations',()=>{
 const unknown=ingredient('i:unknown','gluten-free almond flour');
 const inventory={rows:[almond,oil,unknown]};
 const data=spec({[oil.key]:rule(oil,almond,'oil')});
 assert.deepEqual(ingredientFormCatalogue(inventory,data,'fr',{}),{});
 assert.equal(ingredientFormCatalogue(inventory,data,'fr',{'i:almond':'amande'})[unknown.key],undefined);
 data.heldRoots={fr:['i:almond']};
 assert.deepEqual(ingredientFormCatalogue(inventory,data,'fr',{'i:almond':'amande'}),{});
 delete data.heldRoots;delete data.translations.fr.oil;
 assert.deepEqual(ingredientFormCatalogue(inventory,data,'fr',{'i:almond':'amande'}),{});
});

test('reviewed source and root changes fail closed, and product names cannot be derived',()=>{
 const data=spec({[oil.key]:rule(oil,almond,'oil')});
 assert.throws(()=>ingredientFormCatalogue({rows:[{...almond,source:'Bitter almond'},oil]},data,'fr',{'i:almond':'amande'}),/source changed/);
 assert.throws(()=>ingredientFormCatalogue({rows:[almond,{...oil,source:'almond oil with flavouring'}]},data,'fr',{'i:almond':'amande'}),/source changed/);
 assert.throws(()=>ingredientFormCatalogue({rows:[almond,{...oil,translationPolicy:'published-name'}]},data,'fr',{'i:almond':'amande'}),/source changed/);
});

test('reviewed food lexicon excludes noncompositional curry and ambiguous concentration attachment',async()=>{
 const data=JSON.parse(await fs.readFile('localization/database/ingredient-forms.json','utf8'));
 assert.equal(Object.keys(data.translations).length,43);
 const names=Object.values(data.records).map(rule=>rule.name.toLowerCase());
 for(const held of ['curry powder','curry paste','frying oil','concentrated whey protein'])assert.ok(!names.includes(held),held);
 for(const language of Object.keys(data.translations))for(const form of Object.keys(data.forms))assert.ok(data.translations[language][form],language+':'+form);
 assert.ok(Object.values(data.records).some(rule=>rule.name==='apricot juice from concentrate'&&rule.form==='juiceFromConcentrate'));
});

test('regional juice words preserve the concentrate qualification',()=>{
 const apple=ingredient('i:apple','Apple'),juice=ingredient('i:juice','apple juice'),concentrate=ingredient('i:concentrate','apple juice from concentrate');
 const inventory={rows:[apple,juice,concentrate]},data=spec({[juice.key]:rule(juice,apple,'juice'),[concentrate.key]:rule(concentrate,apple,'juiceFromConcentrate')});
 data.translations.es={juice:'zumo',juiceFromConcentrate:'zumo a partir de concentrado'};
 data.searchTemplates.es={default:'{form} de {base}'};data.preferNativeTemplates.push('es');
 data.formAliases={es:{juice:['jugo'],juiceFromConcentrate:['jugo a partir de concentrado']}};
 const labels=ingredientFormCatalogue(inventory,data,'es',{'i:apple':'manzana'});
 assert.ok(labels[juice.key].nativeAliases.includes('jugo de manzana'));
 assert.ok(labels[concentrate.key].nativeAliases.includes('jugo a partir de concentrado de manzana'));
 assert.ok(!labels[concentrate.key].nativeAliases.includes('jugo de manzana'));
});

test('preparation adjectives do not use ingredient-derived genitive templates',()=>{
 const data=spec({[flour.key]:{...rule(flour,almond,'flour'),mode:'qualifier'}});
 data.translations.fr.flour='moulu';
 assert.equal(ingredientFormCatalogue({rows:[almond,flour]},data,'fr',{'i:almond':'amande'})[flour.key].label,'amande · moulu');
});

test('botanical food parts retain the whole material and reject ambiguous or condiment roots',async()=>{
 const data=JSON.parse(await fs.readFile('localization/database/ingredient-forms.json','utf8'));
 const pumpkin=ingredient('i:pumpkin','pumpkin'),leaves=ingredient('i:leaves','pumpkin leaves'),seed=ingredient('i:seeds','pumpkin seed');
 const fixture=spec({[leaves.key]:rule(leaves,pumpkin,'leaf'),[seed.key]:rule(seed,pumpkin,'seed')});
 fixture.forms.leaf={};fixture.forms.seed={};fixture.translations.fr.leaf='feuilles';fixture.translations.fr.seed='graines';
 const labels=ingredientFormCatalogue({rows:[pumpkin,leaves,seed]},fixture,'fr',{'i:pumpkin':'citrouille'});
 assert.equal(labels[leaves.key].label,'feuilles de citrouille');
 assert.equal(labels[seed.key].label,'graines de citrouille');
 for(const row of [leaves,seed])assert.ok(!labels[row.key].nativeAliases.includes('citrouille'));
 assert.equal(data.records['i:off-mustard-seed'],undefined);
 assert.equal(data.records['i:off-bergamot-leaf'],undefined);
 assert.equal(data.records['i:off-taro-shoots'],undefined);
 assert.equal(data.records['i:off-pumpkin-leaves'].baseRecord,'i:off-pumpkin');
 assert.equal(data.searchTemplates.hi.leaf,'{base} के {form}');
 assert.equal(data.searchTemplates.hi.root,'{base} की {form}');
 assert.equal(data.searchTemplates.gu.leaf,'{base}નાં {form}');
 assert.equal(data.searchTemplates.he.leaf,'{form} של {base}');
});
