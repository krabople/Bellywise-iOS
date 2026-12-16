import test from 'node:test';
import assert from 'node:assert/strict';
import {splitTaxonomyNames} from '../scripts/database-taxonomy-names.mjs';
test('decimal fat percentages remain inside their complete published food name',()=>{
 assert.deepEqual(splitTaxonomyNames('yaourt ferme à 3,2% de matières grasses, yaourt à 3.2%'),['yaourt ferme à 3,2% de matières grasses','yaourt à 3.2%']);
 assert.deepEqual(splitTaxonomyNames('lait 0,1%, lait demi-écrémé'),['lait 0,1%','lait demi-écrémé']);
 assert.deepEqual(splitTaxonomyNames('حليب ٣,٥٪, حليب'),['حليب ٣,٥٪','حليب']);
});
test('ordinary aliases still separate without discarding food qualifiers',()=>{
 assert.deepEqual(splitTaxonomyNames('pistache, pistaches'),['pistache','pistaches']);
 assert.deepEqual(splitTaxonomyNames('lait, 2% de matière grasse'),['lait','2% de matière grasse']);
 assert.deepEqual(splitTaxonomyNames('  , '),[]);
});
