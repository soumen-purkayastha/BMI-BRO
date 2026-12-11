// BeyondBMI Day 03 S04 | In-memory report model only; no print/export.
// Only genuine current session results. No raw input, exact ratios or arbitrary
// dictionary text in model. Renderer resolves reviewed static keys separately.
import { getSessionSnapshot } from './session.mjs';
import { resolvePersonalizedState } from './state.mjs';
import { hasResolvedContent } from './content.mjs';
const previews=new WeakMap();
const baseKeys=['REPORT_TITLE','REPORT_PRIVACY_NOTICE','REPORT_EDUCATION_ONLY',
  'REPORT_RESULT','REPORT_CATEGORY','REPORT_PROFILE','REPORT_LIMITATIONS','REPORT_EXPORTED_COPY_WARNING',
  'CDC_ADULT_20_PLUS'];
const sensKeys=['REPORT_SENSITIVITY','REPORT_SENSITIVITY_OMITTED'];
const categories=['UNDERWEIGHT','HEALTHY_WEIGHT','OVERWEIGHT','OBESITY_1','OBESITY_2','OBESITY_3'];
const boundaries=['18.5','25.0','30.0','35.0','40.0'];
const decimal1=v=>typeof v==='string' && v.length<=114 && /^\d+\.\d$/.test(v);
const decimal2=v=>typeof v==='string' && v.length<=148 && /^\d+\.\d{2}$/.test(v);
const unavailable=code=>({status:'UNAVAILABLE',code});
function freezeTree(v) { if(v && typeof v==='object'){for(const x of Object.values(v))freezeTree(x);Object.freeze(v);}return v; }
function available(s) { return s && resolvePersonalizedState(s).status==='AVAILABLE' && s.currentResult?.status==='AVAILABLE' && s.resultRevision===s.inputRevision; }
function project(s) {
  const r=s.currentResult, c=r.classification, t=r.sensitivity;
  if (!c || c.profile!=='CDC_ADULT_20_PLUS' || c.unit!=='kg/m²' || !categories.includes(c.category)) return null;
  if (c.displayKind==='POSITIVE_BELOW_PRECISION' ? c.display!=='<0.1' : !decimal1(c.display)) return null;
  if (!['ROUNDED','POSITIVE_BELOW_PRECISION','BELOW_THRESHOLD'].includes(c.displayKind)) return null;
  const result={profile:c.profile,display:c.display,unit:c.unit,categoryKey:c.category,displayKind:c.displayKind};
  if(c.displayKind==='BELOW_THRESHOLD') {if(!boundaries.includes(c.boundary))return null;result.boundary=c.boundary;}
  const limits=['CDC_ADULT_SCREENING_ONLY','NOT_DIAGNOSIS_OR_DIRECT_BODY_FAT','BMI_BODY_COMPOSITION_LIMITATION','OTHER_HEALTH_INFORMATION_MATTERS'];
  if(r.olderAdultCaution===true)limits.push('OLDER_ADULT_CAUTION');
  if(c.displayKind!=='ROUNDED')limits.push(c.displayKind);
  const model={language:s.language,result,sourceIds:['SRC-01'],limitations:limits,
    noticeKeys:['REPORT_EDUCATION_ONLY','REPORT_EXPORTED_COPY_WARNING']};
  const needed=[...baseKeys,c.category,...limits];
  if(t?.status==='AVAILABLE') {
    if(t.unit!=='kg/m²' || !decimal2(t.upperDisplay) || !['OUTWARD_FLOOR','POSITIVE_BELOW_PRECISION'].includes(t.lowerDisplayKind) || t.upperDisplayKind!=='OUTWARD_CEIL' ||
      (t.lowerDisplayKind==='POSITIVE_BELOW_PRECISION'?t.lowerDisplay!=='<0.01':!decimal2(t.lowerDisplay)) ||
      !t.categories.every(x=>categories.includes(x)) || !t.crossedThresholds.every(x=>boundaries.includes(x)))return null;
    const messages=['CONDITIONAL_MEASUREMENT_VARIATION','ENCLOSING_DISPLAY_BOUNDS','NOT_CONFIDENCE_OR_HEALTH_RISK',
      t.crossedThresholds.length?'MULTIPLE_CATEGORIES_POSSIBLE':'ONE_CATEGORY_WITHIN_ASSUMPTIONS'];
    const clarifications=[];
    for(const x of t.displayClarifications) {
      if(!boundaries.includes(x.boundary) || !['LOWER_EXACT_ABOVE_THRESHOLD','UPPER_EXACT_BELOW_THRESHOLD'].includes(x.key))return null;
      clarifications.push({boundary:x.boundary,key:x.key});
    }
    model.sensitivity={status:'AVAILABLE',unit:t.unit,lowerDisplay:t.lowerDisplay,lowerDisplayKind:t.lowerDisplayKind,
      upperDisplay:t.upperDisplay,upperDisplayKind:t.upperDisplayKind,categories:[...t.categories],
      crossedThresholds:[...t.crossedThresholds],displayClarifications:clarifications,messageKeys:messages};
    needed.push(sensKeys[0],...messages,...t.categories,...clarifications.map(x=>x.key));
  } else if(['NOT_REQUESTED','MISSING','INVALID_INPUT'].includes(t?.status)) {
    // No optional error raw data or field echo. Explicit omission when requested but unavailable.
    if(t.status!=='NOT_REQUESTED'){model.sensitivity={status:'UNAVAILABLE',messageKey:sensKeys[1]};needed.push(sensKeys[1]);}
  } else return null;
  return {model,needed:[...new Set(needed)]};
}
// A fixed vocabulary for the future reviewed dictionaries, not translated copy.
export const REPORT_CONTENT_KEYS=Object.freeze([...new Set([...baseKeys,...sensKeys,...categories,
  'CDC_ADULT_SCREENING_ONLY','NOT_DIAGNOSIS_OR_DIRECT_BODY_FAT','BMI_BODY_COMPOSITION_LIMITATION','OTHER_HEALTH_INFORMATION_MATTERS',
  'OLDER_ADULT_CAUTION','BELOW_THRESHOLD','POSITIVE_BELOW_PRECISION','CONDITIONAL_MEASUREMENT_VARIATION','ENCLOSING_DISPLAY_BOUNDS',
  'NOT_CONFIDENCE_OR_HEALTH_RISK','MULTIPLE_CATEGORIES_POSSIBLE','ONE_CATEGORY_WITHIN_ASSUMPTIONS','LOWER_EXACT_ABOVE_THRESHOLD','UPPER_EXACT_BELOW_THRESHOLD'])]);
export function buildReportModel(session,options) {
  const s=getSessionSnapshot(session);
  if(!available(s))return unavailable('REPORT_RESULT_UNAVAILABLE');
  try {
    if(!options || typeof options!=='object' || Array.isArray(options))return unavailable('REPORT_NOTICE_REQUIRED');
    const notice=Object.getOwnPropertyDescriptor(options,'privacyNoticeAcknowledged');
    if(!notice || notice.value!==true)return unavailable('REPORT_NOTICE_REQUIRED');
    const content=Object.getOwnPropertyDescriptor(options,'resolvedContent');
    const p=project(s); if(!p)return unavailable('REPORT_RESULT_INVALID');
    if(!content || !hasResolvedContent(content.value,s.language,p.needed))return unavailable('REPORT_CONTENT_UNAVAILABLE');
    // Recheck after reading caller-controlled options (proxy traps are not a sandbox).
    const now=getSessionSnapshot(session);
    if(!available(now) || now.calculationToken!==s.calculationToken || now.viewRevision!==s.viewRevision || now.currentResult!==s.currentResult)return unavailable('REPORT_RESULT_UNAVAILABLE');
    const preview=freezeTree({inputRevision:s.inputRevision,viewRevision:s.viewRevision,model:p.model});
    previews.set(preview,s.calculationToken);
    return {status:'AVAILABLE',preview};
  } catch {return unavailable('REPORT_RESULT_INVALID');}
}
export function isReportCurrent(preview,session) {
  const p=previews.get(preview),s=getSessionSnapshot(session);
  return !!(p && available(s) && p===s.calculationToken &&
    preview.inputRevision===s.inputRevision && preview.viewRevision===s.viewRevision);
}
