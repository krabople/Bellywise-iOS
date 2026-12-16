/** Build-time catalogue names only. This does not parse labels or infer ingredients. */
const fold=value=>value.normalize('NFC').toLowerCase().replace(/\s+/g,' ').trim();
const usable=value=>typeof value==='string'&&/[\p{L}\p{N}]/u.test(value);

export function ingredientFormCatalogue(inventory,spec,lang,trustedBaseLabels={}){
 if(spec.schema!==1||!Number.isInteger(spec.maxDepth)||spec.maxDepth<1||spec.maxDepth>4)throw Error('Invalid ingredient form review schema');
 const byKey=new Map(inventory.rows.map(row=>[row.key,row]));
 const pending=new Map(Object.entries(spec.records)),records={};
 const baseLabels={...trustedBaseLabels};
 for(const[key,rule]of pending){
  const row=byKey.get(key),base=byKey.get(rule.baseRecord);
  if(!row||!['ingredient','group'].includes(row.kind)||row.kind!==rule.kind||row.translationPolicy==='published-name'||row.name!==rule.name||row.source!==rule.source||!base||base.kind!=='ingredient'||base.name!==rule.recordName||base.source!==rule.recordSource||key===rule.baseRecord||base.name.length>=row.name.length)
   throw Error('Reviewed ingredient form source changed: '+key);
  if(!Object.hasOwn(spec.forms,rule.form))throw Error('Unreviewed ingredient form: '+rule.form);
  if(rule.mode!==undefined&&rule.mode!=='qualifier')throw Error('Unknown ingredient form mode: '+rule.mode);
 }
 // A finite dependency graph permits an explicitly reviewed compound such as
 // carrot juice powder. Never recurse through arbitrary words or unknown text.
 for(let pass=0;pass<spec.maxDepth;pass++){
  let progress=0;
  for(const[key,rule]of pending){
   if(spec.heldRoots?.[lang]?.includes(rule.baseRecord)){pending.delete(key);continue;}
   const base=baseLabels[rule.baseRecord],form=spec.translations[lang]?.[rule.form];
   if(!usable(base)||!usable(form))continue;
   const row=byKey.get(key);
   const template=rule.mode==='qualifier'?'{base} · {form}':spec.templates?.[lang]?.[rule.form]??spec.templates?.[lang]?.default??'{base} · {form}';
   if((template.match(/\{base\}/g)??[]).length!==1||(template.match(/\{form\}/g)??[]).length!==1)throw Error('Ingredient form template must retain both food and form: '+lang);
   let label=template.replace('{base}',base).replace('{form}',form);
   const aliases=[];
   // Whole native noun phrases, where the grammatical relationship is known.
   const nativeTemplate=rule.mode==='qualifier'?undefined:spec.searchTemplates?.[lang]?.[rule.form]??spec.searchTemplates?.[lang]?.default;
   const variations=[form,...(spec.formAliases?.[lang]?.[rule.form]??[])];
   if(variations.some(value=>!usable(value)))throw Error('Invalid native form synonym: '+lang+':'+rule.form);
   for(const[variantIndex,variant]of variations.entries()){
    const alternate=template.replace('{base}',base).replace('{form}',variant);
    if(variantIndex&&alternate!==label)aliases.push(alternate);
    if(!nativeTemplate)continue;
    if((nativeTemplate.match(/\{base\}/g)??[]).length!==1||(nativeTemplate.match(/\{form\}/g)??[]).length!==1)throw Error('Invalid native ingredient form template: '+lang);
    let native=nativeTemplate.replace('{base}',base).replace('{form}',variant);
    if(lang==='fr')native=native.replace(/\bde ([aeiouyhàâéèêëîïôùûüœ])/giu,'d’$1');
    if(native!==label){
     if(!variantIndex&&spec.preferNativeTemplates?.includes(lang)){aliases.push(label);label=native;}
     else aliases.push(native);
    }
   }
   records[key]={source:row.source,label,nativeAliases:[...new Set(aliases.filter(name=>name!==label))],aliases:Object.entries(row.aliasSources??{}).filter(([name,source])=>source===row.source||fold(name)===fold(row.name)).map(([name])=>name)};
   // Published/reviewed whole names take precedence over derived descriptions.
   if(row.kind==='ingredient'&&!usable(baseLabels[key]))baseLabels[key]=label;
   pending.delete(key);progress++;
  }
  if(!progress)break;
 }
 return records;
}
