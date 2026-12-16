import test from 'node:test';
import assert from 'node:assert/strict';
import {frenchDictionaryGroups,selectReviewedFrenchNames} from '../scripts/database-french-dictionary-selection.mjs';

test('French food meanings require English equivalents from the same reviewed sense',()=>{
 const entries=[{word:'orange',pos:'noun',senses:[{glosses:['Fruit.','Couleur.']}],translations:[
  {lang_code:'en',word:'orange',sense:'fruit'},{lang_code:'de',word:'Orange',sense:'fruit'},
  {lang_code:'en',word:'orange',sense:'couleur'},{lang_code:'de',word:'Orangefarbe',sense:'couleur'}]}];
 const groups=frenchDictionaryGroups(entries),food=groups.find(g=>g.sense==='fruit');
 const inventory={rows:[{key:'i:orange',name:'Orange',source:'Orange citrus fruit',kind:'ingredient',aliases:['orange']} ]};
 const review={selections:[{id:food.id,anchors:['orange']}]};
 const selected=selectReviewedFrenchNames(entries,inventory,review,new Set(['fr','de']));
 assert.deepEqual(selected.records['i:orange'].labels.de,['Orange']);
 assert.equal(selected.queries.de.Orangefarbe,undefined);
 assert.throws(()=>selectReviewedFrenchNames(entries,inventory,{selections:[{id:food.id,anchors:['apple']}]},new Set(['de'])),/same French sense/);
 assert.throws(()=>selectReviewedFrenchNames(entries,inventory,{...review,rejectedSenseReasons:{[food.id]:'colour'}},new Set(['de'])),/Invalid reviewed/);
});

test('French alias equivalents cannot rename specific foods or products',()=>{
 const entries=[{word:'lait',pos:'noun',senses:[{glosses:['Aliment liquide.']}],translations:[
  {lang_code:'en',word:'milk'}, {lang_code:'it',word:'latte'},
  {lang_code:'it',word:'latte di mandorla',raw_tags:['amande']},
  {lang_code:'it',word:'lattaccio',tags:['rare']}]}];
 const inventory={rows:[{key:'i:milk',kind:'ingredient',name:'Milk',source:'Milk',aliases:['milk']},
  {key:'i:goat',kind:'ingredient',name:'Goat milk',source:'Goat milk',aliases:['milk']},
  {key:'m:brand',kind:'meal',name:'milk',source:'Manufacturer Milk',aliases:['milk'],translationPolicy:'published-name'}]};
 const group=frenchDictionaryGroups(entries)[0],review={selections:[{id:group.id,anchors:['milk']}]};
 const data=selectReviewedFrenchNames(entries,inventory,review,new Set(['it','fr']));
 assert.deepEqual(Object.keys(data.records),['i:milk']);
 assert.deepEqual(data.records['i:milk'].labels.it,['latte']);
 assert.deepEqual(data.queries.it.latte,['milk']);
});

test('blank French sense headings remain distinct across separate homograph entries',()=>{
 const entries=[{word:'lieu',pos:'noun',translations:[{lang_code:'en',word:'place'}]},
  {word:'lieu',pos:'noun',translations:[{lang_code:'en',word:'pollock'}]}];
 const groups=frenchDictionaryGroups(entries);
 assert.notEqual(groups[0].id,groups[1].id);
});

test('reviewed foreign-source mistakes are excluded from both names and search aliases',()=>{
 const entries=[{word:'ail',pos:'noun',translations:[
  {lang_code:'en',word:'garlic'}, {lang_code:'de',word:'Knoblauch'}, {lang_code:'de',word:'Lauch'}]}];
 const group=frenchDictionaryGroups(entries)[0];
 const inventory={rows:[{key:'i:garlic',kind:'ingredient',name:'Garlic',source:'Garlic',aliases:['garlic']}]};
 const review={selections:[{id:group.id,anchors:['garlic']}],blockedTranslations:[{senseId:group.id,lang:'de',word:'Lauch'}]};
 const data=selectReviewedFrenchNames(entries,inventory,review,new Set(['de','fr']));
 assert.deepEqual(data.records['i:garlic'].labels.de,['Knoblauch']);
 assert.deepEqual(data.queries.de.Knoblauch,['garlic']);
 assert.equal(data.queries.de.Lauch,undefined);
});
