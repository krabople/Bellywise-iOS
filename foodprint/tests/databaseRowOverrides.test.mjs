import test from 'node:test';
import assert from 'node:assert/strict';
import {reviewedRowAliases,scopedAliasIndex} from '../scripts/database-row-overrides.mjs';

test('a cooked meal search phrase cannot leak into a shared ingredient alias',()=>{
 const meal={key:'m:carrots cooked',kind:'meal',name:'carrots cooked',source:'Carrots, cooked',aliasSources:{carrots:'carrots'}};
 const ingredient={...meal,key:'i:carrot',kind:'ingredient',name:'carrot',source:'Carrot'};
 const entry={...meal,alias:'carrots',aliasSource:'carrots',labels:{fr:'carottes cuites'}};
 const index=scopedAliasIndex([meal,ingredient],[entry]);
 assert.equal(index.get(meal.key).get('carrots').fr,'carottes cuites');
 assert.equal(index.has(ingredient.key),false);
 assert.throws(()=>scopedAliasIndex([{...meal,source:'Carrots, raw'}],[entry]),/source changed/);
 assert.throws(()=>scopedAliasIndex([meal],[entry,entry]),/Invalid scoped alias/);
});

test('whole-food overrides fail when the frozen source meaning changes',()=>{
 const row={key:'m:flour',kind:'meal',name:'potato flour',source:'Potato flour',aliasSources:{'potato flour':'Potato flour'}};
 const override={label:'farina di patate',aliases:[],replaceAliases:true,sourceAliases:['potato flour'],sourceName:row.name,sourceText:row.source};
 assert.deepEqual(reviewedRowAliases(row,override),['farina di patate']);
 assert.throws(()=>reviewedRowAliases({...row,name:'potato starch'},override),/food source changed/);
 assert.throws(()=>reviewedRowAliases({...row,source:'Potato starch'},override),/food source changed/);
});
test('reviewed food aliases replace mistaken names only inside their approved whole-name scope',()=>{
 const row={key:'i:green-peppercorn',aliasSources:{'green pepper':'green pepper','green peppercorn':'green peppercorn'}};
 const override={label:'绿胡椒粒',aliases:['青胡椒粒'],replaceAliases:true,sourceAliases:['green pepper','green peppercorn']};
 assert.deepEqual(reviewedRowAliases(row,override),['绿胡椒粒','青胡椒粒']);
 assert.throws(()=>reviewedRowAliases({...row,aliasSources:{...row.aliasSources,'green bell pepper':'green bell pepper'}},override),/scope changed/);
 assert.equal(reviewedRowAliases(row,{label:'绿胡椒粒'}),null);
 assert.throws(()=>reviewedRowAliases(row,{...override,aliases:['']}),/Invalid reviewed/);
 assert.throws(()=>reviewedRowAliases(row,{...override,acceptedSourceAliases:['green bell pepper']}),/Invalid accepted source alias/);
});
test('isolated native labels require the reviewed row source',()=>{
 const row={key:'i:off-green-lentils',name:'green lentils',source:'green lentils'};
 const override={label:'Lentilles vertes',useAsBase:false,sourceName:row.name,sourceText:row.source};
 assert.equal(reviewedRowAliases(row,override),null);
 assert.throws(()=>reviewedRowAliases({...row,source:'cooked green lentils'},override),/Scoped food source changed/);
 assert.throws(()=>reviewedRowAliases(row,{label:override.label,useAsBase:false}),/Scoped food source changed/);
});
