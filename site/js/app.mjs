// Single browser entry. No personalized calculation outside the genuine session.
import {createWorkflow,fieldIds,errorKey} from './ui/workflow.mjs';
import {resolveView,renderStatic,appearance} from './ui/content.mjs';
import {normalizeCompoundHeight,normalizeMeasurement,normalizeVariation} from './core/validation.mjs';
import {getActivityEducation,getHabitOptions} from './core/lifestyle.mjs';
export function initializeApp(doc,win){
 const ids=[...Object.values(fieldIds),'language','theme','boot','measurements','habits','reliability','calculate','reset','result-status','result-heading','eligibility-status','result-body','height-label','inches-row','compound-help','decimal-feet-help','variation-feet-help','compound-entry-status','activity-group','activity-body','habit-clear','activity-count','report-next','report-heading','report-ack','report-open','report-status','report-preview','report-bmi','report-activities','report-print-note','report-print','report-close','print-copy','weight-error','height-error','inches-error','wv-error','hv-error',...Array.from({length:4},(_,i)=>`habit-${i}`)];
 const n=Object.fromEntries(ids.map(id=>[id,doc.getElementById(id)]));
 const flow=createWorkflow();let stopped=false,group='ALL_ADULTS',report=null,ack=false,armed=false;
 const amountUnit={weightRaw:'weightUnit',heightRaw:'heightUnit',inchesRaw:'heightUnit',weightVariationRaw:'weightVariationUnit',heightVariationRaw:'heightVariationUnit'};
 const controls=[...doc.querySelectorAll('input,select,button,fieldset')];
 // Require both independently loaded styles; an exact CSP-hashed inline print guard backs up the external stylesheet.
 function stylesReady(){const cs=win.getComputedStyle(doc.documentElement);return cs.getPropertyValue('--bmi-main-style').trim()==='ready'&&cs.getPropertyValue('--bmi-print-guard').trim()==='ready';}
 const errorFields=['weight','height','inches','wv','hv'];
 function fieldMessage(id,key){const el=n[id],out=n[id+'-error'];if(!el||!out)return;const message=key?copy([key])[key]:'';if(out.textContent!==message)out.textContent=message;out.hidden=!key;if(key)el.setAttribute('aria-invalid','true');else el.removeAttribute('aria-invalid');}
 function validationFeedback(v){const r=v.raw,errors={};if(v.eligible){
   const check=(id,raw,result)=>{if(raw.trim()!==''&&result.status==='INVALID')errors[id]=errorKey(result.code);};
   if(r.weightUnit)check('weight',r.weightRaw,normalizeMeasurement(r.weightRaw,'weight',r.weightUnit));
   if(r.heightUnit==='compound'){
     const c=normalizeCompoundHeight(r.heightRaw,r.inchesRaw);if(c.status==='INVALID'){
       if(c.field==='inches')errors.inches=errorKey(c.code);else if(c.field==='feet')errors.height=errorKey(c.code);else {errors.height=errorKey(c.code);errors.inches=errorKey(c.code);}
     }
   }else if(r.heightUnit)check('height',r.heightRaw,normalizeMeasurement(r.heightRaw,'height',r.heightUnit));
   for(const [id,raw,unit,quantity] of [['wv',r.weightVariationRaw,r.weightVariationUnit,'weight'],['hv',r.heightVariationRaw,r.heightVariationUnit,'height']])if(unit)check(id,raw,normalizeVariation(raw,quantity,unit));
   // Reuse the core's bounded endpoint attribution when available; never recompute an interval here.
   const sensitivity=v.result?.sensitivity;if(sensitivity?.status==='INVALID_INPUT'&&sensitivity.field&&sensitivity.error)errors[sensitivity.field==='weightVariation'?'wv':'hv']=sensitivity.error;
   // An incomplete optional pair is not a central calculation error. Mark only the missing amount if its unit is already selected.
   if(v.result?.sensitivity.status==='MISSING'&&(r.weightVariationRaw.trim()||r.heightVariationRaw.trim())){
     if(r.weightVariationUnit&&!r.weightVariationRaw.trim())errors.wv='ERR_REQUIRED_VALUE';if(r.heightVariationUnit&&!r.heightVariationRaw.trim())errors.hv='ERR_REQUIRED_VALUE';
   }
 }for(const id of errorFields)fieldMessage(id,errors[id]);return errors;}
 function focusResult(){const v=flow.view();const errors=validationFeedback(v);const id=!v.result?['weight','height','inches'].find(k=>errors[k]):null;const target=n[id||'result-heading'];target.focus();target.scrollIntoView?.({block:'nearest'});} 
 function failure(){stopped=true;disarm();dropReport();flow.fail();for(const id of errorFields)if(n[id]&&n[id+'-error']){n[id].removeAttribute('aria-invalid');n[id+'-error'].textContent='';n[id+'-error'].hidden=true;}for(const c of controls){c.disabled=true;if(c.tagName==='INPUT'){c.checked=false;if(c.type!=='checkbox')c.value='';}else if(c.tagName==='SELECT')c.selectedIndex=0;}if(n['result-body']){n['result-body'].replaceChildren();n['result-body'].hidden=true;}if(n['result-status'])n['result-status'].textContent='';if(n['eligibility-status'])n['eligibility-status'].textContent='';if(n.boot)n.boot.hidden=false;}
 function copy(keys,lang=flow.view().language){const r=resolveView(lang,[...new Set(keys)]);if(r.status!=='AVAILABLE')throw Error('Content unavailable');return Object.fromEntries(r.entries.map(e=>[e.key,e.text]));}
 function read(){return Object.fromEntries(Object.entries(fieldIds).map(([k,id])=>[k,n[id].value]));}
 function append(parent,tag,text,cls){const el=doc.createElement(tag);el.textContent=text;if(cls)el.className=cls;parent.append(el);}
 // A private preview is only a view of a genuine, current session. No history, raw inputs or stored copies.
 function disarm(){armed=false;delete doc.documentElement.dataset.reportPrint;if(n['print-copy']){n['print-copy'].hidden=true;n['print-copy'].replaceChildren();}}
 function dropReport(){disarm();report=null;ack=false;if(n['report-ack'])n['report-ack'].checked=false;for(const id of ['report-bmi','report-activities'])if(n[id])n[id].replaceChildren();if(n['report-preview'])n['report-preview'].hidden=true;for(const id of ['report-open','report-close','report-print'])if(n[id])n[id].disabled=true;if(n['report-status'])n['report-status'].textContent='';if(n['report-print-note'])n['report-print-note'].textContent='';}
 function reportValid(){return !!(report&&ack&&n['report-ack'].checked&&flow.reportCurrent(report.capture)&&report.group===group&&!doc.hidden);}
 function syncReport(){const v=flow.view();const count=v.habits.length;const nextKey=count?'UI_REPORT_CONTINUE':'UI_REPORT_CONTINUE_WITHOUT';const t=copy(['UI_REPORT_ACTIVITY_COUNT',nextKey,'UI_REPORT_CLEARED']);n['activity-count'].textContent=`${t.UI_REPORT_ACTIVITY_COUNT}: ${count}/4`;n['report-next'].textContent=t[nextKey];if(report&&!reportValid()){dropReport();n['report-status'].textContent=t.UI_REPORT_CLEARED;}else if(ack&&!n['report-ack'].checked){dropReport();}if(!ack&&n['report-ack'].checked)n['report-ack'].checked=false;n['report-open'].disabled=!ack||!!report;}
 function section(parent,title){const el=doc.createElement('section');el.className='report-part';parent.append(el);append(el,'h3',title);return el;}
 function renderBmi(parent,model){const s=model.sensitivity,r=model.result;const keys=['REPORT_TITLE','REPORT_RESULT','REPORT_CATEGORY','REPORT_PROFILE','REPORT_LIMITATIONS','REPORT_EDUCATION_ONLY','REPORT_EXPORTED_COPY_WARNING','REPORT_SENSITIVITY','REPORT_SENSITIVITY_OMITTED','UI_VARIATION_LOWER_LABEL','UI_VARIATION_UPPER_LABEL','UI_VARIATION_CATEGORY_LABEL','UI_VARIATION_THRESHOLDS_LABEL','UI_SOURCE_CDC','UI_SOURCE_TRANSLATION_NOTICE','UI_SOURCE_NO_ENDORSEMENT',r.categoryKey,r.profile,...model.limitations];if(s?.status==='AVAILABLE')keys.push(...s.categories,...s.messageKeys,...s.displayClarifications.map(x=>x.key),...(s.lowerDisplayKind==='POSITIVE_BELOW_PRECISION'?['POSITIVE_BELOW_PRECISION']:[]));const t=copy(keys,model.language);
   const body=section(parent,t.REPORT_TITLE);append(body,'p',t.REPORT_EDUCATION_ONLY);append(body,'h4',t.REPORT_RESULT);append(body,'p',`${r.display} ${r.unit}`,'bmi-value');append(body,'p',`${t.REPORT_CATEGORY}: ${t[r.categoryKey]}`);append(body,'p',`${t.REPORT_PROFILE}: ${t[r.profile]}`);append(body,'h4',t.REPORT_LIMITATIONS);for(const k of model.limitations)append(body,'p',t[k]+(k==='BELOW_THRESHOLD'&&r.boundary?` (${r.boundary})`:''));
   if(s){append(body,'h4',t.REPORT_SENSITIVITY);if(s.status==='AVAILABLE'){append(body,'p',`${t.UI_VARIATION_LOWER_LABEL}: ${s.lowerDisplay} ${s.unit}`);append(body,'p',`${t.UI_VARIATION_UPPER_LABEL}: ${s.upperDisplay} ${s.unit}`);append(body,'p',`${t.UI_VARIATION_CATEGORY_LABEL}: ${s.categories.map(k=>t[k]).join(' · ')}`);if(s.crossedThresholds.length)append(body,'p',`${t.UI_VARIATION_THRESHOLDS_LABEL}: ${s.crossedThresholds.join(' · ')}`);for(const k of s.messageKeys)append(body,'p',t[k]);for(const c of s.displayClarifications)append(body,'p',`${t[c.key]} (${c.boundary})`);if(s.lowerDisplayKind==='POSITIVE_BELOW_PRECISION')append(body,'p',t.POSITIVE_BELOW_PRECISION);}else append(body,'p',t.REPORT_SENSITIVITY_OMITTED);}
   append(body,'p',t.UI_SOURCE_CDC);append(body,'p',t.UI_SOURCE_TRANSLATION_NOTICE);append(body,'p',t.UI_SOURCE_NO_ENDORSEMENT);append(body,'p',t.REPORT_EXPORTED_COPY_WARNING);
 }
 function renderActivity(parent,capture){const guides=['UI_REPORT_WALK_GUIDE','UI_REPORT_MOVE_GUIDE','UI_REPORT_EVERYDAY_GUIDE','UI_REPORT_STRENGTH_GUIDE'];const opts=getHabitOptions().options;const t=copy(['UI_REPORT_GUIDANCE_HEADING','UI_REPORT_SAFETY_HEADING','UI_REPORT_ACTIVITY_TITLE','UI_REPORT_ACTIVITY_EMPTY','UI_REPORT_ACTIVITY_SCREEN','ACTIVITY_SAFETY','ACTIVITY_EDUCATION_ONLY','ACTIVITY_START_SMALL','ACTIVITY_SEDENTARY','UI_ACTIVITY_SOURCE',...guides,...opts.map(o=>o.labelKey)],capture.language);const body=section(parent,t.UI_REPORT_ACTIVITY_TITLE);append(body,'p',t.UI_REPORT_ACTIVITY_SCREEN);if(capture.habits.length){const list=doc.createElement('ul');list.className='report-activity-list';body.append(list);for(let i=0;i<opts.length;i++)if(capture.habits.includes(opts[i].id)){const item=doc.createElement('li');list.append(item);append(item,'strong',t[opts[i].labelKey]);append(item,'p',t[guides[i]]);}}else append(body,'p',t.UI_REPORT_ACTIVITY_EMPTY);const g=doc.createElement('div');g.className='report-guidance';body.append(g);const everyday=doc.createElement('div'),safety=doc.createElement('div');g.append(everyday);g.append(safety);append(everyday,'h4',t.UI_REPORT_GUIDANCE_HEADING);append(everyday,'p',t.ACTIVITY_START_SMALL);append(everyday,'p',t.ACTIVITY_SEDENTARY);append(safety,'h4',t.UI_REPORT_SAFETY_HEADING);append(safety,'p',t.ACTIVITY_SAFETY);append(safety,'p',t.ACTIVITY_EDUCATION_ONLY);append(body,'p',t.UI_ACTIVITY_SOURCE,'help');}
 function openReport(){if(!ack||!n['report-ack'].checked||doc.hidden)return;const capture=flow.captureReport(ack);if(!capture){dropReport();n['report-status'].textContent=copy(['UI_REPORT_UNAVAILABLE']).UI_REPORT_UNAVAILABLE;return;}report={capture,group};const b=n['report-bmi'],a=n['report-activities'];b.replaceChildren();a.replaceChildren();if(capture.preview)renderBmi(b,capture.preview.model);else append(b,'p',copy(['UI_REPORT_NO_BMI']).UI_REPORT_NO_BMI);renderActivity(a,capture);if(!reportValid()){dropReport();return;}n['report-preview'].hidden=false;n['report-open'].disabled=true;n['report-close'].disabled=false;n['report-print'].disabled=!capture.preview;const k=capture.preview?'UI_REPORT_PRINT_SCOPE':'UI_REPORT_PRINT_UNAVAILABLE';n['report-print-note'].textContent=copy([k])[k];n['report-status'].textContent=copy(['UI_REPORT_READY']).UI_REPORT_READY;n['report-status'].focus();n['report-status'].scrollIntoView?.({block:'nearest'});}
 function checkReport(){if(!report&&!ack)return;const v=flow.view(),opts=getHabitOptions().options;const mismatch=opts.some((o,i)=>n[`habit-${i}`].checked!==v.habits.includes(o.id));if(mismatch){dropReport();render();return;}if(report&&!reportValid()||ack&&!n['report-ack'].checked){dropReport();syncReport();}}
 function printReport(){if(!stylesReady()){failure();return;}if(!reportValid()||!report.capture.preview||typeof win.print!=='function')return;disarm();renderBmi(n['print-copy'],report.capture.preview.model);if(!reportValid()){disarm();return;}n['print-copy'].hidden=false;armed=true;doc.documentElement.dataset.reportPrint='armed';try{win.print();}finally{disarm();}}
 function render(){const v=flow.view();if(v.failed)throw Error('Workflow held');for(const [k,id] of Object.entries(fieldIds))if(n[id].value!==v.raw[k])n[id].value=v.raw[k];n.reliability.checked=v.confirmed;
   for(const [k,id] of Object.entries(fieldIds))n[id].disabled=!['ageBand','safety'].includes(k)&&(!v.eligible||(amountUnit[k]&&!v.raw[amountUnit[k]])||(k==='inchesRaw'&&v.raw.heightUnit!=='compound'));
   n['inches-row'].hidden=n['compound-help'].hidden=v.raw.heightUnit!=='compound';n['decimal-feet-help'].hidden=v.raw.heightUnit!=='ft';n['variation-feet-help'].hidden=v.raw.heightVariationUnit!=='ft';n.height.inputMode=v.raw.heightUnit==='compound'?'numeric':'decimal';const complete=['weightRaw','weightUnit','heightRaw','heightUnit',...(v.raw.heightUnit==='compound'?['inchesRaw']:[])].every(k=>v.raw[k].trim()!=='');const compound=v.raw.heightUnit==='compound';
   const check=compound?normalizeCompoundHeight(v.raw.heightRaw,v.raw.inchesRaw):null;
   const invalidCompound=check?.status==='INVALID';
   const compoundMessage=invalidCompound?copy(['UI_COMPOUND_ENTRY_INVALID']).UI_COMPOUND_ENTRY_INVALID:'';
   if(n['compound-entry-status'].textContent!==compoundMessage)n['compound-entry-status'].textContent=compoundMessage;
   n['compound-entry-status'].hidden=!invalidCompound;validationFeedback(v);
   n.reliability.disabled=!v.eligible||!complete||invalidCompound;n.calculate.disabled=!v.canCalculate||!complete||invalidCompound;
   const eligibilityKey=v.eligible?'UI_ELIGIBLE_READY':v.raw.ageBand==='UNDER_20'||v.raw.safety==='EXCLUSION_APPLIES'?'UI_STATE_INELIGIBLE':'UI_STATE_UNCONFIRMED';
   const eligibilityText=copy([eligibilityKey])[eligibilityKey];if(n['eligibility-status'].textContent!==eligibilityText)n['eligibility-status'].textContent=eligibilityText;
   n['height-label'].textContent=copy([v.raw.heightUnit==='compound'?'UI_FEET_LABEL':'UI_HEIGHT_LABEL'])[v.raw.heightUnit==='compound'?'UI_FEET_LABEL':'UI_HEIGHT_LABEL'];
   const notice=v.canCalculate&&!v.result&&!v.error?'UI_REVIEW_READY':v.notice;const status=copy([notice,...(v.error?[v.error]:[])]);n['result-status'].textContent=[status[notice],v.error?status[v.error]:''].filter(Boolean).join(' ');
   const body=n['result-body'];body.hidden=true;body.replaceChildren();const r=v.result;if(r){const s=r.sensitivity;const keys=['UI_BMI_VALUE_LABEL','UI_CATEGORY_LABEL','UI_PROFILE_LABEL',r.category,r.profile,...r.messageKeys,'UI_VARIATION_NOT_REQUESTED','UI_VARIATION_UNAVAILABLE','UI_VARIATION_TITLE','UI_VARIATION_LOWER_LABEL','UI_VARIATION_UPPER_LABEL','UI_VARIATION_CATEGORY_LABEL','UI_VARIATION_THRESHOLDS_LABEL'];if(s.status==='AVAILABLE')keys.push(...s.categories,...s.messageKeys,...s.displayClarifications.map(x=>x.key),...(s.lowerDisplayKind==='POSITIVE_BELOW_PRECISION'?['POSITIVE_BELOW_PRECISION']:[]));else if(s.error)keys.push(s.error);const t=copy(keys);
     append(body,'p',t.UI_BMI_VALUE_LABEL);append(body,'p',`${r.display} ${r.unit}`,'bmi-value');append(body,'p',`${t.UI_CATEGORY_LABEL}: ${t[r.category]}`);append(body,'p',`${t.UI_PROFILE_LABEL}: ${t[r.profile]}`);for(const k of r.messageKeys)append(body,'p',t[k]+(k==='BELOW_THRESHOLD'&&r.boundary?` (${r.boundary})`:''));
     const detail=doc.createElement('div');detail.className='result-detail';body.append(detail);append(detail,'h4',t.UI_VARIATION_TITLE);
     if(s.status==='AVAILABLE'){append(detail,'p',`${t.UI_VARIATION_LOWER_LABEL}: ${s.lowerDisplay} ${s.unit}`);append(detail,'p',`${t.UI_VARIATION_UPPER_LABEL}: ${s.upperDisplay} ${s.unit}`);append(detail,'p',`${t.UI_VARIATION_CATEGORY_LABEL}: ${s.categories.map(k=>t[k]).join(' · ')}`);if(s.crossedThresholds.length)append(detail,'p',`${t.UI_VARIATION_THRESHOLDS_LABEL}: ${s.crossedThresholds.join(' · ')}`);for(const k of s.messageKeys)append(detail,'p',t[k]);for(const c of s.displayClarifications)append(detail,'p',`${t[c.key]} (${c.boundary})`);if(s.lowerDisplayKind==='POSITIVE_BELOW_PRECISION')append(detail,'p',t.POSITIVE_BELOW_PRECISION);}
     else{append(detail,'p',s.status==='NOT_REQUESTED'?t.UI_VARIATION_NOT_REQUESTED:t.UI_VARIATION_UNAVAILABLE);if(s.error)append(detail,'p',t[s.error]);}body.hidden=false;
   }
   const opts=getHabitOptions().options;for(let i=0;i<opts.length;i++)n[`habit-${i}`].checked=v.habits.includes(opts[i].id);syncReport();
 }
 function education(){const e=getActivityEducation(group);if(e.status!=='AVAILABLE')throw Error('Activity unavailable');const t=copy([...e.commonKeys,...e.sections.flatMap(s=>[s.titleKey,...s.contentKeys])]);const body=n['activity-body'];body.replaceChildren();for(const k of e.commonKeys)if(!['ACTIVITY_OVERVIEW','ACTIVITY_EDUCATION_ONLY'].includes(k))append(body,'p',t[k]);for(const s of e.sections){append(body,'h3',t[s.titleKey]);for(const k of s.contentKeys)append(body,'p',t[k]);}}
 function reconcile(trustedField){const next=read(),view=flow.view(),before=view.raw;
   // A silently unchecked confirmation is a withdrawal, including during a simultaneous optional edit.
   const withdrawn=view.confirmed&&!n.reliability.checked;
   if(withdrawn)flow.confirm(false,false);
   for(const k of ['ageBand','safety'])if(next[k]!==before[k]&&k!==trustedField)next[k]=k==='safety'?'UNCONFIRMED':'';
   const restored=next.ageBand!==n.age.value||next.safety!==n.safety.value;
   const changed=flow.reconcile(next);
   if(restored){dropReport();flow.confirm(false,false);render();return true;}
   if(changed||withdrawn){dropReport();render();return true;}
   if(n.reliability.checked!==flow.view().confirmed){dropReport();flow.confirm(false,false);render();return true;}
   if(Object.keys(fieldIds).some(k=>next[k]!==flow.view().raw[k])){render();return true;}
   return false;
 }
 const guard=fn=>event=>{if(stopped)return;try{if(!stylesReady()){failure();return;}fn(event);}catch{failure();}};
 function clear(){dropReport();flow.reset();group='ALL_ADULTS';n['activity-group'].value=group;render();education();}
 try{
   if(!stylesReady()||ids.some(id=>!n[id]))throw Error('Missing required interface');
   if(!renderStatic(doc,'en')||!appearance(doc,'system'))throw Error('Initialization');
   n.language.value='en';n.theme.value='system';n['activity-group'].value=group;render();education();
   for(const [key,id] of Object.entries(fieldIds)){for(const type of ['input','change'])n[id].addEventListener(type,guard(e=>reconcile(e.isTrusted?key:undefined)));}
   n.reliability.addEventListener('change',guard(e=>{dropReport();const affirmative=n.reliability.checked;const before=flow.view().raw,next=read();const eligibilityChanged=before.ageBand!==next.ageBand||before.safety!==next.safety;if(eligibilityChanged){reconcile();return;}const changed=flow.reconcile(next);const sanitized=Object.keys(fieldIds).some(k=>next[k]!==flow.view().raw[k]);flow.confirm(affirmative&&!changed&&!sanitized&&!n.reliability.disabled,e.isTrusted);render();}));
   n.calculate.addEventListener('click',guard(e=>{if(!e.isTrusted)return;if(!reconcile()){dropReport();flow.calculate();render();focusResult();}}));
   n.reset.addEventListener('click',guard(()=>clear()));
   n.language.addEventListener('change',guard(()=>{reconcile();const l=n.language.value;if(l!==flow.view().language)dropReport();if(!renderStatic(doc,l)||!flow.languageTo(l))throw Error('Language unavailable');render();education();}));
   n.theme.addEventListener('change',guard(()=>{reconcile();if(!appearance(doc,n.theme.value))throw Error('Theme unavailable');}));
   n['activity-group'].addEventListener('change',guard(()=>{reconcile();if(group!==n['activity-group'].value)dropReport();group=n['activity-group'].value;education();syncReport();}));
   const opts=getHabitOptions().options;
   for(let i=0;i<opts.length;i++)n[`habit-${i}`].addEventListener('change',guard(()=>{reconcile();dropReport();flow.habits(opts.filter((_,j)=>n[`habit-${j}`].checked).map(o=>o.id));render();}));
   n['habit-clear'].addEventListener('click',guard(()=>{reconcile();dropReport();flow.habits([]);render();}));
   n['report-next'].addEventListener('click',guard(e=>{if(!e.isTrusted)return;reconcile();n['report-heading'].focus?.();n['report-heading'].scrollIntoView?.({block:'start'});}));
   n['report-ack'].addEventListener('change',guard(e=>{const affirmative=n['report-ack'].checked;const changed=reconcile();dropReport();ack=affirmative&&e.isTrusted&&!changed&&!doc.hidden;n['report-ack'].checked=ack;syncReport();}));
   n['report-open'].addEventListener('click',guard(e=>{if(!e.isTrusted||reconcile())return;checkReport();if(!report)openReport();}));
   n['report-close'].addEventListener('click',guard(()=>{dropReport();syncReport();n['report-ack'].focus?.();}));
   n['report-print'].addEventListener('click',guard(e=>{if(!e.isTrusted||reconcile())return;checkReport();printReport();}));
   win.addEventListener('beforeprint',guard(()=>{if(reconcile())disarm();checkReport();if(!armed||!reportValid()||!report.capture.preview)disarm();}));win.addEventListener('afterprint',guard(disarm));
   win.addEventListener('pagehide',guard(clear));win.addEventListener('pageshow',guard(e=>{if(e.persisted)clear();else reconcile();}));win.addEventListener('focus',guard(()=>reconcile()));doc.addEventListener('visibilitychange',guard(()=>{if(doc.hidden)clear();else reconcile();}));
   // Catch silent browser value restoration while visible; not a guarantee against every mutation or crash.
   function frame(){if(stopped)return;try{if(!stylesReady()){failure();return;}if(!doc.hidden){reconcile();checkReport();}win.requestAnimationFrame(frame);}catch{failure();}}
   win.requestAnimationFrame(frame);
   for(const id of ['language','theme','measurements','habits','reset','activity-group','habit-clear','report-next','report-ack',...Array.from({length:4},(_,i)=>`habit-${i}`)])n[id].disabled=false;
   n.boot.hidden=true;return true;
 }catch{failure();return false;}
}
// Navigation feedback is transient; native anchors retain their normal behavior.
function installNavigationFeedback(doc,win){
 const destinations=new Map([
   ['#privacy',doc.querySelector('#privacy > h2')],
   ['#about',doc.querySelector('#about h2')],
   ['#references',doc.getElementById('references')],
   ['#licensing',doc.getElementById('licensing')]
 ]);
 let active=null,timer=null;
 function clear(){if(timer!==null){win.clearTimeout(timer);timer=null;}if(active){active.classList.remove('footer-destination-highlight');active=null;}}
 doc.addEventListener('click',event=>{
   clear();
   if(event.defaultPrevented||event.button!==0||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
   const link=event.target?.closest?.('a[href]');
   const destination=destinations.get(link?.getAttribute('href'));
   if(!destination)return;
   active=destination;active.classList.add('footer-destination-highlight');
   timer=win.setTimeout(clear,6000);
 });
 doc.addEventListener('keydown',event=>{if(event.key==='Escape')clear();});
 win.addEventListener('pagehide',clear);
}
if(typeof document!=='undefined'){
 initializeApp(document,window);
 installNavigationFeedback(document,window);
}
