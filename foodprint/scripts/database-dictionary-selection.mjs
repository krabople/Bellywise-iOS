import {createHash} from 'node:crypto';
import {chineseTermForms} from './database-chinese-terms.mjs';
const fold=value=>value.normalize('NFC').toLowerCase().replace(/\s+/g,' ').trim();
export const dictionarySenseId=(word,sense)=>createHash('sha256').update(word+'|'+sense).digest('hex').slice(0,12);
const excludedTags=new Set(['obsolete','archaic','dated','historical','rare','figuratively','figurative','slang','misspelling','nonstandard','trademark','trademarked','brand-name','company-name']);
export function selectReviewedDictionaryNames(entries,inventory,review,targets){
 const groups=new Map(),owners=new Map(),queryHeadwords=new Set();
 for(const row of inventory.rows){
  if(!['ingredient','meal','group'].includes(row.kind)||row.translationPolicy==='published-name')continue;
  const key=fold(row.name),rows=owners.get(key)??[];rows.push(row);owners.set(key,rows);
  if(['ingredient','meal'].includes(row.kind))for(const name of [row.name,...(row.aliases??[])])queryHeadwords.add(fold(name));
 }
 for(const entry of entries){
  if(entry.pos!=='noun')continue;
  for(const translation of [...(entry.translations??[]),...(entry.senses??[]).flatMap(sense=>sense.translations??[])]){
   if(typeof translation.word!=='string')continue;
   const sense=translation.sense??'',id=dictionarySenseId(entry.word,sense);
   const group=groups.get(id)??{word:entry.word,sense,translations:new Map()};
   group.translations.set(JSON.stringify(translation),translation);groups.set(id,group);
  }
 }
 const records={},queries={},unmatchedHeadwords=[];
 for(const id of review.approvedSenseIds){
  if(review.rejectedSenseReasons?.[id])throw Error('Dictionary sense is explicitly rejected: '+id);
  const group=groups.get(id);if(!group)throw Error('Reviewed dictionary sense missing: '+id);
  const rows=owners.get(fold(group.word))??[];
  if(!rows.length)unmatchedHeadwords.push(group.word);
  const queryEligible=queryHeadwords.has(fold(group.word));
  if(!rows.length&&!queryEligible)continue;
  const labels={};
  for(const translation of group.translations.values()){
   const code=translation.lang_code??translation.code;
   if(['zh','cmn'].includes(code)){
    const forms=chineseTermForms(translation);
    for(const[lang,value]of Object.entries(forms)){
     if(!targets.has(lang)||review.blockedTranslations?.some(block=>block.senseId===id&&block.lang===lang&&fold(block.word)===fold(value)))continue;
     // Preferred script first for display; the other script is a search alias.
     const variants=Object.values(forms).filter(candidate=>!review.blockedTranslations?.some(block=>block.senseId===id&&block.lang===lang&&fold(block.word)===fold(candidate)));
     labels[lang]=[...new Set([...(labels[lang]??[]),value,...variants])];
    }
    continue;
   }
   // Cantonese regional wording and Nynorsk are not Mandarin and Bokmål.
   if(['yue','nn'].includes(code))continue;
   const lang=code==='nb'?'no':code;
   if(!targets.has(lang)||translation.note||translation.english||translation.translation)continue;
   if(translation.tags?.some(tag=>excludedTags.has(tag)))continue;
   const value=translation.word.normalize('NFC').trim();
   if(review.blockedTranslations?.some(block=>block.senseId===id&&block.lang===lang&&fold(block.word)===fold(value)))continue;
   if(!/[\p{L}\p{N}]/u.test(value)||/https?:|@|[\r\n\[\]{}<>/]/i.test(value))continue;
   labels[lang]=[...new Set([...(labels[lang]??[]),value])];
  }
  if(!Object.keys(labels).length)continue;
  // A translated alias can search using its complete English headword, but
  // never relabel a more specific record (e.g. "milk" must not rename goat milk).
  if(queryEligible)for(const [lang,values]of Object.entries(labels)){
   const names=queries[lang]??={};
   for(const value of values)names[value]=[...new Set([...(names[value]??[]),group.word])];
  }
  for(const row of rows){
   const record=records[row.key]??{word:group.word,source:row.source,
    url:'https://en.wiktionary.org/wiki/'+encodeURIComponent(group.word)+'#English',
    history:'https://en.wiktionary.org/w/index.php?title='+encodeURIComponent(group.word)+'&action=history',senses:[],labels:{}};
   record.senses.push({id,sense:group.sense});
   for(const [lang,values]of Object.entries(labels))record.labels[lang]=[...new Set([...(record.labels[lang]??[]),...values])];
   records[row.key]=record;
  }
 }
 return {records,queries,unmatchedHeadwords:[...new Set(unmatchedHeadwords)]};
}
