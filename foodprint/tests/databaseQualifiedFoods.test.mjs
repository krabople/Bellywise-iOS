import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {splitFoodDescription,qualifiedFoodCatalogue,usesWholeLabel,checkWholeLabels} from '../scripts/database-qualified-foods.mjs';

test('dried fruit process fields retain treatment, uncooked state, moisture and sugar addition separately',async()=>{
 const spec=JSON.parse(await fs.readFile('localization/database/qualified-foods.json','utf8'));
 const inventory=JSON.parse(await fs.readFile('localization/database/inventory.json','utf8'));
 const sources=['Peaches, dried, sulfured, uncooked','Peaches, dried, sulfured, stewed, without added sugar','Apricots, dehydrated (low-moisture), sulfured, uncooked','Apples, dried, sulfured, stewed, with added sugar','Peaches, dried, sulfured, unreviewed residual amount'];
 const rows=sources.map((source,n)=>({key:`m:fruit-process${n}`,kind:'meal',source,aliasSources:{}}));
 const baseIds=new Set(Object.values(spec.foods).map(r=>r.baseRecord));
 const fixtureBases=inventory.rows.filter(r=>r.kind==='ingredient'||baseIds.has(r.key));
 const bases=Object.fromEntries(fixtureBases.map(r=>[r.key,`ROOT_${r.key}`]));
 const headwords=new Map([...new Set(Object.values(spec.foods).map(r=>r.baseHeadword).filter(Boolean))].map(word=>[word,[`HEAD_${word}`]]));
 for(const[lang,terms]of Object.entries(spec.translations)){
  const labels=qualifiedFoodCatalogue({rows:[...fixtureBases,...rows]},spec,lang,bases,headwords);
  for(const term of ['dried','sulphurTreated','uncookedState'])assert.ok(labels['m:fruit-process0']?.label.includes(terms[term]),lang+term);
  for(const term of ['sulphurTreated','stewed','noSugarAdded'])assert.ok(labels['m:fruit-process1']?.label.includes(terms[term]),lang+term);
  for(const term of ['dehydratedForm','lowMoistureState','sulphurTreated','uncookedState'])assert.ok(labels['m:fruit-process2']?.label.includes(terms[term]),lang+term);
  assert.ok(labels['m:fruit-process3']?.label.includes(terms.sugarAdded),lang);
  assert.notEqual(terms.noSugarAdded,terms.sugarFree,lang);
  assert.equal(labels['m:fruit-process4'],undefined);
 }
});

test('flour grade fields retain bleaching, intended use and the exact stated protein percentage',async()=>{
 const spec=JSON.parse(await fs.readFile('localization/database/qualified-foods.json','utf8'));
 const inventory=JSON.parse(await fs.readFile('localization/database/inventory.json','utf8'));
 const sources=['Wheat flour, white, all-purpose, enriched, bleached','Wheat flour, white (industrial), 10% protein, unbleached, enriched','Wheat flour, white, self-rising','Wheat flour, white (industrial), 99% protein, unbleached'];
 const rows=sources.map((source,n)=>({key:`m:flour-grade${n}`,kind:'meal',source,aliasSources:{}}));
 const baseIds=new Set(Object.values(spec.foods).map(r=>r.baseRecord));
 const fixtureBases=inventory.rows.filter(r=>r.kind==='ingredient'||baseIds.has(r.key));
 const bases=Object.fromEntries(fixtureBases.map(r=>[r.key,`ROOT_${r.key}`]));
 const headwords=new Map([...new Set(Object.values(spec.foods).map(r=>r.baseHeadword).filter(Boolean))].map(word=>[word,[`HEAD_${word}`]]));
 for(const[lang,terms]of Object.entries(spec.translations)){
  const labels=qualifiedFoodCatalogue({rows:[...fixtureBases,...rows]},spec,lang,bases,headwords);
  for(const term of ['allPurposeFlour','bleachedFlour','enriched'])assert.ok(labels['m:flour-grade0']?.label.includes(terms[term]),lang+term);
  for(const term of ['industrialFlourUse','proteinContent','unbleachedFlour','enriched'])assert.ok(labels['m:flour-grade1']?.label.includes(terms[term]),lang+term);
  assert.ok(labels['m:flour-grade1']?.label.includes('10%'),lang);
  assert.ok(labels['m:flour-grade2']?.label.includes(terms.selfRisingFlour),lang);
  assert.notEqual(terms.bleachedFlour,terms.unbleachedFlour,lang);
  assert.equal(labels['m:flour-grade3'],undefined,'Only percentages actually reviewed in the source are registered');
 }
});

test('fruit packing keeps syrup categories, water and skin presence distinct',async()=>{
 const spec=JSON.parse(await fs.readFile('localization/database/qualified-foods.json','utf8'));
 const inventory=JSON.parse(await fs.readFile('localization/database/inventory.json','utf8'));
 const sources=['Peaches, canned, light syrup pack','Peaches, canned, extra heavy syrup pack','Apricots, canned, water pack, with skin, solids and liquids','Pears, canned, extra light syrup pack','Peaches, canned, unreviewed syrup'];
 const rows=sources.map((source,n)=>({key:`m:fruit-packing${n}`,kind:'meal',source,aliasSources:{}}));
 const baseIds=new Set(Object.values(spec.foods).map(r=>r.baseRecord));
 const fixtureBases=inventory.rows.filter(r=>r.kind==='ingredient'||baseIds.has(r.key));
 const bases=Object.fromEntries(fixtureBases.map(r=>[r.key,`ROOT_${r.key}`]));
 const headwords=new Map([...new Set(Object.values(spec.foods).map(r=>r.baseHeadword).filter(Boolean))].map(word=>[word,[`HEAD_${word}`]]));
 for(const[lang,terms]of Object.entries(spec.translations)){
  const labels=qualifiedFoodCatalogue({rows:[...fixtureBases,...rows]},spec,lang,bases,headwords);
  assert.ok(labels['m:fruit-packing0']?.label.includes(terms.packedInLightSyrup),lang);
  assert.ok(labels['m:fruit-packing1']?.label.includes(terms.packedInExtraHeavySyrup),lang);
  for(const term of ['packedInWater','withSkinPresent','solidsAndLiquids'])assert.ok(labels['m:fruit-packing2']?.label.includes(terms[term]),lang+term);
  assert.ok(labels['m:fruit-packing3']?.label.includes(terms.packedInExtraLightSyrup),lang);
  assert.notEqual(terms.packedInLightSyrup,terms.packedInExtraHeavySyrup,lang);assert.notEqual(terms.packedInLightSyrup,terms.packedInExtraLightSyrup,lang);
  assert.equal(labels['m:fruit-packing4'],undefined);
 }
 assert.equal(spec.foods.apricots.facets['with skin'],'withSkinPresent');
 assert.notEqual(spec.foods.apricots.facets['with skin'],'skinEaten');
});

test('whole meal bases retain food identity and never render with an untranslated base or unknown recipe',async()=>{
 const spec=JSON.parse(await fs.readFile('localization/database/qualified-foods.json','utf8'));
 const inventory=JSON.parse(await fs.readFile('localization/database/inventory.json','utf8'));
 const sources=['Ham, canned','Doughnut, NFS','Peanut butter, reduced fat','Quesadilla, NFS','Ham, unreviewed recipe','Peanut butter, lower sodium and lower sugar'];
 const rows=sources.map((source,n)=>({key:`m:whole-base${n}`,kind:'meal',source,aliasSources:{}}));
 const baseIds=new Set(Object.values(spec.foods).map(r=>r.baseRecord));
 const fixtureBases=inventory.rows.filter(r=>r.kind==='ingredient'||baseIds.has(r.key));
 const bases=Object.fromEntries(fixtureBases.map(r=>[r.key,`ROOT_${r.key}`]));
 const headwords=new Map([...new Set(Object.values(spec.foods).map(r=>r.baseHeadword).filter(Boolean))].map(word=>[word,[`HEAD_${word}`]]));
 for(const lang of Object.keys(spec.translations)){
  const labels=qualifiedFoodCatalogue({rows:[...fixtureBases,...rows]},spec,lang,bases,headwords);
  for(const[n,key]of ['m:ham','m:doughnut','m:peanut butter','m:quesadilla'].entries())assert.ok(labels[`m:whole-base${n}`]?.label.startsWith(`ROOT_${key}`),lang+key);
  assert.equal(labels['m:whole-base4'],undefined);assert.equal(labels['m:whole-base5'],undefined,'A mixed nutrition phrase must not be partly translated');
  const missingBase={...bases};delete missingBase['m:peanut butter'];
  assert.equal(qualifiedFoodCatalogue({rows:[...fixtureBases,...rows]},spec,lang,missingBase,headwords)['m:whole-base2'],undefined);
 }
});

test('reviewed plural catalogue headings preserve the whole food and reject unknown qualifiers',async()=>{
 const spec=JSON.parse(await fs.readFile('localization/database/qualified-foods.json','utf8'));
 const inventory=JSON.parse(await fs.readFile('localization/database/inventory.json','utf8'));
 const sources=['Apple, raw','Apples, raw','Peach, canned','Peaches, canned','Fig, raw','Figs, raw','Apples, unreviewed cultivar'];
 const rows=sources.map((source,n)=>({key:`m:plural-heading${n}`,kind:'meal',source,aliasSources:{}}));
 const baseIds=new Set(Object.values(spec.foods).map(r=>r.baseRecord));
 const fixtureBases=inventory.rows.filter(r=>r.kind==='ingredient'||baseIds.has(r.key));
 const bases=Object.fromEntries(fixtureBases.map(r=>[r.key,`ROOT_${r.key}`]));
 const headwords=new Map([...new Set(Object.values(spec.foods).map(r=>r.baseHeadword).filter(Boolean))].map(word=>[word,[`HEAD_${word}`]]));
 for(const lang of Object.keys(spec.translations)){
  const labels=qualifiedFoodCatalogue({rows:[...fixtureBases,...rows]},spec,lang,bases,headwords);
  for(const n of [0,2,4]){assert.ok(labels[`m:plural-heading${n}`],lang);assert.equal(labels[`m:plural-heading${n}`].label,labels[`m:plural-heading${n+1}`]?.label,lang);}
  assert.equal(labels['m:plural-heading6'],undefined);
 }
 assert.equal(spec.foods.peppers,undefined,'Ambiguous pepper headings require their own explicit review');
});

test('pork chop cuts retain distinct cut names and explicit raw, bone and lean qualifiers',async()=>{
 const spec=JSON.parse(await fs.readFile('localization/database/qualified-foods.json','utf8'));
 const inventory=JSON.parse(await fs.readFile('localization/database/inventory.json','utf8'));
 const sources=['Pork, fresh, loin, top loin (chops), boneless, separable lean and fat, raw','Pork, fresh, loin, center loin (chops), bone-in, raw','Pork, fresh, loin, center rib (chops), bone-in, raw','Pork loin, backribs, lean only, cooked-roasted','Pork, fresh, loin, unreviewed cut, raw'];
 const rows=sources.map((source,n)=>({key:`m:cut-review${n}`,kind:'meal',source,aliasSources:{}}));
 const baseIds=new Set(Object.values(spec.foods).map(r=>r.baseRecord));
 const fixtureBases=inventory.rows.filter(r=>r.kind==='ingredient'||baseIds.has(r.key));
 const bases=Object.fromEntries(fixtureBases.map(r=>[r.key,`ROOT_${r.key}`]));
 const headwords=new Map([...new Set(Object.values(spec.foods).map(r=>r.baseHeadword).filter(Boolean))].map(word=>[word,[`HEAD_${word}`]]));
 for(const[lang,terms]of Object.entries(spec.translations)){
  const labels=qualifiedFoodCatalogue({rows:[...fixtureBases,...rows]},spec,lang,bases,headwords);
  for(const[n,term]of ['porkTopLoinChops','porkCenterLoinChops','porkCenterRibChops'].entries()){
   assert.ok(labels[`m:cut-review${n}`]?.label.includes(terms[term]),lang+term);
   assert.ok(labels[`m:cut-review${n}`]?.label.includes(terms.raw),lang);
  }
  assert.notEqual(labels['m:cut-review1'].label,labels['m:cut-review2'].label,lang);
  const ribs=labels['m:cut-review3']?.label;
  for(const term of ['backRibsCut','leanOnly','cooked','roasted'])assert.ok(ribs?.includes(terms[term]),lang+term);
  assert.equal(labels['m:cut-review4'],undefined,'Unknown cut must remain untranslated');
 }
 assert.notEqual(spec.foods.pork.facets['top loin (chops)'],spec.foods.beef.facets['top loin']);
});

test('fudge and peanut butter keep whole food types while plant-drink sweetness remains explicit',async()=>{
 const spec=JSON.parse(await fs.readFile('localization/database/qualified-foods.json','utf8'));
 const inventory=JSON.parse(await fs.readFile('localization/database/inventory.json','utf8'));
 const sources=['Candies, fudge, peanut butter, prepared-from-recipe','Beverages, rice milk, unsweetened','Beverages, almond milk, sweetened','Beverages, almond milk, unsweetened','Candies, fudge, unreviewed additive'];
 const rows=sources.map((source,n)=>({key:`m:whole-food${n}`,kind:'meal',source,aliasSources:{}}));
 const baseIds=new Set(Object.values(spec.foods).map(r=>r.baseRecord));
 const fixtureBases=inventory.rows.filter(r=>r.kind==='ingredient'||baseIds.has(r.key));
 const bases=Object.fromEntries(fixtureBases.map(r=>[r.key,`ROOT_${r.key}`]));
 const headwords=new Map([...new Set(Object.values(spec.foods).map(r=>r.baseHeadword).filter(Boolean))].map(word=>[word,[`HEAD_${word}`]]));
 for(const[lang,terms]of Object.entries(spec.translations)){
  const labels=qualifiedFoodCatalogue({rows:[...fixtureBases,...rows]},spec,lang,bases,headwords);
  const fudge=labels['m:whole-food0']?.label;assert.ok(fudge?.startsWith(terms.fudgeConfectionery),lang);assert.ok(fudge.includes(terms.peanutButterFood),lang);assert.ok(fudge.includes(terms.fromRecipe),lang);
  assert.ok(labels['m:whole-food1']?.label.includes(terms.unsweetened),lang);assert.ok(labels['m:whole-food2']?.label.includes(terms.sweetened),lang);assert.ok(labels['m:whole-food3']?.label.includes(terms.unsweetened),lang);
  assert.notEqual(terms.unsweetened,terms.sugarFree,lang);
  assert.equal(labels['m:whole-food4'],undefined,'An unknown fudge additive must not disappear');
 }
});

test('reference form and fat percentage keep the food while whole wheat retains its grain identity',async()=>{
 const spec=JSON.parse(await fs.readFile('localization/database/qualified-foods.json','utf8'));
 const inventory=JSON.parse(await fs.readFile('localization/database/inventory.json','utf8'));
 const sources=['Margarine, regular, 80% fat, composite, stick, with salt, with added vitamin D','Margarine, tub','Crackers, whole-wheat','Cereals, cooked with water, made with milk','Butter, stick','Margarine, stick, unreviewed portion'];
 const rows=sources.map((source,n)=>({key:`m:reference-form${n}`,kind:'meal',source,aliasSources:{}}));
 const baseIds=new Set(Object.values(spec.foods).map(r=>r.baseRecord));
 const fixtureBases=inventory.rows.filter(r=>r.kind==='ingredient'||baseIds.has(r.key));
 const bases=Object.fromEntries(fixtureBases.map(r=>[r.key,`ROOT_${r.key}`]));
 const headwords=new Map([...new Set(Object.values(spec.foods).map(r=>r.baseHeadword).filter(Boolean))].map(word=>[word,[`HEAD_${word}`]]));
 for(const[lang,terms]of Object.entries(spec.translations)){
  const labels=qualifiedFoodCatalogue({rows:[...fixtureBases,...rows]},spec,lang,bases,headwords);
  const fat=labels['m:reference-form0']?.label;for(const value of ['80%',terms.compositeReference,terms.stickProductForm,terms.withSalt,terms.addedVitaminD])assert.ok(fat?.includes(value),lang);
  assert.ok(!fat.startsWith('ROOT_i:off-fat'),'A proportioned component must not replace the margarine food');
  assert.ok(labels['m:reference-form1']?.label.includes(terms.tubProductForm),lang);
  const wheat=labels['m:reference-form2']?.label;assert.ok(wheat?.includes('ROOT_i:wheat'),lang);assert.ok(wheat.includes(terms.wholeGrain),lang);
  const water=labels['m:reference-form3']?.label;for(const value of [terms.cooked,terms.preparedWithWater,'ROOT_i:milk'])assert.ok(water?.includes(value),lang);
  assert.ok(labels['m:reference-form4']?.label.includes(terms.stickProductForm),lang);assert.equal(labels['m:reference-form5'],undefined,'Unreviewed portion information must remain held');
 }
 assert.notEqual(spec.foods.fish.facets.stick,'stickProductForm','Fish sticks are a food type, not merely a stick-shaped fish');
});

test('layered potato type and wild/poultry descriptors keep all parts without adding a recipe',async()=>{
 const spec=JSON.parse(await fs.readFile('localization/database/qualified-foods.json','utf8'));
 const inventory=JSON.parse(await fs.readFile('localization/database/inventory.json','utf8'));
 const sources=['Potato, scalloped, from dry mix','Goose, wild, roasted','Blueberries, wild, raw','Lamb, cooked, slow roasted','Chicken, skin only, raw','Chicken, meat and skin and giblets and neck, raw','Turkey, giblets, cooked','Potato, scalloped, unreviewed sauce'];
 const rows=sources.map((source,n)=>({key:`m:form-class${n}`,kind:'meal',source,aliasSources:{}}));
 const baseIds=new Set(Object.values(spec.foods).map(r=>r.baseRecord));
 const fixtureBases=inventory.rows.filter(r=>r.kind==='ingredient'||baseIds.has(r.key));
 const bases=Object.fromEntries(fixtureBases.map(r=>[r.key,`ROOT_${r.key}`]));
 const headwords=new Map([...new Set(Object.values(spec.foods).map(r=>r.baseHeadword).filter(Boolean))].map(word=>[word,[`HEAD_${word}`]]));
 for(const[lang,terms]of Object.entries(spec.translations)){
  const labels=qualifiedFoodCatalogue({rows:[...fixtureBases,...rows]},spec,lang,bases,headwords);
  assert.ok(labels['m:form-class0']?.label.startsWith(terms.scallopedPotatoType),lang);assert.ok(labels['m:form-class0']?.label.includes(terms.fromDryMix),lang);
  assert.ok(labels['m:form-class1']?.label.includes(terms.wildAnimal),lang);assert.ok(labels['m:form-class2']?.label.includes(terms.wildPlant),lang);
  assert.ok(labels['m:form-class3']?.label.includes(terms.slowRoasted),lang);assert.ok(labels['m:form-class4']?.label.includes(terms.poultrySkinOnly),lang);
  const whole=labels['m:form-class5']?.label;for(const term of [terms.meatAndSkin,terms.poultryGiblets,terms.neck,terms.raw])assert.ok(whole?.includes(term),lang);
  assert.ok(labels['m:form-class6']?.label.includes(terms.poultryGiblets),lang);assert.equal(labels['m:form-class7'],undefined,'An unreviewed sauce recipe must not disappear');
 }
 assert.notEqual(spec.foods.goose.facets.wild,spec.foods.blueberries.facets.wild);
 assert.notEqual(spec.foods.chicken.facets['skin only'],spec.foods.potatoes.facets['skin only']);
});

test('ripeness, dehydration and poultry classes remain distinct from cooked states and selected nutrients',async()=>{
 const spec=JSON.parse(await fs.readFile('localization/database/qualified-foods.json','utf8'));
 const inventory=JSON.parse(await fs.readFile('localization/database/inventory.json','utf8'));
 const sources=['Tomatoes, red, ripe, cooked','Potatoes, dehydrated','Soup, chunky','Cereals, oats, fortified','Chicken, roasting, raw','Chicken, stewing, cooked, stewed','Soup, chunky, unreviewed ingredient','Rice, roasting'];
 const rows=sources.map((source,n)=>({key:`m:food-state${n}`,kind:'meal',source,aliasSources:{}}));
 const baseIds=new Set(Object.values(spec.foods).map(r=>r.baseRecord));
 const fixtureBases=inventory.rows.filter(r=>r.kind==='ingredient'||baseIds.has(r.key));
 const bases=Object.fromEntries(fixtureBases.map(r=>[r.key,`ROOT_${r.key}`]));
 const headwords=new Map([...new Set(Object.values(spec.foods).map(r=>r.baseHeadword).filter(Boolean))].map(word=>[word,[`HEAD_${word}`]]));
 for(const[lang,terms]of Object.entries(spec.translations)){
  const labels=qualifiedFoodCatalogue({rows:[...fixtureBases,...rows]},spec,lang,bases,headwords);
  assert.ok(labels['m:food-state0']?.label.includes(terms.ripeFruit),lang);assert.ok(labels['m:food-state0']?.label.includes(terms.cooked),lang);
  assert.ok(labels['m:food-state1']?.label.includes(terms.dehydratedForm),lang);assert.ok(labels['m:food-state2']?.label.includes(terms.chunkyTexture),lang);
  const fortified=labels['m:food-state3']?.label;assert.ok(fortified?.includes(terms.nutrientFortified),lang);assert.ok(!fortified.includes(terms.proteinFortified),lang);
  const roasting=labels['m:food-state4']?.label;assert.ok(roasting?.includes(terms.roastingBirdType),lang);assert.ok(roasting.includes(terms.raw),lang);
  const stewing=labels['m:food-state5']?.label;assert.ok(stewing?.includes(terms.stewingBirdType),lang);assert.ok(stewing.includes(terms.stewed),lang);
  assert.equal(labels['m:food-state6'],undefined,'Chunky texture cannot erase an unknown ingredient');assert.equal(labels['m:food-state7'],undefined,'Roasting poultry class must not apply to rice');
 }
});

test('rice sauce alternatives and vegetable lists retain every choice and the no-potato exclusion',async()=>{
 const spec=JSON.parse(await fs.readFile('localization/database/qualified-foods.json','utf8'));
 const inventory=JSON.parse(await fs.readFile('localization/database/inventory.json','utf8'));
 const sources=['Rice, white, with cheese and/or cream based sauce, no added fat','Rice, white, with carrots and tomatoes and/or tomato-based sauce','Rice, white, with dark green vegetables and tomatoes and/or tomato-based sauce','Rice, white, with other vegetables','Beef, tofu, and vegetables including carrots, broccoli, and/or dark-green leafy; no potatoes, soy-based sauce','Pork, tofu, and vegetables, excluding carrots, broccoli, and dark-green leafy; no potatoes, soy-based sauce','Rice, white, with soy-based sauce, unreviewed recipe'];
 const rows=sources.map((source,n)=>({key:`m:rice-choice${n}`,kind:'meal',source,aliasSources:{}}));
 const baseIds=new Set(Object.values(spec.foods).map(r=>r.baseRecord));
 const fixtureBases=inventory.rows.filter(r=>r.kind==='ingredient'||baseIds.has(r.key));
 const bases=Object.fromEntries(fixtureBases.map(r=>[r.key,`ROOT_${r.key}`]));
 const headwords=new Map([...new Set(Object.values(spec.foods).map(r=>r.baseHeadword).filter(Boolean))].map(word=>[word,[`HEAD_${word}`]]));
 for(const[lang,terms]of Object.entries(spec.translations)){
  const labels=qualifiedFoodCatalogue({rows:[...fixtureBases,...rows]},spec,lang,bases,headwords);
  assert.ok(labels['m:rice-choice0']?.label.includes(terms.cheeseAndOrCreamSauce),lang);assert.ok(labels['m:rice-choice0']?.label.includes(terms.noAddedFat),lang);
  const carrots=labels['m:rice-choice1']?.label;assert.ok(carrots?.includes('ROOT_i:carrot'),lang);assert.ok(carrots.includes(terms.tomatoesAndOrTomatoSauce),lang);
  assert.ok(labels['m:rice-choice2']?.label.includes(terms.darkGreenVegetables),lang);assert.ok(labels['m:rice-choice2']?.label.includes(terms.tomatoesAndOrTomatoSauce),lang);
  assert.ok(labels['m:rice-choice3']?.label.includes(terms.otherVegetables),lang);
  for(const n of [4,5]){const label=labels[`m:rice-choice${n}`]?.label;assert.ok(label?.includes(terms.withoutPotatoes),lang);assert.ok(label.includes(terms.soyBasedSauce),lang);}
  assert.ok(labels['m:rice-choice4']?.label.includes(terms.mixedVegetablesInclude),lang);assert.ok(labels['m:rice-choice5']?.label.includes(terms.mixedVegetablesExclude),lang);
  assert.equal(labels['m:rice-choice6'],undefined,'Unreviewed sauce recipes must not disappear');
 }
});

test('vegetable flesh and peel remain distinct without being used for fish or poultry skin',async()=>{
 const spec=JSON.parse(await fs.readFile('localization/database/qualified-foods.json','utf8'));
 const inventory=JSON.parse(await fs.readFile('localization/database/inventory.json','utf8'));
 const sources=['Potatoes, flesh, raw','Potatoes, flesh and skin, boiled','Potatoes, baked, skin only, with salt','Squash, summer, zucchini, includes skin, raw','Potatoes, flesh, unreviewed sorting'];
 const rows=sources.map((source,n)=>({key:`m:vegetable-part${n}`,kind:'meal',source,aliasSources:{}}));
 const baseIds=new Set(Object.values(spec.foods).map(r=>r.baseRecord));
 const fixtureBases=inventory.rows.filter(r=>r.kind==='ingredient'||baseIds.has(r.key));
 const bases=Object.fromEntries(fixtureBases.map(r=>[r.key,`ROOT_${r.key}`]));
 const headwords=new Map([...new Set(Object.values(spec.foods).map(r=>r.baseHeadword).filter(Boolean))].map(word=>[word,[`HEAD_${word}`]]));
 for(const[lang,terms]of Object.entries(spec.translations)){
  const labels=qualifiedFoodCatalogue({rows:[...fixtureBases,...rows]},spec,lang,bases,headwords);
  ['vegetableFlesh','vegetableFleshAndPeel','vegetablePeelOnly','includesVegetablePeel'].forEach((term,n)=>assert.ok(labels[`m:vegetable-part${n}`]?.label.includes(terms[term]),`${lang}: ${term}`));
  assert.ok(labels['m:vegetable-part2']?.label.includes(terms.baked),lang);assert.ok(labels['m:vegetable-part2']?.label.includes(terms.withSalt),lang);
  assert.equal(labels['m:vegetable-part4'],undefined,'Unreviewed sorting details must not disappear');
 }
 assert.notEqual(spec.foods.chicken.facets['skin only'],'vegetablePeelOnly');
 assert.notEqual(spec.foods['fish, herring'].facets.flesh,'vegetableFlesh');
});

test('cheese, dressing and frosting exclusions keep other ingredients and preparation context',async()=>{
 const spec=JSON.parse(await fs.readFile('localization/database/qualified-foods.json','utf8'));
 const inventory=JSON.parse(await fs.readFile('localization/database/inventory.json','utf8'));
 const sources=['Taco, meat, no cheese, made with milk','Lettuce, no dressing','Roll, sweet, no frosting','Roll, sweet, frosted','Cake, prepared from recipe without frosting','Roll, frosted, unreviewed topping','Coffee, no frosting'];
 const rows=sources.map((source,n)=>({key:`m:topping-context${n}`,kind:'meal',source,aliasSources:{}}));
 const baseIds=new Set(Object.values(spec.foods).map(r=>r.baseRecord));
 const fixtureBases=inventory.rows.filter(r=>r.kind==='ingredient'||baseIds.has(r.key));
 const bases=Object.fromEntries(fixtureBases.map(r=>[r.key,`ROOT_${r.key}`]));
 const headwords=new Map([...new Set(Object.values(spec.foods).map(r=>r.baseHeadword).filter(Boolean))].map(word=>[word,[`HEAD_${word}`]]));
 for(const[lang,terms]of Object.entries(spec.translations)){
  const labels=qualifiedFoodCatalogue({rows:[...fixtureBases,...rows]},spec,lang,bases,headwords);
  const taco=labels['m:topping-context0']?.label;assert.ok(taco?.includes(terms.withoutCheese),lang);assert.ok(taco.includes('ROOT_i:milk'),lang);
  assert.ok(labels['m:topping-context1']?.label.includes(terms.withoutSaladDressing),lang);
  assert.ok(labels['m:topping-context2']?.label.includes(terms.withoutFrosting),lang);assert.ok(labels['m:topping-context2']?.label.includes(terms.sweetTaste),lang);
  assert.ok(labels['m:topping-context3']?.label.includes(terms.withFrosting),lang);
  assert.ok(labels['m:topping-context4']?.label.includes(terms.withoutFrosting),lang);assert.ok(labels['m:topping-context4']?.label.includes(terms.fromRecipe),lang);
  assert.equal(labels['m:topping-context5'],undefined,'Unknown toppings must not disappear');assert.equal(labels['m:topping-context6'],undefined,'Dessert captions must not apply to unreviewed drink families');
 }
});

test('plain catalogue components keep food identities and do not assign a species to generic meat',async()=>{
 const spec=JSON.parse(await fs.readFile('localization/database/qualified-foods.json','utf8'));
 const inventory=JSON.parse(await fs.readFile('localization/database/inventory.json','utf8'));
 const cases=[['Crackers, wheat, reduced sodium','i:wheat'],['Noodles, egg, dry, enriched','i:egg'],['Sausage, beef','i:beef'],['Soup, turkey','i:turkey'],['Taco, meat','i:off-meat'],['Muffins, corn','i:maize'],['Bread, vegetable','i:off-vegetable'],['Pudding, tapioca','i:tapioca'],['Cereals, oats','i:oats']];
 const rows=[...cases.map(([source],n)=>({key:`m:plain-component${n}`,kind:'meal',source,aliasSources:{}})),{key:'m:unknown-component',kind:'meal',source:'Crackers, wheat, unreviewed grain blend',aliasSources:{}}];
 const baseIds=new Set(Object.values(spec.foods).map(r=>r.baseRecord));
 const fixtureBases=inventory.rows.filter(r=>r.kind==='ingredient'||baseIds.has(r.key));
 const bases=Object.fromEntries(fixtureBases.map(r=>[r.key,`ROOT_${r.key}`]));
 const headwords=new Map([...new Set(Object.values(spec.foods).map(r=>r.baseHeadword).filter(Boolean))].map(word=>[word,[`HEAD_${word}`]]));
 for(const lang of Object.keys(spec.translations)){
  const labels=qualifiedFoodCatalogue({rows:[...fixtureBases,...rows]},spec,lang,bases,headwords);
  cases.forEach(([,key],n)=>assert.ok(labels[`m:plain-component${n}`]?.label.includes(`ROOT_${key}`),`${lang}: ${cases[n][0]}`));
  assert.equal(labels['m:unknown-component'],undefined,'An unreviewed grain blend must not be omitted');
 }
 assert.notEqual(spec.foods['fish, lingcod'].facets.meat?.ingredientRecord,'i:off-meat');
});

test('Alaska Native category keeps raw state and Australian Wagyu keeps the stated origin',async()=>{
 const spec=JSON.parse(await fs.readFile('localization/database/qualified-foods.json','utf8'));
 const inventory=JSON.parse(await fs.readFile('localization/database/inventory.json','utf8'));
 const sources=['Moose, meat, raw (Alaska Native)','Beef, Australian, imported, Wagyu, raw','Rice, raw (Alaska Native)','Beef, Wagyu, unreviewed grade'];
 const rows=sources.map((source,n)=>({key:`m:source-category${n}`,kind:'meal',source,aliasSources:{}}));
 const bases=Object.fromEntries(inventory.rows.filter(r=>r.kind==='ingredient').map(r=>[r.key,`ROOT_${r.key}`]));
 const headwords=new Map([...new Set(Object.values(spec.foods).map(r=>r.baseHeadword).filter(Boolean))].map(word=>[word,[`HEAD_${word}`]]));
 for(const[lang,terms]of Object.entries(spec.translations)){
  const labels=qualifiedFoodCatalogue({rows:[...inventory.rows.filter(r=>r.kind==='ingredient'),...rows]},spec,lang,bases,headwords);
  const alaska=labels['m:source-category0']?.label;assert.ok(alaska?.includes(terms.raw),lang);assert.ok(alaska.includes(terms.alaskaNativeFoodCategory),lang);
  const wagyu=labels['m:source-category1']?.label;for(const term of [terms.wagyuType,terms.australian,terms.imported,terms.raw])assert.ok(wagyu?.includes(term),lang);
  assert.equal(labels['m:source-category2'],undefined,'An Alaska food-category caption must not expand to unreviewed families');
  assert.equal(labels['m:source-category3'],undefined,'No unknown Wagyu grade may be inferred or omitted');
 }
});

test('food source captions preserve school classification, fast-food source and rotisserie BBQ style',async()=>{
 const spec=JSON.parse(await fs.readFile('localization/database/qualified-foods.json','utf8'));
 const inventory=JSON.parse(await fs.readFile('localization/database/inventory.json','utf8'));
 const sources=['Chicken thigh, from fast food','Pizza, from school lunch','Waffle, school','Chicken, rotisserie, BBQ','Chicken, BBQ, unreviewed sauce','Coffee, school'];
 const rows=sources.map((source,n)=>({key:`m:food-source${n}`,kind:'meal',source,aliasSources:{}}));
 const fixtureBases=inventory.rows.filter(r=>r.kind==='ingredient'||r.key==='m:pizza');
 const bases=Object.fromEntries(fixtureBases.map(r=>[r.key,`ROOT_${r.key}`]));
 const headwords=new Map([...new Set(Object.values(spec.foods).map(r=>r.baseHeadword).filter(Boolean))].map(word=>[word,[`HEAD_${word}`]]));
 for(const[lang,terms]of Object.entries(spec.translations)){
  const labels=qualifiedFoodCatalogue({rows:[...fixtureBases,...rows]},spec,lang,bases,headwords);
  ['fromFastFood','fromSchoolLunch','schoolVariant','bbqStyle'].forEach((term,n)=>assert.ok(labels[`m:food-source${n}`]?.label.includes(terms[term]),`${lang}: ${term}`));
  assert.ok(labels['m:food-source3']?.label.includes(terms.rotisserie),lang);
  assert.equal(labels['m:food-source4'],undefined,'An unspecified BBQ sauce must not be invented or discarded');
  assert.equal(labels['m:food-source5'],undefined,'School classification must not extend to unreviewed families');
 }
});

test('relative sugar reduction and light salting do not become sugar-free or low-sodium claims',async()=>{
 const spec=JSON.parse(await fs.readFile('localization/database/qualified-foods.json','utf8'));
 const inventory=JSON.parse(await fs.readFile('localization/database/inventory.json','utf8'));
 const sources=['Cookie, reduced sugar','Cookie, sugar free','Peanuts, lightly salted','Peanuts, lightly salted, unreviewed sodium amount'];
 const rows=sources.map((source,n)=>({key:`m:relative-claim${n}`,kind:'meal',source,aliasSources:{}}));
 const bases=Object.fromEntries(inventory.rows.filter(r=>r.kind==='ingredient').map(r=>[r.key,`ROOT_${r.key}`]));
 const headwords=new Map([...new Set(Object.values(spec.foods).map(r=>r.baseHeadword).filter(Boolean))].map(word=>[word,[`HEAD_${word}`]]));
 for(const[lang,terms]of Object.entries(spec.translations)){
  const labels=qualifiedFoodCatalogue({rows:[...inventory.rows.filter(r=>r.kind==='ingredient'),...rows]},spec,lang,bases,headwords);
  const reduced=labels['m:relative-claim0']?.label;assert.ok(reduced?.includes(terms.reducedSugar),lang);
  assert.notEqual(terms.reducedSugar,terms.sugarFree,lang);assert.ok(labels['m:relative-claim1']?.label.includes(terms.sugarFree),lang);
  const salted=labels['m:relative-claim2']?.label;assert.ok(salted?.includes(terms.lightlySalted),lang);assert.ok(!salted.includes(terms.lowSodium),lang);
  assert.equal(labels['m:relative-claim3'],undefined,'An unreviewed sodium amount must not disappear');
 }
});

test('fruit packing and corn forms preserve contents while refrigerated dough keeps baking state',async()=>{
 const spec=JSON.parse(await fs.readFile('localization/database/qualified-foods.json','utf8'));
 const inventory=JSON.parse(await fs.readFile('localization/database/inventory.json','utf8'));
 const sources=['Orange, canned, juice pack','Pineapple, canned, heavy syrup pack','Corn, canned, vacuum pack','Corn, whole kernel','Cookies, peanut butter, refrigerated dough, baked','Corn, whole kernel, unreviewed preservative','Coffee, heavy syrup pack'];
 const rows=sources.map((source,n)=>({key:`m:packing-field${n}`,kind:'meal',source,aliasSources:{}}));
 const bases=Object.fromEntries(inventory.rows.filter(r=>r.kind==='ingredient').map(r=>[r.key,`ROOT_${r.key}`]));
 const headwords=new Map([...new Set(Object.values(spec.foods).map(r=>r.baseHeadword).filter(Boolean))].map(word=>[word,[`HEAD_${word}`]]));
 for(const[lang,terms]of Object.entries(spec.translations)){
  const labels=qualifiedFoodCatalogue({rows:[...inventory.rows.filter(r=>r.kind==='ingredient'),...rows]},spec,lang,bases,headwords);
  ['packedInJuice','packedInHeavySyrup','vacuumPacked','wholeCornKernels','refrigeratedDough'].forEach((term,n)=>assert.ok(labels[`m:packing-field${n}`]?.label.includes(terms[term]),`${lang}: ${term}`));
  assert.ok(labels['m:packing-field4']?.label.includes(terms.baked),lang);
  assert.equal(labels['m:packing-field5'],undefined,'Unreviewed preservatives must remain unknown');
  assert.equal(labels['m:packing-field6'],undefined,'Fruit packing must not be applied to coffee');
 }
});

test('mocha and cappuccino whole types retain milk choices and refuse conflicting types',async()=>{
 const spec=JSON.parse(await fs.readFile('localization/database/qualified-foods.json','utf8'));
 const inventory=JSON.parse(await fs.readFile('localization/database/inventory.json','utf8'));
 const sources=['Coffee, Cafe Mocha','Coffee, Iced Cafe Mocha','Coffee, Cappuccino','Coffee, Cappuccino, made with non-dairy milk','Coffee, Cappuccino, Cafe Mocha','Coffee, Cafe Mocha, unreviewed syrup'];
 const rows=sources.map((source,n)=>({key:`m:mocha-type${n}`,kind:'meal',source,aliasSources:{}}));
 for(const[lang,terms]of Object.entries(spec.translations)){
  const labels=qualifiedFoodCatalogue({rows:[...inventory.rows.filter(r=>r.kind==='ingredient'),...rows]},spec,lang,{'i:coffee':'COFFEE'});
  for(const[n,term]of ['mochaCoffee','icedMochaCoffee','cappuccinoCoffee'].entries())assert.equal(labels[`m:mocha-type${n}`]?.label,terms[term],lang);
  assert.ok(labels['m:mocha-type3']?.label.includes(terms.madeNonDairyMilk),lang);
  assert.equal(labels['m:mocha-type4'],undefined,'Two distinct whole drink types must not be merged');
  assert.equal(labels['m:mocha-type5'],undefined,'Unknown syrup must not disappear');
 }
});

test('reviewed equivalent fields preserve preparation and maturity across the five scoped families',async()=>{
 const spec=JSON.parse(await fs.readFile('localization/database/qualified-foods.json','utf8'));
 const inventory=JSON.parse(await fs.readFile('localization/database/inventory.json','utf8'));
 const sources=['Peanuts, oil-roasted','Winged beans, mature seeds','Rhubarb, uncooked','Waffle, whole grain','Waffle, fast food / restaurant','Rhubarb, uncooked, unreviewed preservative'];
 const rows=sources.map((source,n)=>({key:`m:equivalent-field${n}`,kind:'meal',source,aliasSources:{}}));
 const bases=Object.fromEntries(inventory.rows.filter(r=>r.kind==='ingredient').map(r=>[r.key,`ROOT_${r.key}`]));
 const headwords=new Map([...new Set(Object.values(spec.foods).map(r=>r.baseHeadword).filter(Boolean))].map(word=>[word,[`HEAD_${word}`]]));
 for(const[lang,terms]of Object.entries(spec.translations)){
  const labels=qualifiedFoodCatalogue({rows:[...inventory.rows.filter(r=>r.kind==='ingredient'),...rows]},spec,lang,bases,headwords);
  ['oilRoasted','matureSeeds','raw','wholeGrain','fromFastFoodRestaurant'].forEach((term,n)=>assert.ok(labels[`m:equivalent-field${n}`]?.label.includes(terms[term]),`${lang}: ${term}`));
  assert.equal(labels['m:equivalent-field5'],undefined,'An unknown preservation claim must not disappear');
 }
});

test('sugar and processing salt claims stay distinct while sandwich biscuits retain their form',async()=>{
 const spec=JSON.parse(await fs.readFile('localization/database/qualified-foods.json','utf8'));
 const inventory=JSON.parse(await fs.readFile('localization/database/inventory.json','utf8'));
 const sources=['Cookie, sugar free','Cookie, unsweetened','Potatoes, salt added in processing','Cookie, sandwich','Crackers, sandwich','Coffee, sandwich','Cookie, sandwich, unreviewed filling'];
 const rows=sources.map((source,n)=>({key:`m:sugar-salt-form${n}`,kind:'meal',source,aliasSources:{}}));
 const bases=Object.fromEntries(inventory.rows.filter(r=>r.kind==='ingredient').map(r=>[r.key,`ROOT_${r.key}`]));
 const headwords=new Map([...new Set(Object.values(spec.foods).map(r=>r.baseHeadword).filter(Boolean))].map(word=>[word,[`HEAD_${word}`]]));
 for(const[lang,terms]of Object.entries(spec.translations)){
  const labels=qualifiedFoodCatalogue({rows:[...inventory.rows.filter(r=>r.kind==='ingredient'),...rows]},spec,lang,bases,headwords);
  assert.ok(labels['m:sugar-salt-form0']?.label.includes(terms.sugarFree),lang);
  assert.ok(labels['m:sugar-salt-form1']?.label.includes(terms.unsweetened),lang);
  assert.notEqual(terms.sugarFree,terms.unsweetened,lang);
  assert.ok(labels['m:sugar-salt-form2']?.label.includes(terms.saltAddedProcessing),lang);
  for(const n of [3,4])assert.ok(labels[`m:sugar-salt-form${n}`]?.label.includes(terms.sandwichBiscuitForm),lang);
  assert.equal(labels['m:sugar-salt-form5'],undefined,'Biscuit sandwich form must not apply to coffee');
  assert.equal(labels['m:sugar-salt-form6'],undefined,'Unknown filling details must remain unknown');
 }
});

test('light variant keeps an unspecified label category without changing colour or poultry anatomy',async()=>{
 const spec=JSON.parse(await fs.readFile('localization/database/qualified-foods.json','utf8'));
 const inventory=JSON.parse(await fs.readFile('localization/database/inventory.json','utf8'));
 const sources=['Sour cream, light','Mayonnaise, light','Coffee, light','Turkey, light meat','Rye flour, light','Fish, tuna, light','Mayonnaise, light, unreviewed reduction claim'];
 const rows=sources.map((source,n)=>({key:`m:light-context${n}`,kind:'meal',source,aliasSources:{}}));
 const bases=Object.fromEntries(inventory.rows.filter(r=>r.kind==='ingredient').map(r=>[r.key,`ROOT_${r.key}`]));
 for(const[lang,terms]of Object.entries(spec.translations)){
  const labels=qualifiedFoodCatalogue({rows:[...inventory.rows.filter(r=>r.kind==='ingredient'),...rows]},spec,lang,bases);
  for(const n of [0,1,2]){const label=labels[`m:light-context${n}`]?.label;assert.ok(label?.includes(terms.lightFoodVariant),lang);assert.ok(!label.includes(terms.fatFree),lang);}
  assert.ok(labels['m:light-context3']?.label.includes(terms.lightMeat),lang);
  assert.ok(!labels['m:light-context3']?.label.includes(terms.lightFoodVariant),lang);
  for(const n of [4,5])assert.ok(!labels[`m:light-context${n}`]?.label.includes(terms.lightFoodVariant),lang);
  assert.equal(labels['m:light-context6'],undefined,'Unknown nutrient reduction claims must not disappear');
 }
 assert.notEqual(spec.foods['rye flour'].facets.light,'lightFoodVariant');
 assert.notEqual(spec.foods.fish.facets.light,'lightFoodVariant');
});

test('coating and moisture methods retain their scope without inventing a recipe or free-from claim',async()=>{
 const spec=JSON.parse(await fs.readFile('localization/database/qualified-foods.json','utf8'));
 const inventory=JSON.parse(await fs.readFile('localization/database/inventory.json','utf8'));
 const sources=['Popcorn, microwave, plain','Chicken fillet, breaded','Beverages, coffee, prepared with water','Mollusks, clam, mixed species, cooked, moist heat','Chicken fillet, breaded, unreviewed grain','Rice, microwave','Mollusks, clam, moist heat, unreviewed temperature','Beverages, coffee, prepared with water, made with milk'];
 const rows=sources.map((source,n)=>({key:`m:moisture-method${n}`,kind:'meal',source,aliasSources:{}}));
 const bases=Object.fromEntries(inventory.rows.filter(r=>r.kind==='ingredient').map(r=>[r.key,`ROOT_${r.key}`]));
 const headwords=new Map([...new Set(Object.values(spec.foods).map(r=>r.baseHeadword).filter(Boolean))].map(word=>[word,[`HEAD_${word}`]]));
 for(const[lang,terms]of Object.entries(spec.translations)){
  const labels=qualifiedFoodCatalogue({rows:[...inventory.rows.filter(r=>r.kind==='ingredient'),...rows]},spec,lang,bases,headwords);
  assert.ok(labels['m:moisture-method0']?.label.includes(terms.microwaveMethod),lang);
  assert.ok(labels['m:moisture-method1']?.label.includes(terms.breadedState),lang);
  assert.ok(labels['m:moisture-method2']?.label.includes(terms.preparedWithWater),lang);
  assert.ok(labels['m:moisture-method3']?.label.includes(terms.moistHeat),lang);assert.ok(labels['m:moisture-method3']?.label.includes(terms.cooked),lang);
  assert.equal(labels['m:moisture-method4'],undefined,'Unknown coating grain must remain unknown');
  assert.equal(labels['m:moisture-method5'],undefined,'Microwave field is not applied to an unreviewed family');
  assert.equal(labels['m:moisture-method6'],undefined,'No unknown temperature is discarded');
  const milk=labels['m:moisture-method7']?.label;
  assert.ok(milk?.includes(terms.preparedWithWater),lang);assert.ok(milk.includes('ROOT_i:milk'),`${lang}: water preparation does not erase milk`);
 }
});

test('dessert and gravy flavours keep context while grain alternatives and creme fillings keep their type',async()=>{
 const spec=JSON.parse(await fs.readFile('localization/database/qualified-foods.json','utf8'));
 const inventory=JSON.parse(await fs.readFile('localization/database/inventory.json','utf8'));
 const sources=['Puddings, lemon, dry mix, instant, prepared with 2% milk','Gravy, beef, canned, ready-to-serve','Pie, blueberry','Bread, wheat or cracked wheat, toasted','Cookie, chocolate, with creme filling','Muffin, wheat','Puddings, lemon, unreviewed artificial additive'];
 const rows=sources.map((source,n)=>({key:`m:food-context${n}`,kind:'meal',source,aliasSources:{}}));
 for(const[lang,terms]of Object.entries(spec.translations)){
  const native={'i:lemon':'LEMON','i:blueberry':'BLUEBERRIES','i:beef':'BEEF','i:gravy':'GRAVY','i:wheat':'WHEAT','i:bread':'BREAD'};
  const labels=qualifiedFoodCatalogue({rows:[...inventory.rows.filter(r=>r.kind==='ingredient'),...rows]},spec,lang,native,new Map([['pudding',['PUDDING']],['pie',['PIE']],['cookie',['COOKIE']]]));
  const lemon=labels['m:food-context0']?.label;
  assert.ok(lemon?.includes('LEMON'),lang);assert.ok(lemon.includes(terms.flavoured),lang);assert.ok(lemon.includes(terms.preparedWith2PercentMilk),lang);
  const gravy=labels['m:food-context1']?.label;
  assert.ok(gravy?.includes('BEEF'),lang);assert.ok(gravy.includes(terms.flavoured),lang);assert.ok(gravy.includes(terms.canned),lang);
  assert.ok(labels['m:food-context2']?.label.includes('BLUEBERRIES'),lang);
  assert.ok(labels['m:food-context3']?.label.includes(terms.wheatOrCrackedWheat),lang);assert.ok(labels['m:food-context3']?.label.includes(terms.toasted),lang);
  assert.ok(labels['m:food-context4']?.label.includes(terms.withCremeFilling),lang);
  assert.ok(labels['m:food-context5']?.label.includes('WHEAT'),lang);
  assert.equal(labels['m:food-context6'],undefined,'Unknown additives must not be omitted');
 }
});

test('milk preparation uses milk-fat percentage and retains mixed vitamin-addition states',async()=>{
 const spec=JSON.parse(await fs.readFile('localization/database/qualified-foods.json','utf8'));
 const inventory=JSON.parse(await fs.readFile('localization/database/inventory.json','utf8'));
 const sources=['Puddings, dry mix, instant, prepared with 2% milk','Puddings, dry mix, instant, prepared with whole milk','Milk, canned, evaporated, with added vitamin D and without added vitamin A','Orange juice, 100%, with calcium added','Milk, with added vitamin A','Milk, without added vitamin A','Puddings, prepared with whole milk, unreviewed flavour'];
 const rows=sources.map((source,n)=>({key:`m:milk-preparation${n}`,kind:'meal',source,aliasSources:{}}));
 for(const[lang,terms]of Object.entries(spec.translations)){
  const labels=qualifiedFoodCatalogue({rows:[...inventory.rows.filter(r=>r.kind==='ingredient'),...rows]},spec,lang,{'i:milk':'MILK','i:off-orange-juice':'ORANGEJUICE'},new Map([['pudding',['PUDDING']]]));
  assert.ok(labels['m:milk-preparation0']?.label.includes(terms.preparedWith2PercentMilk),lang);
  assert.ok(labels['m:milk-preparation1']?.label.includes(terms.preparedWithWholeMilk),lang);
  assert.notEqual(labels['m:milk-preparation0']?.label,labels['m:milk-preparation1']?.label,lang);
  const vitamins=labels['m:milk-preparation2']?.label;
  assert.ok(vitamins?.includes(terms.addedVitaminD),lang);assert.ok(vitamins.includes(terms.noAddedVitaminA),lang);
  assert.ok(labels['m:milk-preparation3']?.label.includes(terms.addedCalcium),lang);
  assert.ok(labels['m:milk-preparation4']?.label.includes(terms.addedVitaminA),lang);
  assert.ok(labels['m:milk-preparation5']?.label.includes(terms.noAddedVitaminA),lang);
  assert.equal(labels['m:milk-preparation6'],undefined,'Unknown flavour cannot disappear');
 }
});

test('kidney beans remain a bean variety without inventing a colour or origin',async()=>{
 const spec=JSON.parse(await fs.readFile('localization/database/qualified-foods.json','utf8'));
 const inventory=JSON.parse(await fs.readFile('localization/database/inventory.json','utf8'));
 const sources=['Beans, kidney, red, mature seeds, raw','Beans, kidney, all types, mature seeds, canned','Beans, kidney, california red, mature seeds, raw','Beans, kidney, royal red, mature seeds, raw','Beef, kidney','Beans, kidney, unreviewed named variety'];
 const rows=sources.map((source,n)=>({key:`m:kidney-bean${n}`,kind:'meal',source,aliasSources:{}}));
 for(const[lang,terms]of Object.entries(spec.translations)){
  const native={'i:bean':'BEANS','i:off-beans':'BEANS','i:beef':'BEEF'};
  const labels=qualifiedFoodCatalogue({rows:[...inventory.rows.filter(r=>r.kind==='ingredient'),...rows]},spec,lang,native);
  const red=labels['m:kidney-bean0']?.label,all=labels['m:kidney-bean1']?.label;
  assert.ok(red?.startsWith(terms.kidneyBeanType),lang);assert.ok(red.includes(terms.red),lang);assert.ok(red.includes(terms.raw),lang);
  assert.ok(all?.startsWith(terms.kidneyBeanType),lang);assert.ok(all.includes(terms.allTypes),lang);assert.ok(all.includes(terms.canned),lang);
  assert.ok(labels['m:kidney-bean2']?.label.includes('California Red'),lang);assert.ok(labels['m:kidney-bean2']?.label.includes(terms.namedFoodType),lang);
  assert.ok(labels['m:kidney-bean3']?.label.includes('Royal Red'),lang);
  const organ=labels['m:kidney-bean4']?.label;
  assert.ok(!organ?.includes(terms.kidneyBeanType),lang);
  assert.equal(labels['m:kidney-bean5'],undefined,'Unknown names must not be smuggled through as proper varieties');
 }
});

test('whole tea and latte types retain local names without treating black tea as milk-free or plain colour',async()=>{
 const spec=JSON.parse(await fs.readFile('localization/database/qualified-foods.json','utf8'));
 const inventory=JSON.parse(await fs.readFile('localization/database/inventory.json','utf8'));
 const sources=['Tea, black, brewed','Tea, green, brewed','Tea, iced, black','Coffee, Latte','Coffee, Iced Latte','Coffee, Latte, made with non-dairy milk','Tea, green, black','Coffee, Latte, unreviewed sweetener'];
 const rows=sources.map((source,n)=>({key:`m:drink-type${n}`,kind:'meal',source,aliasSources:{}}));
 for(const[lang,terms]of Object.entries(spec.translations)){
  const labels=qualifiedFoodCatalogue({rows:[...inventory.rows.filter(r=>r.kind==='ingredient'),...rows]},spec,lang,{'i:tea':'TEA','i:coffee':'COFFEE'});
  assert.ok(labels['m:drink-type0']?.label.startsWith(terms.blackTeaType),lang);assert.ok(labels['m:drink-type0']?.label.includes(terms.brewed),lang);
  assert.ok(labels['m:drink-type1']?.label.startsWith(terms.greenTeaType),lang);
  assert.ok(labels['m:drink-type2']?.label.startsWith(terms.blackTeaType),lang);assert.ok(labels['m:drink-type2']?.label.includes(terms.icedDrink),lang);
  assert.equal(labels['m:drink-type3']?.label,terms.latteCoffee,lang);assert.equal(labels['m:drink-type4']?.label,terms.icedLatteCoffee,lang);
  assert.ok(labels['m:drink-type5']?.label.startsWith(terms.latteCoffee),lang);assert.ok(labels['m:drink-type5']?.label.includes(terms.madeNonDairyMilk),lang);
  assert.equal(labels['m:drink-type6'],undefined,'Conflicting tea types must not be silently merged');
  assert.equal(labels['m:drink-type7'],undefined,'Unknown sweetener must remain held');
 }
 assert.equal(spec.translations['zh-CN'].blackTeaType,'红茶');assert.equal(spec.translations['zh-TW'].blackTeaType,'紅茶');
});

test('rapid lamb cooking keeps roast and fry distinct without guessing an unreviewed protocol',async()=>{
 const spec=JSON.parse(await fs.readFile('localization/database/qualified-foods.json','utf8'));
 const inventory=JSON.parse(await fs.readFile('localization/database/inventory.json','utf8'));
 const sources=['Lamb, loin, separable lean and fat, cooked, fast roasted','Lamb, loin, separable lean and fat, cooked, fast fried','Beef, fast fried','Lamb, fast fried, unreviewed cooking protocol'];
 const rows=sources.map((source,n)=>({key:`m:rapid-lamb${n}`,kind:'meal',source,aliasSources:{}}));
 for(const[lang,terms]of Object.entries(spec.translations)){
  const labels=qualifiedFoodCatalogue({rows:[...inventory.rows.filter(r=>r.kind==='ingredient'),...rows]},spec,lang,{'i:lamb':'LAMB','i:beef':'BEEF'});
  const roast=labels['m:rapid-lamb0']?.label,fry=labels['m:rapid-lamb1']?.label;
  assert.ok(roast?.includes(terms.fastRoasted),lang);assert.ok(fry?.includes(terms.fastFried),lang);assert.notEqual(roast,fry,lang);
  assert.ok(roast.includes(terms.cooked),lang);assert.ok(fry.includes(terms.cooked),lang);
  assert.equal(labels['m:rapid-lamb2'],undefined,'Rapid methods stay within the explicitly reviewed lamb source');
  assert.equal(labels['m:rapid-lamb3'],undefined,'Unknown protocol must not be dropped');
 }
});

test('pan-broiling is distinct from pan-browning and retains meat forms without a zero-fat claim',async()=>{
 const spec=JSON.parse(await fs.readFile('localization/database/qualified-foods.json','utf8'));
 const inventory=JSON.parse(await fs.readFile('localization/database/inventory.json','utf8'));
 const sources=['Beef, ground, patty','Beef, ground, crumbles, cooked, pan-browned','Pork, slice, heated, pan-broil','Turkey, ground, fat free, pan-broiled crumbles','Beef, ground, patty cooked, pan-broiled','Rice, pan-broil','Beef, ground, patty, unreviewed binder'];
 const rows=sources.map((source,n)=>({key:`m:pan-form${n}`,kind:'meal',source,aliasSources:{}}));
 for(const[lang,terms]of Object.entries(spec.translations)){
  const labels=qualifiedFoodCatalogue({rows:[...inventory.rows.filter(r=>r.kind==='ingredient'),...rows]},spec,lang,{'i:beef':'BEEF','i:pork':'PORK','i:turkey':'TURKEY','i:rice':'RICE'});
  assert.ok(labels['m:pan-form0']?.label.includes(terms.formedMeatPatty),lang);
  const brown=labels['m:pan-form1']?.label;
  assert.ok(brown?.includes(terms.panBrowned),lang);assert.ok(brown.includes(terms.crumbledPieces),lang);
  const broil=labels['m:pan-form2']?.label;
  assert.ok(broil?.includes(terms.panBroiled),lang);assert.ok(!broil.includes(terms.fatFree),lang);
  const turkey=labels['m:pan-form3']?.label;
  assert.ok(turkey?.includes(terms.panBroiled),lang);assert.ok(turkey.includes(terms.crumbledPieces),lang);assert.ok(turkey.includes(terms.fatFree),lang);
  const patty=labels['m:pan-form4']?.label;
  assert.ok(patty?.includes(terms.formedMeatPatty),lang);assert.ok(patty.includes(terms.cooked),lang);assert.ok(patty.includes(terms.panBroiled),lang);
  assert.equal(labels['m:pan-form5'],undefined,'Meat-specific method fields are not applied to rice');
  assert.equal(labels['m:pan-form6'],undefined,'Unknown binding ingredients must not disappear');
 }
});

test('shoulder tender and mock tender retain different muscles and medallion form',async()=>{
 const spec=JSON.parse(await fs.readFile('localization/database/qualified-foods.json','utf8'));
 const inventory=JSON.parse(await fs.readFile('localization/database/inventory.json','utf8'));
 const source='Beef, chuck, shoulder clod, shoulder tender, medallion, separable lean and fat, trimmed to 0" fat, choice, raw';
 const rows=[source,'Beef, mock tender steak, raw',source.replace('Beef,','Pork,'),source+', unreviewed seasoning'].map((source,n)=>({key:`m:shoulder-muscle${n}`,kind:'meal',source,aliasSources:{}}));
 for(const[lang,terms]of Object.entries(spec.translations)){
  const labels=qualifiedFoodCatalogue({rows:[...inventory.rows.filter(r=>r.kind==='ingredient'),...rows]},spec,lang,{'i:beef':'BEEF','i:pork':'PORK'});
  const tender=labels['m:shoulder-muscle0']?.label,mock=labels['m:shoulder-muscle1']?.label;
  assert.ok(tender,lang);assert.ok(mock,lang);
  for(const word of [terms.shoulderClodCut,terms.shoulderTenderCut,terms.medallionCut,terms.raw,'0″'])assert.ok(tender.includes(word),`${lang}: ${word}`);
  assert.ok(tender.includes('M. teres major'),lang);assert.ok(!tender.includes('supraspinatus'),lang);
  assert.ok(mock.includes('M. supraspinatus'),lang);assert.ok(!mock.includes('teres major'),lang);
  assert.equal(labels['m:shoulder-muscle2'],undefined,'Beef muscle definitions stay scoped to beef');
  assert.equal(labels['m:shoulder-muscle3'],undefined,'Unknown seasoning must not be dropped');
 }
});

test('whole cookie types do not become porridge, plain chocolate or dairy butter',async()=>{
 const spec=JSON.parse(await fs.readFile('localization/database/qualified-foods.json','utf8'));
 const inventory=JSON.parse(await fs.readFile('localization/database/inventory.json','utf8'));
 const sources=['Cookie, oatmeal','Cookies, peanut butter','Cookie, chocolate chip','Muffin, chocolate chip','Cookie, oatmeal, with raisins','Cookie, chocolate chip, unreviewed filling'];
 const rows=sources.map((source,n)=>({key:`m:cookie-type${n}`,kind:'meal',source,aliasSources:{}}));
 for(const[lang,terms]of Object.entries(spec.translations)){
  const labels=qualifiedFoodCatalogue({rows:[...inventory.rows.filter(r=>r.kind==='ingredient'),...rows]},spec,lang,{'i:raisin':'RAISIN'},new Map([['muffin',['MUFFIN']]]));
  assert.equal(labels['m:cookie-type0']?.label,terms.oatCookie,lang);
  assert.equal(labels['m:cookie-type1']?.label,terms.peanutButterCookie,lang);
  assert.equal(labels['m:cookie-type2']?.label,terms.chocolateChipCookie,lang);
  assert.ok(labels['m:cookie-type3']?.label.includes(terms.chocolateChips),lang);
  assert.ok(labels['m:cookie-type4']?.label.startsWith(terms.oatCookie),lang);
  assert.ok(labels['m:cookie-type4']?.label.includes('RAISIN'),lang);
  assert.equal(labels['m:cookie-type5'],undefined,'Unknown filling must not disappear');
 }
});

test('serving and imitation states preserve source meaning without inferring free-from or cooking',async()=>{
 const spec=JSON.parse(await fs.readFile('localization/database/qualified-foods.json','utf8'));
 const inventory=JSON.parse(await fs.readFile('localization/database/inventory.json','utf8'));
 const sources=['Potatoes, french fried, all types, as purchased','Potatoes, french fried, oven-heated','Beverages, coconut water, ready-to-drink','Sour cream, imitation','Sour cream, imitation, non-soy, unknown additive'];
 const rows=sources.map((source,n)=>({key:`m:product-state${n}`,kind:'meal',source,aliasSources:{}}));
 for(const[lang,terms]of Object.entries(spec.translations)){
  const labels=qualifiedFoodCatalogue({rows:[...inventory.rows.filter(r=>r.kind==='ingredient'),...rows]},spec,lang,{'i:off-french-fries':'FRIES','i:off-coconut-water':'COCONUTWATER','i:off-sour-cream':'SOURCREAM'});
  const bought=labels['m:product-state0']?.label;
  assert.ok(bought?.includes(terms.allTypes),lang);assert.ok(bought.includes(terms.asPurchased),lang);assert.ok(!bought.includes(' · '+terms.raw),lang);
  assert.ok(labels['m:product-state1']?.label.includes(terms.ovenHeated),lang);
  assert.ok(labels['m:product-state2']?.label.includes(terms.readyToDrink),lang);
  const imitation=labels['m:product-state3']?.label;
  assert.ok(imitation?.includes(terms.imitationVariant),lang);assert.ok(!imitation.includes(terms.madeNonDairyMilk),lang);
  assert.equal(labels['m:product-state4'],undefined,'Unknown composition must not be discarded');
 }
});

test('fortification captions preserve addition versus no addition without inventing nutrient amounts',async()=>{
 const spec=JSON.parse(await fs.readFile('localization/database/qualified-foods.json','utf8'));
 const inventory=JSON.parse(await fs.readFile('localization/database/inventory.json','utf8'));
 const sources=['Milk, reduced fat, fluid, 2% milkfat, protein fortified, with added vitamin A and vitamin D','Milk, reduced fat, fluid, 2% milkfat, without added vitamin A and vitamin D','Apple juice, canned or bottled, unsweetened, with added ascorbic acid','Apple juice, canned or bottled, unsweetened, without added ascorbic acid','Milk, dry, whole, with added vitamin D','Milk, dry, whole, without added vitamin D','Milk, with added vitamin D, unknown dosage'];
 const rows=sources.map((source,n)=>({key:`m:fortification${n}`,kind:'meal',source,aliasSources:{}}));
 for(const[lang,terms]of Object.entries(spec.translations)){
  const labels=qualifiedFoodCatalogue({rows:[...inventory.rows.filter(r=>r.kind==='ingredient'),...rows]},spec,lang,{'i:milk':'MILK','i:off-apple-juice':'APPLEJUICE'});
  const protein=labels['m:fortification0']?.label;
  assert.ok(protein?.includes(terms.proteinFortified),lang);assert.ok(protein.includes(terms.addedVitaminsAD),lang);assert.ok(protein.includes('2%'),lang);
  assert.ok(labels['m:fortification1']?.label.includes(terms.noAddedVitaminsAD),lang);
  assert.ok(labels['m:fortification2']?.label.includes(terms.addedAscorbicAcid),lang);
  assert.ok(labels['m:fortification3']?.label.includes(terms.noAddedAscorbicAcid),lang);
  assert.ok(labels['m:fortification4']?.label.includes(terms.addedVitaminD),lang);
  assert.ok(labels['m:fortification5']?.label.includes(terms.noAddedVitaminD),lang);
  assert.notEqual(labels['m:fortification2']?.label,labels['m:fortification3']?.label,lang);
  assert.equal(labels['m:fortification6'],undefined,'Unreviewed dosage must never disappear');
 }
});

test('whole pasta clauses keep sauce, poultry or seafood class and added vegetables distinct',async()=>{
 const spec=JSON.parse(await fs.readFile('localization/database/qualified-foods.json','utf8'));
 const inventory=JSON.parse(await fs.readFile('localization/database/inventory.json','utf8'));
 const sources=['Pasta, whole grain, with tomato-based sauce, poultry, and added vegetables, restaurant','Pasta, whole grain, with cream sauce, seafood, and added vegetables, home recipe','Pasta, whole grain, with tomato-based sauce, restaurant','Pasta, whole grain, with cream sauce and seafood, contains an unreviewed ingredient'];
 const rows=sources.map((source,n)=>({key:`m:pasta-class${n}`,kind:'meal',source,aliasSources:{}}));
 for(const[lang,terms]of Object.entries(spec.translations)){
  const labels=qualifiedFoodCatalogue({rows:[...inventory.rows.filter(r=>r.kind==='ingredient'),...rows]},spec,lang,{'i:off-pasta':'PASTA','i:off-vegetable':'VEGETABLE'});
  const poultry=labels['m:pasta-class0']?.label,seafood=labels['m:pasta-class1']?.label;
  assert.ok(poultry,lang);for(const word of [terms.tomatoBasedSauce,terms.poultryMeatClass,'VEGETABLE',terms.fromRestaurant])assert.ok(poultry.includes(word),`${lang}: ${word}`);
  assert.ok(seafood,lang);for(const word of [terms.creamSauce,terms.seafoodClass,'VEGETABLE',terms.homeRecipe])assert.ok(seafood.includes(word),`${lang}: ${word}`);
  assert.notEqual(poultry,seafood,lang);
  assert.ok(labels['m:pasta-class2']?.label.includes(terms.tomatoBasedSauce),lang);
  assert.equal(labels['m:pasta-class3'],undefined,'Additional unknown ingredients cannot be lost');
 }
});

test('beef plate and skirt names retain the distinct muscles and all trim/grade/preparation details',async()=>{
 const spec=JSON.parse(await fs.readFile('localization/database/qualified-foods.json','utf8'));
 const inventory=JSON.parse(await fs.readFile('localization/database/inventory.json','utf8'));
 const source='Beef, plate steak, boneless, inside skirt, separable lean only, trimmed to 0" fat, choice, raw';
 const rows=[source,source.replace('inside skirt','outside skirt'),source.replace('Beef,','Pork,'),source+', unknown marinade'].map((source,n)=>({key:`m:skirt${n}`,kind:'meal',source,aliasSources:{}}));
 for(const[lang,terms]of Object.entries(spec.translations)){
  const labels=qualifiedFoodCatalogue({rows:[...inventory.rows.filter(r=>r.kind==='ingredient'),...rows]},spec,lang,{'i:beef':'BEEF','i:pork':'PORK'});
  const inside=labels['m:skirt0']?.label,outside=labels['m:skirt1']?.label;
  assert.ok(inside,lang);assert.ok(outside,lang);assert.notEqual(inside,outside,lang);
  for(const word of [terms.plateSteakCut,terms.insideSkirtCut,terms.boneless,terms.raw,'0″'])assert.ok(inside.includes(word),`${lang}: ${word}`);
  assert.ok(outside.includes(terms.outsideSkirtCut),lang);
  assert.equal(labels['m:skirt2'],undefined,'Beef-specific muscle definitions are not applied to pork');
  assert.equal(labels['m:skirt3'],undefined,'Unknown marinades must not disappear');
 }
});

test('whole potato dishes stay separate from generic potato and keep unknown processing details held',async()=>{
 const spec=JSON.parse(await fs.readFile('localization/database/qualified-foods.json','utf8'));
 const inventory=JSON.parse(await fs.readFile('localization/database/inventory.json','utf8'));
 const sources=['Potato, french fries, from frozen, baked','Potato, hash brown, from fresh, with cheese','Potatoes, hash brown, frozen, plain, unprepared','Potatoes, french fried, all types, salt added in processing, frozen, unprepared'];
 const rows=sources.map((source,n)=>({key:`m:potato-dish${n}`,kind:'meal',source,aliasSources:{}}));
 for(const[lang,terms]of Object.entries(spec.translations)){
  const native={'i:off-french-fries':'FRIES','i:potato':'GENERIC-POTATO','i:cheese':'CHEESE'};
  const labels=qualifiedFoodCatalogue({rows:[...inventory.rows.filter(r=>r.kind==='ingredient'),...rows]},spec,lang,native);
  const fries=labels['m:potato-dish0']?.label;
  assert.ok(fries?.startsWith('FRIES'),lang);assert.ok(fries.includes(terms.fromFrozen),lang);assert.ok(fries.includes(terms.baked),lang);
  const hash=labels['m:potato-dish1']?.label;
  assert.ok(hash?.startsWith(terms.hashBrownPotatoes),lang);assert.ok(hash.includes(terms.fromFresh),lang);assert.ok(hash.includes('CHEESE'),lang);
  const unprepared=labels['m:potato-dish2']?.label;
  assert.ok(unprepared?.includes(terms.unprepared),lang);assert.ok(unprepared.includes(terms.frozen),lang);
  const processed=labels['m:potato-dish3']?.label;
  assert.ok(processed?.startsWith('FRIES'),lang);
  for(const term of [terms.allTypes,terms.saltAddedProcessing,terms.frozen,terms.unprepared])assert.ok(processed.includes(term),lang);
 }
});

test('drink reconstitution states retain negatives and do not swallow dilution or fortification details',async()=>{
 const spec=JSON.parse(await fs.readFile('localization/database/qualified-foods.json','utf8'));
 const inventory=JSON.parse(await fs.readFile('localization/database/inventory.json','utf8'));
 const sources=['Orange juice, 100%, frozen, reconstituted','Orange juice, 100%, frozen, not reconstituted','Lemonade, frozen concentrate, not reconstituted','Apple juice, frozen concentrate, diluted with 3 volume water, with added ascorbic acid','Rice, reconstituted'];
 const rows=sources.map((source,n)=>({key:`m:reconstitution${n}`,kind:'meal',source,aliasSources:{}}));
 for(const[lang,terms]of Object.entries(spec.translations)){
  const native={'i:off-orange-juice':'ORANGEJUICE','i:off-lemonade':'LEMONADE','i:off-apple-juice':'APPLEJUICE','i:rice':'RICE'};
  const labels=qualifiedFoodCatalogue({rows:[...inventory.rows.filter(r=>r.kind==='ingredient'),...rows]},spec,lang,native);
  assert.ok(labels['m:reconstitution0']?.label.includes(terms.reconstitutedState),lang);
  assert.ok(labels['m:reconstitution1']?.label.includes(terms.notReconstitutedState),lang);
  assert.notEqual(labels['m:reconstitution0']?.label,labels['m:reconstitution1']?.label,lang);
  const concentrate=labels['m:reconstitution2']?.label;
  assert.ok(concentrate?.includes(terms.frozenConcentrate),lang);
  assert.ok(concentrate?.includes(terms.notReconstitutedState),lang);
  assert.equal(labels['m:reconstitution3'],undefined,'Unreviewed dilution and fortification remain held');
  assert.equal(labels['m:reconstitution4'],undefined,'State is limited to reviewed drink families');
 }
});

test('whole mixed-meal lists preserve dark-green vegetables, all named foods and remaining qualifiers',async()=>{
 const spec=JSON.parse(await fs.readFile('localization/database/qualified-foods.json','utf8'));
 const inventory=JSON.parse(await fs.readFile('localization/database/inventory.json','utf8'));
 const sources=[
  'Egg omelet or scrambled egg, with cheese, meat, tomatoes, and dark-green vegetables, no added fat',
  'Pasta, whole grain, with cream sauce, meat, and added vegetables, home recipe',
  'Egg omelet or scrambled egg, with cheese, meat, and vegetables other than dark-green and/or tomatoes, no added fat',
  'Pasta, whole grain, with cream sauce, made-up cooking qualifier'
 ];
 const rows=sources.map((source,n)=>({key:`m:reviewed-mix${n}`,kind:'meal',source,aliasSources:{}}));
 for(const[lang,terms]of Object.entries(spec.translations)){
  const native={'i:cheese':'CHEESE','i:off-meat':'MEAT','i:tomato':'TOMATO','i:off-vegetable':'VEGETABLE','i:off-pasta':'PASTA'};
  const labels=qualifiedFoodCatalogue({rows:[...inventory.rows.filter(r=>r.kind==='ingredient'),...rows]},spec,lang,native);
  const egg=labels['m:reviewed-mix0']?.label;
  assert.ok(egg,lang);for(const word of ['CHEESE','MEAT','TOMATO',terms.darkGreenVegetables,terms.noAddedFat])assert.ok(egg.includes(word),`${lang}: ${word}`);
  const pasta=labels['m:reviewed-mix1']?.label;
  assert.ok(pasta,lang);for(const word of ['PASTA','MEAT','VEGETABLE',terms.wholeGrain,terms.creamSauce,terms.homeRecipe])assert.ok(pasta.includes(word),`${lang}: ${word}`);
  assert.equal(labels['m:reviewed-mix2'],undefined,'Unreviewed exclusion must never be dropped or made positive');
  assert.equal(labels['m:reviewed-mix3'],undefined,'Unknown preparation must never disappear');
 }
});

test('reviewed whole subtypes replace the class while toppings and missing names do not',()=>{
 const rows=[{key:'i:mushroom',name:'mushroom',kind:'ingredient'},
  {key:'i:oyster-mushroom',name:'oyster mushroom',kind:'ingredient'},
  {key:'i:oyster',name:'oyster',kind:'ingredient'},
  {key:'m:species',source:'Mushrooms, oyster, raw',kind:'meal'},
  {key:'m:topping',source:'Mushrooms, with oyster mushroom, raw',kind:'meal'},
  {key:'m:unknown',source:'Mushrooms, oyster, proprietary coating',kind:'meal'}];
 const subtype={ingredientRecord:'i:oyster-mushroom',recordName:'oyster mushroom'};
 const spec={foods:{mushrooms:{baseRecord:'i:mushroom',recordName:'mushroom',baseFacetRecords:['i:oyster-mushroom'],facets:{oyster:subtype,'with oyster mushroom':{...subtype,prefixTerm:'includes'},raw:'raw'}}},translations:{fr:{raw:'cru',includes:'contient'}}};
 const native={'i:mushroom':'Champignon','i:oyster-mushroom':'Pleurote','i:oyster':'Huître'};
 const out=qualifiedFoodCatalogue({rows},spec,'fr',native);
 assert.equal(out['m:species'].label,'Pleurote · cru');
 assert.equal(out['m:topping'].label,'Champignon · contient: Pleurote · cru');
 assert.equal(out['m:unknown'],undefined);
 assert.equal(qualifiedFoodCatalogue({rows},spec,'fr',{'i:mushroom':'Champignon'})['m:species'],undefined);
});

test('whole subtype conflicts, stale references and branded names cannot be silently resolved',()=>{
 const rows=[{key:'i:oil',name:'oil',kind:'ingredient'},
  {key:'i:soy-oil',name:'soy oil',kind:'ingredient'},
  {key:'i:almond-oil',name:'almond oil',kind:'ingredient'},
  {key:'m:blend',source:'Oil, soy, almond',kind:'meal'},
  {key:'m:brand',source:'Oil, soy',kind:'meal',translationPolicy:'published-name'}];
 const spec={foods:{oil:{baseRecord:'i:oil',recordName:'oil',baseFacetRecords:['i:soy-oil','i:almond-oil'],facets:{soy:{ingredientRecord:'i:soy-oil',recordName:'soy oil'},almond:{ingredientRecord:'i:almond-oil',recordName:'almond oil'}}}},translations:{fr:{}}};
 const native={'i:oil':'Huile','i:soy-oil':'Huile de soja','i:almond-oil':'Huile d’amande'};
 assert.deepEqual(qualifiedFoodCatalogue({rows},spec,'fr',native),{});
 assert.throws(()=>qualifiedFoodCatalogue({rows:rows.filter(r=>r.key!=='i:soy-oil')},spec,'fr',native),/subtype records need review/);
 const broad=structuredClone(spec);broad.foods.oil.baseFacetRecords=['i:oil'];
 assert.throws(()=>qualifiedFoodCatalogue({rows},broad,'fr',native),/subtype records need review/,'A broad alias must not erase the more specific type field');
 const changed=structuredClone(spec);changed.foods.oil.facets.soy.recordName='soybean butter';
 assert.throws(()=>qualifiedFoodCatalogue({rows},changed,'fr',native),/component changed/);
 const unanchored=structuredClone(spec);delete unanchored.foods.oil.facets.soy.recordName;
 assert.throws(()=>qualifiedFoodCatalogue({rows},unanchored,'fr',native),/subtype records need review/);
});

test('hot temperature and spicy flavour stay separate, and English muffins remain bread',async()=>{
 const spec=JSON.parse(await fs.readFile('localization/database/qualified-foods.json','utf8'));
 const inventory=JSON.parse(await fs.readFile('localization/database/inventory.json','utf8'));
 const rows=[...inventory.rows.filter(r=>r.kind==='ingredient'),
  ...['Tea, hot','Sausage, hot','Wine, dry','Rice, dry','Muffin, English, plain'].map((source,n)=>({kind:'meal',key:`m:state${n}`,source}))];
 for(const[lang,t]of Object.entries(spec.translations)){
  const out=qualifiedFoodCatalogue({rows},spec,lang,{'i:tea':'TEA','i:off-sausage':'SAUSAGE','i:off-wine':'WINE','i:rice':'RICE'});
  assert.equal(out['m:state0']?.label,`TEA · ${t.hotTemperature}`,lang);
  assert.equal(out['m:state1']?.label,`SAUSAGE · ${t.hotSpicy}`,lang);
  assert.equal(out['m:state2'],undefined,'Dry wine must not receive a physical dry-state descriptor: '+lang);
  assert.equal(out['m:state3']?.label,`RICE · ${t.dryState}`,lang);
  assert.equal(out['m:state4']?.label,`${t.englishMuffinBread} · ${t.plain}`,lang);
 }
});

test('mixed-meal comma lists preserve exclusions, sauce choices and the poultry alternative',async()=>{
 const spec=JSON.parse(await fs.readFile('localization/database/qualified-foods.json','utf8'));
 const inventory=JSON.parse(await fs.readFile('localization/database/inventory.json','utf8'));
 const sources=[
  'Beef, potatoes, and vegetables including carrots, broccoli, and/or dark-green leafy; no sauce',
  'Beef, potatoes, and vegetables excluding carrots, broccoli, and dark-green leafy; cream sauce, white sauce, or mushroom sauce',
  'Chicken or turkey, rice, and vegetables including carrots, broccoli, and/or dark-green leafy; tomato-based sauce',
  'Beef, potatoes, and vegetables including carrots, broccoli, and/or dark-green leafy; no potatoes, no sauce'
 ];
 const rows=[...inventory.rows.filter(r=>r.kind==='ingredient'),...sources.map((source,n)=>({key:`m:mixed${n}`,kind:'meal',source}))];
 for(const[lang,t]of Object.entries(spec.translations)){
  const out=qualifiedFoodCatalogue({rows},spec,lang,{'i:beef':'BEEF','i:potato':'POTATO','i:rice':'RICE'});
  assert.equal(out['m:mixed0']?.label,`BEEF · ${t.includes}: POTATO · ${t.mixedVegetablesInclude} · ${t.withoutSauce}`,lang);
  assert.equal(out['m:mixed1']?.label,`BEEF · ${t.includes}: POTATO · ${t.mixedVegetablesExclude} · ${t.includes}: ${t.creamWhiteOrMushroomSauce}`,lang);
  assert.equal(out['m:mixed2']?.label,`${t.chickenOrTurkey} · ${t.includes}: RICE · ${t.mixedVegetablesInclude} · ${t.includes}: ${t.tomatoBasedSauce}`,lang);
  assert.equal(out['m:mixed3'],undefined,'An unreviewed no-potatoes clause must not be silently consumed: '+lang);
 }
});

test('whole squash variety headings keep their food identity and complete preparation',async()=>{
 const spec=JSON.parse(await fs.readFile('localization/database/qualified-foods.json','utf8'));
 const rows=[{kind:'ingredient',key:'i:off-acorn-squash',name:'acorn squash'},
  {kind:'ingredient',key:'i:off-butternut-squash',name:'butternut squash'},
  {kind:'meal',key:'m:acorn',source:'Squash, winter, acorn, raw'},
  {kind:'meal',key:'m:butternut',source:'Squash, winter, butternut, frozen, unprepared'},
  {kind:'meal',key:'m:unknown',source:'Squash, winter, proprietary variety, raw'}];
 for(const[lang,t]of Object.entries(spec.translations)){
  const out=qualifiedFoodCatalogue({rows},spec,lang,{'i:off-acorn-squash':'ACORN SQUASH','i:off-butternut-squash':'BUTTERNUT SQUASH'});
  assert.equal(out['m:acorn']?.label,`ACORN SQUASH · ${t.raw}`,lang);
  assert.equal(out['m:butternut']?.label,`BUTTERNUT SQUASH · ${t.frozen} · ${t.unprepared}`,lang);
  assert.equal(out['m:unknown'],undefined,lang);
 }
});

test('poultry coatings remain distinct and do not guess their constituent ingredients',async()=>{
 const spec=JSON.parse(await fs.readFile('localization/database/qualified-foods.json','utf8'));
 const rows=[{kind:'ingredient',key:'i:chicken',name:'Chicken'},
  ...['batter','flour','skin / coating not eaten','proprietary coating blend'].map((field,n)=>({kind:'meal',key:`m:coating${n}`,source:`Chicken, ${field}`}))];
 for(const[lang,t]of Object.entries(spec.translations)){
  const out=qualifiedFoodCatalogue({rows},spec,lang,{'i:chicken':'CHICKEN'});
  assert.equal(out['m:coating0']?.label,`CHICKEN · ${t.batterCoated}`,lang);
  assert.equal(out['m:coating1']?.label,`CHICKEN · ${t.coated}: ${t.flourStyle}`,lang);
  assert.equal(out['m:coating2']?.label,`CHICKEN · ${t.skinCoatingNotEaten}`,lang);
  assert.equal(out['m:coating3'],undefined,lang);
 }
});

test('ready-to-eat cereal keeps its state without inventing an accompaniment or grain',async()=>{
 const spec=JSON.parse(await fs.readFile('localization/database/qualified-foods.json','utf8'));
 const rows=[{kind:'meal',key:'m:ready',source:'Cereals ready-to-eat, gluten free'},
  {kind:'meal',key:'m:unknown',source:'Cereals ready-to-eat, proprietary grain mixture'},
  {kind:'meal',key:'m:brand',source:'Cereals ready-to-eat, gluten free',translationPolicy:'published-name'}];
 for(const[lang,t]of Object.entries(spec.translations)){
  const out=qualifiedFoodCatalogue({rows},spec,lang);
  assert.equal(out['m:ready']?.label,`${t.readyEatCereals} · ${t.glutenFree}`,lang);
  assert.equal(out['m:unknown'],undefined,lang);
  assert.equal(out['m:brand'],undefined,lang);
 }
});

test('a pudding flavour names its flavour without asserting the real ingredient is present',async()=>{
 const spec=JSON.parse(await fs.readFile('localization/database/qualified-foods.json','utf8'));
 const rows=[{kind:'ingredient',key:'i:off-vanilla',name:'vanilla'},
  {kind:'meal',key:'m:vanilla',source:'Pudding, vanilla'},
  {kind:'meal',key:'m:banana',source:'Puddings, banana'},
  {kind:'meal',key:'m:unknown',source:'Pudding, proprietary flavour blend'}];
 rows.push({kind:'ingredient',key:'i:banana',name:'Banana'});
 for(const[lang,t]of Object.entries(spec.translations)){
  const out=qualifiedFoodCatalogue({rows},spec,lang,{'i:off-vanilla':'VANILLA','i:banana':'BANANA'});
  assert.equal(out['m:vanilla']?.label,`${t.puddingDish} · ${t.flavoured}: VANILLA`,lang);
  assert.equal(out['m:banana']?.label,`${t.puddingDish} · ${t.flavoured}: BANANA`,lang);
  assert.equal(out['m:unknown'],undefined,lang);
 }
});

test('new dish classes retain exclusions and refuse different compound foods',async()=>{
 const spec=JSON.parse(await fs.readFile('localization/database/qualified-foods.json','utf8'));
 const rows=[{kind:'ingredient',key:'i:apple',name:'Apple'},
  {kind:'meal',key:'m:pie',source:'Pie, apple'},
  {kind:'meal',key:'m:burrito',source:'Burrito, gluten free'},
  {kind:'meal',key:'m:salad',source:'Taco salad, NFS'},
  {kind:'meal',key:'m:crust',source:'Pie crust, NFS'},
  {kind:'meal',key:'m:unknown',source:'Taco, unspecified proprietary filling'}];
 for(const[lang,t]of Object.entries(spec.translations)){
  const out=qualifiedFoodCatalogue({rows},spec,lang,{'i:apple':'APPLE'});
  assert.equal(out['m:pie']?.label,`${t.pieDish} · ${t.includes}: APPLE`,lang);
  assert.equal(out['m:burrito']?.label,`${t.burritoDish} · ${t.glutenFree}`,lang);
  assert.equal(out['m:salad'],undefined,lang);
  assert.equal(out['m:crust'],undefined,lang);
  assert.equal(out['m:unknown'],undefined,lang);
 }
});

test('reviewed snack headings preserve the food and all salt and preparation qualifiers',async()=>{
 const spec=JSON.parse(await fs.readFile('localization/database/qualified-foods.json','utf8'));
 const rows=[{kind:'meal',key:'m:pretzel',source:'Snacks, pretzels, hard, plain, salted'},
  {kind:'meal',key:'m:chips',source:'Snacks, potato chips, from dried, unsalted'},
  {kind:'meal',key:'m:unknown',source:'Snacks, pretzels, proprietary flavour blend'}];
 for(const[lang,t]of Object.entries(spec.translations)){
  const out=qualifiedFoodCatalogue({rows},spec,lang,{},new Map([['pretzels',['PRETZELS']],['potato chips',['POTATO CHIPS']]]));
  assert.equal(out['m:pretzel']?.label,`PRETZELS · ${t.hardTexture} · ${t.plain} · ${t.withSalt}`,lang);
  assert.equal(out['m:chips']?.label,`POTATO CHIPS · ${t.fromDried} · ${t.withoutSalt}`,lang);
  assert.equal(out['m:unknown'],undefined,lang);
 }
});

test('specific beef muscle cuts preserve form and never substitute tenderloin or cooking',async()=>{
 const spec=JSON.parse(await fs.readFile('localization/database/qualified-foods.json','utf8'));
 const rows=[{kind:'meal',key:'m:mock',source:'Beef, chuck, mock tender steak, raw'},
  {kind:'meal',key:'m:eye',source:'Beef, round, eye of round roast, raw'},
  {kind:'meal',key:'m:tenderloin',source:'Beef, tenderloin, raw'},
  {kind:'meal',key:'m:unreviewed',source:'Pork, eye of round roast, raw'}];
 for(const[lang,t]of Object.entries(spec.translations)){
  const out=qualifiedFoodCatalogue({rows},spec,lang,{'i:beef':'BEEF','i:pork':'PORK','i:off-parmesan':'PARMESAN'});
  assert.ok(out['m:mock']?.label.includes('M. supraspinatus'),lang);
  assert.ok(out['m:mock']?.label.includes(t.steak),lang);
  assert.ok(out['m:mock']?.label.endsWith(t.raw),lang);
  assert.ok(out['m:eye']?.label.includes('M. semitendinosus'),lang);
  assert.ok(out['m:eye']?.label.includes(t.roastCut),lang);
  assert.ok(out['m:eye']?.label.endsWith(t.raw),lang);
  assert.notEqual(out['m:mock'].label,out['m:tenderloin']?.label,lang);
  assert.equal(out['m:unreviewed'],undefined,lang);
 }
 const cn=qualifiedFoodCatalogue({rows},spec,'zh-CN',{'i:beef':'牛肉'})['m:eye'].label;
 const tw=qualifiedFoodCatalogue({rows},spec,'zh-TW',{'i:beef':'牛肉'})['m:eye'].label;
 assert.ok(cn.includes('用于烤制的肉块'));
 assert.ok(tw.includes('供烤製用的肉塊'));
});

test('grain, seed and sweetening details remain separate catalogue qualifications',async()=>{
 const spec=JSON.parse(await fs.readFile('localization/database/qualified-foods.json','utf8'));
 const rows=[{kind:'ingredient',key:'i:sugar',name:'Sugar'},
  {kind:'ingredient',key:'i:off-lima-bean',name:'lima bean'},
  {kind:'ingredient',key:'i:off-tortilla',name:'tortilla'},
  {kind:'ingredient',key:'i:coffee',name:'Coffee'},
  {kind:'meal',key:'m:multi',source:'Bread, multigrain'},
  {kind:'meal',key:'m:whole',source:'Bread, whole grain'},
  {kind:'meal',key:'m:young',source:'Lima beans, immature seeds, raw'},
  {kind:'meal',key:'m:flour',source:'Tortilla, flour'},
  {kind:'meal',key:'m:sugar',source:'Coffee, pre-sweetened with sugar'},
  {kind:'meal',key:'m:sweetener',source:'Coffee, pre-sweetened with low calorie sweetener'}];
 for(const[lang,terms]of Object.entries(spec.translations)){
  const bases={'i:bread':'BREAD','i:off-lima-bean':'LIMA','i:off-tortilla':'TORTILLA','i:coffee':'COFFEE','i:sugar':'SUGAR'};
  const out=qualifiedFoodCatalogue({rows},spec,lang,bases);
  assert.ok(out['m:multi']?.label.endsWith(terms.multigrain),lang);
  assert.ok(out['m:whole']?.label.endsWith(terms.wholeGrain),lang);
  assert.notEqual(out['m:multi'].label,out['m:whole'].label,lang);
  assert.equal(out['m:young']?.label,`LIMA · ${terms.immatureSeeds} · ${terms.raw}`,lang);
  assert.ok(out['m:flour']?.label.endsWith(terms.flourStyle),lang);
  assert.ok(out['m:sugar']?.label.includes(terms.preSweetened),lang);
  assert.ok(out['m:sugar']?.label.endsWith(`${terms.includes}: SUGAR`),lang);
  assert.ok(out['m:sweetener']?.label.endsWith(terms.lowCalorieSweetener),lang);
  assert.ok(!out['m:sweetener']?.label.includes('SUGAR'),lang);
 }
});

test('top loin keeps the named beef cut, steak form and separate bone status',async()=>{
 const spec=JSON.parse(await fs.readFile('localization/database/qualified-foods.json','utf8'));
 const rows=[{kind:'meal',key:'m:cut',source:'Beef, top loin'},
  {kind:'meal',key:'m:steak',source:'Beef, top loin steak, boneless'},
  {kind:'meal',key:'m:other',source:'Pork, top loin steak'}];
 for(const[lang,terms]of Object.entries(spec.translations)){
  const out=qualifiedFoodCatalogue({rows},spec,lang,{'i:beef':'BEEF','i:pork':'PORK'});
  assert.equal(out['m:cut']?.label,`BEEF · ${terms.topLoin}`,lang);
  assert.equal(out['m:steak']?.label,`BEEF · ${terms.topLoin} · ${terms.steak} · ${terms.boneless}`,lang);
  assert.equal(out['m:other'],undefined,lang);
 }
});

test('pizza descriptions retain cheese, crust thickness and preparation origin',async()=>{
 const spec=JSON.parse(await fs.readFile('localization/database/qualified-foods.json','utf8'));
 const rows=[{kind:'ingredient',key:'i:cheese',name:'Cheese'},
  {kind:'meal',key:'m:pizza',name:'pizza',source:'pizza'},
  {kind:'meal',key:'m:thin',source:'Pizza, cheese, from frozen, thin crust'},
  {kind:'meal',key:'m:thick',source:'Pizza, cheese, from restaurant or fast food, thick crust'},
  {kind:'meal',key:'m:unknown',source:'Pizza, cheese, stuffed crust'},
  {kind:'meal',key:'m:dried',source:'Beans, snap, from dried'},
  {kind:'meal',key:'m:sauteed',source:'Beans, snap, sauteed'}];
 for(const[lang,terms]of Object.entries(spec.translations)){
  const out=qualifiedFoodCatalogue({rows},spec,lang,{'m:pizza':'PIZZA','i:cheese':'CHEESE'});
  assert.equal(out['m:thin']?.label,`PIZZA · ${terms.includes}: CHEESE · ${terms.fromFrozen} · ${terms.thinPizzaCrust}`,lang);
  assert.equal(out['m:thick']?.label,`PIZZA · ${terms.includes}: CHEESE · ${terms.fromFastFoodRestaurant} · ${terms.thickPizzaCrust}`,lang);
  assert.equal(out['m:unknown'],undefined,lang);
  assert.equal(out['m:dried']?.label,`${terms.snapBeans} · ${terms.fromDried}`,lang);
  assert.equal(out['m:sauteed']?.label,`${terms.snapBeans} · ${terms.sauteed}`,lang);
 }
});

test('snap-bean pods and preparation origins retain their whole source meaning',async()=>{
 const spec=JSON.parse(await fs.readFile('localization/database/qualified-foods.json','utf8'));
 const rows=[
  {kind:'meal',key:'m:pods',source:'Beans, snap, raw'},
  {kind:'meal',key:'m:frozen',source:'Beans, snap, from frozen'},
  {kind:'meal',key:'m:drymix',source:'Pancakes, from dry mix'},
  {kind:'meal',key:'m:unknown',source:'Beans, snap, with an unspecified proprietary sauce'},
  {kind:'meal',key:'m:other',source:'Mung beans, from frozen'},
  {kind:'meal',key:'m:nondairy',source:'Pancakes, made with non-dairy milk'},
  {kind:'meal',key:'m:pancake',name:'pancake',source:'pancake'},
 ];
 for(const[lang,terms]of Object.entries(spec.translations)){
  const out=qualifiedFoodCatalogue({rows},spec,lang,{'m:pancake':'PANCAKE'});
  assert.ok(out['m:pods']?.label.startsWith(terms.snapBeans+' · '),lang);
  assert.equal(out['m:frozen']?.label,`${terms.snapBeans} · ${terms.fromFrozen}`,lang);
  assert.equal(out['m:drymix']?.label,`PANCAKE · ${terms.fromDryMix}`,lang);
  assert.equal(out['m:unknown'],undefined,lang);
  assert.equal(out['m:other'],undefined,lang);
  assert.equal(out['m:nondairy']?.label,`PANCAKE · ${terms.madeNonDairyMilk}`,lang);
 }
});

test('a prepared-food variant uses a trusted whole meal name and refuses a product-name base',()=>{
 const rows=[{key:'m:pizza',kind:'meal',name:'pizza',source:'pizza'},
  {key:'m:frozen',kind:'meal',source:'Pizza, frozen'}];
 const spec={foods:{pizza:{baseRecord:'m:pizza',recordName:'pizza',facets:{frozen:'frozen'}}},translations:{fr:{frozen:'surgelée'}}};
 assert.equal(qualifiedFoodCatalogue({rows},spec,'fr',{'m:pizza':'pizza'})['m:frozen'].label,'pizza · surgelée');
 assert.equal(qualifiedFoodCatalogue({rows},spec,'fr',{})['m:frozen'],undefined);
 assert.throws(()=>qualifiedFoodCatalogue({rows:[{...rows[0],translationPolicy:'published-name'},rows[1]]},spec,'fr',{'m:pizza':'PRODUCT'}),/base changed/);
});

test('serving context preserves eaten coatings and does not invent a sandwich recipe',async()=>{
 const spec=JSON.parse(await fs.readFile('localization/database/qualified-foods.json','utf8'));
 const rows=[
  {kind:'ingredient',key:'i:avocado',name:'Avocado'},
  {kind:'ingredient',key:'i:fish',name:'Fish'},
  {kind:'meal',key:'m:coating',source:'Chicken, baked, coated, skin / coating not eaten'},
  {kind:'meal',key:'m:sandwich',source:'Avocado, for use on a sandwich'},
  {kind:'meal',key:'m:fish',source:'Fish, cod, NFS'},
 ];
 for(const[lang,terms]of Object.entries(spec.translations)){
  const out=qualifiedFoodCatalogue({rows},spec,lang,{'i:chicken':'CHICKEN','i:avocado':'AVOCADO','i:fish':'FISH'},new Map([['cod',['COD']]]));
  assert.ok(out['m:coating']?.label.includes(terms.skinCoatingNotEaten),lang);
  assert.equal(out['m:sandwich']?.label,`AVOCADO · ${terms.sandwichUse}`,lang);
  assert.ok(out['m:fish']?.label.includes('COD'),lang);
  assert.equal(qualifiedFoodCatalogue({rows:[{kind:'ingredient',key:'i:fish',name:'Fish'},rows.at(-1)]},spec,lang,{'i:fish':'FISH'})['m:fish'],undefined,lang);
 }
});

test('animal-organ descriptors remain scoped to the named source animal',async()=>{
 const spec=JSON.parse(await fs.readFile('localization/database/qualified-foods.json','utf8'));
 const rows=[
  {kind:'meal',key:'m:pork',source:'Pork, fresh, variety meats and by-products, brain, raw'},
  {kind:'meal',key:'m:veal',source:'Veal, variety meats and by-products, pancreas, cooked, braised'},
  {kind:'meal',key:'m:plant',source:'Beans, pancreas, raw'},
 ];
 for(const[lang,terms]of Object.entries(spec.translations)){
  const out=qualifiedFoodCatalogue({rows},spec,lang,{'i:pork':'PORK','i:off-veal':'VEAL'});
  assert.ok(out['m:pork']?.label.includes(terms.brain),lang);
  assert.ok(out['m:veal']?.label.includes(terms.pancreas),lang);
  assert.equal(out['m:plant'],undefined,lang);
  assert.equal(new Set(['brain','lungs','spleen','pancreas'].map(key=>terms[key])).size,4,lang);
 }
});

test('egg-dish alternatives retain named components and hold unknown full recipe fields',async()=>{
 const spec=JSON.parse(await fs.readFile('localization/database/qualified-foods.json','utf8'));
 const rows=[
  ...[['cheese','Cheese'],['off-meat','meat'],['tomato','Tomato'],['butter','Butter']].map(([id,name])=>({kind:'ingredient',key:'i:'+id,name})),
  {kind:'meal',key:'m:plain',source:'Egg omelet or scrambled egg, NS as to fat'},
  {kind:'meal',key:'m:components',source:'Egg omelet or scrambled egg, with cheese, meat, and tomatoes, no added fat'},
  {kind:'meal',key:'m:butter',source:'Egg omelet or scrambled egg, made with butter'},
  {kind:'meal',key:'m:unknown',source:'Egg omelet or scrambled egg, with vegetables other than dark green and/or tomatoes, fat added'},
 ];
 for(const[lang,terms]of Object.entries(spec.translations)){
  const out=qualifiedFoodCatalogue({rows},spec,lang,{'i:cheese':'CHEESE','i:off-meat':'MEAT','i:tomato':'TOMATO','i:butter':'BUTTER'});
  assert.ok(out['m:plain']?.label.startsWith(terms.omeletteOrScrambled),lang);
  assert.ok(out['m:plain']?.label.includes(terms.fatDetailsUnspecified),lang);
  for(const part of ['CHEESE','MEAT','TOMATO'])assert.ok(out['m:components']?.label.includes(part),lang+part);
  assert.ok(out['m:components']?.label.includes(terms.noAddedFat),lang);
  assert.ok(out['m:butter']?.label.includes('BUTTER'),lang);
  assert.equal(out['m:unknown'],undefined,lang);
 }
});

test('dry roasting is a nut preparation and does not assert a fat-free food',async()=>{
 const spec=JSON.parse(await fs.readFile('localization/database/qualified-foods.json','utf8'));
 const rows=[{kind:'ingredient',key:'i:almond',name:'Almond'},
  {kind:'meal',key:'m:almonds',source:'Nuts, almonds, dry roasted, with salt added'}];
 for(const[lang,terms]of Object.entries(spec.translations)){
  const output=qualifiedFoodCatalogue({rows},spec,lang,{'i:almond':'ALMOND'});
  assert.ok(output['m:almonds']?.label.includes(terms.dryRoasted),lang);
  assert.ok(!output['m:almonds']?.label.includes(terms.fatFree),lang);
  assert.ok(output['m:almonds']?.label.includes(terms.withSalt),lang);
 }
 assert.equal(spec.foods.beef.facets['dry roasted'],undefined);
});

test('retail-cut descriptors apply to lamb and veal while cooking banana labels use Musa',async()=>{
 const spec=JSON.parse(await fs.readFile('localization/database/qualified-foods.json','utf8'));
 const rows=[
  {kind:'ingredient',key:'i:off-plantain-banana',name:'plantain banana'},
  {kind:'meal',key:'m:lamb',source:'Lamb, composite of trimmed retail cuts, raw'},
  {kind:'meal',key:'m:veal',source:'Veal, composite of trimmed retail cuts, cooked'},
  {kind:'meal',key:'m:banana',source:'Plantains, green, raw'},
 ];
 for(const[lang,terms]of Object.entries(spec.translations)){
  const labels={'i:lamb':'LAMB','i:off-veal':'VEAL','i:off-plantain-banana':'COOKING BANANA','i:off-plantain':'HERB'};
  const output=qualifiedFoodCatalogue({rows},spec,lang,labels);
  assert.ok(output['m:lamb']?.label.includes(terms.compositeRetailCuts),lang);
  assert.ok(output['m:veal']?.label.includes(terms.compositeRetailCuts),lang);
  assert.ok(output['m:banana']?.label.startsWith('COOKING BANANA'),lang);
  assert.ok(!output['m:banana']?.label.includes('HERB'),lang);
 }
});

test('food fields retain complete parenthesised phrases and reject damaged descriptions',()=>{
 assert.deepEqual(splitFoodDescription('Milk, low fat (1%, fortified), dry'),['Milk','low fat (1%, fortified)','dry']);
 assert.equal(splitFoodDescription('Milk, low fat (1%'),null);
 assert.equal(splitFoodDescription('Milk, low fat) 1%'),null);
});

test('dried foods and packed liquids retain their actual form in every language',async()=>{
 const spec=JSON.parse(await fs.readFile('localization/database/qualified-foods.json','utf8'));
 const rows=[{kind:'ingredient',key:'i:fish',name:'Fish',source:'Fish'},
  {kind:'meal',key:'m:fish',source:'Fish, dried, mixed species',aliasSources:{}},
  {kind:'meal',key:'m:fruit',source:'Apple, canned, solids and liquids',aliasSources:{}}];
 // Keep this fixture independent of any particular database taxonomy version.
 spec.foods.apple={baseRecord:'i:apple',facets:{canned:'canned','solids and liquids':'solidsAndLiquids'}};
 for(const[lang,terms]of Object.entries(spec.translations)){
  const result=qualifiedFoodCatalogue({rows},spec,lang,{'i:fish':'FISH','i:apple':'APPLE'});
  assert.ok(result['m:fish']?.label.includes(terms.dried),lang);
  assert.ok(result['m:fish']?.label.includes(terms.mixedSpecies),lang);
  assert.equal(result['m:fruit']?.label,`APPLE · ${terms.canned} · ${terms.solidsAndLiquids}`,lang);
 }
 for(const[lang,word]of Object.entries({fr:'séché',es:'deshidratado',pt:'desidratado',it:'essiccato',ca:'dessecat'}))
  assert.equal(spec.translations[lang].dried,word);
});

test('ready to heat stays distinct from ready to serve and dry wine is not a dried food',async()=>{
 const spec=JSON.parse(await fs.readFile('localization/database/qualified-foods.json','utf8'));
 for(const[lang,terms]of Object.entries(spec.translations)){
  assert.notEqual(terms.readyHeat,terms.readyServe,lang);
  assert.ok(terms.fromFresh&&terms.mashed&&terms.dryMix,lang);
 }
 assert.equal(spec.foods.soup.facets.condensed,'condensed');
 assert.equal(spec.foods.tea.facets.instant,'instant');
 assert.equal(spec.foods.wine?.facets.dry,undefined);
});

test('whole salad translations cover every row where dressing fragments are not used',async()=>{
 const load=async name=>JSON.parse(await fs.readFile('localization/database/'+name+'.json','utf8'));
 const spec=await load('qualified-foods'),inventory=await load('inventory'),direct=(await load('direct-translations')).translations,overrides=await load('overrides');
 let total=0;
 for(const lang of Object.keys(spec.translations))total+=checkWholeLabels(inventory,spec,lang,direct[lang],overrides[lang]);
 assert.equal(total,58*27);
 assert.throws(()=>checkWholeLabels(inventory,spec,'sk',{},{}),/Missing whole translation/);
});

test('every target has complete dairy qualifiers and exact native free-from labels',async()=>{
 const spec=JSON.parse(await fs.readFile('localization/database/qualified-foods.json','utf8'));
 assert.equal(Object.keys(spec.translations).length,43);
 const inventory={rows:[{kind:'meal',key:'m:dairy',source:'Milk, lactose free, low fat (1%)',aliasSources:{}}]};
 for(const [lang,terms]of Object.entries(spec.translations)){
  for(const rule of Object.values(spec.foods).filter(rule=>!usesWholeLabel(rule,lang)))for(const value of Object.values(rule.facets))for(const facet of Array.isArray(value)?value:[value]){
   if(facet.prefixTerm)assert.ok(terms[facet.prefixTerm],lang);
   if(facet.alternatives)for(const alternative of facet.alternatives)assert.ok(terms[alternative],lang);
   else if(facet.ingredientRecord)assert.match(facet.ingredientRecord,/^i:/);
   else if(facet.foodHeadword)assert.equal(typeof facet.foodHeadword,'string');
   else assert.ok(terms[typeof facet==='string'?facet:facet.term],lang);
  }
  const label=qualifiedFoodCatalogue(inventory,spec,lang)['m:dairy']?.label;
  assert.ok(label?.includes(terms.lactoseFree),lang);
  assert.ok(label?.includes('(1%)'),lang);
 }
 assert.equal(qualifiedFoodCatalogue(inventory,spec,'fr')['m:dairy'].label,'Lait · sans lactose · pauvre en matières grasses (1%)');
 assert.equal(qualifiedFoodCatalogue(inventory,spec,'ja')['m:dairy'].label,'牛乳 · ラクトースフリー · 低脂肪 (1%)');
});

test('complete reviewed compound facets preserve cuts, fractional units and qualifiers',async()=>{
 const spec=JSON.parse(await fs.readFile('localization/database/qualified-foods.json','utf8'));
 const rows=[{kind:'meal',key:'m:cut',source:'Beef, tenderloin steak, boneless, separable lean only, trimmed to 1/8" fat, choice, raw',aliasSources:{}},
  {kind:'meal',key:'m:claim',source:'Beef, gluten free, raw',aliasSources:{}},
  {kind:'meal',key:'m:unknown-claim',source:'Beef, free from an unnamed substance, raw',aliasSources:{}},
  {kind:'meal',key:'m:other',source:'Salmon, raw',aliasSources:{}}];
 const out=qualifiedFoodCatalogue({rows},spec,'fr',{'i:beef':'Bœuf','i:fish':'Poisson'});
 assert.equal(out['m:cut']?.label,'Bœuf · filet · steak · désossé · maigre séparable uniquement · épaisseur de gras externe après parage 1/8″ · catégorie de qualité Choice · cru');
 assert.equal(out['m:claim']?.label,'Bœuf · sans gluten · cru');
 assert.equal(out['m:unknown-claim'],undefined);
 assert.equal(out['m:other'],undefined);
 assert.deepEqual(qualifiedFoodCatalogue({rows},spec,'fr'),{});
});

test('qualified labels retain every qualifier, reject unknown compounds and skip products',()=>{
 const row=(source,key='m:milk lactose free whole',extra={})=>({key,source,kind:'meal',aliasSources:{'milk lactose free whole':'milk lactose free whole'},...extra});
 const spec={foods:{milk:{base:'milk',facets:{'lactose free':'lactoseFree',whole:'whole'}}},translations:{fr:{milk:'Lait',lactoseFree:'sans lactose',whole:'entier'}}};
 const rows=[row('Milk, lactose free, whole'),row('Milk, lactose free, with unknown sauce','m:unknown'),row('Milk chocolate, whole','m:chocolate'),row('Milk, whole','m:product',{translationPolicy:'published-name'}),row('Milk, whole','i:milk',{kind:'ingredient'})];
 const result=qualifiedFoodCatalogue({rows},spec,'fr');
 assert.deepEqual(Object.keys(result),['m:milk lactose free whole']);
 assert.equal(result['m:milk lactose free whole'].label,'Lait · sans lactose · entier');
 assert.deepEqual(result['m:milk lactose free whole'].aliases,['milk lactose free whole']);
 assert.deepEqual(qualifiedFoodCatalogue({rows},spec,'ja'),{});
});

test('a complete compound food takes precedence and never falls back to its individual words',()=>{
 const spec={foods:{cheese:{base:'cheese',facets:{cream:'cream'}},'cheese, cream':{baseHeadword:'cream cheese',facets:{'low fat':'lowFat'}}},translations:{fr:{cheese:'Fromage',cream:'crème',lowFat:'pauvre en matières grasses'}}};
 const rows=[{key:'m:cream',kind:'meal',source:'Cheese, cream, low fat',aliasSources:{}}];
 const dictionary=new Map([['cream cheese',['Fromage frais à tartiner']]]);
 assert.equal(qualifiedFoodCatalogue({rows},spec,'fr',{},dictionary)['m:cream'].label,'Fromage frais à tartiner · pauvre en matières grasses');
 assert.deepEqual(qualifiedFoodCatalogue({rows},spec,'fr'),{});
 assert.deepEqual(qualifiedFoodCatalogue({rows:[{...rows[0],source:'Cheese, cream'}]},spec,'fr'),{});
});

test('an explicit alternative preserves OR and rejects a partially translated choice',()=>{
 const spec={foods:{fish:{base:'fish',facets:{'baked or broiled':{alternatives:['baked','broiled']}}}},translations:{fr:{fish:'Poisson',baked:'cuit au four',broiled:'grillé sous une source de chaleur'}}};
 const rows=[{key:'m:fish',kind:'meal',source:'Fish, baked or broiled',aliasSources:{}}];
 assert.equal(qualifiedFoodCatalogue({rows},spec,'fr')['m:fish'].label,'Poisson · cuit au four / grillé sous une source de chaleur');
 delete spec.translations.fr.broiled;
 assert.deepEqual(qualifiedFoodCatalogue({rows},spec,'fr'),{});
});

test('only reviewed complete multi-field choices can consume commas',()=>{
 const spec={foods:{fish:{base:'fish',facets:{'baked, broiled, or roasted':{alternatives:['baked','broiled','roasted']},raw:'raw',baked:'baked'}}},translations:{fr:{fish:'Poisson',baked:'cuit au four',broiled:'grillé sous le gril',roasted:'rôti',raw:'cru'}}};
 const row=source=>({kind:'meal',key:'m:fish',source,aliasSources:{}});
 assert.equal(qualifiedFoodCatalogue({rows:[row('Fish, baked, broiled, or roasted')]},spec,'fr')['m:fish']?.label,'Poisson · cuit au four / grillé sous le gril / rôti');
 assert.deepEqual(qualifiedFoodCatalogue({rows:[row('Fish, baked, steamed, or roasted')]},spec,'fr'),{});
 assert.equal(qualifiedFoodCatalogue({rows:[row('Fish, raw, baked')]},spec,'fr')['m:fish']?.label,'Poisson · cru · cuit au four');
 delete spec.translations.fr.roasted;
 assert.deepEqual(qualifiedFoodCatalogue({rows:[row('Fish, baked, broiled, or roasted')]},spec,'fr'),{});
});

test('ribeye side-extension specifications remain distinct and keep the original trim measurement',async()=>{
 const spec=JSON.parse(await fs.readFile('localization/database/qualified-foods.json','utf8'));
 const source='Beef, rib eye roast, bone-in, lip-on, separable lean only, trimmed to 1/8" fat, all grades, cooked, roasted';
 const inventory={rows:[{key:'i:beef',kind:'ingredient',name:'Beef',source:'Beef'},{key:'m:on',kind:'meal',source,aliasSources:{}},{key:'m:off',kind:'meal',source:source.replace('lip-on','lip off'),aliasSources:{}}]};
 const labels=qualifiedFoodCatalogue(inventory,spec,'fr',{'i:beef':'Bœuf'});
 assert.ok(labels['m:on']?.label.includes('conservé (lip-on)'));
 assert.ok(labels['m:off']?.label.includes('retiré (lip-off)'));
 assert.ok(labels['m:on']?.label.includes('1/8″'));
 assert.ok(labels['m:off']?.label.includes('avec os'));
});

test('preparation descriptions preserve salt addition and restrict ambiguous sweet, black and iced fields',async()=>{
 const spec=JSON.parse(await fs.readFile('localization/database/qualified-foods.json','utf8'));
 const source=(key,text)=>({key,kind:'meal',source:text,aliasSources:{}});
 const rows=[source('m:salt','Corn, no salt added'),source('m:juice','Orange juice, 100%, freshly squeezed'),source('m:tea','Tea, iced, black'),source('m:bear','Bear, black'),source('m:whey','Whey, sweet'),source('m:rice','Rice, sweet')];
 const inventory=JSON.parse(await fs.readFile('localization/database/inventory.json','utf8'));
 const labels=qualifiedFoodCatalogue({rows:[...inventory.rows.filter(row=>row.kind==='ingredient'),...rows]},spec,'fr',{'i:maize':'Maïs','i:off-orange-juice':'Jus d’orange','i:tea':'Thé','i:whey':'Lactosérum','i:rice':'Riz','i:off-bear':'Ours'});
 assert.ok(labels['m:salt']?.label.includes('sans ajout de sel'));
 assert.ok(!labels['m:salt']?.label.includes('sans sel'));
 assert.ok(labels['m:juice']?.label.includes('100%'));
 assert.ok(labels['m:juice']?.label.includes('fraîchement pressé'));
 assert.ok(labels['m:tea']?.label.includes('glacé'));
 assert.equal(labels['m:bear'],undefined);
 assert.equal(labels['m:whey'],undefined);
 assert.equal(labels['m:rice'],undefined);
});

test('whole spice and nut families keep the actual food and all preparation qualifiers',async()=>{
 const spec=JSON.parse(await fs.readFile('localization/database/qualified-foods.json','utf8'));
 const inventory=JSON.parse(await fs.readFile('localization/database/inventory.json','utf8'));
 const examples=['Spices, fennel seed','Spices, coriander seed','Spices, ginger, ground','Nuts, almonds, raw','Nuts, almonds, honey roasted, unblanched','Seeds, sunflower seed flour'];
 const rows=examples.map((source,n)=>({key:`m:example${n}`,kind:'meal',source,aliasSources:{}}));
 const labels=qualifiedFoodCatalogue({rows:[...inventory.rows.filter(row=>row.kind==='ingredient'),...rows]},spec,'fr',{'i:off-fennel-seed':'Graines de fenouil','i:off-coriander-seed':'Graines de coriandre','i:ginger':'Gingembre','i:almond':'Amande','i:off-sunflower-seed-flour':'Farine de graines de tournesol'});
 assert.equal(labels['m:example0']?.label,'Graines de fenouil');
 assert.equal(labels['m:example1']?.label,'Graines de coriandre');
 assert.ok(labels['m:example2']?.label.includes('moulu'));
 assert.equal(labels['m:example3']?.label,'Amande · cru');
 assert.equal(labels['m:example4'],undefined,'Unreviewed honey roasting and blanching qualifiers must not disappear');
 assert.equal(labels['m:example5']?.label,'Farine de graines de tournesol');
});

test('origin and serving fields do not turn cooked food from raw ingredients into raw food',async()=>{
 const spec=JSON.parse(await fs.readFile('localization/database/qualified-foods.json','utf8'));
 const inventory=JSON.parse(await fs.readFile('localization/database/inventory.json','utf8'));
 const examples=['Potatoes, cooked, from raw, peel eaten, microwaved','Potatoes, cooked, from pre-cooked, peel not eaten','Tea, brewed','Tea, bottled','Potatoes, prepared from recipe'];
 const rows=examples.map((source,n)=>({key:`m:origin${n}`,kind:'meal',source,aliasSources:{}}));
 const labels=qualifiedFoodCatalogue({rows:[...inventory.rows.filter(row=>row.kind==='ingredient'),...rows]},spec,'fr',{'i:potato':'Pomme de terre','i:tea':'Thé'});
 assert.ok(labels['m:origin0']?.label.includes('cuit · préparé à partir du produit cru'));
 assert.ok(labels['m:origin0']?.label.includes('pelure consommée'));
 assert.ok(labels['m:origin0']?.label.includes('micro-ondes'));
 assert.ok(labels['m:origin1']?.label.includes('produit précuit'));
 assert.ok(labels['m:origin1']?.label.includes('pelure non consommée'));
 assert.equal(labels['m:origin2']?.label,'Thé · infusé');
 assert.equal(labels['m:origin3']?.label,'Thé · en bouteille');
 assert.ok(labels['m:origin4']?.label.includes('selon une recette'));
});

test('catalogue classification prefixes keep exact seafood and plant drink identities',async()=>{
 const spec=JSON.parse(await fs.readFile('localization/database/qualified-foods.json','utf8'));
 const inventory=JSON.parse(await fs.readFile('localization/database/inventory.json','utf8'));
 const examples=['Fish, mackerel, cooked, dry heat','Mollusks, squid, raw','Beverages, almond milk','Candies, tamarind'];
 const rows=examples.map((source,n)=>({key:`m:classification${n}`,kind:'meal',source,aliasSources:{}}));
 const labels=qualifiedFoodCatalogue({rows:[...inventory.rows.filter(row=>row.kind==='ingredient'),...rows]},spec,'fr',{'i:off-mackerel':'Maquereau','i:off-squid':'Calmar','i:off-almond-milk':'Lait d’amande','i:off-tamarind':'Tamarin'});
 assert.equal(labels['m:classification0']?.label,'Maquereau · cuit · cuisson à chaleur sèche');
 assert.equal(labels['m:classification1']?.label,'Calmar · cru');
 assert.equal(labels['m:classification2']?.label,'Lait d’amande');
 assert.equal(labels['m:classification3'],undefined,'Tamarind candy must not become raw tamarind');
});

test('whole dairy prefixes preserve their fixed flavour or frozen state and every remaining qualifier',async()=>{
 const spec=JSON.parse(await fs.readFile('localization/database/qualified-foods.json','utf8'));
 const inventory=JSON.parse(await fs.readFile('localization/database/inventory.json','utf8'));
 const sources=['Chocolate milk, reduced fat (2%)','Strawberry milk, reduced sugar','Frozen yogurt, chocolate','Frozen yogurt, an unreviewed manufacturing method','Milk, frozen yogurt'];
 const rows=sources.map((source,n)=>({key:`m:dairy-prefix${n}`,kind:'meal',source,aliasSources:{}}));
 const bases={'i:milk':'MILK','i:strawberry':'STRAWBERRY'};
 const relevant={rows:[...inventory.rows.filter(r=>['i:milk','i:strawberry'].includes(r.key)),...rows]};
 for(const lang of Object.keys(spec.translations)){
  const t=spec.translations[lang],labels=qualifiedFoodCatalogue(relevant,spec,lang,bases);
  assert.ok(labels['m:dairy-prefix0']?.label.includes('MILK'),lang);
  assert.ok(labels['m:dairy-prefix0']?.label.includes(t.chocolate),lang);
  assert.ok(labels['m:dairy-prefix0']?.label.includes(t.reducedFat),lang);
  assert.ok(labels['m:dairy-prefix0']?.label.includes('(2%)'),lang);
  assert.ok(labels['m:dairy-prefix1']?.label.includes('STRAWBERRY'),lang);
  assert.ok(labels['m:dairy-prefix1']?.label.includes(t.reducedSugar),lang);
  assert.ok(labels['m:dairy-prefix2']?.label.includes(t.frozen),lang);
  assert.ok(labels['m:dairy-prefix2']?.label.includes(t.yogurt),lang);
  assert.ok(labels['m:dairy-prefix2']?.label.includes(t.chocolate),lang);
  assert.equal(labels['m:dairy-prefix3'],undefined,lang);
  assert.equal(labels['m:dairy-prefix4'],undefined,lang);
 }
 const partial=structuredClone(spec);delete partial.translations.fr.frozen;
 assert.equal(qualifiedFoodCatalogue(relevant,partial,'fr',bases)['m:dairy-prefix2'],undefined);
 const malformed=structuredClone(spec);malformed.foods['frozen yogurt'].prefixFacets='frozen';
 assert.throws(()=>qualifiedFoodCatalogue(relevant,malformed,'fr',bases),/prefix descriptors need review/);
});

test('whole-grain white and complete catalogue alternatives retain every part of the description',async()=>{
 const spec=JSON.parse(await fs.readFile('localization/database/qualified-foods.json','utf8'));
 const inventory=JSON.parse(await fs.readFile('localization/database/inventory.json','utf8'));
 const sources=['Bagel, whole grain white','Pretzels, coated or flavored','Spinach, chopped or leaf','Pork, loin, blade (chops or roasts), raw','Beef, shoulder pot roast or steak, raw'];
 const rows=sources.map((source,n)=>({key:`m:choice-field${n}`,kind:'meal',source,aliasSources:{}}));
 const bases=Object.fromEntries(inventory.rows.filter(r=>r.kind==='ingredient'||r.kind==='meal').map(r=>[r.key,'BASE-'+r.key]));
 const headwords=new Map([['pretzels',['Bretzels']]]);
 const labels=qualifiedFoodCatalogue({rows:[...inventory.rows,...rows]},spec,'fr',bases,headwords),t=spec.translations.fr;
 assert.ok(labels['m:choice-field0']?.label.includes(t.wholeGrain));
 assert.ok(labels['m:choice-field0']?.label.includes(t.white));
 assert.ok(labels['m:choice-field1']?.label.includes(t.coated+' / '+t.flavoured));
 assert.ok(labels['m:choice-field2']?.label.includes(t.chopped+' / '+t.leafForm));
 assert.ok(labels['m:choice-field3']?.label.includes(t.bladeRegion));
 assert.ok(labels['m:choice-field3']?.label.includes(t.porkChopCut+' / '+t.roastCut));
 assert.ok(labels['m:choice-field4']?.label.includes(t.braisingCut+' / '+t.steak));
 const partial=structuredClone(spec);delete partial.translations.fr.flavoured;
 assert.equal(qualifiedFoodCatalogue({rows:[...inventory.rows,...rows]},partial,'fr',bases,headwords)['m:choice-field1'],undefined);
});

test('compound cut names preserve region and raw state rather than claiming a cooking method',async()=>{
 const spec=JSON.parse(await fs.readFile('localization/database/qualified-foods.json','utf8'));
 const inventory=JSON.parse(await fs.readFile('localization/database/inventory.json','utf8'));
 const sources=['Beef, chuck, clod roast, raw','Beef, shoulder pot roast, raw','Pork, loin, sirloin (chops), raw','Pork, loin, blade (chops), raw','Veal, leg (top round), raw','Beef, chuck eye steak, raw'];
 const rows=sources.map((source,n)=>({key:`m:cut-compound${n}`,kind:'meal',source,aliasSources:{}}));
 const bases=Object.fromEntries(inventory.rows.filter(r=>r.kind==='ingredient'||r.kind==='meal').map(r=>[r.key,'BASE-'+r.key]));
 const labels=qualifiedFoodCatalogue({rows:[...inventory.rows,...rows]},spec,'fr',bases),t=spec.translations.fr;
 assert.ok(labels['m:cut-compound0']?.label.includes(t.shoulderClodCut));
 assert.ok(labels['m:cut-compound0']?.label.includes(t.roastCut));
 assert.ok(labels['m:cut-compound1']?.label.includes(t.braisingCut));
 assert.ok(labels['m:cut-compound2']?.label.includes(t.sirloin));
 assert.ok(labels['m:cut-compound2']?.label.includes(t.porkChopCut));
 assert.ok(labels['m:cut-compound3']?.label.includes(t.bladeRegion));
 assert.ok(labels['m:cut-compound4']?.label.includes(t.topRound));
 for(let n=0;n<5;n++){assert.ok(labels[`m:cut-compound${n}`]?.label.includes(t.raw));assert.ok(!labels[`m:cut-compound${n}`].label.split(' · ').includes(t.roasted));}
 assert.equal(labels['m:cut-compound5'],undefined,'An unreviewed chuck-eye steak must not be turned into ribeye');
});

test('reviewed catalogue component names retain their parent food and reject misleading word matches',async()=>{
 const spec=JSON.parse(await fs.readFile('localization/database/qualified-foods.json','utf8'));
 const inventory=JSON.parse(await fs.readFile('localization/database/inventory.json','utf8'));
 const sources=['Croissant, chocolate','Muffin, pumpkin','Waffles, whole wheat','Muffin, oat bran','Cookie, animal','Crab, cake','Fish, roughy, orange, cooked, dry heat','Croissant, chocolate, undisclosed recipe variation'];
 const rows=sources.map((source,n)=>({key:`m:component-review${n}`,kind:'meal',source,aliasSources:{}}));
 const bases=Object.fromEntries(inventory.rows.filter(r=>r.kind==='ingredient'||r.kind==='meal').map(r=>[r.key,r.name]));
 const labels=qualifiedFoodCatalogue({rows:[...inventory.rows,...rows]},spec,'fr',bases);
 for(const [n,parent,component]of [[0,'croissant','chocolate'],[1,'muffin','pumpkin'],[2,'waffle','whole wheat'],[3,'muffin','oat bran']]){
  assert.ok(labels[`m:component-review${n}`]?.label.toLowerCase().includes(parent));
  assert.ok(labels[`m:component-review${n}`]?.label.toLowerCase().includes(component));
 }
 for(const n of [4,5,6,7])assert.equal(labels[`m:component-review${n}`],undefined);
});

test('cooking with peel, undiluted juice and maize processing retain independent meanings',async()=>{
 const spec=JSON.parse(await fs.readFile('localization/database/qualified-foods.json','utf8'));
 const inventory=JSON.parse(await fs.readFile('localization/database/inventory.json','utf8'));
 const sources=['Potatoes, boiled, cooked in skin, flesh, with salt','Potatoes, microwaved, cooked in skin, skin, without salt','Orange juice, frozen concentrate, unsweetened, undiluted','Corn, sweet, yellow, frozen, kernels on cob, unprepared','Cornmeal, degermed, enriched, yellow','Cornmeal, degermed, with unknown coating'];
 const rows=sources.map((source,n)=>({key:`m:process-review${n}`,kind:'meal',source,aliasSources:{}}));
 const bases=Object.fromEntries(inventory.rows.filter(r=>r.kind==='ingredient').map(r=>[r.key,'BASE-'+r.key]));
 for(const [family,rule]of Object.entries(spec.foods))if(rule.baseRecord)bases[rule.baseRecord]='BASE-'+family;
 for(const lang of Object.keys(spec.translations)){
  const t=spec.translations[lang];
  const labels=qualifiedFoodCatalogue({rows:[...inventory.rows.filter(r=>r.kind==='ingredient'||r.kind==='meal'),...rows]},spec,lang,bases);
  assert.ok(labels['m:process-review0']?.label.includes(t.cookedWithPeel),lang);
  assert.ok(labels['m:process-review0']?.label.includes(t.withSalt),lang);
  assert.ok(labels['m:process-review1']?.label.includes(t.cookedWithPeel),lang);
  assert.ok(labels['m:process-review1']?.label.includes(t.withoutSalt),lang);
  assert.ok(labels['m:process-review2']?.label.includes(t.undilutedState),lang);
  assert.ok(labels['m:process-review2']?.label.includes(t.unsweetened),lang);
  assert.ok(labels['m:process-review3']?.label.includes(t.kernelsStillOnCob),lang);
  assert.ok(labels['m:process-review4']?.label.includes(t.germRemoved),lang);
  assert.ok(labels['m:process-review4']?.label.includes(t.enriched),lang);
  assert.equal(labels['m:process-review5'],undefined,lang);
 }
});

test('bagel variations preserve grain and ingredient distinctions without dropping unknown qualifiers',async()=>{
 const spec=JSON.parse(await fs.readFile('localization/database/qualified-foods.json','utf8'));
 const inventory=JSON.parse(await fs.readFile('localization/database/inventory.json','utf8'));
 const sources=['Bagel, whole wheat, with raisins','Bagel, multigrain, with raisins','Bagels, oat bran','Bagels, egg','Bagel, whole grain purple','Bagel, wheat germ','Bagels, plain, without calcium propionate(includes onion, poppy, sesame)','Bagel, wheat bran'];
 const rows=sources.map((source,n)=>({key:`m:bagel-review${n}`,kind:'meal',source,aliasSources:{}}));
 const bases={'m:bagel':'Bagel','i:wheat':'Blé','i:raisin':'Raisin sec','i:off-oat-bran':'Son d’avoine','i:off-wheat-bran':'Son de blé','i:egg':'Œuf'};
 // Obtain exact ingredient IDs from the frozen reviewed descriptors.
 const oat=spec.foods.bagels.facets['oat bran'];
 if(oat?.ingredientRecord)bases[oat.ingredientRecord]='Son d’avoine';
 const labels=qualifiedFoodCatalogue({rows:[...inventory.rows.filter(r=>r.kind==='ingredient'||r.key==='m:bagel'),...rows]},spec,'fr',bases);
 assert.ok(labels['m:bagel-review0']?.label.includes(spec.translations.fr.wholeGrain));
 assert.ok(labels['m:bagel-review0']?.label.includes('Blé'));
 assert.ok(labels['m:bagel-review0']?.label.includes('Raisin sec'));
 assert.ok(labels['m:bagel-review1']?.label.includes(spec.translations.fr.multigrain));
 assert.ok(labels['m:bagel-review2']?.label.includes('Son d’avoine'));
 assert.ok(labels['m:bagel-review3']?.label.includes('Œuf'));
 for(const n of [4,5,6])assert.equal(labels[`m:bagel-review${n}`],undefined);
 assert.equal(labels['m:bagel-review7']?.label,'Bagel · Son de blé');
 assert.ok(!labels['m:bagel-review7'].label.includes(spec.translations.fr.wholeGrain));
});

test('seafood region and farming qualifiers stay explicit and do not redefine wild rice',async()=>{
 const spec=JSON.parse(await fs.readFile('localization/database/qualified-foods.json','utf8'));
 const inventory=JSON.parse(await fs.readFile('localization/database/inventory.json','utf8'));
 const rows=['Fish, mackerel, Atlantic, raw','Fish, trout, farmed, raw','Fish, trout, wild, raw'].map((source,n)=>({key:`m:seafood${n}`,kind:'meal',source,aliasSources:{}}));
 const labels=qualifiedFoodCatalogue({rows:[...inventory.rows.filter(row=>row.kind==='ingredient'),...rows]},spec,'fr',{'i:off-mackerel':'Maquereau','i:off-trout':'Truite'});
 assert.equal(labels['m:seafood0']?.label,'Maquereau · de l’Atlantique · cru');
 assert.equal(labels['m:seafood1']?.label,'Truite · d’élevage · cru');
 assert.equal(labels['m:seafood2']?.label,'Truite · sauvage · cru');
 assert.notEqual(spec.foods.rice.facets.wild,'wildSeafood');
 assert.notEqual(spec.foods.chicken.facets.farmed,'farmedSeafood');
});
