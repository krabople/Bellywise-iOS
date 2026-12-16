import {brandCatalog} from '../src/domain/brands';
import {ingredientCatalog,normalizeIngredientText} from '../src/domain/ingredients';
import {curatedFoodRecipeCatalog} from '../src/domain/foods';
const registered = /\b(?:mcdonalds?|burger king|kfc|kentucky fried chicken|wendys?|taco bell|pizza hut|dominos?|starbucks|subway|dolmio|heinz|oreo|weetabix|cheerios|quorn|cadbury|doritos|nutella|marmite|kelloggs?|quaker|nestle|nesquik|ovaltine|snickers|milky way|coca cola|pepsi|great value|general mills|green giant|cream of wheat|hidden valley|old el paso|smart balance|best foods|simple truth|presidents choice)\b/;
// Title-case commercial identifiers also occur in the older USDA guide.
// These are published product names, not generic flavour/ingredient words.
const legacyRegistered = /\b(?:archway|nabisco|keebler|little debbie|muscle milk|powerade|gatorade|glucerna|pediasure|pedialyte|kraft)\b/;
const namedNutritionProduct = /\(\s*(?:boost|ensure)(?:\s+[^()]*)?\s*\)/i;
const generic=new Set(('a an the and or with without of for to from on in by as at other all any not no added unspecified nfs ns natural organic fresh frozen raw cooked fried baked roasted steamed canned bottled prepared unprepared sweetened unsweetened flavored flavoured reduced enriched fortified standard regular light lite pure premium select choice value great good best original classic special simple essential healthy food foods home homemade taste kitchen chef family country market signature daily whole extra unknown '+
 'sandwich sandwiches salad salads burger burgers pizza pasta sauce soup stew curry pudding dessert bread breads cereal cereals grain grains biscuit biscuits cookie cookies cake cakes candy chocolate ice cream snack snacks drink drinks beverage beverages juice mix mixture meal dinner lunch breakfast '+
 'free non low high fat nonfat lowfat total heavy soft hard serve based made type half skim skimmed powdered dry liquid protein fiber fibre carbohydrate energy calorie calories sodium vitamin mineral cocktail white brown red green black blue yellow plain large small medium ready eat flavors flavours than ranch '+
 'thai chinese greek italian indian mexican japanese vietnamese turkish french spanish english scotch irish welsh american canadian korean swiss').split(' '));
function genericName(name:string){const key=normalizeIngredientText(name);generic.add(key);for(const word of key.split(' '))generic.add(word);}
for(const record of ingredientCatalog)for(const name of [record.name,...record.aliases])genericName(name);
for(const recipe of curatedFoodRecipeCatalog)for(const name of recipe.names)genericName(name);
const names=new Set<string>();let maxWords=1;
for(const brand of brandCatalog)for(const name of [brand.name,...brand.aliases]){
 const key=normalizeIngredientText(name);if(key.length<4||generic.has(key)||key.split(' ').every(word=>generic.has(word))||/^\d/.test(key))continue;
 names.add(key);maxWords=Math.max(maxWords,key.split(' ').length);
}
/** Conservative classification: branded guide/menu names stay published names. */
export function isPublishedProductName(value:string):boolean{
 const text=normalizeIngredientText(value);
 if(registered.test(text)||legacyRegistered.test(text)||namedNutritionProduct.test(value))return true;
 if(/^pie crust\b/.test(text)&&/\bready crust\b/.test(text))return true;
 // A company sharing a common food word is not evidence that a generic dish
 // refers to that company (Alfredo sauce, bison, Swiss cheese, and so on).
 // USDA uses uppercase commercial identifiers inside otherwise descriptive text.
 for(const match of value.matchAll(/\b[A-Z][A-Z0-9&'’.-]{2,}(?:\s+[A-Z][A-Z0-9&'’.-]{1,})*\b/g)){
  const remainder=value.slice(0,match.index)+value.slice(match.index+match[0].length);
  if(!/[a-z]/.test(remainder))continue;
  const words=normalizeIngredientText(match[0]).split(' ');
  for(let start=0;start<words.length;start++)for(let n=Math.min(maxWords,words.length-start);n>0;n--)if(names.has(words.slice(start,start+n).join(' ')))return true;
 }
 return false;
}
