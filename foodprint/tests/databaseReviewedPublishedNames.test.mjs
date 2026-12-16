import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {reviewedPublishedIngredientNames,mergeReviewedPublishedNames} from '../scripts/database-reviewed-published-names.mjs';
const ingredient={key:'i:cream',kind:'ingredient',name:'Whipped cream',source:'Whipped cream'};
const review=()=>({schema:1,revision:'a'.repeat(40),candidateSha256:'b'.repeat(64),records:{'i:cream':{name:'Whipped cream',source:'Whipped cream',labels:{ro:['frișcă bătută']}}},decisions:[{key:'i:cream',lang:'ro',decision:'corrected',labels:['frișcă bătută']}]});
test('source-frozen corrected whole names retain their review decision',()=>{
 const data=review();assert.deepEqual(reviewedPublishedIngredientNames({rows:[ingredient]},data),data.records);
 assert.throws(()=>reviewedPublishedIngredientNames({rows:[{...ingredient,source:'Whipping cream'}]},data),/ingredient changed/);
 assert.throws(()=>reviewedPublishedIngredientNames({rows:[{...ingredient,kind:'product'}]},data),/ingredient changed/);
 data.decisions[0].decision='held';assert.throws(()=>reviewedPublishedIngredientNames({rows:[ingredient]},data),/Unreviewed/);
});
test('unreviewed aliases cannot be appended to an approved ingredient name',()=>{
 const data=review();data.records['i:cream'].labels.ro.push('frișcă');
 assert.throws(()=>reviewedPublishedIngredientNames({rows:[ingredient]},data),/Unreviewed/);
});
test('reviewed public names preserve material distinctions and held source ambiguities',async()=>{
 const data=JSON.parse(await fs.readFile('localization/database/updated-published-ingredient-names.json','utf8'));
 const inventory=JSON.parse(await fs.readFile('localization/database/inventory.json','utf8'));
 reviewedPublishedIngredientNames(inventory,data);
 const entry=(index)=>data.decisions.find(row=>row.index===index);
 assert.deepEqual(entry(624).labels,['στήθος γαλοπούλας']);
 assert.deepEqual(entry(578).labels,['piper roz']);
 assert.deepEqual(entry(312).labels,['alfarroba']);
 assert.deepEqual(entry(319).labels,['vaniljev sladkor']);
 assert.ok(!entry(293).labels.some(label=>/ferro|fólico/.test(label)));
 for(const index of [60,81,139,510,652])assert.equal(entry(index).decision,'held');
 assert.equal(entry(562).decision,'accepted');
 assert.equal(entry(570).decision,'accepted');
 assert.ok(entry(277).labels[0].includes('Panicum sumatrense'));
 assert.equal(entry(42).labels[0].includes('3,2%'),true);
});

test('a reviewed correction removes the rejected old name but keeps other valid published synonyms',()=>{
 const record={labels:{it:['miglio della specie Panicum sumatrense']},replacedPublishedAliases:{it:['miglio piccolo']}};
 const merged=mergeReviewedPublishedNames(['Miglio piccolo','samai'],record,'it');
 assert.deepEqual(merged.names,['miglio della specie Panicum sumatrense','samai']);
 assert.deepEqual(merged.rejected,['miglio piccolo']);
 assert.equal(merged.changed,true);
 assert.deepEqual(mergeReviewedPublishedNames(['existing'],{labels:{it:['new']}},'it'),{names:['existing'],changed:false,rejected:[]});
});

test('Bengali horseradish correction rejects the moringa name within the frozen ingredient source',async()=>{
 const data=JSON.parse(await fs.readFile('localization/database/native-food-name-corrections.json','utf8'));
 const inventory=JSON.parse(await fs.readFile('localization/database/inventory.json','utf8'));
 const records=reviewedPublishedIngredientNames(inventory,data);
 assert.equal(createHash('sha256').update(JSON.stringify(data.candidates)).digest('hex'),data.candidateSha256);
 const record=records['i:off-horseradish'];
 assert.deepEqual(record.labels.bn,['হর্সর‍্যাডিশ']);
 assert.deepEqual(record.replacedPublishedAliases.bn,['সজিনা']);
 assert.deepEqual(mergeReviewedPublishedNames(['সজিনা'],record,'bn').names,['হর্সর‍্যাডিশ']);
});

test('late native-name corrections preserve shellfish family aliases and reject wrong mollusc labels',async()=>{
 const data=JSON.parse(await fs.readFile('localization/database/native-food-name-corrections-2.json','utf8'));
 const inventory=JSON.parse(await fs.readFile('localization/database/inventory.json','utf8'));
 const records=reviewedPublishedIngredientNames(inventory,data);
 assert.equal(Object.keys(records).length,8);
 assert.equal(createHash('sha256').update(JSON.stringify(data.candidates)).digest('hex'),data.candidateSha256);
 assert.deepEqual(mergeReviewedPublishedNames(['Tatatĩ'],records['i:off-smoke'],'gu').names,['ધુમાડો']);
 assert.ok(records['i:shellfish'].labels.gu[0].includes('શેલફિશ'));
 assert.ok(records['i:shellfish'].labels.gu.includes('કરચલો'),'Crab remains a valid member of the existing English shellfish family');
 assert.deepEqual(records['i:shellfish'].replacedPublishedAliases.gu,[]);
 assert.deepEqual(records['i:off-mollusc'].replacedPublishedAliases.or,['ସନ୍ଧିପଦ']);
});

test('shared food roots keep the material and generic cereal scope in native names',async()=>{
 const data=JSON.parse(await fs.readFile('localization/database/native-food-name-corrections-3.json','utf8'));
 const inventory=JSON.parse(await fs.readFile('localization/database/inventory.json','utf8'));
 const records=reviewedPublishedIngredientNames(inventory,data);
 assert.equal(data.candidates.length,17);
 assert.equal(createHash('sha256').update(JSON.stringify(data.candidates)).digest('hex'),data.candidateSha256);
 assert.deepEqual(mergeReviewedPublishedNames(["Yvy'a"],records['i:potato'],'gu').names,['બટાટા']);
 assert.deepEqual(mergeReviewedPublishedNames(['감자 녹말','감자'],records['i:potato'],'ko').names,['감자']);
 assert.deepEqual(records['i:off-millet'].labels.kn,['ಮಿಲೆಟ್ ಧಾನ್ಯ']);
 assert.deepEqual(records['i:off-millet'].replacedPublishedAliases.kn,['ರಾಗಿ']);
 assert.deepEqual(records['i:off-safflower'].labels.ta,['குசும்பா']);
 assert.deepEqual(records['i:walnut'].labels.ta,['அக்கரோட்டு']);
});
