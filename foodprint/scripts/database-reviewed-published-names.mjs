/** Only explicitly reviewed, source-frozen whole ingredient names. */
export function reviewedPublishedIngredientNames(inventory,review){
 if(review.schema!==1||!/^[a-f0-9]{40}$/.test(review.revision)||!/^[a-f0-9]{64}$/.test(review.candidateSha256))throw Error('Invalid published-name review');
 const rows=new Map(inventory.rows.map(row=>[row.key,row]));
 const decisions=new Map();
 for(const decision of review.decisions??[]){
  const key=decision.key+'|'+decision.lang;
  if(decisions.has(key))throw Error('Conflicting published-name decision: '+key);
  decisions.set(key,decision);
 }
 for(const[key,record]of Object.entries(review.records??{})){
  const row=rows.get(key);
  if(!row||row.kind!=='ingredient'||row.translationPolicy==='published-name'||row.name!==record.name||row.source!==record.source)throw Error('Reviewed published ingredient changed: '+key);
  for(const[lang,labels]of Object.entries(record.labels)){
   const decision=decisions.get(key+'|'+lang);
   if(!decision||!['accepted','corrected'].includes(decision.decision)||JSON.stringify(decision.labels)!==JSON.stringify(labels))throw Error('Unreviewed published name: '+key+'|'+lang);
   const rejected=record.replacedPublishedAliases?.[lang];
   if(rejected!==undefined&&(decision.decision!=='corrected'||JSON.stringify(rejected)!==JSON.stringify((decision.originalLabels??[]).filter(label=>!labels.includes(label)))))throw Error('Unreviewed published alias correction: '+key+'|'+lang);
   if(!Array.isArray(labels)||!labels.length||labels.some(label=>typeof label!=='string'||!/[\p{L}\p{N}]/u.test(label)||/https?:|@|[\r\n<>]/.test(label)))throw Error('Invalid whole published food name: '+key);
  }
 }
 return review.records;
}

export function mergeReviewedPublishedNames(existing,record,lang){
 const corrected=Object.hasOwn(record.replacedPublishedAliases??{},lang);
 if(existing?.length&&!corrected)return {names:existing,changed:false,rejected:[]};
 const rejected=record.replacedPublishedAliases?.[lang]??[];
 const fold=value=>value.normalize('NFC').toLowerCase().replace(/\s+/g,' ').trim();
 const removed=new Set(rejected.map(fold));
 return {names:[...new Set([...record.labels[lang],...(existing??[]).filter(label=>!removed.has(fold(label)))])],changed:true,rejected};
}
