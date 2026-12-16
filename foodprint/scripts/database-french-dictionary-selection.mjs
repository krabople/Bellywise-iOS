import {createHash} from 'node:crypto';
import {chineseTermForms} from './database-chinese-terms.mjs';
const fold=value=>value.normalize('NFC').toLowerCase().replace(/\s+/g,' ').trim();
const excluded=new Set(['obsolete','archaic','dated','historical','rare','figuratively','figurative','slang','misspelling','nonstandard','trademark','trademarked','brand-name','company-name']);

export function frenchDictionaryGroups(entries){
 const result=[];
 for(const [index,entry]of entries.entries()){
  const groups=new Map();
  for(const t of [...(entry.translations??[]),...(entry.senses??[]).flatMap(s=>s.translations??[])]){
   const sense=t.sense??'',senseIndex=t.sense_index??null,key=JSON.stringify([sense,senseIndex]);
   const group=groups.get(key)??{entry:index,word:entry.word,pos:entry.pos,sense,senseIndex,
    glosses:entry.senses?.flatMap(s=>s.glosses??[])??[],translations:[],english:[]};
   group.translations.push(t);if(t.lang_code==='en'&&typeof t.word==='string')group.english.push(t.word);
   groups.set(key,group);
  }
  for(const group of groups.values()){
   group.id=createHash('sha256').update(JSON.stringify([group.entry,group.word,group.sense,group.senseIndex])).digest('hex').slice(0,12);
   result.push(group);
  }
 }
 return result;
}

/** French meanings must be reviewed, with complete English equivalents from
 * the SAME sense. A generic equivalent cannot rename a more specific record.
 */
export function selectReviewedFrenchNames(entries,inventory,review,targets){
 const groups=new Map(frenchDictionaryGroups(entries).map(g=>[g.id,g]));
 const rows=inventory.rows.filter(r=>['ingredient','meal','group'].includes(r.kind)&&r.translationPolicy!=='published-name');
 const queryWords=new Set(rows.filter(r=>['ingredient','meal'].includes(r.kind)).flatMap(r=>[r.name,...(r.aliases??[])]).map(fold));
 const records={},queries={};
 for(const selection of review.selections){
  const group=groups.get(selection.id);
  if(!group||group.pos!=='noun'||review.rejectedSenseReasons?.[selection.id])throw Error('Invalid reviewed French food sense: '+selection.id);
  if(!selection.anchors.length||selection.anchors.some(a=>!group.english.some(e=>fold(e)===fold(a))))throw Error('English food anchor is not in the same French sense: '+selection.id);
  const labels=targets.has('fr')?{fr:[group.word]}:{};
  for(const t of group.translations){
   const code=t.lang_code??t.code,lang=code==='nb'?'no':code;
   if(['zh','cmn'].includes(code)){
    const forms=chineseTermForms(t);
    for(const[script,value]of Object.entries(forms)){
     if(!targets.has(script)||review.blockedTranslations?.some(b=>b.senseId===selection.id&&b.lang===script&&fold(b.word)===fold(value)))continue;
     const variants=Object.values(forms).filter(candidate=>!review.blockedTranslations?.some(b=>b.senseId===selection.id&&b.lang===script&&fold(b.word)===fold(candidate)));
     labels[script]=[...new Set([...(labels[script]??[]),value,...variants])];
    }
    continue;
   }
   if(['yue','nn'].includes(code)||!targets.has(lang)||typeof t.word!=='string')continue;
   if(t.note||t.english||t.translation||t.raw_tags?.length||t.tags?.some(tag=>excluded.has(tag)))continue;
   const value=t.word.normalize('NFC').trim();
   if(review.forbiddenGenericNames?.some(name=>fold(name)===fold(value)))continue;
   if(!/[\p{L}\p{N}]/u.test(value)||/https?:|@|[\r\n\[\]{}<>/]/i.test(value))continue;
   if(review.blockedTranslations?.some(b=>b.senseId===selection.id&&b.lang===lang&&fold(b.word)===fold(value)))continue;
   labels[lang]=[...new Set([...(labels[lang]??[]),value])];
  }
  for(const anchor of selection.anchors){
   if(queryWords.has(fold(anchor)))for(const [lang,values]of Object.entries(labels)){
    const names=queries[lang]??={};for(const local of values)names[local]=[...new Set([...(names[local]??[]),anchor])];
   }
   for(const row of rows.filter(r=>fold(r.name)===fold(anchor))){
    const record=records[row.key]??{englishName:row.name,source:row.source,sources:[],labels:{}};
    record.sources.push({id:group.id,word:group.word,sense:group.sense,englishAnchor:anchor,
     url:'https://fr.wiktionary.org/wiki/'+encodeURIComponent(group.word)+'#fr',
     history:'https://fr.wiktionary.org/w/index.php?title='+encodeURIComponent(group.word)+'&action=history'});
    for(const [lang,values]of Object.entries(labels))record.labels[lang]=[...new Set([...(record.labels[lang]??[]),...values])];
    records[row.key]=record;
   }
  }
 }
 return {records,queries};
}
