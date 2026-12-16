/** Export only explicitly reviewed whole dictionary senses, with attribution. */
import fs from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {selectReviewedDictionaryNames} from './database-dictionary-selection.mjs';
const root='localization/database',cache=root+'/cache';
const review=JSON.parse(await fs.readFile(root+'/wiktionary-review.json','utf8'));
const meta=JSON.parse(await fs.readFile(cache+'/wiktionary-food-candidates.meta.json','utf8'));
if(review.sourceSha256!==meta.sourceSha256)throw Error('Dictionary snapshot changed; review is required before importing it.');
const bytes=await fs.readFile(cache+'/wiktionary-food-candidates.jsonl');
const digest=createHash('sha256').update(bytes).digest('hex');
if(review.candidateSha256!==digest)throw Error('Dictionary candidate file does not match the reviewed file.');
const entries=bytes.toString('utf8').trim().split('\n').map(line=>JSON.parse(line));
const inventory=JSON.parse(await fs.readFile(root+'/inventory.json','utf8'));
const targets=new Set(JSON.parse(await fs.readFile(root+'/coverage.json','utf8')).reports.map(row=>row.target));
const selected=selectReviewedDictionaryNames(entries,inventory,review,targets);
const result={schema:1,license:'CC-BY-SA-4.0',authors:'Wiktionary contributors',
 licenseUrl:'https://creativecommons.org/licenses/by-sa/4.0/',
 source:meta.source,sourceSha256:meta.sourceSha256,candidateSha256:digest,
 sourceLastModified:meta.lastModified,extraction:'https://github.com/tatuylonen/wiktextract',
 modifications:'Selected complete English food senses and matching catalogue names; filtered historic, nonstandard, qualified and non-target translations. Whole Mandarin terms normalised to simplified/traditional script using opencc-js 1.4.2; slash pairs accepted only when they agree after script conversion. Explicitly reviewed wrong-food translations excluded. No definitions, quotations, product titles or user data included.',
 records:selected.records,queries:selected.queries};
await fs.writeFile(root+'/wiktionary-food-names.json',JSON.stringify(result)+'\n');
console.log(JSON.stringify({approvedSenses:review.approvedSenseIds.length,records:Object.keys(result.records).length,
 labels:Object.values(result.records).reduce((n,row)=>n+Object.keys(row.labels).length,0),aliasOnlyHeadwords:selected.unmatchedHeadwords.length}));
