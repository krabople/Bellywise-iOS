import fs from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {selectReviewedFrenchNames} from './database-french-dictionary-selection.mjs';
const root='localization/database',cache=root+'/cache';
const review=JSON.parse(await fs.readFile(root+'/fr-wiktionary-review.json','utf8'));
const meta=JSON.parse(await fs.readFile(cache+'/fr-wiktionary-food-candidates.meta.json','utf8'));
const bytes=await fs.readFile(cache+'/fr-wiktionary-food-candidates.jsonl');
const hash=createHash('sha256').update(bytes).digest('hex');
if(hash!==review.candidateSha256||meta.sourceSha256!==review.sourceSha256)throw Error('French source snapshot changed; meaning review is required.');
const entries=bytes.toString('utf8').trim().split('\n').map(line=>JSON.parse(line));
const inventory=JSON.parse(await fs.readFile(root+'/inventory.json','utf8'));
const targets=new Set(JSON.parse(await fs.readFile(root+'/coverage.json','utf8')).reports.map(r=>r.target));
const selected=selectReviewedFrenchNames(entries,inventory,review,targets);
const data={schema:1,authors:'Wiktionary contributors',license:'CC-BY-SA-4.0',licenseUrl:'https://creativecommons.org/licenses/by-sa/4.0/',
 source:meta.source,sourceSha256:meta.sourceSha256,candidateSha256:hash,sourceLastModified:meta.lastModified,
 extraction:'https://github.com/tatuylonen/wiktextract',
 modifications:'Selected reviewed French food senses using complete English equivalents from the same sense. Whole Mandarin terms normalised to simplified/traditional script using opencc-js 1.4.2, with script-pair agreement and explicit wrong-food exclusions. No definitions, quotations, brands, product titles or user data exported.',...selected};
await fs.writeFile(root+'/fr-wiktionary-food-names.json',JSON.stringify(data)+'\n');
console.log(JSON.stringify({reviewed:review.selections.length,records:Object.keys(selected.records).length,labels:Object.values(selected.records).reduce((n,r)=>n+Object.keys(r.labels).length,0)}));
