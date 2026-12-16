import test from 'node:test';
import assert from 'node:assert/strict';
import {dictionarySenseId,selectReviewedDictionaryNames} from '../scripts/database-dictionary-selection.mjs';
import {dictionaryAliasIndex} from '../scripts/database-dictionary.mjs';
test('dictionary imports require reviewed whole headwords and the exact food sense',()=>{
 const entries=[{word:'jam',pos:'noun',translations:[
  {sense:'fruit preserve',code:'fr',word:'confiture'},
  {sense:'traffic blockage',code:'fr',word:'embouteillage'},
  {sense:'fruit preserve',code:'ar',word:'مربى'},
  {sense:'fruit preserve',code:'fr',word:'gelée',translation:'jelly'},
  {sense:'fruit preserve',code:'fr',word:'old term',tags:['obsolete']},
  {sense:'fruit preserve',code:'cmn',word:'果醬 /果酱'},
 ]}];
 const inventory={rows:[
  {key:'i:jam',name:'Jam',source:'Fruit jam preserve',kind:'ingredient'},
  {key:'i:free',name:'Sugar free jam',source:'Sugar free jam',kind:'ingredient'},
  {key:'m:brand',name:'Jam',source:'Jam',kind:'meal',translationPolicy:'published-name'},
 ]};
 const review={approvedSenseIds:[dictionarySenseId('jam','fruit preserve')]};
 const {records}=selectReviewedDictionaryNames(entries,inventory,review,new Set(['fr','ar','zh-CN']));
 assert.deepEqual(Object.keys(records),['i:jam']);
 assert.deepEqual(records['i:jam'].labels,{fr:['confiture'],ar:['مربى'],'zh-CN':['果酱','果醬']});
 assert.equal(records['i:jam'].source,'Fruit jam preserve');
 assert.throws(()=>selectReviewedDictionaryNames(entries,inventory,{approvedSenseIds:['unreviewed']},new Set(['fr'])),/missing/);
});

test('a reviewed headword alias searches without replacing a more specific food label',()=>{
 const entry={word:'milk',pos:'noun',translations:[{sense:'dairy liquid',code:'fr',word:'lait'}]};
 const inventory={rows:[{key:'i:cow',kind:'ingredient',name:'Cow milk',source:'Cow milk',aliases:['milk']}]};
 const review={approvedSenseIds:[dictionarySenseId('milk','dairy liquid')]};
 const result=selectReviewedDictionaryNames([entry],inventory,review,new Set(['fr']));
 assert.deepEqual(result.records,{});
 assert.deepEqual(result.queries,{fr:{lait:['milk']}});
 const aliases=dictionaryAliasIndex(result.queries.fr);
 assert.deepEqual(aliases.get('milk'),['lait']);
 assert.equal(aliases.get('lactose free milk'),undefined);
 assert.equal(aliases.get('goat milk'),undefined);
});

test('a brand used colloquially is not imported as the name of a generic food',()=>{
 const senseId=dictionarySenseId('instant coffee','coffee preparation');
 const entries=[{word:'instant coffee',pos:'noun',translations:[
  {sense:'coffee preparation',code:'es',word:'café instantáneo'},
  {sense:'coffee preparation',code:'es',word:'nescafé'},
 ]}];
 const inventory={rows:[{key:'i:coffee',kind:'ingredient',name:'Instant coffee',source:'Instant coffee',aliases:[]}]};
 const review={approvedSenseIds:[senseId],blockedTranslations:[{senseId,lang:'es',word:'nescafé'}]};
 const result=selectReviewedDictionaryNames(entries,inventory,review,new Set(['es']));
 assert.deepEqual(result.records['i:coffee'].labels,{es:['café instantáneo']});
 assert.equal(result.queries.es.nescafé,undefined);
 assert.throws(()=>selectReviewedDictionaryNames(entries,inventory,{...review,rejectedSenseReasons:{[senseId]:'Wrong meaning'}},new Set(['es'])),/explicitly rejected/);
});
