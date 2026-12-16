import test from 'node:test';
import assert from 'node:assert/strict';
import {chineseTermForms} from '../scripts/database-chinese-terms.mjs';

test('complete Chinese food names retain identities and free-from context across scripts',()=>{
 for(const[word,cn,tw]of [
  ['花生醬 /花生酱','花生酱','花生醬'],['麩質 /麸质','麸质','麩質'],
  ['無麩質麵包 /无麸质面包','无麸质面包','無麩質麵包'],
  ['乳糖酶','乳糖酶','乳糖酶'],['乳糖','乳糖','乳糖'],['米粉','米粉','米粉'],
  ['發菜 /发菜','发菜','髮菜'],['乾酪 /干酪','干酪','乾酪'],
 ])assert.deepEqual(chineseTermForms({code:'cmn',word}),{'zh-CN':cn,'zh-TW':tw});
});

test('Chinese conversion never splits unrelated alternatives or imports a qualified regional sense',()=>{
 for(const extra of [
  {word:'花生 /黃豆'},{word:'米粉 (noodles)'},{word:'米粉',english:'rice noodles'},
  {word:'土豆',tags:['Taiwan']},{word:'奶',code:'yue'},
  {word:'米粉',raw_tags:['noodles']},{word:'奶',tags:['obsolete']},
 ])assert.deepEqual(chineseTermForms({code:'cmn',...extra}),{});
});
