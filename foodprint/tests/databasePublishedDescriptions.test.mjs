import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {publishedDescriptionCandidates,selectPublishedDescriptions} from '../scripts/database-published-descriptions.mjs';
const hash=value=>createHash('sha256').update(value).digest('hex');

test('published background requires whole food identity and the same English description',()=>{
 const inventory={rows:[{kind:'ingredient',key:'i:milk',name:'Milk'},{kind:'ingredient',key:'i:goat',name:'Goat milk'},
  {kind:'description',key:'d:milk',source:'A dairy food.'},{kind:'description',key:'d:goat',source:'A dairy food.'}]};
 const text='en: milk\ndescription:en: A dairy food.\ndescription:fr: Un aliment laitier.\n';
 const candidates=publishedDescriptionCandidates(inventory,text);
 assert.deepEqual(candidates.map(r=>r.key),['d:milk']);
 const review={taxonomySha256:hash(text),selections:[{key:'d:milk',lang:'fr',textSha256:hash('Un aliment laitier.')}]};
 assert.deepEqual(selectPublishedDescriptions(inventory,text,review,new Set(['fr']))['d:milk'].labels,{fr:'Un aliment laitier.'});
 assert.throws(()=>selectPublishedDescriptions(inventory,text.replace('aliment','produit'),review,new Set(['fr'])),/snapshot changed/);
 assert.throws(()=>selectPublishedDescriptions(inventory,text,{...review,selections:[{...review.selections[0],key:'d:goat'}]},new Set(['fr'])),/no longer matches/);
});

test('unreviewed native paragraphs and unsupported languages never enter the export',()=>{
 const inventory={rows:[{kind:'ingredient',key:'i:milk',name:'Milk'},{kind:'description',key:'d:milk',source:'A dairy food.'}]};
 const text='en: milk\ndescription:en: A dairy food.\ndescription:fr: Un aliment laitier.\n';
 assert.deepEqual(selectPublishedDescriptions(inventory,text,{taxonomySha256:hash(text),selections:[]},new Set(['fr'])),{});
 assert.throws(()=>selectPublishedDescriptions(inventory,text,{taxonomySha256:hash(text),selections:[{key:'d:milk',lang:'fr',textSha256:hash('Un aliment laitier.')}]},new Set(['de'])),/no longer matches/);
});
