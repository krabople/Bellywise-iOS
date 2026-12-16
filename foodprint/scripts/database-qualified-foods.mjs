/** Generic catalogue descriptions only: never OCR, manufacturer text or diary input. */
const fold=value=>value.normalize('NFC').toLowerCase().replace(/\s+/g,' ').trim();
const usable=value=>typeof value==='string'&&/[\p{L}\p{N}]/u.test(value);

// These languages have separately translated complete salad descriptions.
// Do not reconstruct them from fragments or fall back to a generic salad.
const wholeSaladLanguages=new Set('sk sl hr hu tr el ar he zh-CN zh-TW ja ko id ms th vi hi bn gu kn ml mr or pa ta te ur'.split(' '));
const saladBases=new Set(['saladPotatoWhole','saladPotatoEggWhole','saladChickenTurkeyWhole','saladTunaWhole','saladEggWhole','saladMacaroniPastaWhole']);
export const usesWholeLabel=(rule,lang)=>saladBases.has(rule?.base)&&wholeSaladLanguages.has(lang);
export function checkWholeLabels(inventory,spec,lang,direct,overrides){
 let checked=0;
 for(const row of inventory.rows){
  if(row.kind!=='meal'||!row.source.includes(','))continue;
  const rule=spec.foods[fold(row.source.split(',')[0])];
  if(!usesWholeLabel(rule,lang))continue;
  const override=overrides?.[row.key];
  const label=typeof override==='string'?override:override?.label??direct?.[row.source];
  if(!usable(label)||fold(label)===fold(row.source))throw Error('Missing whole translation: '+lang+' '+row.key);
  checked++;
 }
 return checked;
}

export function splitFoodDescription(source){
 const fields=[];let start=0,depth=0;
 for(let i=0;i<source.length;i++){
  if(source[i]==='(')depth++;
  if(source[i]===')'&&--depth<0)return null;
  if(source[i]===','&&depth===0){fields.push(source.slice(start,i).trim());start=i+1;}
 }
 if(depth!==0)return null;
 fields.push(source.slice(start).trim());
 return fields.every(Boolean)?fields:null;
}

/** A label is a whole food followed by complete, explicitly translated facets.
 * Unknown qualifiers reject the entire rendering. Nothing is silently omitted.
 */
export function qualifiedFoodCatalogue(inventory,spec,lang,baseLabels={},headwordLabels=new Map()){
 const records={},byKey=new Map(inventory.rows.map(row=>[row.key,row])),facetLimits=new Map();
 for(const row of inventory.rows){
  if(row.kind!=='meal'||row.translationPolicy==='published-name')continue;
  const parts=splitFoodDescription(row.source);if(!parts||parts.length<2)continue;
  let rule,baseFields=0;
  // Prefer explicitly reviewed compound foods, e.g. Cheese, cream, over Cheese.
  for(let n=parts.length;n>0;n--){rule=spec.foods[fold(parts.slice(0,n).join(', '))];if(rule){baseFields=n;break;}}
  if(!rule||usesWholeLabel(rule,lang))continue;
  if(rule.baseFacetRecords!==undefined&&(!Array.isArray(rule.baseFacetRecords)||rule.baseFacetRecords.some(key=>typeof key!=='string'||key===rule.baseRecord)))
   throw Error('Qualified food subtype records need review: '+row.key);
  const baseRow=rule.baseRecord?byKey.get(rule.baseRecord):undefined;
  if(rule.baseRecord&&rule.recordName&&(baseRow?.name!==rule.recordName||!['ingredient','meal'].includes(baseRow.kind)||baseRow.translationPolicy==='published-name'))throw Error('Qualified food base changed and needs review: '+rule.baseRecord);
  let base=rule.baseRecord?baseLabels[rule.baseRecord]:rule.baseHeadword?headwordLabels.get(fold(rule.baseHeadword))?.[0]:spec.translations[lang]?.[rule.base];if(!usable(base))continue;
  // Some complete source fields contain an explicit comma-separated choice.
  // Only a whole phrase present in this rule may consume several fields;
  // arbitrary word or conjunction splitting is never permitted.
  let limit=facetLimits.get(rule);
  if(limit===undefined){limit=Math.max(1,...Object.keys(rule.facets).map(field=>splitFoodDescription(field)?.length??1));facetLimits.set(rule,limit);}
  // Fixed descriptors belong to the reviewed whole prefix (e.g. frozen yogurt),
  // never to words extracted from arbitrary labels or diary input.
  if(rule.prefixFacets!==undefined&&(!Array.isArray(rule.prefixFacets)||!rule.prefixFacets.length||rule.prefixFacets.length>6))
   throw Error('Qualified food prefix descriptors need review: '+row.key);
  const remaining=parts.slice(baseFields),matches=[...(rule.prefixFacets??[])];
  for(let index=0;index<remaining.length;){
   let matched,used=0;
   for(let size=Math.min(limit,remaining.length-index);size>0;size--){
    const candidate=rule.facets[fold(remaining.slice(index,index+size).join(', '))];
    if(candidate){matched=candidate;used=size;break;}
   }
   if(!used){matches.push(undefined);break;}
   matches.push(matched);index+=used;
  }
  if(matches.some(f=>!f||Array.isArray(f)&&!f.length))continue;
  const facets=matches.flatMap(f=>Array.isArray(f)?f:[f]);
  const values=facets.map(f=>{
   const descriptor=typeof f==='string'?{term:f}:f;
   // An explicitly reviewed OR field stays a choice, rather than becoming two
   // separate preparations or silently losing one of its alternatives.
   if(descriptor.alternatives){
    if(!Array.isArray(descriptor.alternatives)||descriptor.alternatives.length<2||descriptor.alternatives.length>5||descriptor.prefixTerm||descriptor.suffix)return undefined;
    const options=descriptor.alternatives.map(term=>typeof term==='string'?spec.translations[lang]?.[term]:undefined);
    return options.every(usable)?options.join(' / '):undefined;
   }
   if(descriptor.ingredientRecord&&rule.baseFacetRecords?.includes(descriptor.ingredientRecord)
    &&(byKey.get(descriptor.ingredientRecord)?.kind!=='ingredient'||!usable(descriptor.recordName)))throw Error('Qualified food subtype records need review: '+descriptor.ingredientRecord);
   if(descriptor.ingredientRecord&&descriptor.recordName&&byKey.get(descriptor.ingredientRecord)?.name!==descriptor.recordName)throw Error('Qualified food component changed and needs review: '+descriptor.ingredientRecord);
   const text=descriptor.ingredientRecord?baseLabels[descriptor.ingredientRecord]:descriptor.foodHeadword?headwordLabels.get(fold(descriptor.foodHeadword))?.[0]:spec.translations[lang]?.[descriptor.term];
   if(!usable(text))return undefined;
   const prefix=descriptor.prefixTerm?spec.translations[lang]?.[descriptor.prefixTerm]:undefined;
   if(descriptor.prefixTerm&&!usable(prefix))return undefined;
   return (prefix?prefix+': ':'')+text+(descriptor.suffix?' '+descriptor.suffix:'');
  });
  if(values.some(v=>!v))continue;
  // An explicitly reviewed whole subtype can name the food itself: oyster
  // mushroom is a mushroom, while an oyster topping remains a separate item.
  // Prefixed/proportioned components never replace the base food. Conflicting
  // subtypes remain untranslated until their full blend has been reviewed.
  const specificBase=facets.flatMap((f,i)=>rule.baseFacetTerms?.includes(typeof f==='string'?f:f.term)
   ||typeof f==='object'&&!f.prefixTerm&&!f.suffix&&!f.alternatives&&rule.baseFacetRecords?.includes(f.ingredientRecord)?[i]:[]);
  if(specificBase.length>1)continue;
  if(specificBase.length){base=values[specificBase[0]];values.splice(specificBase[0],1);}
  const label=[base,...values].join(' · ');
  // The whole original phrase must match in full before a search alias is
  // reused. This cannot turn a free-from or qualified food into its base food.
  const phrase=parts.join(' ').toLowerCase().replace(/\s+/g,' ').trim();
  const aliases=Object.entries(row.aliasSources??{}).filter(([name,source])=>source===row.source||fold(name)===phrase).map(([name])=>name);
  records[row.key]={source:row.source,label,aliases};
 }
 return records;
}
