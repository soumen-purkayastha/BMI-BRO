// Private foundation only. No measurement, calculation, habit or report event handling.
import { resolveContent } from '../core/content.mjs';
import { activityContent as enActivity } from '../content/en.mjs';
import { activityContent as bnActivity } from '../content/bn.mjs';
import { uiContent as enUI } from '../content/ui-en.mjs';
import { uiContent as bnUI } from '../content/ui-bn.mjs';
export const dictionaries = Object.freeze({en:Object.freeze({...enActivity,...enUI}),bn:Object.freeze({...bnActivity,...bnUI})});
export function resolveView(language, keys) {
  if (!Array.isArray(keys) || new Set(keys).size !== keys.length) return {status:'UNAVAILABLE'};
  const entries=[];
  for(let i=0;i<keys.length;i+=128) {
    const result=resolveContent(language,keys.slice(i,i+128),dictionaries);
    if(result.status!=='AVAILABLE') return {status:'UNAVAILABLE'};
    entries.push(...result.entries);
  }
  if(!['en','bn'].includes(language)) return {status:'UNAVAILABLE'};
  return {status:'AVAILABLE',entries};
}
// Explicit render helpers: app.mjs is the sole event owner.
export function renderStatic(doc, language) {
 const nodes=[...doc.querySelectorAll('[data-copy], [data-copy-meta], [data-copy-aria]')];
 const keyOf=n=>n.getAttribute('data-copy') ?? n.getAttribute('data-copy-meta') ?? n.getAttribute('data-copy-aria');
 const resolved=resolveView(language,[...new Set(nodes.map(keyOf))]);
 if(resolved.status!=='AVAILABLE') return false;
 const lookup=new Map(resolved.entries.map(e=>[e.key,e.text]));
 for(const node of nodes) {
   if(node.hasAttribute('data-copy-meta')) node.setAttribute('content',lookup.get(keyOf(node)));
   else if(node.hasAttribute('data-copy-aria')) node.setAttribute('aria-label',lookup.get(keyOf(node)));
   else node.textContent=lookup.get(keyOf(node));
 }
 doc.documentElement.lang=language;return true;
}
export function appearance(doc,value) {
 if(!['light','dark','system'].includes(value))return false;
 doc.documentElement.dataset.theme=value;return true;
}
