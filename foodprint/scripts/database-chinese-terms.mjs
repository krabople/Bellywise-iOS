import OpenCC from 'opencc-js';
// Build-time orthographic conversion of whole public terms, never translation
// from English, keyword extraction, product renaming or ingredient inference.
const simplified=OpenCC.Converter({from:'t',to:'cn'});
const traditional=OpenCC.Converter({from:'cn',to:'tw'});
const scriptTags=new Set(['Traditional-Chinese','Simplified-Chinese','traditional','simplified']);
export function chineseTermForms(translation){
 const code=translation.lang_code??translation.code;
 if(!['zh','cmn'].includes(code)||translation.note||translation.english||translation.translation||translation.raw_tags?.length||translation.tags?.some(tag=>!scriptTags.has(tag)))return {};
 if(typeof translation.word!=='string')return {};
 const forms=translation.word.normalize('NFC').trim().split(/\s*\/\s*/);
 // Slash-separated values are accepted ONLY as verified orthographic variants,
 // never as a list of different foods, arbitrary words or qualified phrases.
 if(!forms.length||forms.length>2||forms.some(word=>!/^\p{Script=Han}[\p{Script=Han}\p{N}·・\s]*$/u.test(word)))return {};
 const values=[...new Set(forms.map(word=>simplified(word).trim()))];
 if(values.length!==1)return {};
 const cn=values[0],tw=traditional(cn);
 if(!cn||!tw||simplified(tw)!==cn)return {};
 return {'zh-CN':cn,'zh-TW':tw};
}
