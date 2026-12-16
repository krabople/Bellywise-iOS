/** Reuse complete source phrases only; never remove qualifiers or extract words. */
const fold=value=>value.normalize('NFC').toLowerCase().replace(/\s+/g,' ').trim();
const spellings={
 yoghurt:'yogurt',yoghurts:'yogurts',flavour:'flavor',flavours:'flavors',
 flavoured:'flavored',flavouring:'flavoring',flavourings:'flavorings',
 fibre:'fiber',fibres:'fibers',chilli:'chili',chillies:'chilies',
 colour:'color',colours:'colors',coloured:'colored',colouring:'coloring',colourings:'colorings',
 pasteurised:'pasteurized',homogenised:'homogenized',sterilised:'sterilized',
 hydrolysed:'hydrolyzed',caramelised:'caramelized',
};
// Fixed British/US spelling equivalents, not approximate matching. Commas may
// separate the same ordered food qualifiers; decimal and thousands commas stay.
const sourceKey=value=>fold(value).replace(/,\s+(?=\p{L})/gu,' ')
 .replace(/[\p{L}]+/gu,word=>spellings[word]??word);
const valid=value=>typeof value==='string'&&/[\p{L}\p{N}]/u.test(value);
export function reuseSourceCapitalisation(cache,sources){
 const known=new Map();
 for(const [source,value]of Object.entries(cache)){
  if(!valid(value))continue;const key=sourceKey(source),values=known.get(key)??new Map();values.set(fold(value),value);known.set(key,values);
 }
 const result={};
 for(const source of sources){if(valid(cache[source]))continue;const matches=known.get(sourceKey(source));if(matches?.size===1)result[source]=matches.values().next().value;}
 return result;
}
