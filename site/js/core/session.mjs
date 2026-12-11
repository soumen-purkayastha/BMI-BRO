// BeyondBMI Day 03 S04 | FC-09. One transient session handle; no history.
// Trusted synchronous controller must invalidate BEFORE edits, clear its DOM/raw
// fields, and obtain explicit current reliability confirmation. No JS sandbox.
import { resolvePersonalizedState } from './state.mjs';
import { evaluateEligibility } from './eligibility.mjs';
import { buildInterpretation } from './interpretation.mjs';
import { resolveHabitSelection } from './lifestyle.mjs';

const sessions = new WeakMap();
const fields = ['language','featureStatus','eligibilityState','inputStatus',
  'inputRevision','viewRevision','currentResult','resultRevision','habitSelection','calculationToken'];
const rawKeys = ['ageBand','safety','reliability','weightRaw','weightUnit','heightRaw','heightUnit',
  'inchesRaw','weightVariationRaw','weightVariationUnit','heightVariationRaw','heightVariationUnit'];
const reasons = ['WEIGHT_CHANGED','HEIGHT_CHANGED','UNIT_CHANGED','ELIGIBILITY_CHANGED',
  'SAFETY_CHANGED','RELIABILITY_CHANGED','SENSITIVITY_CHANGED','FEATURE_HELD'];
const invalid = code => ({ status:'INVALID_INPUT', code });
const own = (obj,key) => {
  const d = Object.getOwnPropertyDescriptor(obj,key);
  if (!d) return undefined;
  if (!Object.hasOwn(d,'value')) throw new TypeError('Accessor not accepted');
  return d.value;
};
const plain = v => v !== null && typeof v === 'object' && [Object.prototype,null].includes(Object.getPrototypeOf(v));
const langOK = l => l === 'en' || l === 'bn';
function freezeTree(v) {
  if (v && typeof v === 'object') { for (const child of Object.values(v)) freezeTree(child); Object.freeze(v); }
  return v;
}
function blank(language, featureStatus) {
  return {language,featureStatus,eligibilityState:'UNCONFIRMED',inputStatus:'INVALID',
    inputRevision:0,viewRevision:0,currentResult:null,resultRevision:null,
    habitSelection:Object.freeze([]),calculationToken:Object.freeze({})};
}
function advance(s, input) {
  // No wraparound. On exhaustion permanently hold and remove the result.
  if (s.viewRevision === Number.MAX_SAFE_INTEGER || (input && s.inputRevision === Number.MAX_SAFE_INTEGER)) {
    s.featureStatus='HELD'; s.eligibilityState='UNCONFIRMED'; s.inputStatus='INVALID';
    s.currentResult=null; s.resultRevision=null; s.calculationToken=Object.freeze({});
    s.habitSelection=Object.freeze([]); return false;
  }
  s.viewRevision++;
  if (input) { s.inputRevision++; s.calculationToken=Object.freeze({}); s.currentResult=null; s.resultRevision=null; s.inputStatus='INVALID'; }
  return true;
}
export function createInitialSession(options = {}) {
  let language='en', featureStatus='HELD';
  try {
    if (plain(options)) {
      const l=own(options,'language'), f=own(options,'featureStatus');
      if (langOK(l)) language=l;
      if (f === 'APPROVED') featureStatus=f;
    }
  } catch { featureStatus='HELD'; }
  const state=blank(language,featureStatus), handle={};
  for (const key of fields) Object.defineProperty(handle,key,{enumerable:true,get:()=>state[key]});
  Object.freeze(handle); sessions.set(handle,state); return handle;
}
// Read-only, branded snapshot for the report module; never accepts a lookalike.
// Internal result is deeply frozen and recomputed from bounded raw inputs.
export function getSessionSnapshot(session) {
  const s=sessions.get(session);
  return s ? Object.freeze({...s}) : null;
}
// The second argument is a current calculation REQUEST, not an external result.
// { inputRevision, calculationToken, reliabilityToken, ...raw FC-07 fields }.
// Tokens are session-specific, single-use and rotated on every current attempt.
// reliabilityToken is required for CONFIRMED; controller binds its explicit
// current confirmation to this token. A token is not proof of a human action.
export function recordCurrentResult(session, result) {
  const s=sessions.get(session); if (!s) return invalid('SESSION_INVALID');
  let args, token, revision, confirmation;
  try {
    if (!plain(result)) { advance(s,true); s.eligibilityState='UNCONFIRMED'; return invalid('REQUEST_INVALID'); }
    token=own(result,'calculationToken'); revision=own(result,'inputRevision');
    if (token !== s.calculationToken || revision !== s.inputRevision) return invalid('REQUEST_STALE');
    // Once a current request is identified, clear old result even on malformed data.
    confirmation=own(result,'reliabilityToken');
    args=rawKeys.map(k=>own(result,k));
  } catch {
    // Do not leave a possibly stale result available after malformed request.
    advance(s,true); s.eligibilityState='UNCONFIRMED'; return invalid('REQUEST_INVALID');
  }
  if (token !== s.calculationToken || revision !== s.inputRevision) return invalid('REQUEST_STALE');
  if (!advance(s,true)) return invalid('REVISION_EXHAUSTED');
  if (s.featureStatus !== 'APPROVED') { s.eligibilityState='UNCONFIRMED'; return {status:'HELD'}; }
  // Known exclusion precedes unknown or invalid values. No object coercion.
  if (args[2] === 'CONFIRMED' && confirmation !== token) args[2]='UNCONFIRMED';
  const eligibility=evaluateEligibility(args[0],args[1],args[2]);
  s.eligibilityState=eligibility.status;
  const computed=buildInterpretation(...args);
  if (computed.status !== 'AVAILABLE') {
    return {status:resolvePersonalizedState(s).status,code:computed.code};
  }
  s.inputStatus='VALID'; s.currentResult=freezeTree(computed); s.resultRevision=s.inputRevision;
  return {status:'AVAILABLE',session};
}
export function invalidateSession(session, reason) {
  const s=sessions.get(session); if (!s) return invalid('SESSION_INVALID');
  if (!advance(s,true)) return invalid('REVISION_EXHAUSTED');
  const known=reasons.includes(reason);
  const reconfirmReliability=!known || reason !== 'SENSITIVITY_CHANGED';
  if (reconfirmReliability) s.eligibilityState='UNCONFIRMED';
  if (reason === 'FEATURE_HELD') s.featureStatus='HELD';
  return {status:known?'VALID':'INVALID_INPUT',session,reconfirmReliability,
    clearMeasurementFields:!known || reason==='UNIT_CHANGED',clearReport:true,
    ...(!known?{code:'INVALIDATION_REASON_INVALID'}:{})};
}
export function setSessionLanguage(session, language) {
  const s=sessions.get(session); if (!s) return invalid('SESSION_INVALID');
  if (!langOK(language)) return invalid('LANGUAGE_INVALID');
  const changed=language!==s.language;
  if (changed) { if (!advance(s,false)) return invalid('REVISION_EXHAUSTED'); s.language=language; }
  return {status:'VALID',session,clearReport:changed};
}
export function setHabitSelection(session, selection) {
  const s=sessions.get(session); if (!s) return invalid('SESSION_INVALID');
  const result=resolveHabitSelection(selection);
  if (result.status !== 'VALID') return result;
  s.habitSelection=Object.freeze(result.selectedIds);
  return {status:'VALID',session};
}
export function resetSession(session) {
  const s=sessions.get(session); if (!s) return invalid('SESSION_INVALID');
  if (!advance(s,true)) return invalid('REVISION_EXHAUSTED');
  s.eligibilityState='UNCONFIRMED'; s.habitSelection=Object.freeze([]);
  return {status:'VALID',session,clearReport:true,clearMeasurementFields:true,reconfirmReliability:true};
}
