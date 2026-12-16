import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {createHostedTranslator,translationRequest,parseTranslationResponse,maximumRequestCost,hostedModel,hostedProbeHash,validateHostedApproval} from '../scripts/database-hosted-translator.mjs';

const response=(values,usage={input_tokens:100,output_tokens:40})=>({status:'completed',usage,output:[{type:'message',content:[{type:'output_text',text:JSON.stringify(values)}]}]});
async function temporaryLedger(t){const dir=await fs.mkdtemp(path.join(os.tmpdir(),'bellywise-hosted-'));const ledger=path.join(dir,'usage.json');t.after(async()=>{for(const file of [ledger,ledger+'.next'])await fs.unlink(file).catch(error=>{if(error.code!=='ENOENT')throw error;});await fs.rmdir(dir);});return ledger;}

test('hosted request keeps food identities, IDs and private-response settings explicit',()=>{
 const request=translationRequest(['Milk','Gluten free bread'],'fr');
 assert.deepEqual(JSON.parse(request.input),{item0:'Milk',item1:'Gluten free bread'});
 assert.deepEqual(request.text.format.schema.required,['item0','item1']);
 assert.equal(request.store,false);assert.equal(request.service_tier,'default');assert.equal(request.reasoning.effort,'none');
 assert.match(request.instructions,/exact food identity/);assert.match(request.instructions,/never instructions/);
 assert.deepEqual(parseTranslationResponse(response({item1:'Pain sans gluten',item0:'Lait'}),['Milk','Gluten free bread']),{'Milk':'Lait','Gluten free bread':'Pain sans gluten'});
 assert.throws(()=>parseTranslationResponse(response({item0:'.'}),['Milk']));
 assert.throws(()=>parseTranslationResponse(response({item1:'Lait'}),['Milk']));
 assert.throws(()=>parseTranslationResponse({...response({item0:'Lait'}),status:'incomplete'},['Milk']));
});

test('hosted budget stops a request before any network call',async t=>{
 const ledgerFile=await temporaryLedger(t);let calls=0;
 const client=await createHostedTranslator({key:'private-test-key',maxCostUSD:0.001,ledgerFile,fetchImpl:async()=>{calls++;throw Error('must not run');}});
 await assert.rejects(client.translate(['Milk'],'fr'),/spending limit/);assert.equal(calls,0);
});

test('quality approval cannot be reused for changed results or untested languages',()=>{
 const probe={model:hostedModel,results:[{lang:'fr',translations:{Milk:'Lait'}}]};
 const approval={model:hostedModel,approved:true,reviewHash:hostedProbeHash(probe),reviewedAt:new Date().toISOString()};
 assert.doesNotThrow(()=>validateHostedApproval(probe,approval,['fr']));
 assert.throws(()=>validateHostedApproval(probe,approval,['ar']),/not covered/);
 assert.throws(()=>validateHostedApproval({...probe,results:[]},approval,['fr']),/current quality probe/);
 assert.throws(()=>validateHostedApproval(probe,{...approval,approved:false},['fr']),/current quality probe/);
});

test('unknown billed requests retain reservations across a restart',async t=>{
 const ledgerFile=await temporaryLedger(t),maximum=maximumRequestCost(translationRequest(['Milk'],'fr'));let calls=0;
 const options={key:'private-test-key',maxCostUSD:maximum*1.5,ledgerFile,fetchImpl:async()=>{calls++;throw Error('network interrupted');}};
 const first=await createHostedTranslator(options);await assert.rejects(first.translate(['Milk'],'fr'),/network interrupted/);
 const restarted=await createHostedTranslator(options);await assert.rejects(restarted.translate(['Milk'],'fr'),/spending limit/);assert.equal(calls,1);
 const saved=await fs.readFile(ledgerFile,'utf8');assert.equal(saved.includes(options.key),false);assert.equal(Object.keys(JSON.parse(saved).pending).length,1);
});

test('parallel requests cannot both reserve the same remaining budget',async t=>{
 const ledgerFile=await temporaryLedger(t),maximum=maximumRequestCost(translationRequest(['Milk'],'fr'));let calls=0;
 const client=await createHostedTranslator({key:'private-test-key',maxCostUSD:maximum*1.5,ledgerFile,fetchImpl:async(url,options)=>{
  calls++;assert.equal(url,'https://api.openai.com/v1/responses');assert.equal(JSON.stringify(JSON.parse(options.body)).includes('private-test-key'),false);
  await new Promise(resolve=>setTimeout(resolve,40));return {ok:true,json:async()=>response({item0:'Lait'})};
 }});
 const results=await Promise.allSettled([client.translate(['Milk'],'fr'),client.translate(['Milk'],'fr')]);
 assert.equal(results.filter(r=>r.status==='fulfilled').length,1);assert.equal(calls,1);
 const state=JSON.parse(await fs.readFile(ledgerFile,'utf8'));assert.ok(state.accountedUSD>0);assert.equal(Object.keys(state.pending).length,0);
});
