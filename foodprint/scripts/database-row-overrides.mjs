/** Key a translated search phrase to a single inventory alias, even when
 * another food has the same English alias. Never replace the display label. */
export function scopedAliasIndex(rows,entries){
 const foods=new Map(rows.map(row=>[row.key,row])), result=new Map();
 for(const {key,name,source,alias,aliasSource,labels} of entries){
  const row=foods.get(key);
  if(!row||!['meal','ingredient'].includes(row.kind)||row.name!==name||row.source!==source||
     !Object.hasOwn(row.aliasSources??{},alias)||row.aliasSources[alias]!==aliasSource)
   throw Error('Scoped alias source changed for '+key+' '+alias);
  if(!result.has(key))result.set(key,new Map());
  const phrases=result.get(key);
  if(phrases.has(alias)||!labels||!Object.keys(labels).length||Object.values(labels).some(s=>typeof s!=='string'||!/[\p{L}\p{N}]/u.test(s)))
   throw Error('Invalid scoped alias for '+key+' '+alias);
  phrases.set(alias,labels);
 }
 return result;
}

/** A reviewed food concept may replace unreliable aliases, within a fixed scope. */
export function reviewedRowAliases(row,override){
 if(!override||typeof override==='string')return null;
 if(override.useAsBase===false&&(override.sourceName!==row.name||override.sourceText!==row.source))throw Error('Scoped food source changed for '+row.key);
 if(!override.replaceAliases)return null;
 if(override.sourceName!==undefined&&override.sourceName!==row.name||override.sourceText!==undefined&&override.sourceText!==row.source)throw Error('Reviewed food source changed for '+row.key);
 const expected=Object.keys(row.aliasSources??{}),reviewed=override.sourceAliases??[];
 if(reviewed.length!==expected.length||new Set(reviewed).size!==expected.length||!expected.every(name=>reviewed.includes(name)))throw Error('Reviewed alias scope changed for '+row.key);
 const accepted=override.acceptedSourceAliases;
 if(accepted!==undefined&&(!Array.isArray(accepted)||new Set(accepted).size!==accepted.length||!accepted.every(name=>expected.includes(name))))throw Error('Invalid accepted source alias for '+row.key);
 const values=[override.label,...(override.aliases??[])];
 if(values.some(value=>typeof value!=='string'||!/[\p{L}\p{N}]/u.test(value)))throw Error('Invalid reviewed native alias for '+row.key);
 return [...new Set(values.map(value=>value.trim()))];
}
