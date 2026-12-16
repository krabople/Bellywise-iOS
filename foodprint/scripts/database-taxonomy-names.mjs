/** OFF separates synonyms with commas; a decimal comma inside a number is
 * part of the full food name and must never become a second ingredient name.
 */
export function splitTaxonomyNames(value){
 return value.split(/(?<!\p{Nd}),|,(?!\p{Nd})/u).map(name=>name.trim()).filter(Boolean);
}
