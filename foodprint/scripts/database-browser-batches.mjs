import {createHash} from 'node:crypto';
export const batchHash = text => createHash('sha256').update(text).digest('hex');

/** Held decisions suppress only that unchanged public source owner in future
 * translation requests. They never count as translated or waive release checks. */
export function pendingTranslationRows(rows,{labels={},translations={},held=[]}={}){
 const blocked=new Set(held.flatMap(row=>(row.keys??[]).map(key=>JSON.stringify([key,row.source]))));
 return rows.filter(row=>['ingredient','meal','group','description'].includes(row.kind)
  &&row.translationPolicy!=='published-name'&&!labels[row.key]&&!translations[row.source]
  &&!blocked.has(JSON.stringify([row.key,row.source])));
}

/** Whole public catalogue phrases only. No sentence splitting, product names,
 * diary information, user-added ingredients or personal information. */
export function makeTranslationBatches(rows, maximumCharacters=4400){
 const unique=new Map();
 for(const row of rows){
  if(row.translationPolicy==='published-name'||row.kind==='product')continue;
  if(typeof row.source!=='string'||!row.source.trim())throw Error('Empty translation source');
  const entry=unique.get(row.source)??{source:row.source,keys:[]};entry.keys.push(row.key);unique.set(row.source,entry);
 }
 const batches=[];let current=[];
 const finish=()=>{if(!current.length)return;const text=current.map(r=>`${r.id} | ${r.source}`).join('\n');batches.push({hash:batchHash(text),text,rows:current});current=[];};
 for(const [n,row]of [...unique.values()].entries()){
  if(/[\r\n]/.test(row.source))throw Error('Multi-line source needs explicit preparation');
  const item={...row,id:`BWX${String(n+1).padStart(6,'0')}`};
  if(`${item.id} | ${item.source}`.length>maximumCharacters)throw Error('Whole source exceeds browser batch limit: '+row.keys[0]);
  if([...current,item].map(r=>`${r.id} | ${r.source}`).join('\n').length>maximumCharacters)finish();
  current.push(item);
 }
 finish();return batches;
}

const digit=d=>{const cp=d.codePointAt(0);for(const zero of [0x660,0x6f0,0x966,0x9e6,0xa66,0xae6,0xb66,0xbe6,0xc66,0xce6,0xd66,0xe50,0xed0])if(cp>=zero&&cp<zero+10)return String(cp-zero);return d;};
const numbers=text=>(text.normalize('NFKC').replace(/\p{Nd}/gu,digit).match(/\d+(?:[.,]\d+)*/g)??[]).sort();

/** Structural validation is not linguistic approval. Returned candidates must
 * still be reviewed before a database importer may use them. */
export function parseBrowserTranslation(batch,text){
 if(typeof text!=='string'||!text.trim())throw Error('Empty translation');
 const chunks=[...text.matchAll(/(?:^|\n)\s*(BWX\d{6})\s*[|:：]\s*([\s\S]*?)(?=\n\s*BWX\d{6}\s*[|:：]|$)/g)];
 if(chunks.length!==batch.rows.length||!text.trimStart().startsWith(batch.rows[0].id))throw Error('Translation row count or boundaries changed');
 return chunks.map((match,n)=>{
  const row=batch.rows[n],translation=match[2].trim();
  if(match[1]!==row.id||!translation||!/\p{L}/u.test(translation)||/[<>|]/.test(translation))throw Error('Translation identity or content changed: '+row.id);
  if(JSON.stringify(numbers(row.source))!==JSON.stringify(numbers(translation)))throw Error('Numeric qualification changed: '+row.id);
  return {...row,translation};
 });
}

export function validateCandidateScript(rows,language){
 const scripts={ar:'Arabic',ur:'Arabic',he:'Hebrew',ru:'Cyrillic',uk:'Cyrillic',el:'Greek',gu:'Gujarati',or:'Oriya',bn:'Bengali',hi:'Devanagari',mr:'Devanagari',kn:'Kannada',ml:'Malayalam',pa:'Gurmukhi',ta:'Tamil',te:'Telugu',th:'Thai','zh-CN':'Han','zh-TW':'Han'};
 const script=scripts[language]??'Latin';
 const expected=language==='ja'?/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u:language==='ko'?/[\p{Script=Hangul}\p{Script=Han}]/u:new RegExp(`\\p{Script=${script}}`,'u');
 const letters=rows.flatMap(row=>[...row.translation].filter(ch=>/\p{L}/u.test(ch)));
 if(!letters.length||letters.filter(ch=>expected.test(ch)).length/letters.length<0.5)throw Error('Candidate script does not match the selected language; hold for review');
}
