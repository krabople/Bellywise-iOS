import { getLocale } from './index';
import { loadDatabase } from './databaseLoaders';
import type { DatabaseBundle } from './databaseTypes';
import { spellingDistance } from '../domain/catalogMatching';

const decimalDigit = (digit: string) => {
 const code=digit.codePointAt(0)!;
 for(const base of [0x0660,0x06f0,0x0966,0x09e6,0x0a66,0x0ae6,0x0b66,0x0be6,0x0c66,0x0ce6,0x0d66,0x0e50,0xff10])if(code>=base&&code<base+10)return String(code-base);
 return digit;
};
export const normalizeCatalogueDigits = (text: string) => text.replace(/\p{Nd}/gu,decimalDigit);
export const normalizeDatabaseName = (text: string) => normalizeCatalogueDigits(text.toLowerCase().normalize('NFKD'))
 .replace(/[\u0300-\u036f\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g, '').replace(/œ/g, 'oe').replace(/æ/g, 'ae').replace(/[’']/g, '').replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim().replace(/\s+/g, ' ');
export const hasUnspacedScript = (value: string) => /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u.test(value);
export const isSearchableCatalogueQuery = (value: string, minimum=2) => normalizeDatabaseName(value).length >= (hasUnspacedScript(value)?1:minimum);
/** Search suggestions only. Positive ingredient exposure matching remains whole-phrase. */
export function catalogueSearchWordsMatch(terms: string[],words: string[],unspaced=false): boolean {
 const compact=unspaced?words.join(''):'';
 return terms.every(term=>unspaced&&hasUnspacedScript(term)?compact.includes(term):words.some(word=>word.startsWith(term)||(term.length>=5&&spellingDistance(term,word,1)<=1)));
}
type Kind = 'i' | 'm';
let activeLocale='',bundle: DatabaseBundle | null=null;
const indexes=new Map<Kind,Map<string,string[]>>();
const maxWords=new Map<Kind,number>();
let searchQueries:Map<string,string[]>|undefined;
function current(){
 const locale=getLocale();
 if(locale!==activeLocale){bundle=loadDatabase(locale);activeLocale=locale;indexes.clear();maxWords.clear();searchQueries=undefined;}
 return bundle;
}
/** Labels are presentation only. Diary and correlation IDs never change. */
export function databaseLabel(key: string): string | undefined { return current()?.labels[key]; }
export function databaseSourceQueries(input:string):string[]{
 const data=current();
 if(!searchQueries){searchQueries=new Map();for(const [local,values]of Object.entries(data?.queries??{})){const key=normalizeDatabaseName(local);searchQueries.set(key,[...new Set([...(searchQueries.get(key)??[]),...values])]);}}
 return searchQueries.get(normalizeDatabaseName(input))??[];
}
function index(kind: Kind){
 const data=current();let values=indexes.get(kind);if(values)return values;
 values=new Map();
 if(data)for(const [id,label]of Object.entries(data.labels)){
  if(!id.startsWith(kind+':'))continue;
  for(const name of [label,...(data.aliases[id]??[])]){
   const key=normalizeDatabaseName(name);if(!key)continue;
   const owners=values.get(key)??[];if(!owners.includes(id))owners.push(id);values.set(key,owners);
  }
 }
 if(data)for(const [name,id]of Object.entries(data.preferredAliases??{}))if(id.startsWith(kind+':'))values.set(normalizeDatabaseName(name),[id]);
 let max=1;for(const name of values.keys())max=Math.max(max,name.split(' ').length);
 indexes.set(kind,values);maxWords.set(kind,max);return values;
}
/** Return every owner of a phrase: a translated-name collision never merges foods. */
export function databaseExactKeys(kind: Kind,name: string): string[] {return index(kind).get(normalizeDatabaseName(name))??[];}
export function databaseMaxWords(kind: Kind): number {index(kind);return maxWords.get(kind)??1;}
export function databaseSuggestions(kind: Kind,input: string,limit=6): string[]{
 const query=normalizeDatabaseName(input);if(!isSearchableCatalogueQuery(input))return [];
 const terms=query.split(' '),ranked=new Map<string,number>();
 for(const [name,ids]of index(kind)){
  const words=name.split(' ');
  const score=name===query?1:name.startsWith(query)?.98:catalogueSearchWordsMatch(terms,words,hasUnspacedScript(query))?.85:query.length>=4&&spellingDistance(query,name,2)<=Math.min(2,Math.floor(query.length/4))?.65:0;
  if(score)for(const id of ids)if(score>(ranked.get(id)??0))ranked.set(id,score);
 }
 return [...ranked].sort((a,b)=>b[1]-a[1]).slice(0,limit).map(([id])=>id);
}
