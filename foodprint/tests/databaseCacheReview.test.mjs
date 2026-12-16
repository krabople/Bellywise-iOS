import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {eligibleCachedTranslations} from '../scripts/database-cache-review.mjs';

test('known incorrect native food translations cannot be restored as held cache fallbacks',async()=>{
 const policy=JSON.parse(await fs.readFile('localization/database/cache-review-policy.json','utf8'));
 const incorrect={'peanut butter':'କଦଳୀ ବଟା |','chickpea flour':'ଛେନା ମଇଦା |'};
 assert.deepEqual(eligibleCachedTranslations(incorrect,'or',policy),{});
 assert.equal(incorrect['peanut butter'],'କଦଳୀ ବଟା |','source evidence is preserved');
 assert.deepEqual(eligibleCachedTranslations({Whey:'છાશ',Buttermilk:'છાશ'},'gu',policy),{});
 const french={'peanut butter':'beurre de cacahuète'};
 assert.deepEqual(eligibleCachedTranslations(french,'fr',policy),french);
 assert.throws(()=>eligibleCachedTranslations(incorrect,'or',{schema:1,holdUnreviewedLanguages:['or']}),/review reason/);
});
