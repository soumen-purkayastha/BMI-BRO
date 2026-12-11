// Private S03 integration: the core session owns all personalized calculation.
import {createInitialSession,getSessionSnapshot,recordCurrentResult,invalidateSession,setSessionLanguage,setHabitSelection,resetSession} from '../core/session.mjs';
import {evaluateEligibility} from '../core/eligibility.mjs';
import {resolvePersonalizedState} from '../core/state.mjs';
import {buildReportModel,isReportCurrent,REPORT_CONTENT_KEYS} from '../core/report.mjs';
import {resolveContent} from '../core/content.mjs';
import {dictionaries} from './content.mjs';
export const fieldIds=Object.freeze({ageBand:'age',safety:'safety',weightRaw:'weight',weightUnit:'weight-unit',heightRaw:'height',heightUnit:'height-unit',inchesRaw:'inches',weightVariationRaw:'wv',weightVariationUnit:'wv-unit',heightVariationRaw:'hv',heightVariationUnit:'hv-unit'});
const keys=Object.keys(fieldIds), amounts=['weightRaw','heightRaw','inchesRaw','weightVariationRaw','heightVariationRaw'];
const units=['weightUnit','heightUnit','weightVariationUnit','heightVariationUnit'];
const centralKeys=['ageBand','safety','weightRaw','weightUnit','heightRaw','heightUnit','inchesRaw'];
const centralUnits=['weightUnit','heightUnit'];
const weightUnits=['kg','g','lb','oz','st'], heightUnits=['m','cm','mm','ft','in'];
// Only these bounded slots can hold per-unit drafts; no arbitrary unit keys.
const groups=[['weightUnit','weightRaw',weightUnits],['heightUnit','heightRaw',[...heightUnits,'compound']],['weightVariationUnit','weightVariationRaw',weightUnits],['heightVariationUnit','heightVariationRaw',heightUnits]];
const freshDrafts=()=>new Map(groups.map(([unit])=>[unit,new Map()]));
const blank=()=>({...Object.fromEntries(keys.map(k=>[k,''])),safety:'UNCONFIRMED'});
const clearAmounts=r=>{for(const k of amounts)r[k]='';};
const errors=Object.freeze({REQUIRED_VALUE:'ERR_REQUIRED_VALUE',RAW_TOO_LONG:'ERR_TOO_LONG',NORMALIZED_TOO_LONG:'ERR_TOO_LONG',NON_POSITIVE:'ERR_NON_POSITIVE',INVALID_UNIT:'ERR_INVALID_UNIT',UNEXPECTED_COMPONENT:'ERR_UNEXPECTED_COMPONENT',NON_POSITIVE_LOWER_ENDPOINT:'ERR_VARIATION_LOWER',REQUEST_STALE:'UI_RESULT_CLEARED',FRACTIONAL_FEET:'UI_COMPOUND_HELP',INCHES_OUT_OF_RANGE:'UI_COMPOUND_HELP',INVALID_FORMAT:'UI_NUMERIC_HELP',INTERVAL_TOO_LARGE:'UI_VARIATION_UNAVAILABLE',INVALID_INTERVAL:'UI_VARIATION_UNAVAILABLE',INVALID_TYPE:'UI_GENERIC_FAILURE',INVALID_MODE:'UI_GENERIC_FAILURE',INVALID_QUANTITY:'UI_GENERIC_FAILURE',INVALID_NUMBER:'UI_GENERIC_FAILURE',INVALID_RATIONAL_TYPE:'UI_GENERIC_FAILURE',INVALID_DECIMAL_DENOMINATOR:'UI_GENERIC_FAILURE',RATIONAL_TOO_LARGE:'UI_GENERIC_FAILURE'});
export const errorKey=code=>Object.hasOwn(errors,code)?errors[code]:'UI_STATE_INVALID_INPUT';
export function createWorkflow(language='en') {
 // Raw here is an editable, transient draft, never an authoritative result or a stored request.
 // A changed unit discards prior authorization and selects only that unit’s own transient draft.
 let session=createInitialSession({language,featureStatus:'APPROVED'}), raw=blank(), proof=null, drafts=freshDrafts(), failed=false, notice='UI_STATE_BLANK', error=null;
 const snap=()=>getSessionSnapshot(session);
 const reportCaptures=new WeakMap();let reportEpoch={};
 const eligible=()=>!failed&&snap().featureStatus==='APPROVED'&&evaluateEligibility(raw.ageBand,raw.safety,'CONFIRMED').status==='ELIGIBLE';
 const central=()=>centralKeys.map(k=>raw[k]);
 const checked=()=>proof!==null&&eligible()&&central().every((v,i)=>v===proof.central[i]);
 const pending=()=>checked()&&proof.token===snap().calculationToken;
 function fail(){failed=true;invalidateSession(session,'FEATURE_HELD');resetSession(session);raw=blank();drafts=freshDrafts();proof=null;notice='UI_INIT_FAILURE';error=null;}
 function invalidate(reason,preserve=false){const had=!!snap().currentResult;const keep=preserve&&checked();const r=invalidateSession(session,reason);error=null;notice=had?'UI_RESULT_CLEARED':'UI_STATE_BLANK';if(r.status!=='VALID'){fail();return false;}
   // Apply clear/reconfirm effects to the calculation authorization, not unrelated editable drafts.
   // Sensitivity-only edits may rebind a genuinely unchanged central attestation to the fresh token.
   proof=keep&&!r.reconfirmReliability&&!r.clearMeasurementFields?{central:central(),token:snap().calculationToken}:null;
   return true;
 }
 function reconcile(next){if(failed)return false; if(!next||keys.some(k=>typeof next[k]!=='string')){fail();return true;}
   const draft=Object.fromEntries(keys.map(k=>[k,next[k]]));
   // Unit changes never reinterpret numbers from the outgoing unit, even on simultaneous DOM restoration.
   // The first selection is blank; returning to a unit restores only that unit's saved draft.
   for(const [unit,amount,allowed] of groups){
     if(!allowed.includes(draft[unit]))draft[unit]='';
     if(draft[unit]!==raw[unit]){
       const saved=drafts.get(unit).get(draft[unit]);
       draft[amount]=saved?.amount??'';
       if(unit==='heightUnit')draft.inchesRaw=saved?.inches??'';
     }
     if(!draft[unit])draft[amount]='';
   }
   if(draft.heightUnit!=='compound')draft.inchesRaw='';
   const changed=keys.filter(k=>raw[k]!==draft[k]);if(!changed.length)return false;
   const onlyVariation=changed.every(k=>!centralKeys.includes(k));
   const reason=onlyVariation?'SENSITIVITY_CHANGED':centralUnits.some(k=>changed.includes(k))?'UNIT_CHANGED':changed.includes('ageBand')?'ELIGIBILITY_CHANGED':changed.includes('safety')?'SAFETY_CHANGED':changed.includes('weightRaw')?'WEIGHT_CHANGED':'HEIGHT_CHANGED';
   // Invalidate the genuine session before accepting edits. Optional-only changes never change the central proof.
   if(!invalidate(reason,onlyVariation))return true;raw=draft;
   // Save only active, eligible, explicitly selected unit slots.
   if(eligible())for(const [unit,amount] of groups)if(raw[unit])drafts.get(unit).set(raw[unit],{amount:raw[amount],...(unit==='heightUnit'&&raw[unit]==='compound'?{inches:raw.inchesRaw}:{})});
   if(!eligible()){clearAmounts(raw);for(const k of units)raw[k]='';drafts=freshDrafts();proof=null;notice=evaluateEligibility(raw.ageBand,raw.safety,'CONFIRMED').status==='INELIGIBLE'?'UI_STATE_INELIGIBLE':'UI_STATE_UNCONFIRMED';}
   return true;
 }
 function confirm(affirmative,explicit){if(failed)return false;if(!invalidate('RELIABILITY_CHANGED'))return false;
   if(affirmative===true&&explicit===true&&eligible()){proof={central:central(),token:snap().calculationToken};notice='UI_STATE_BLANK';return true;}notice='UI_STATE_UNCONFIRMED';return false;}
 function calculate(){if(failed)return false;
   if(!eligible()||!checked()){invalidate('RELIABILITY_CHANGED');notice=eligible()?'UI_STATE_UNCONFIRMED':evaluateEligibility(raw.ageBand,raw.safety,'CONFIRMED').status==='INELIGIBLE'?'UI_STATE_INELIGIBLE':'UI_STATE_UNCONFIRMED';return false;}
   // No second request under a consumed token; an unchanged result is already current.
   if(!pending())return false;
   const s=snap(), token=proof.token;proof={central:central(),token:null};const r=recordCurrentResult(session,{...raw,inchesRaw:raw.heightUnit==='compound'?raw.inchesRaw:undefined,reliability:'CONFIRMED',inputRevision:s.inputRevision,calculationToken:s.calculationToken,reliabilityToken:token});
   if(r.code==='REQUEST_STALE'){invalidate('RELIABILITY_CHANGED');return false;}if(['REVISION_EXHAUSTED','REQUEST_INVALID','SESSION_INVALID'].includes(r.code)){fail();return false;}
   if(r.status!=='AVAILABLE')proof=null;
   notice='UI_STATE_'+r.status;error=r.status==='INVALID_INPUT'?errorKey(r.code):null;return r.status==='AVAILABLE';
 }
 function languageTo(l){if(failed)return false;const r=setSessionLanguage(session,l);if(r.status!=='VALID'){fail();return false;}return true;}
 function habits(ids){if(failed)return false;const previous=snap().habitSelection;const result=setHabitSelection(session,ids);if(result.status!=='VALID')return false;const next=snap().habitSelection;if(previous.length!==next.length||previous.some((id,i)=>id!==next[i]))reportEpoch={};return true;}
 function reset(){if(failed)return false;const r=resetSession(session);if(r.status!=='VALID'){fail();return false;}raw=blank();drafts=freshDrafts();proof=null;notice='UI_RESET_DONE';error=null;return true;}
 function view(){const s=snap();let result=null;const r=s.currentResult;
   if(!failed&&r?.status==='AVAILABLE'&&s.resultRevision===s.inputRevision&&resolvePersonalizedState(s).status==='AVAILABLE'){
     const c=r.classification,v=r.sensitivity;
     result={display:c.display,displayKind:c.displayKind,boundary:c.boundary,category:c.category,profile:c.profile,unit:c.unit,messageKeys:[...r.messageKeys],sensitivity:v.status==='AVAILABLE'?{status:v.status,lowerDisplay:v.lowerDisplay,upperDisplay:v.upperDisplay,lowerDisplayKind:v.lowerDisplayKind,upperDisplayKind:v.upperDisplayKind,unit:v.unit,categories:[...v.categories],crossedThresholds:[...v.crossedThresholds],displayClarifications:v.displayClarifications.map(x=>({key:x.key,boundary:x.boundary})),messageKeys:[...v.messageKeys]}:{status:v.status,error:v.status==='INVALID_INPUT'?errorKey(v.code):null,field:['weightVariation','heightVariation'].includes(v.field)?v.field:null}};
   }
   return {raw:{...raw},confirmed:checked(),canCalculate:pending(),eligible:eligible(),failed,language:s.language,notice,error,result,habits:[...s.habitSelection]};
 }
 // Separate on-screen activity summary; never alter the approved BMI report projection.
 function captureReport(acknowledged){
   if(failed||acknowledged!==true)return null;
   const s=snap(), v=view();let preview=null;
   if(v.result){const content=resolveContent(s.language,REPORT_CONTENT_KEYS,dictionaries);const r=buildReportModel(session,{privacyNoticeAcknowledged:true,resolvedContent:content});if(r.status!=='AVAILABLE')return null;preview=r.preview;}
   const capture=Object.freeze({preview,language:s.language,revision:s.viewRevision,habits:Object.freeze([...s.habitSelection])});reportCaptures.set(capture,reportEpoch);return capture;
 }
 function reportCurrent(capture){if(failed||!capture||reportCaptures.get(capture)!==reportEpoch)return false;const s=snap();return capture.revision===s.viewRevision&&capture.language===s.language&&capture.habits.length===s.habitSelection.length&&capture.habits.every((id,i)=>id===s.habitSelection[i])&&(!capture.preview||isReportCurrent(capture.preview,session));}
 return Object.freeze({reconcile,confirm,calculate,languageTo,habits,reset,fail,view,captureReport,reportCurrent});
}
