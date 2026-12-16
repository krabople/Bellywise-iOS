import test from 'node:test';
import assert from 'node:assert/strict';
import {makeTranslationBatches,parseBrowserTranslation,validateCandidateScript,pendingTranslationRows} from '../scripts/database-browser-batches.mjs';

test('held translation sources skip only the unchanged owner and can be explicitly retried',()=>{
 const rows=[{key:'i:one',kind:'ingredient',source:'Ambiguous food'},{key:'i:two',kind:'ingredient',source:'Ambiguous food'},{key:'i:changed',kind:'ingredient',source:'Clarified whole food'}];
 const held=[{source:'Ambiguous food',keys:['i:one','i:changed']}];
 assert.deepEqual(pendingTranslationRows(rows,{held}).map(r=>r.key),['i:two','i:changed']);
 assert.equal(pendingTranslationRows(rows).length,3);
 assert.equal(rows.length,3,'Planning must not remove inventory or mark it translated');
});

test('translation queue excludes protected products and already available translations',()=>{
 const rows=[{key:'i:label',kind:'ingredient',source:'One'},{key:'i:direct',kind:'ingredient',source:'Two'},{key:'m:brand',kind:'meal',source:'Brand',translationPolicy:'published-name'},{key:'p:one',kind:'product',source:'Product'},{key:'d:one',kind:'description',source:'Complete paragraph'}];
 assert.deepEqual(pendingTranslationRows(rows,{labels:{'i:label':'Native'},translations:{Two:'Native'}}).map(r=>r.key),['d:one']);
});

test('browser batches preserve complete phrases, source identity and protected names',()=>{
 const rows=[{key:'m:one',kind:'meal',source:'Milk, lactose free, 1%'},{key:'m:alias',kind:'meal',source:'Milk, lactose free, 1%'},{key:'m:two',kind:'meal',source:'Peanut butter'},{key:'m:brand',kind:'meal',source:'Published brand',translationPolicy:'published-name'}];
 const batches=makeTranslationBatches(rows,45);
 assert.equal(batches.length,2);
 assert.deepEqual(batches[0].rows[0].keys,['m:one','m:alias']);
 assert.ok(batches[0].text.includes('Milk, lactose free, 1%'));
 assert.ok(!batches.some(b=>b.text.includes('Published brand')));
 assert.throws(()=>makeTranslationBatches(rows,10),/Whole source/);
});

test('browser captures reject lost or reordered IDs, stray prose and altered numbers',()=>{
 const [batch]=makeTranslationBatches([{key:'m:one',kind:'meal',source:'Milk, 1%'},{key:'m:two',kind:'meal',source:'Vitamin B3'}]);
 const output='BWX000001 | દૂધ, ૧%\nBWX000002 | વિટામિન B૩';
 assert.equal(parseBrowserTranslation(batch,output).length,2);
 for(const bad of [output.replace('૧%','૨%'),output.replace('BWX000002','BWX000003'),output.split('\n').reverse().join('\n'),'Here is the translation:\n'+output,output.replace('દૂધ','દૂધ |')])
  assert.throws(()=>parseBrowserTranslation(batch,bad));
});

test('candidate captures cannot silently save another script as the chosen language',()=>{
 const gu=[{translation:'દૂધ, લેક્ટોઝ-મુક્ત (૧%)'}],or=[{translation:'ଲାକ୍ଟୋଜ୍-ମୁକ୍ତ କ୍ଷୀର (୧%)'}];
 assert.doesNotThrow(()=>validateCandidateScript(gu,'gu'));
 assert.doesNotThrow(()=>validateCandidateScript(or,'or'));
 assert.throws(()=>validateCandidateScript(or,'gu'),/script does not match/);
 assert.throws(()=>validateCandidateScript([{translation:'Milk, lactose free (1%)'}],'gu'),/script does not match/);
 assert.doesNotThrow(()=>validateCandidateScript([{translation:'ラクトースを含まない牛乳'}],'ja'));
});
