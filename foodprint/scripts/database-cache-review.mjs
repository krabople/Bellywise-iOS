/** A provider failure can invalidate a language's unreviewed fallback without
 * discarding separately reviewed direct terms or published native records.
 * Keep the original cache as evidence; never repair a wrong food by trimming
 * punctuation and then treating it as a verified translation.
 */
export function eligibleCachedTranslations(cache, language, policy) {
 if(policy?.schema!==1||!Array.isArray(policy.holdUnreviewedLanguages))throw Error('Invalid database cache review policy');
 if(policy.holdUnreviewedLanguages.includes(language)){
  if(!policy.reasons?.[language]?.trim())throw Error('A held language needs a documented review reason');
  return {};
 }
 return cache;
}
