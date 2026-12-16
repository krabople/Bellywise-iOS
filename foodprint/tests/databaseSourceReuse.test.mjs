import test from 'node:test';
import assert from 'node:assert/strict';
import {reuseSourceCapitalisation} from '../scripts/database-source-reuse.mjs';
test('whole-phrase reuse keeps free-from context and refuses conflicting translations',()=>{
 const cache={Milk:'Lait','Lactose free milk':'Lait sans lactose',Yam:'Patate douce',yam:'Igname',chips:'.'};
 const result=reuseSourceCapitalisation(cache,['milk','MILK','lactose free milk','gluten free milk','YAM','chips']);
 assert.deepEqual(result,{milk:'Lait',MILK:'Lait','lactose free milk':'Lait sans lactose'});
});

test('spelling reuse requires the whole ordered phrase and keeps numbers and exclusions',()=>{
 const cache={
  'Yogurt, Greek, whole milk, plain':'Γιαούρτι ελληνικού τύπου, πλήρες, σκέτο',
  'chilli flavouring':'Aroma de chili','flavor free yogurt':'Yaourt sans arôme',
  'milk 1,5%':'Lait 1,5 %',
 };
 assert.deepEqual(reuseSourceCapitalisation(cache,[
  'yoghurt greek whole milk plain','chili flavoring','flavour free yoghurt',
  'yogurt greek low fat milk plain','flavour yoghurt','milk 15%',
  'milk, cream','cream, milk',
 ]),{
  'yoghurt greek whole milk plain':'Γιαούρτι ελληνικού τύπου, πλήρες, σκέτο',
  'chili flavoring':'Aroma de chili','flavour free yoghurt':'Yaourt sans arôme',
 });
 assert.deepEqual(reuseSourceCapitalisation({'yogurt':'A','yoghurt':'B'},['YOGHURT']),{});
});
