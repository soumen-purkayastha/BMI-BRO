// BeyondBMI Day 03 S04 | FC-09. All-or-nothing plain-text lookup.
// Dictionaries are supplied by the trusted controller from reviewed static assets.
// This validates structure, not translation quality, meaning or provenance.
const bundles=new WeakSet();
const unavailable=code=>({status:'UNAVAILABLE',code});
const keyOK=k=>typeof k==='string' && k.length<=96 && /^[A-Z][A-Z0-9_]*$/.test(k);
const own=(o,k)=>{
  const d=Object.getOwnPropertyDescriptor(o,k);
  return d && Object.hasOwn(d,'value') ? d.value : undefined;
};
const record=o=>o!==null && typeof o==='object' && [null,Object.prototype].includes(Object.getPrototypeOf(o));
export function resolveContent(language, keys, dictionaries) {
  if (language!=='en' && language!=='bn') return unavailable('CONTENT_LANGUAGE_INVALID');
  try {
    if (!Array.isArray(keys)) return unavailable('CONTENT_KEYS_INVALID');
    const length=own(keys,'length');
    if (!Number.isSafeInteger(length) || length<0 || length>128) return unavailable('CONTENT_KEYS_INVALID');
    const wanted=[], seen=new Set();
    for(let i=0;i<length;i++) {
      const key=own(keys,String(i));
      if (!keyOK(key) || seen.has(key)) return unavailable('CONTENT_KEYS_INVALID');
      seen.add(key); wanted.push(key);
    }
    if (!record(dictionaries)) return unavailable('CONTENT_DICTIONARY_INVALID');
    const en=own(dictionaries,'en'), bn=own(dictionaries,'bn');
    if (!record(en) || !record(bn)) return unavailable('CONTENT_DICTIONARY_INVALID');
    const entries=[];
    for (const key of wanted) {
      const a=own(en,key), b=own(bn,key);
      // Require both languages for every requested key; no fallback or partial results.
      if (typeof a!=='string' || typeof b!=='string' || !a.trim() || !b.trim() || a.length>4096 || b.length>4096) return unavailable('CONTENT_KEY_MISSING');
      entries.push(Object.freeze({key,text:language==='en'?a:b}));
    }
    const bundle=Object.freeze({status:'AVAILABLE',language,entries:Object.freeze(entries)});
    bundles.add(bundle); return bundle;
  } catch { return unavailable('CONTENT_DICTIONARY_INVALID'); }
}
// Check an actual resolver output; never accepts a caller-built lookalike.
export function hasResolvedContent(bundle,language,keys) {
  return bundles.has(bundle) && bundle.language===language && keys.every(k=>bundle.entries.some(e=>e.key===k));
}
