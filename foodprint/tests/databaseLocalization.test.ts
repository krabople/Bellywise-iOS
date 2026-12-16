import test from 'node:test';
import assert from 'node:assert/strict';
import {configureLocale,t,literal} from '../src/i18n';
import {databaseLabel,databaseExactKeys,databaseSuggestions,databaseSourceQueries,normalizeDatabaseName,isSearchableCatalogueQuery,catalogueSearchWordsMatch} from '../src/i18n/database';
import {findIngredientRecord,ingredientDisplayName,ingredientExclusions,matchIngredientPhrases,expandIngredientExposuresForAnalysis} from '../src/domain/ingredients';
import {gzipSync} from 'node:zlib';
import {unpackDatabase} from '../src/i18n/databaseCodec';
import {resolveFood,canonicalFoodName,catalogueMealDisplayName} from '../src/domain/foods';
import {canonicalLabelContext} from '../src/i18n/labelContext';
import claimAliases from '../src/i18n/labelContextAliases.json';
import reviewedClassifiedRoots from '../src/data/reviewedClassifiedFoodRoots.json';
import extendedGuide from '../src/data/extendedFoodGuide.json';
import databaseInventory from '../localization/database/inventory.json';
import plantainReview from '../localization/database/plantain-banana-review.json';
import {catalogueIngredientRecord,getIngredientInfo} from '../src/domain/ingredients';

test('casein displays its translated description alongside dairy symptom guidance',()=>{
 try {
  for(const language of ['fr','ja','ar'] as const){
   configureLocale({language});
   const description=databaseLabel('d:casein');
   assert.ok(description);
   const info=getIngredientInfo('casein');
   assert.equal(info.whatItIs,description);
   assert.ok(info.symptomContext);
  }
 } finally {configureLocale({language:'en-GB'});}
});

test('dessert labels distinguish mousse from moose in Bengali and Thai',()=>{
 try{
  for(const language of ['bn','th'] as const){
   configureLocale({language});
   const dessert=databaseLabel('m:mousse')!;
   const animal=databaseLabel('m:moose')!;
   assert.deepEqual(databaseExactKeys('m',dessert),['m:mousse']);
   assert.ok(databaseExactKeys('m',animal).includes('m:moose'));
   assert.ok(!databaseExactKeys('m',animal).includes('m:mousse'));
  }
 }finally{configureLocale({language:'en-GB'});}
});

test('French searches distinguish cashew paste, tahini and soybeans',()=>{
 try{
  configureLocale({language:'fr'});
  for(const [label,id,alias] of [
   ['purée de noix de cajou','cashew','cashew nut paste'],
   ['purée de sésame','sesame','sesame tahini'],
   ['edamame','soy','edamame bean']
  ]){
   assert.equal(findIngredientRecord(label)?.id,id,label);
   assert.ok(databaseSourceQueries(label).includes(alias),label);
  }
 }finally{configureLocale({language:'en-GB'});}
});

test('milk searches keep the fat percentage and powder descriptions',()=>{
 try{
  configureLocale({language:'fr'});
  for(const [label,alias] of [
   ['lait à 1 % de matières grasses','1 fat milk'],
   ['lait pauvre en matières grasses','low fat milk'],
   ['lait entier en poudre','powdered whole milk'],
   ['lait écrémé en poudre','nonfat dry milk']
  ]){
   assert.equal(findIngredientRecord(label)?.id,'milk',label);
   assert.ok(databaseSourceQueries(label).includes(alias),label);
  }
  assert.ok(!databaseSourceQueries('lait entier en poudre').includes('nonfat dry milk'));
  assert.ok(!databaseSourceQueries('lait écrémé en poudre').includes('powdered whole milk'));
 }finally{configureLocale({language:'en-GB'});}
});

test('cheese searches distinguish cow, goat and sheep milk',()=>{
 try{
  configureLocale({language:'de'});
  for(const [id,cheese,milk] of [
   ['off-gouda','Gouda','Kuhmilch'],
   ['off-picodon','Picodon','Ziegenmilch'],
   ['off-roquefort','Roquefort','Schafsmilch']
  ]){
   const query=cheese+' Käse aus '+milk;
   assert.deepEqual(databaseExactKeys('i',query),['i:'+id]);
   assert.equal(findIngredientRecord(query)?.id,id);
   for(const other of ['Kuhmilch','Ziegenmilch','Schafsmilch']){
    if(other!==milk)assert.ok(!databaseExactKeys('i',cheese+' Käse aus '+other).includes('i:'+id));
   }
  }
 }finally{configureLocale({language:'en-GB'});}
});

test('skimmed and semi-skimmed sweetened condensed milk keep their own search results',()=>{
 const skim='off-sweetened-condensed-skimmed-milk';
 const semi='off-sweetened-condensed-semi-skimmed-milk';
 try{
  for(const [language,full,partial] of [
   ['nl','gesuikerde gecondenseerde magere melk','gesuikerde gecondenseerde halfvolle melk'],
   ['fr','lait concentré sucré écrémé','lait concentré sucré demi-écrémé'],
   ['es-ES','leche descremada condensada azucarada','leche condensada semidesnatada azucarada'],
   ['ro','Lapte degresat condensat îndulcit','Lapte semidegresat condensat îndulcit']
  ] as const){
   configureLocale({language});
   for(const [name,id,other] of [[full,skim,semi],[partial,semi,skim]]){
    assert.equal(findIngredientRecord(name)?.id,id,name);
    assert.ok(!databaseExactKeys('i',name).includes('i:'+other),name);
    assert.equal(findIngredientRecord(databaseLabel('i:'+id)!)?.id,id,name);
   }
  }
 }finally{configureLocale({language:'en-GB'});}
});

test('Arabic urad and black lentils retain distinct search owners',()=>{
 try{
  configureLocale({language:'en-GB'});
  assert.equal(findIngredientRecord('white lentil')?.id,'off-white-lentil');
  assert.equal(findIngredientRecord('white lentils')?.id,'off-white-lentil');
  configureLocale({language:'ar'});
  const urad=databaseLabel('i:off-black-gram')!;
  const splitUrad=databaseLabel('i:off-white-lentil')!;
  assert.ok(urad.includes('Vigna mungo'));
  assert.ok(splitUrad.includes('Vigna mungo'));
  assert.equal(findIngredientRecord(urad)?.id,catalogueIngredientRecord('off-black-gram')?.id);
  assert.equal(findIngredientRecord(splitUrad)?.id,catalogueIngredientRecord('off-white-lentil')?.id);
  assert.deepEqual(databaseExactKeys('i','عدس أسود'),['i:off-black-lentils']);
  assert.ok(databaseSourceQueries('عدس أسود').includes('black lentils'));
  assert.ok(!databaseSourceQueries('عدس أسود').includes('black gram'));
  assert.ok(!databaseSourceQueries('عدس أبيض').includes('white lentil'));
  assert.notEqual(findIngredientRecord('عدس أبيض')?.id,'off-white-lentil');
  assert.equal(findIngredientRecord('urd bean')?.id,catalogueIngredientRecord('off-black-gram')?.id);
 } finally{configureLocale({language:'en-GB'});}
});

test('native tomato and tomatillo names lead to different foods',()=>{
 try{
  configureLocale({language:'ar'});
  const tomatillo=databaseLabel('i:off-tomatillo')!;
  assert.equal(findIngredientRecord('طماطم')?.id,'tomato');
  assert.equal(findIngredientRecord(tomatillo)?.id,'off-tomatillo');
  assert.ok(!databaseSourceQueries('طماطم').includes('tomatillo'));
  configureLocale({language:'zh-Hans'});
  assert.equal(findIngredientRecord(databaseLabel('i:off-tomatillo')!)?.id,'off-tomatillo');
  assert.ok(!databaseExactKeys('i','番茄酱').includes('i:off-tomatillo'));
  assert.ok(!databaseSourceQueries('番茄酱').includes('tomatillo'));
 } finally{configureLocale({language:'en-GB'});}
});

test('eau-de-vie searches recognise the spirit and preserve the meat record',()=>{
 try{
  configureLocale({language:'vi'});
  assert.equal(findIngredientRecord('Rượu chưng cất eau-de-vie')?.id,'off-eau-de-vie');
  assert.equal(findIngredientRecord('Thịt lừa')?.id,'off-donkey-meat');
  const queries=databaseSourceQueries('Rượu chưng cất eau-de-vie');
  assert.ok(queries.includes('eau de vie'));
  assert.ok(!queries.includes('donkey meat'));
  configureLocale({language:'id'});
  assert.equal(findIngredientRecord('Minuman suling eau-de-vie')?.id,'off-eau-de-vie');
  assert.equal(findIngredientRecord('Daging keledai')?.id,'off-donkey-meat');
 } finally{configureLocale({language:'en-GB'});}
});

test('corrected Gujarati and Odia names survive public supplements and legacy fallback lookup',()=>{
 try{
  configureLocale({language:'gu'});
  assert.ok(databaseLabel('i:shellfish')?.includes('શેલફિશ'));
  assert.ok(databaseExactKeys('i','શેલફિશ').includes('i:shellfish'));
  assert.ok(databaseExactKeys('i','ધુમાડો').includes('i:off-smoke'));
  assert.equal(findIngredientRecord('ધુમાડો')?.id,'off-smoke');
  configureLocale({language:'or'});
  assert.ok(databaseLabel('i:off-mollusc')?.includes('ମୋଲସ୍କ'));
  assert.ok(databaseExactKeys('i','ମୋଲସ୍କ').includes('i:off-mollusc'));
  assert.ok(!databaseExactKeys('i','ସନ୍ଧିପଦ').includes('i:off-mollusc'));
  assert.notEqual(findIngredientRecord('ସନ୍ଧିପଦ')?.id,'off-mollusc');
 }finally{configureLocale({language:'en-GB'});}
});

test('native brewer yeast and horseradish names cannot silently select different foods',()=>{
 try{
  configureLocale({language:'ja'});
  assert.ok(databaseExactKeys('i','ビール酵母').includes('i:off-brewers-yeast'));
  assert.notEqual(findIngredientRecord('ビール酵母')?.id,'off-bakers-yeast');
  configureLocale({language:'bn'});
  assert.ok(databaseExactKeys('i','হর্সর‍্যাডিশ').includes('i:off-horseradish'));
  assert.ok(!databaseExactKeys('i','সজিনা').includes('i:off-horseradish'));
  assert.notEqual(findIngredientRecord('সজিনা')?.id,'off-horseradish');
 }finally{configureLocale({language:'en-GB'});}
});

test('native whole food names stay intact and known ambiguous names require a choice',()=>{
 try{
  configureLocale({language:'ca'});
  assert.equal(findIngredientRecord('formatge crema')?.id,'cream-cheese');
  assert.deepEqual(matchIngredientPhrases('formatge crema').map(r=>r.id),['cream-cheese']);
  configureLocale({language:'id'});
  const options=databaseExactKeys('i','saus tomat');
  assert.ok(options.includes('i:off-ketchup'));
  assert.ok(options.includes('i:off-tomato-sauce'));
  assert.equal(findIngredientRecord('saus tomat'),undefined,'A broad native sauce name is not a unique type');
  assert.deepEqual(matchIngredientPhrases('saus tomat'),[],'Do not split an ambiguous named sauce into tomato and generic sauce');
  assert.equal(findIngredientRecord('saus tomat (ketchup)')?.id,'off-ketchup','The qualified type remains usable');
  assert.deepEqual(new Set(matchIngredientPhrases('salt, sugar').map(r=>r.id)),new Set(['salt','sugar']),'Ordinary multi-ingredient lists still work');
 }finally{configureLocale({language:'en-GB'});}
});

test('native moringa vegetables stay separate from poultry and ordinary spinach',()=>{
 try{
  const cases=[
   ['fr','feuilles de moringa','gousses de moringa','tétragone cornue (épinard de Nouvelle-Zélande)'],
   ['hi','सहजन के पत्ते','सहजन की फलियाँ','न्यूज़ीलैंड पालक (टेट्रागोनिया)'],
   ['ja','モリンガの葉','モリンガのさや','ツルナ'],
   ['gu','સરગવાનાં પાન','સરગવાની શીંગો','ન્યૂઝીલેન્ડ સ્પિનચ (ટેટ્રાગોનિયા)'],
  ] as const;
  for(const[language,leaf,pod,tetragonia]of cases){
   configureLocale({language});
   assert.equal(findIngredientRecord(leaf)?.id,'off-drumstick-leaves',language);
   assert.equal(findIngredientRecord(pod)?.id,'off-drumstick-pods',language);
   assert.equal(findIngredientRecord(tetragonia)?.id,'off-new-zealand-spinach',language);
  }
  configureLocale({language:'gu'});
  assert.equal(findIngredientRecord('સરગવાના પાન')?.id,'off-drumstick-leaves');
 }finally{configureLocale({language:'en-GB'});}
});

test('Italian vegetable dishes and Malayalam pepper tea never become unrelated sausage or mint recipes',()=>{
 try{
  configureLocale({language:'it'});
  assert.deepEqual(resolveFood('peperoni').ingredients.map(row=>row.id),['pepper']);
  const pizza=resolveFood('pizza ai peperoni').ingredients.map(row=>row.id);
  assert.ok(pizza.includes('pepper'));
  assert.ok(!pizza.includes('pork')&&!pizza.includes('off-pepperoni'));
  assert.ok(resolveFood('pepperoni pizza').ingredients.some(row=>row.id==='pork'||row.id==='off-pepperoni'));
  for(const language of ['en-GB','ml'] as const){
   configureLocale({language});
   assert.ok(!resolveFood('കുരുമുളക് ചായ').ingredients.some(row=>row.id==='peppermint'));
  }
 }finally{configureLocale({language:'en-GB'});}
});

test('legacy native aliases never turn a bell pepper into Piper spice or a leaf into bell pepper',()=>{
 try{
  for(const language of ['en-GB','it'] as const){
   configureLocale({language});
   assert.equal(findIngredientRecord('peperone verde')?.id,'pepper',language);
   assert.deepEqual(resolveFood('peperone verde').ingredients.map(row=>row.id),['pepper'],language);
  }
  for(const language of ['en-GB','ml'] as const){
   configureLocale({language});
   assert.equal(findIngredientRecord('കുരുമുളക്')?.id,'off-pepper',language);
   assert.equal(findIngredientRecord('കാപ്സിക്കം')?.id,'pepper',language);
  }
  configureLocale({language:'or'});
  assert.equal(findIngredientRecord('କ୍ୟାପ୍ସିକମ୍')?.id,'pepper');
  assert.notEqual(findIngredientRecord('ବେଲପତ୍ର')?.id,'pepper');
 }finally{configureLocale({language:'en-GB'});}
});

test('source cooking bananas remain distinct from the ambiguous plantain herb',()=>{
 for(const[id,source]of Object.entries(plantainReview.sources)){
  const meal=extendedGuide.records.find(row=>row.id===id);
  assert.equal(meal?.name,source,id);
  assert.ok(meal?.ingredients.includes('off-plantain-banana'),id);
  assert.ok(!meal?.ingredients.includes('off-plantain'),id);
 }
 try{
  configureLocale({language:'en-GB'});
  assert.deepEqual(resolveFood('plantains green raw').ingredients.map(row=>row.id),['off-plantain-banana']);
  assert.deepEqual(resolveFood('plantain raw').ingredients.map(row=>row.id),['off-plantain-banana']);
  assert.notEqual(catalogueIngredientRecord('off-plantain')?.id,catalogueIngredientRecord('off-plantain-banana')?.id);
  assert.notEqual(catalogueIngredientRecord('off-ribwort-plantain')?.id,catalogueIngredientRecord('off-plantain-banana')?.id);
 }finally{configureLocale({language:'en-GB'});}
});

test('reviewed single-food mappings retain their exact source and catalogue identities',()=>{
 const meals=new Map(extendedGuide.records.map(row=>[row.names[0],row]));
 for(const[key,entry]of Object.entries(reviewedClassifiedRoots.records)){
  assert.equal(meals.get(key)?.name,entry.source,key);
  assert.ok(entry.ingredientIds.length>=1&&entry.ingredientIds.length<=2,key);
  for(const id of entry.ingredientIds)assert.ok(catalogueIngredientRecord(id),`${key}: ${id}`);
  assert.equal(databaseInventory.rows.find(row=>row.key==='i:'+entry.ingredientIds[0])?.name,entry.ingredientName,key);
  if(entry.ingredientIds.includes('salt'))assert.match(entry.source,/, with salt(?:,|$)/i);
 }
 assert.ok(Object.keys(reviewedClassifiedRoots.records).length>=145);
});

test('classified nuts, fish and coconut water log their named material without guessed additions',()=>{
 try{
  for(const language of ['en-GB','fr','gu'] as const){
   configureLocale({language});
   for(const[key,ids]of [
    ['nuts almonds',['almond']],
    ['nuts cashew nuts raw',['cashew']],
    ['fish mackerel atlantic cooked dry heat',['off-mackerel']],
    ['nuts coconut water liquid from coconuts',['off-coconut-water']],
   ] as const){
    assert.deepEqual(resolveFood(catalogueMealDisplayName(key)).ingredients.map(row=>row.id),[...ids],`${language}: ${key}`);
   }
  }
 }finally{configureLocale({language:'en-GB'});}
});

test('reviewed Odia food identities exclude known mistranslations and preserve different substances',()=>{
 try{
  configureLocale({language:'or'});
  assert.equal(findIngredientRecord('ଚିନାବାଦାମ')?.id,'peanut');
  assert.equal(findIngredientRecord('ଚିନାବାଦାମ ବଟର')?.id,'peanut');
  assert.equal(findIngredientRecord('କଦଳୀ')?.id,'banana');
  assert.notEqual(findIngredientRecord('କଦଳୀ ବଟା')?.id,'peanut');
  assert.equal(findIngredientRecord('ବେସନ')?.id,'chickpea');
  assert.notEqual(findIngredientRecord('ଛେନା ମଇଦା')?.id,'chickpea');
  assert.equal(findIngredientRecord('ଖଜୁରି ଫଳ')?.id,'date');
  assert.equal(findIngredientRecord('ଲାକ୍ଟେଜ୍')?.id,'off-lactase');
  assert.equal(findIngredientRecord('ଲାକ୍ଟୋଜ୍')?.id,'lactose');
  assert.deepEqual(resolveFood('ଚିନାବାଦାମ ବଟର').ingredients.map(i=>i.id),resolveFood('peanut butter').ingredients.map(i=>i.id));
 }finally{configureLocale({language:'en-GB'});}
});

test('Gujarati whey and buttermilk remain different dairy substances',()=>{
 try{
  configureLocale({language:'gu'});
  assert.equal(findIngredientRecord('છાશ')?.id,'buttermilk');
  assert.equal(findIngredientRecord('વ્હે')?.id,'whey');
  assert.equal(findIngredientRecord('વ્હે પાઉડર')?.id,'whey');
  assert.equal(findIngredientRecord('પનીર બનાવ્યા પછીનું પાણી')?.id,'whey');
 }finally{configureLocale({language:'en-GB'});}
});

test('Gujarati whole names separate rye, mustard, anise, fennel and mint varieties',()=>{
 try{
  configureLocale({language:'gu'});
  assert.equal(findIngredientRecord('ર્યે અનાજ')?.id,'rye');
  assert.equal(findIngredientRecord('રાઈ')?.id,'off-mustard-seed');
  assert.equal(findIngredientRecord('મસ્ટર્ડ')?.id,'mustard');
  assert.equal(findIngredientRecord('એનિસના બીજ')?.id,'off-aniseed');
  assert.equal(findIngredientRecord('વરિયાળી')?.id,'off-fennel-seed');
  assert.equal(findIngredientRecord('ફેનેલ')?.id,'off-fennel');
  assert.equal(findIngredientRecord('ફુદીનો')?.id,'off-mint');
  assert.equal(findIngredientRecord('પેપરમિન્ટ')?.id,'peppermint');
  assert.equal(findIngredientRecord('ઈંડાં')?.id,'egg');
  for(const[local,english]of [['વરિયાળી','fennel seed'],['એનિસના બીજ','aniseed'],['ર્યે અનાજ','rye'],['ફુદીનો','mint'],['પેપરમિન્ટ','peppermint']])
   assert.deepEqual(resolveFood(local).ingredients.map(i=>i.id),resolveFood(english).ingredients.map(i=>i.id),local);
 }finally{configureLocale({language:'en-GB'});}
});

test('Hindi whole-food searches distinguish seeds, grain, mint and milk enzyme',()=>{
 try{
  configureLocale({language:'hi'});
  for(const[local,english]of [['राई','mustard seed'],['राई अनाज','rye'],['सौंफ','fennel seed'],['पुदीना','mint'],['पेपरमिंट','peppermint'],['पनीर','paneer'],['लैक्टेज','lactase'],['लैक्टोज','lactose']]){
   assert.equal(findIngredientRecord(local)?.id,findIngredientRecord(english)?.id,local);
   assert.deepEqual(resolveFood(local).ingredients.map(i=>i.id),resolveFood(english).ingredients.map(i=>i.id),local);
  }
  assert.notEqual(findIngredientRecord('लैक्टेज')?.id,findIngredientRecord('लैक्टोज')?.id);
 }finally{configureLocale({language:'en-GB'});}
});

test('Gujarati contextual names preserve culinary basil, asparagus and beaver identities',()=>{
 try{
  configureLocale({language:'gu'});
  for(const[local,id]of [['બેઝિલ','basil'],['બેઝિલનો અર્ક','off-basil-extract'],['બેઝિલનું પાન','off-basil-leaf'],['એસ્પારાગસ','off-asparagus'],['બીવર','off-beaver']])
   assert.equal(findIngredientRecord(local)?.id,id,local);
  assert.notEqual(findIngredientRecord('શતાવરી')?.id,'off-asparagus');
  assert.notEqual(findIngredientRecord('જળબિલાડી')?.id,'off-beaver');
  assert.notEqual(findIngredientRecord('તુલસી')?.id,'basil');
  assert.notEqual(findIngredientRecord('તકમરિયાં')?.id,'basil');
  assert.equal(findIngredientRecord('જરદાળુ')?.id,findIngredientRecord('apricot')?.id);
  assert.equal(findIngredientRecord('બેકિંગ પાવડર')?.id,findIngredientRecord('baking powder')?.id);
 }finally{configureLocale({language:'en-GB'});}
});

test('a plain native ingredient does not become a generic classified meal',()=>{
 try{
  configureLocale({language:'gu'});
  assert.deepEqual(resolveFood('એનિસના બીજ').ingredients.map(row=>row.id),['off-aniseed']);
  const explicitlySelected=catalogueMealDisplayName('spices anise seed');
  assert.equal(canonicalFoodName(explicitlySelected),'spices anise seed');
  assert.deepEqual(resolveFood(explicitlySelected).ingredients.map(row=>row.id),['off-aniseed']);
  assert.deepEqual(resolveFood('spices anise seed').ingredients.map(row=>row.id),['off-aniseed']);
  assert.deepEqual(resolveFood(catalogueMealDisplayName('bread')).ingredients.map(row=>row.id),resolveFood('bread').ingredients.map(row=>row.id));
 }finally{configureLocale({language:'en-GB'});}
});

test('tulsi and culinary basil remain different plants across native scripts and fallback aliases',()=>{
 try{
  for(const[language,culinary,holy]of [['hi','बेसिल','तुलसी'],['gu','બેઝિલ','તુલસી'],['mr','बेसिल','तुळस'],['kn','ಬೇಸಿಲ್','ತುಳಸಿ'],['bn','বেসিল','তুলসী'],['pa','ਬੇਸਿਲ','ਤੁਲਸੀ'],['or','ବେସିଲ୍','ତୁଳସୀ'],['ta','பேஸில்','துளசி'],['te','బేసిల్','తులసి'],['ml','ബേസിൽ','തുളസി'],['ur','بیسل','تلسی']] as const){
   configureLocale({language});
   assert.equal(findIngredientRecord(culinary)?.id,'basil',language);
   assert.equal(findIngredientRecord(holy)?.id,'off-tulsi',language);
  }
  configureLocale({language:'en-GB'});
  assert.equal(findIngredientRecord('तुलसी')?.id,'off-tulsi');
  assert.equal(findIngredientRecord('துளசி')?.id,'off-tulsi');
 }finally{configureLocale({language:'en-GB'});}
});

test('local numeral forms retain vitamin and additive identities',()=>{
 try{
  for(const language of ['ar','hi','th'] as const){
   configureLocale({language});
   for(const spelling of ['B٣','B۳','B३','B๓','Ｂ３'])
    assert.equal(findIngredientRecord(spelling)?.id,'niacin',spelling);
   for(const spelling of ['E٤٢٠','E۴۲۰','E४२०','E๔๒๐'])
    assert.equal(findIngredientRecord(spelling)?.id,'sorbitol',spelling);
  }
 }finally{configureLocale({language:'en-GB'});}
});

test('Arabic reading marks do not hide an ingredients heading or a free-from claim',()=>{
 assert.match(canonicalLabelContext('المكوّنات: أرز'),/^Ingredients:/);
 assert.ok(ingredientExclusions('خالٍ من الغلوتين').includes('gluten'));
 assert.ok(!ingredientExclusions('without gluten added').includes('gluten'));
});

test('native free-from claims are not plucked into ingredients or confused with no-added claims',()=>{
 const wheat=[{id:'wheat',name:'Wheat',confidence:'confirmed' as const}],milk=[{id:'milk',name:'Milk',confidence:'confirmed' as const}];
 for(const claim of ['ગ્લુટેન-મુક્ત','ગ્લુટેન  મુક્ત','ग्लूटेन-मुक्त','গ্লুটেন-মুক্ত','ଗ୍ଲୁଟେନ୍-ମୁକ୍ତ','گلوٹین سے پاک','بدون الغلوتين']){
  assert.ok(ingredientExclusions(claim).includes('gluten'),claim);
  assert.deepEqual(matchIngredientPhrases(claim),[],claim);
  assert.ok(!expandIngredientExposuresForAnalysis(wheat,claim).some(i=>i.id==='gluten'),claim);
 }
 for(const claim of ['no gluten added','sans gluten ajouté','ohne zugesetztes Gluten','ગ્લુટેન ઉમેર્યા વગર','बिना ग्लूटेन डाले','بدون غلوتين مضاف','خالية من الجلوتين المضاف','글루텐 무첨가','글루텐무첨가']){
  assert.ok(!ingredientExclusions(claim).includes('gluten'),claim);
  assert.deepEqual(matchIngredientPhrases(claim),[],claim);
  assert.ok(expandIngredientExposuresForAnalysis(wheat,claim).some(i=>i.id==='gluten'),claim);
 }
 for(const claim of ['લેક્ટોઝ ઉમેર્યા વગર','بिना लैक्टोज मिलाए','بدون اللاكتوز المضاف','유당 무첨가'])
  assert.ok(expandIngredientExposuresForAnalysis(milk,claim).some(i=>i.id==='lactose'),claim);
 for(const claim of ['ગ્લુટેન-મુક્ત નથી','ग्लूटेन-मुक्त नहीं है','ଗ୍ଲୁଟେନ୍-ମୁକ୍ତ ନୁହେଁ','글루텐프리 아님','no es sin gluten','não é sem glúten','non è senza glutine'])
  assert.ok(!ingredientExclusions(claim).includes('gluten'),claim);
});

test('all native no-added aliases retain naturally present gluten and lactose in analysis',()=>{
 for(const[lang,row]of Object.entries(claimAliases)){
  for(const phrase of row['No added gluten']??[]){
   assert.equal(canonicalLabelContext(phrase).trim().toLowerCase(),'no added gluten',lang+'/'+phrase);
   assert.ok(!ingredientExclusions(phrase).includes('gluten'),lang+'/'+phrase);
  }
  for(const phrase of row['No added lactose']??[]){
   assert.equal(canonicalLabelContext(phrase).trim().toLowerCase(),'no added lactose',lang+'/'+phrase);
   assert.ok(!ingredientExclusions(phrase).includes('lactose'),lang+'/'+phrase);
  }
 }
});

test('native vegetarian claims never become vegan and milk-free never means free milk',()=>{
 for(const value of ['نباتي','शाकाहारी','ಸಸ್ಯಾಹಾರಿ','സസ്യാഹാരം','ਸ਼ਾਕਾਹਾਰੀ','சைவம்','శాకాహారం','Ăn chay','素食'])
  assert.equal(canonicalLabelContext(value),'Vegetarian',value);
 for(const value of ['نباتي صرف','वीगन','ವೀಗನ್','വീഗൻ','व्हीगन','ਵੀਗਨ','வீகன்','వీగన్','Thuần chay','纯素','純素'])
  assert.equal(canonicalLabelContext(value),'Vegan',value);
 for(const value of ['দুধমুক্ত','દૂધરહિત','दूध रहित','ಹಾಲು ರಹಿತ','പാൽ ഇല്ലാത്തത്','दूधविरहित','Sem leite','பால் இல்லாதது','పాలు లేనిది','دودھ سے پاک'])
  assert.equal(canonicalLabelContext(value),'Milk free',value);
 for(const value of ['दूध मुफ़्त','دودھ مفت','Leite grátis'])
  assert.notEqual(canonicalLabelContext(value),'Milk free',value);
});

test('local-language lookup preserves substance IDs, including French false friends',()=>{
 try{
  configureLocale({language:'fr'});
  assert.equal(findIngredientRecord('raisin')?.id,'grape','French raisin means a grape, not an English raisin');
  assert.equal(findIngredientRecord('lait')?.id,'milk');
  assert.equal(findIngredientRecord('cacao maigre')?.id,'cocoa','reviewed curated alias is retained');
  assert.equal(ingredientDisplayName('maize','Maize / corn').toLocaleLowerCase('fr'),'maïs','the base food must not be labelled as corn starch');
  assert.ok(databaseExactKeys('i',databaseLabel('i:milk')!).includes('i:milk'));
  configureLocale({language:'ar'});
  const milk=ingredientDisplayName('milk','Milk');
  assert.match(milk,/\p{Script=Arabic}/u);
  assert.equal(findIngredientRecord(milk)?.id,'milk');
  assert.ok(databaseSuggestions('i',milk.slice(0,-1)).includes('i:milk'));
 }finally{configureLocale({language:'en-GB'});}
});

test('switching languages clears the lookup index and preserves qualified free-from claims',()=>{
 try{
  configureLocale({language:'fr'});const french=databaseLabel('i:milk');assert.ok(french);
  assert.ok(ingredientExclusions('sans lactose').includes('lactose'));
  assert.equal(findIngredientRecord('sans gluten'),undefined);
  configureLocale({language:'ar'});assert.notEqual(databaseLabel('i:milk'),french);
  configureLocale({language:'en-GB'});assert.equal(databaseLabel('i:milk'),undefined);
  assert.equal(findIngredientRecord('raisin')?.id,'raisin');
 }finally{configureLocale({language:'en-GB'});}
});

test('search normalization accepts common keyboard spellings without dropping Indic vowel marks',()=>{
 assert.equal(normalizeDatabaseName('Œuf'),normalizeDatabaseName('oeuf'));
 assert.equal(normalizeDatabaseName('حَلِيب'),normalizeDatabaseName('حليب'));
 assert.notEqual(normalizeDatabaseName('दाल'),normalizeDatabaseName('दल'));
 assert.equal(normalizeDatabaseName('حليب ٢%'),normalizeDatabaseName('حليب 2%'));
 assert.equal(normalizeDatabaseName('दूध २%'),normalizeDatabaseName('दूध 2%'));
});

test('compressed public catalogue names survive UTF-8 decoding across supported scripts',()=>{
 const labels={'i:milk':'حليب · lait · 牛乳 · दूध · ਦੁੱਧ · പാലും · 🥛'};
 const input={schema:1 as const,labels,aliases:{}};
 const packed={schema:1 as const,gzip:gzipSync(JSON.stringify(input)).toString('base64')};
 assert.deepEqual(unpackDatabase(packed),input);
 assert.throws(()=>unpackDatabase({schema:1,gzip:'not a gzip file'}));
});

test('unspaced languages can search a one-character food and terms inside compounds',()=>{
 assert.equal(isSearchableCatalogueQuery('茶'),true);
 assert.equal(isSearchableCatalogueQuery('차'),true);
 assert.equal(isSearchableCatalogueQuery('a'),false);
 assert.equal(catalogueSearchWordsMatch(['巧克力'],['无糖牛奶巧克力'],true),true);
 assert.equal(catalogueSearchWordsMatch(['茶'],['抹茶拿铁'],true),true);
 assert.equal(catalogueSearchWordsMatch(['choc'],['dark','chocolate']),true);
 assert.equal(catalogueSearchWordsMatch(['nut'],['coconut']),false);
});

test('already translated Italian milk is not reinterpreted as the English latte drink',()=>{
 try{
  configureLocale({language:'it'});
  const milk=ingredientDisplayName('milk','Milk');
  assert.equal(milk.toLocaleLowerCase('it'),'latte');
  const label=t('With {0}',[literal(milk)]);
  assert.match(label,/latte/i);
  assert.doesNotMatch(label,/macchiato/i);
 }finally{configureLocale({language:'en-GB'});}
});

test('English and translated meals retain the same recipe owner and free-from context',()=>{
 try{
  configureLocale({language:'en-GB'});
  assert.deepEqual(resolveFood('pasta').ingredients.map(r=>r.id),['wheat']);
  assert.deepEqual(resolveFood('gluten free pasta').ingredients.map(r=>r.id),['rice','maize']);
  const english=resolveFood('brownie').ingredients.map(r=>r.id);
  configureLocale({language:'fr'});
  assert.deepEqual(resolveFood(databaseLabel('m:brownie')!).ingredients.map(r=>r.id),english);
  assert.deepEqual(resolveFood('pâtes sans gluten').ingredients.map(r=>r.id),['rice','maize']);
 }finally{configureLocale({language:'en-GB'});}
});

test('bell peppers and green peppercorns stay different foods across language scripts',()=>{
 try{
  configureLocale({language:'en-GB'});
  const bell=findIngredientRecord('bell pepper')!.id,spice=findIngredientRecord('green pepper')!.id;
  assert.notEqual(bell,spice);
  for(const [language,vegetable,peppercorn]of [
   ['zh-Hans','青椒','绿胡椒粒'],['zh-Hant','青椒','綠胡椒粒'],
   ['bn','ক্যাপসিকাম','সবুজ গোলমরিচ'],['or','କ୍ୟାପ୍ସିକମ୍','ଗୋଲମରିଚର ସବୁଜ ଦାନା'],
   ['el','Γλυκιά πιπεριά','Πράσινοι κόκκοι πιπεριού'],['it','Peperone dolce','Pepe verde in grani'],
   ['fr','Poivron','Poivre vert en grains'],['de','Gemüsepaprika','Grüne Pfefferkörner'],
  ] as const){
   configureLocale({language});
   assert.equal(findIngredientRecord(vegetable)?.id,bell,language+': vegetable');
   assert.equal(findIngredientRecord(peppercorn)?.id,spice,language+': spice');
  }
  configureLocale({language:'zh-Hans'});
  assert.ok(!databaseExactKeys('i','青椒').includes('i:off-green-pepper'));
  configureLocale({language:'bn'});
  assert.ok(!databaseExactKeys('i','গোলমরিচ').includes('i:pepper'));
  configureLocale({language:'or'});
  assert.ok(!databaseExactKeys('i','ବେଲପତ୍ର').includes('i:pepper'));
 }finally{configureLocale({language:'en-GB'});}
});

test('native food homographs keep their local meaning while English still works',()=>{
 try{
  configureLocale({language:'en-GB'});
  const cake=resolveFood('cake').ingredients.map(r=>r.id),noodles=resolveFood('pasta').ingredients.map(r=>r.id);
  configureLocale({language:'tr'});
  assert.deepEqual(resolveFood('pasta').ingredients.map(r=>r.id),cake);
  assert.deepEqual(resolveFood('makarna').ingredients.map(r=>r.id),noodles);
  configureLocale({language:'it'});
  assert.deepEqual(resolveFood('latte').ingredients.map(r=>r.id),['milk','lactose']);
  assert.ok(resolveFood('caffellatte').ingredients.some(r=>r.id==='coffee'));
  configureLocale({language:'en-GB'});
  assert.deepEqual(resolveFood('pasta').ingredients.map(r=>r.id),noodles);
 }finally{configureLocale({language:'en-GB'});}
});

test('single-character milk names are retained instead of broader dairy headings',()=>{
 try{
  for(const language of ['zh-Hans','ja'] as const){
   configureLocale({language});
   assert.equal(databaseLabel('i:milk'),'乳');
   assert.equal(findIngredientRecord('乳')?.id,'milk');
  }
 }finally{configureLocale({language:'en-GB'});}
});

test('French hot chilli is not silently resolved as sweet pimiento',()=>{
 try{
  configureLocale({language:'fr'});
  assert.equal(findIngredientRecord('piment')?.id,'chilli');
  assert.deepEqual(resolveFood('piment').ingredients.map(i=>i.id),['chilli']);
  assert.equal(findIngredientRecord('poivron pimiento')?.id,'off-pimiento');
  assert.ok(!databaseExactKeys('m','piment').includes('m:pimiento'));
 }finally{configureLocale({language:'en-GB'});}
});

test('Chinese whole food names preserve scripts, different substances and local meanings',()=>{
 try{
  configureLocale({language:'en-GB'});
  const peanut=findIngredientRecord('peanut butter')!.id;
  const anise=findIngredientRecord('aniseed')!.id,star=findIngredientRecord('star anise')!.id;
  for(const language of ['zh-Hans','zh-Hant'] as const){
   configureLocale({language});
   assert.equal(findIngredientRecord('花生酱')?.id,peanut,language);
   assert.equal(findIngredientRecord('花生醬')?.id,peanut,language);
   assert.equal(findIngredientRecord('茴芹籽')?.id,anise,language);
   assert.equal(findIngredientRecord('八角')?.id,star,language);
   assert.equal(findIngredientRecord('柚子')?.id,'off-pomelo',language);
   assert.equal(findIngredientRecord('日本柚子')?.id,'off-yuzu',language);
   assert.equal(findIngredientRecord('乳糖')?.id,'lactose',language);
   assert.equal(findIngredientRecord('乳糖酶')?.id,'off-lactase',language);
   assert.equal(findIngredientRecord('杏仁奶')?.id,'off-almond-milk',language);
   assert.ok(!ingredientExclusions('無麩質麵包').includes('milk'));
   assert.ok(ingredientExclusions('無麩質麵包').includes('gluten'));
   assert.equal(findIngredientRecord('無麩質'),undefined);
  }
 }finally{configureLocale({language:'en-GB'});}
});
