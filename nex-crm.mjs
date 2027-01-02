import {extraVisitFields,pharmacySales,cloudLive,readLocal,putShared,updateShared,loadForPage} from './nex-field.mjs?v=2027010208';
import {areaOptions} from './nex-foundation.mjs?v=2027010208';
import {facetOptions,facetRows,reconcileFacets} from './nex-filters.mjs?v=2027010208';
import {canReadScreen,canWriteScreen} from './nex-access.mjs?v=2027010208';
const STORAGE_KEY='nex-wellness.field-visits.v1';
const REP_ROLES=new Set(['mr','rep2','rep3','rep4','rep']);
const TEAM_ROLES=new Set(['supervisor','country','gm','commercial-supervisor','commercial_supervisor']);
export const visitTypes={pharmacy:'Pharmacy',hospital:'Hospital',doctor:'Doctor',clinic:'Clinic',center:'Medical center',warehouse:'Warehouse'};
const medicalExamples={
 'NE-01':[['hospital','مستشفى شرفة عمان','الجبيهة'],['doctor','د. رنا الخطيب - جلدية','جبل عمان'],['center','مركز ندى الطبي','الشميساني']],
 'NE-02':[['hospital','مستشفى رابية الشمال','اربد'],['doctor','د. يزن السالم - جلدية','الحصن'],['center','مركز سند الطبي','ايدون']],
 'NE-03':[['hospital','مستشفى سنابل الوسط','الزرقاء'],['doctor','د. ليان الحوراني - جلدية','الرصيفة'],['center','مركز المدى الطبي','مادبا']],
 'NE-04':[['hospital','مستشفى مرسى الجنوب','العقبة'],['doctor','د. عمر الربابعة - جلدية','الكرك'],['center','مركز وادي النخيل الطبي','العقبة']]
};
const other='__other__';
function visitSites(ctx,type,rep){
 const {team}=scope(ctx),allowed=x=>x.active!==false&&!x.aliasOf&&x.type!=='online'&&(team||repId(x)===rep);
 if(type==='pharmacy')return (ctx.customers||[]).filter(allowed).sort((a,b)=>String(a.name).localeCompare(b.name,'ar'));
 const registered=(ctx.entities||[]).filter(x=>x.type===type&&allowed(x));
 return [...registered,...(!cloudLive()&&ctx.demoExamples!==false?Object.entries(medicalExamples):[]).filter(([owner])=>team||owner===rep).flatMap(([owner,items])=>items.filter(([kind])=>kind===type).map(([kind,name,area])=>({id:'visit-site-'+owner+'-'+kind,name,area,repId:owner})))];
}
const areaId=(gov,area)=>JSON.stringify([gov||'',area||'']);
// Imported account names may use Arabic/English or a coverage display alias.
// Normalize comparison only; never rewrite saved customer areas or representative assignments.
const areaKey=value=>key(value).replace(/ة/g,'ه').replace(/[٠-٩]/g,d=>String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/[\p{P}\p{Z}]/gu,'').replace(/^ال(?=.{3})/,'');
const areaAliases=[
 ['الصويفية','صويفية','Sweifieh','Sweifieh district','Swaifieh','Swefieh'],
 ['أم اذينة','ام اذينة','Um Uthaina','Um Othaina','Umm Uthaina','Um Othainah'],
 ['مأدبا','مادبا','Madaba'],['طبربور','Tabarbour','Tareq Tabarbour'],['طارق','Tareq','Tariq'],
 ['الشميساني','Shmeisani','Shmeisany','Shmeisani district'],['خلدا','Khalda'],['الجبيهة','Jubeiha','Jubaiha'],
 ['جاردنز','الجاردنز','Gardens','Gardenz'],['تلاع العلي','Tlaa Al Ali','Tlaa Al-Ali','Tla Al Ali'],
 ['دابوق','Dabouq','Dabooq'],['الرابية','Rabieh','Rabiah'],['الخالدي','Khaldi','Al Khaldi'],['الاستشاري','Istishari'],
 ['عبدون','Abdoun'],['عبدون الشمالي','North Abdoun'],['دير غبار','Deir Ghbar','Dair Ghbar','Dair Ghabar'],
 ['شارع مكة','Mecca Street','Makkah Street'],['شارع عبدالله غوشة','شارع عبد الله غوشة','Abdullah Ghosheh Street','Abdullah Ghosha'],
 ['وادي صقرة','Wadi Saqra'],['وادي السير','Wadi Al Seer'],['المدينة الرياضية','Sports City'],
 ['المدينة المنورة','شارع المدينة المنورة','Medina Street','Madina Street'],['جبل الحسين','Jabal Al Hussein','Jabal Hussein'],
 ['جبل عمان','Jabal Amman'],['الدوار الخامس','خامس','الخامس','5th Circle','Fifth Circle'],
 ['الدوار السادس','السادس','الساادس','6th Circle','Sixth Circle'],['الدوار السابع','السابع','7th Circle','Seventh Circle'],
 ['الدوار الثامن','الثامن','8th Circle','Eighth Circle'],['مرج الحمام','Marj Al Hamam','Marj Al Hammam'],
 ['ماركا الشمالية','North Marka','Marka North'],['ماركا الجنوبية','South Marka','Marka South'],
 ['صويلح','Sweileh','Sweileh district'],['المقابلين','Muqabalain','Muqablein'],['القويسمة','Al Quwaysimah','Quwaysimah'],
 ['ابو نصير','أبو نصير','Abu Nseir','Abu Nsair','Abu Nusair'],['شفا بدران','Shafa Badran'],
 ['عين الباشا','Ain Al Basha','Ain Al Basha district'],['البقعة','Baqa','Baqa’a'],['السلط','Salt','As Salt'],
 ['الفحيص','Fuheis','Fuhais'],['ماحص','Mahis','Mahas'],['الزرقاء','الزرقاء كاملة','Zarqa','Zarqa city'],
 ['الرصيفة','Russeifa','Ruseifa','Rusaifeh'],['الهاشمية','Hashemiyah'],['سحاب','Sahab'],
 ['اربد','Irbid'],['الرمثا','Ramtha'],['عجلون','Ajloun'],['جرش','Jerash'],['المفرق','Mafraq'],
 ['الكرك','Karak'],['العقبة','Aqaba'],['عمان','Amman'],['البلقاء','Balqa'],['الطفيلة','Tafilah','Tafila'],['معان','Maan','Ma’an']
];
const canonicalAreas=new Map(areaAliases.flatMap(group=>group.map(name=>[areaKey(name),areaKey(group[0])])));
const normalizedArea=value=>canonicalAreas.get(areaKey(value))||areaKey(value);
const compositeAreas=new Map([
 ['جبل عمان ١-٣',['جبل عمان 1','جبل عمان 2','جبل عمان 3','جبل عمان']],
 ['جبل عمان 1–3',['جبل عمان 1','جبل عمان 2','جبل عمان 3','جبل عمان']],
 ['جوفه اشرفيه',['جوفه','اشرفيه']],['جوفة اشرفية',['جوفة','اشرفية']]
].map(([k,parts])=>[areaKey(k),parts.map(normalizedArea)]));
const areaParts=value=>String(value||'').split(/[/،,؛]/).flatMap(v=>[normalizedArea(v),...(compositeAreas.get(areaKey(v))||[])]).filter(Boolean);
function placeKeys(a,includeLabel=false){return new Set([a?.area,...(includeLabel?[a?.name]:[])].flatMap(v=>[normalizedArea(v),...areaParts(v)]).filter(Boolean));}
function matchesPlace(site,area){
 const a=placeKeys(site),b=placeKeys(area,true);return [...a].some(k=>b.has(k));
}
const knownGov=new Set(['Amman','Irbid','Zarqa','Balqa','Mafraq','Jerash','Ajloun','Madaba','Karak','Tafilah','Maan','Aqaba'].map(normalizedArea));
function matchingAreas(site,options){
 const nameMatches=options.filter(a=>matchesPlace(site,a));
 const governorate=normalizedArea(site.governorate);
 // Real imported records sometimes have an empty or non-governorate label.
 // In that case only a unique locality may resolve automatically; ambiguity
 // continues to get its own explicitly labelled source-area option.
 const exact=nameMatches.filter(a=>governorate&&normalizedArea(a.governorate)===governorate);
 if(exact.length)return exact;
 if(!governorate||!knownGov.has(governorate)){const configured=nameMatches.filter(a=>a.configured);if(configured.length===1)return configured;return nameMatches.length===1?nameMatches:nameMatches.filter(a=>!a.governorate);}
 return nameMatches.filter(a=>!a.governorate);
}
function visitAreaIndex(ctx){
 const {team,rep}=scope(ctx),configured=team?Object.values(ctx.territoryAreas||{}).flat():(ctx.territoryAreas?.[rep]??null);
 const map=new Map(),add=(a,name,configured=false)=>{if(!a.area)return;const id=areaId(a.governorate,a.area);if(!map.has(id))map.set(id,{id,area:a.area,governorate:a.governorate||'',name:name||a.name||a.area,configured});return map.get(id);};
 for(const a of configured??areaOptions)add(a,a.name||a.area,true);
 const sites=Object.keys(visitTypes).flatMap(type=>visitSites(ctx,type,rep).map(site=>({...site,type})));
 const byArea=new Map();
 for(const site of sites){
  let matches=matchingAreas(site,[...map.values()]);
  if(!matches.length){const row=add(site,site.area);matches=row?[row]:[];}
  for(const area of matches){const list=byArea.get(area.id)||[];if(!list.some(x=>x.id===site.id&&x.type===site.type))list.push(site);byArea.set(area.id,list);}
 }
 const values=[...map.values()];
 const options=values.map(({configured,...a})=>({...a,name:values.some(b=>b.id!==a.id&&key(b.name)===key(a.name))?a.name+' · '+(a.governorate||'Unspecified governorate'):a.name})).sort((a,b)=>a.name.localeCompare(b.name,'ar'));
 return {options,byArea};
}
export function visitAreaOptions(ctx){return visitAreaIndex(ctx).options;}
export function visitDestinations(ctx,areaKey,type=''){
 const {byArea}=visitAreaIndex(ctx);
 return (byArea.get(areaKey)||[]).filter(x=>!type||x.type===type).sort((a,b)=>a.name.localeCompare(b.name,'ar'));
}
export function demoVisitSamples(ctx,now=new Date()){
 if(!ctx.demoExamples)return [];
 const on=offset=>{const d=new Date(now);d.setDate(d.getDate()+offset);return localVisitDate(d);};
 const copies={warehouse:['Routine follow-up','Completed','Reviewed distribution follow-up.'],hospital:['New product introduction','Follow-up needed','Met the outpatient team; follow up with the product brief.'],
  doctor:['Routine follow-up','Completed','Discussed suitable skincare routines and agreed to reconnect next month.'],
  center:['Training or merchandising','Follow-up needed','Team requested a short product orientation at the next visit.'],
  pharmacy:['Stock or availability check','Order opportunity','Checked shelf availability and flagged two products for replenishment.']};
 return (ctx.reps||[]).flatMap(({id:rep})=>Object.keys(visitTypes).flatMap((type,i)=>{
  const site=visitSites({...ctx,role:'rep'},type,rep)[0];if(!site)return [];
  const [objective,outcome,notes]=copies[type];
  return [{id:'example-'+rep+'-'+type,customerId:site.id,customerName:site.name,area:site.area,rep,type,
   date:on(-i-1),objective,outcome,notes,followUp:outcome==='Follow-up needed'?on(i+2):'',createdAt:'',sample:true}];
 }));
}
export const visitObjectives=['Routine follow-up','New product introduction','Stock or availability check','Order follow-up','Training or merchandising','Other'];
export const visitOutcomes=['Completed','Follow-up needed','Order opportunity','Contact unavailable'];
const e=value=>String(value??'').replace(/[&<>"']/g,t=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[t]));
function key(value){return String(value??'').normalize('NFKC').toLowerCase().replace(/[\u0640\u064b-\u065f\u0670]/g,'').replace(/[أإآٱ]/g,'ا').replace(/ى/g,'ي').trim();}
const text=(value,limit)=>String(value??'').trim().slice(0,limit);
export function localVisitDate(date=new Date()){
 return [date.getFullYear(),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-');
}
function isDate(value){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;
 const t=new Date(value+'T12:00:00Z');
 return Number.isFinite(+t)&&t.toISOString().slice(0,10)===value;
}
function formatDate(value){
 if(!isDate(value))return '—';
 return new Intl.DateTimeFormat('en-JO',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(value+'T12:00:00Z'));
}
function repId(record){return String(record?.repId??record?.rep??'')}
function scope(ctx={}){
 const role=String(ctx.role??''), rep=String(ctx.rep??ctx.repId??'');
 const team=TEAM_ROLES.has(role);
 const visitor=team?(role==='country'||role==='gm'?'CRM-GM':'CRM-SUPERVISOR'):rep;
 return {team,canLog:team||REP_ROLES.has(role)&&!!rep,rep,visitor};
}
function allVisits(storage=globalThis.localStorage){
 if(cloudLive())return readLocal(STORAGE_KEY);
 try{const value=JSON.parse(storage?.getItem(STORAGE_KEY)??'[]');return Array.isArray(value)?value.filter(v=>v&&typeof v==='object'&&typeof v.id==='string'&&typeof v.rep==='string'):[];}
 catch{return [];}
}
export function getVisits(storage=globalThis.localStorage){return allVisits(storage).filter(v=>v.archived!==true);}
export function canArchiveVisit(row,ctx,actor=cloudLive()?globalThis.NexCloud.identity():null){
 const {canLog,visitor}=scope(ctx);
 if(!canLog||!row||row.archived===true||row.sample||row.deliveredSample||row.rep!==visitor)return false;
 // Owner preview and a manager's read-only Visits screen never mutate.
 return !cloudLive()||Boolean(actor?.uid&&row.ownerUid===actor.uid&&!globalThis.NexCloud.previewing?.()&&canWriteScreen(actor,'visits'));
}
export function canEditVisit(row,ctx,actor=cloudLive()?globalThis.NexCloud.identity():null){
 const {canLog,visitor}=scope(ctx);
 if(!canLog||!row||row.archived===true||row.sample||row.rep!==visitor)return false;
 return !cloudLive()||Boolean(actor?.uid&&row.ownerUid===actor.uid&&!globalThis.NexCloud.previewing?.()&&canWriteScreen(actor,'visits'));
}
const editableVisitFields=['date','objective','followUp','notes'];
export async function editVisit(record,input,ctx,{storage=globalThis.localStorage,now=new Date()}={}){
 const actor=cloudLive()?globalThis.NexCloud.identity():null;
 const build=current=>{
  if(!canEditVisit(current,ctx,actor))throw Error('You may only edit your own active visits.');
  if(editableVisitFields.some(k=>(current[k]??'')!==(record[k]??'')))throw Error('This visit changed since you opened it. Reopen it to edit the latest details.');
  const date=String(input.date??''),followUp=String(input.followUp??''),objective=String(input.objective??''),notes=text(input.notes,500);
  if(!isDate(date)||date>localVisitDate(now))throw Error('Enter a valid visit date no later than today.');
  if(followUp&&(!isDate(followUp)||followUp<date))throw Error('The follow-up date must be on or after the visit date.');
  if(objective&&!visitObjectives.includes(objective))throw Error('Choose a valid objective or leave it blank.');
  return {...current,date,followUp,objective,notes,editedAt:now.toISOString(),editedByUid:actor?.uid||scope(ctx).visitor};
 };
 if(cloudLive())return updateShared(STORAGE_KEY,record.id,build);
 const rows=allVisits(storage),current=rows.find(v=>v.id===record.id),updated=build(current);
 storage.setItem(STORAGE_KEY,JSON.stringify(rows.map(v=>v.id===record.id?updated:v)));return updated;
}
export async function archiveVisit(record,ctx,{storage=globalThis.localStorage,now=new Date()}={}){
 const row=allVisits(storage).find(v=>v.id===record.id),actor=cloudLive()?globalThis.NexCloud.identity():null;
 if(!canArchiveVisit(row,ctx,actor))throw Error('You may only remove your own eligible visits. Visits with delivered samples cannot be removed.');
 const archived={...row,archived:true,archivedAt:now.toISOString(),archivedByUid:actor?.uid||scope(ctx).visitor};
 if(cloudLive())await putShared(STORAGE_KEY,archived);
 else storage.setItem(STORAGE_KEY,JSON.stringify(allVisits(storage).map(v=>v.id===row.id?archived:v)));
 return archived;
}
export function visibleVisits(visits,ctx,filter={}){
 const {team,canLog,rep}=scope(ctx);
 if(!team&&!canLog)return [];
 const q=key(filter.search);
 return visits.filter(v=>v.archived!==true&&(team?(!filter.rep||v.rep===filter.rep):v.rep===rep)
  &&(!filter.outcome||v.outcome===filter.outcome)
  &&(!filter.type||(v.type||'pharmacy')===filter.type)
  &&(!filter.area||v.area===filter.area)
  &&(!filter.destination||v.customerId===filter.destination)
  &&(!q||key([v.customerName,v.area,v.objective,v.notes].join(' ')).includes(q)))
 .sort((a,b)=>String(b.date).localeCompare(String(a.date))||String(b.createdAt).localeCompare(String(a.createdAt))||String(b.id).localeCompare(String(a.id)));
}
export function saveVisit(input,ctx,{storage=globalThis.localStorage,now=new Date(),id=()=>globalThis.crypto.randomUUID(),buildOnly=false}={}){
 const {rep,canLog,visitor,team}=scope(ctx);
 if(!canLog)throw new Error('This role cannot log visits.');
 const type=input.type||'pharmacy';
 if(!Object.hasOwn(visitTypes,type))throw new Error('Choose a visit type.');
 const selectedArea=input.visitArea===undefined?null:visitAreaOptions(ctx).find(a=>a.id===input.visitArea);
 if(input.visitArea!==undefined&&!selectedArea)throw new Error('Choose an available area first.');
 let customer=(selectedArea?visitDestinations(ctx,selectedArea.id,type):visitSites(ctx,type,rep)).find(x=>String(x.id)===String(input.customerId));
 if(input.customerId===other){
  const name=text(input.siteName,160),area=text(selectedArea?.area||input.siteArea,100);
  if(name.length<3||area.length<2)throw new Error('Enter the name and area of the place you visited.');
  customer={id:'visit-custom-'+String(id()),name,area};
 }
 if(!customer)throw new Error(type==='pharmacy'?'Choose a pharmacy from your assigned accounts.':'Choose a valid destination for this visit type.');
 const date=String(input.date??''),followUp=String(input.followUp??'');
 if(!isDate(date)||date>localVisitDate(now))throw new Error('Enter a valid visit date no later than today.');
 if(followUp&&(!isDate(followUp)||followUp<date))throw new Error('The follow-up date must be on or after the visit date.');
 const objective=input.objective||'',outcome=input.outcome||'';
 if((objective&&!visitObjectives.includes(objective))||(outcome&&!visitOutcomes.includes(outcome)))throw new Error('Select a visit objective or outcome from the valid choices, or leave it blank.');
 const visit={id:String(id()),customerId:String(customer.id),customerName:text(customer.name,240),area:text(customer.area,125),rep:visitor,visitorName:text(ctx.person,100),date,type,
  objective,outcome,notes:text(input.notes,500),followUp,createdAt:now.toISOString(),...extraVisitFields(input,ctx,customer,type)};
 if(buildOnly)return visit;
 if(cloudLive())throw new Error('Use the secure cloud visit workflow.');
 if(!storage?.setItem)throw new Error('This browser could not save the visit.');
 try{storage.setItem(STORAGE_KEY,JSON.stringify([...allVisits(storage),visit]));}
 catch{throw new Error('This browser could not save the visit. Your entries are still in the form.');}
 return visit;
}
const selectOptions=(values,placeholder)=>`<option value="">${e(placeholder)}</option>`+values.map(x=>`<option value="${e(typeof x==='string'?x:x.id)}">${e(typeof x==='string'?x:x.name)}</option>`).join('');
const calendar='<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M8 3v4m8-4v4M3 10h18m-13 5 2 2 4-4"/></svg>';
const plus='<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>';
function visitorOptions(ctx){
 return [...(ctx.reps||[]),{id:'CRM-SUPERVISOR',name:ctx.supervisorName||'Commercial Supervisor'},{id:'CRM-GM',name:ctx.gmName||'GM'}];
}
function viewHtml(ctx){
 const {team,canLog,rep}=scope(ctx);
 if(!team&&!canLog)return `<section class="nx-crm-card"><h2>Field CRM</h2><p>This view is unavailable for this profile.</p></section>`;
 const areas=visitAreaOptions(ctx);
 const representatives=visitorOptions(ctx);
 return `<section class="nx-crm" aria-label="Field CRM">
  <div class="nx-crm-hero">
   <div><span class="nx-crm-kicker">COMMERCIAL WORKSPACE / FIELD CRM</span><h1>Field <em>visits</em></h1><p>${team?'Log your own visits and review the team’s activity and follow-ups.':'Log visits to hospitals, doctors, clinics, medical centers and pharmacies.'}</p></div>
   <div class="nx-crm-hero-action">${canLog?`<button type="button" class="nx-crm-primary" data-nxcrm-toggle aria-expanded="false" aria-controls="nx-crm-entry">${plus} Log visit</button>`:calendar}</div>
  </div>
  <div class="nx-crm-metrics" data-nxcrm-metrics></div>
  ${canLog?`<section class="nx-crm-card" id="nx-crm-entry" hidden><div class="nx-crm-sectionhead"><div><span class="nx-crm-kicker">NEW ENTRY</span><h2>Log a visit</h2></div><button type="button" class="nx-crm-quiet" data-nxcrm-cancel>Close</button></div>
    <form data-nxcrm-entry><div class="nx-crm-fields">
     <label class="nx-crm-area-step">Area <select name="visitArea" required>${selectOptions(areas,'Choose area first')}</select></label>
     <label class="nx-crm-type-step">Visit type (optional filter) <select name="type" disabled>${selectOptions(Object.entries(visitTypes).map(([id,name])=>({id,name})),'All destination types')}</select></label>
     <label class="nx-crm-destination-step">Destination <select name="customerId" required disabled><option value="">Choose area first</option></select></label>
     <label data-nxcrm-custom hidden>Destination name <input name="siteName" maxlength="160" dir="auto" disabled></label>
     <label>Visit date <input type="date" name="date" value="${localVisitDate()}" max="${localVisitDate()}" required></label>
     <label>Objective (optional) <select name="objective">${selectOptions(visitObjectives,'No objective selected')}</select></label>
     <label>Follow-up date <input type="date" name="followUp" min="${localVisitDate()}"></label>
     ${!team?`<label>Joint visit <select name="companion">${selectOptions([{id:'supervisor',name:ctx.supervisorName||'Commercial Supervisor'},{id:'country',name:ctx.gmName||'GM'}],'Individual visit')}</select></label>`:''}
     <label class="nx-crm-span">Notes <textarea name="notes" rows="3" maxlength="500" placeholder="What happened and what should happen next?"></textarea></label>
    </div><section class="nx-crm-section" data-crm-consumption hidden></section>
    <details class="nx-crm-section" data-crm-sample><summary>Sample delivery (optional)</summary><div class="nx-crm-fields"><label>Product <select name="sampleProduct">${selectOptions(ctx.products||[],'No sample')}</select></label><label>Quantity <input type="number" name="sampleQty" min="1" max="9999" step="1" inputmode="numeric"></label></div></details>
    <footer class="nx-crm-formfoot"><span data-nxcrm-destination-note>${team?'Choose a registered pharmacy or enter a new destination for this visit only.':'Choose an assigned pharmacy or enter a new destination for this visit only.'}</span><button class="nx-crm-primary" type="submit">Save visit</button></footer>
    <p class="nx-crm-message" data-nxcrm-message role="alert" hidden></p>
    </form></section>`:''}
  <section class="nx-crm-card nx-crm-log">
   <div class="nx-crm-sectionhead"><div><span class="nx-crm-kicker">FIELD ACTIVITY</span><h2>${team?'Team visit log':'My visit log'}</h2></div><span data-nxcrm-count class="nx-crm-count"></span></div>
   ${!cloudLive()||canReadScreen(globalThis.NexCloud.identity(),'plan')?'<p class="nx-crm-example-note">Looking for a follow-up appointment? <button type="button" class="nx-crm-quiet" data-page="plan">Open Monthly field plan</button> and use Appointments to find saved follow-up dates.</p>':''}
   <p class="nx-crm-message" data-nxcrm-archive-message role="alert" hidden></p>
   <section class="nx-crm-edit-panel" data-nxcrm-edit-panel hidden aria-label="Edit visit"></section>
   <form data-nxcrm-filter class="nx-crm-filters" role="search">
    <label>Search visits<input name="search" type="search" placeholder="Destination name or notes"></label>
    ${team?`<label>Visited by <select name="rep">${selectOptions(representatives,'All visitors')}</select></label>`:''}
    <label>Area <select name="area" data-visit-facet><option value="">All areas</option></select></label>
    <label>Destination <select name="destination" data-visit-facet><option value="">All destinations</option></select></label>
    <label>Visit type <select name="type">${selectOptions(Object.entries(visitTypes).map(([id,name])=>({id,name})),'All types')}</select></label>
    <label>Outcome <select name="outcome">${selectOptions(visitOutcomes,'All outcomes')}</select></label>
   </form>
   <div data-nxcrm-list></div><details class="nx-crm-example-note" data-nxcrm-archive-history hidden><summary>Archived visit history</summary><div data-nxcrm-archive-records></div></details>
  </section><span class="nx-crm-sr" data-nxcrm-announcement role="status"></span>
 </section>`;
}
function listHtml(rows,ctx,filtered){
 if(!rows.length)return `<div class="nx-crm-empty">${calendar}<strong>${filtered?'No visits match your filters.':'No visits logged yet.'}</strong><p>${filtered?'Clear a filter or try another destination.':scope(ctx).team?'Visits appear here after a representative logs them.':'Select Log visit to create your first entry.'}</p></div>`;
 const names=new Map(visitorOptions(ctx).map(r=>[String(r.id),r.name]));
 return `<ul class="nx-crm-visit-list">${rows.map(row=>`<li><article class="nx-crm-visit">
  <div><div class="nx-crm-visitmeta"><time datetime="${e(row.date)}">${e(formatDate(row.date))}</time><span>${e(row.area)}</span><span class="nx-crm-type" data-type="${e(row.type||'pharmacy')}">${e(visitTypes[row.type]||visitTypes.pharmacy)}</span></div><h3><bdi>${e(row.customerName)}</bdi></h3>
   <p>${[row.objective,scope(ctx).team?row.visitorName||names.get(row.rep)||row.rep:''].filter(Boolean).map(e).join(' · ')}</p></div>
  <div class="nx-crm-outcome">${row.outcome?`<span data-result="${row.outcome==='Follow-up needed'?'follow-up':row.outcome==='Completed'?'completed':'other'}">${e(row.outcome)}</span>`:''}
   ${row.followUp?`<small>Follow-up: <time datetime="${e(row.followUp)}">${e(formatDate(row.followUp))}</time></small>`:''}<div class="nx-crm-visit-actions">${canEditVisit(row,ctx)?`<button type="button" class="nx-crm-primary" data-nxcrm-edit="${e(row.id)}">Edit visit</button>`:''}${canArchiveVisit(row,ctx)?`<button type="button" class="nx-crm-quiet" data-nxcrm-archive="${e(row.id)}">Remove visit</button>`:''}</div></div>
  ${row.notes?`<p class="nx-crm-notes" dir="auto">${e(row.notes)}</p>`:''}${row.companion?`<p class="nx-crm-notes">Joint visit · ${e(row.companion==='supervisor'?ctx.supervisorName||'Commercial Supervisor':ctx.gmName||'GM')}</p>`:''}${row.deliveredSample?`<p class="nx-crm-notes">Sample: ${e(row.deliveredSample.qty)} × ${e(row.deliveredSample.name)}${row.sampleStockStatus==='pending'?' · Pending inventory issue':''}</p>`:''}${row.consumption?.length?`<p class="nx-crm-notes">Consumption: ${row.consumption.map(x=>`${e(x.name)} · ${e(x.qty)}`).join(' | ')}</p>`:''}</article></li>`).join('')}</ul>`;
}
export function mountNexCrm(root,{getContext,storage=globalThis.localStorage}){
 let filter={};
 function renderList(){
  const ctx=getContext(), raw=[...getVisits(storage),...demoVisitSamples(ctx)], all=visibleVisits(raw,ctx), rows=visibleVisits(raw,ctx,filter);
  const now=localVisitDate();
  const thisMonth=all.filter(x=>typeof x.date==='string'&&x.date.slice(0,7)===now.slice(0,7)).length;
  const following=all.filter(x=>typeof x.followUp==='string'&&x.followUp>=now).length;
  root.querySelector('[data-nxcrm-metrics]').innerHTML=`<div><span>Total visits</span><strong>${all.length}</strong></div><div><span>This month</span><strong>${thisMonth}</strong></div><div><span>Upcoming follow-ups</span><strong>${following}</strong></div>`;
  root.querySelector('[data-nxcrm-count]').textContent=`${rows.length} ${rows.length===1?'visit':'visits'}`;
  root.querySelector('[data-nxcrm-list]').innerHTML=listHtml(rows,ctx,Object.values(filter).some(Boolean));
  const history=root.querySelector('[data-nxcrm-archive-history]');
  const {team,rep}=scope(ctx), archived=allVisits(storage).filter(x=>x.archived===true&&(team||x.rep===rep));
  history.hidden=!archived.length;
  history.querySelector('[data-nxcrm-archive-records]').innerHTML=archived.map(x=>'<p><bdi>'+e(x.customerName)+'</bdi> · '+e(formatDate(x.date))+' · Removed '+e(String(x.archivedAt||'').slice(0,10))+'</p>').join('');
 }
 function render(){
  const ctx=getContext();
  root.innerHTML=viewHtml(ctx);
  const filterForm=root.querySelector('[data-nxcrm-filter]');
  if(!filterForm)return;
  for(const [name,value] of Object.entries(filter)){if(filterForm.elements[name])filterForm.elements[name].value=value;}
  const logFields={rep:x=>x.rep,area:x=>x.area,type:x=>x.type||'pharmacy',destination:x=>x.customerId,outcome:x=>x.outcome};
  function refreshLogFacets(patch={}){
   const ctx=getContext(),rows=visibleVisits([...getVisits(storage),...demoVisitSamples(ctx)],ctx);
   const fields=Object.fromEntries(Object.entries(logFields).filter(([k])=>filterForm.elements[k]));
   filter={...reconcileFacets(rows,fields,filter,patch),search:filter.search||''};
   const reps=new Map(visitorOptions(ctx).map(r=>[r.id,r.name]));
   const opts=facetOptions(rows,fields,filter,{rep:r=>r.visitorName||reps.get(r.rep)||r.rep,type:r=>visitTypes[r.type||'pharmacy'],destination:r=>r.customerName});
   for(const [k,rows] of Object.entries(opts)){const select=filterForm.elements[k];select.innerHTML=selectOptions(rows,{rep:'All visitors',area:'All areas',type:'All types',destination:'All destinations',outcome:'All outcomes'}[k]);select.value=filter[k]||'';}
  }
  const syncFilters=event=>{const target=event?.target;filter.search=filterForm.elements.search.value;if(target?.name&&target.name!=='search')refreshLogFacets({[target.name]:target.value});else refreshLogFacets();renderList();};
  filterForm.addEventListener('input',syncFilters);
  filterForm.addEventListener('submit',ev=>{ev.preventDefault();syncFilters();});
  refreshLogFacets();
  const editPanel=root.querySelector('[data-nxcrm-edit-panel]');
  let editing=null,editSaving=false;
  const closeEdit=()=>{editing=null;editPanel.hidden=true;editPanel.innerHTML='';};
  function openEdit(row,ctx){
   if(editSaving||!canEditVisit(row,ctx))return;
   editing=row;
   editPanel.innerHTML=`<div class="nx-crm-sectionhead"><div><span class="nx-crm-kicker">UPDATE ENTRY</span><h2>Edit visit</h2><p><bdi>${e(row.customerName)}</bdi> · ${e(row.area)}</p></div><button type="button" class="nx-crm-quiet" data-nxcrm-edit-cancel>Cancel</button></div>
    <form data-nxcrm-edit-form><div class="nx-crm-fields">
     <label>Visit date <input type="date" name="date" value="${e(row.date)}" max="${localVisitDate()}" required></label>
     <label>Objective (optional) <select name="objective">${selectOptions(visitObjectives,'No objective selected')}</select></label>
     <label>Follow-up date <input type="date" name="followUp" value="${e(row.followUp||'')}" min="${e(row.date)}"></label>
     <label class="nx-crm-span">Notes <textarea name="notes" rows="4" maxlength="500" dir="auto" placeholder="Add or update your notes">${e(row.notes||'')}</textarea></label>
    </div><footer class="nx-crm-formfoot"><span>Destination, visitor and sample records remain unchanged.</span><button class="nx-crm-primary" type="submit">Save changes</button></footer>
    <p class="nx-crm-message" data-nxcrm-edit-message role="alert" hidden></p></form>`;
   editPanel.hidden=false;
   const f=editPanel.querySelector('form');f.elements.objective.value=row.objective||'';
   f.elements.date.addEventListener('change',()=>{f.elements.followUp.min=f.elements.date.value;});
   const cancel=editPanel.querySelector('[data-nxcrm-edit-cancel]');cancel.addEventListener('click',()=>{if(!editSaving)closeEdit();});
   f.addEventListener('submit',async ev=>{
    ev.preventDefault();const button=ev.submitter;if(button.disabled||!editing||editSaving)return;editSaving=true;button.disabled=true;cancel.disabled=true;
    const message=f.querySelector('[data-nxcrm-edit-message]');message.hidden=true;
    try{await editVisit(row,Object.fromEntries(new FormData(f)),getContext(),{storage});closeEdit();refreshLogFacets();renderList();root.querySelector('[data-nxcrm-announcement]').textContent='Visit updated successfully.';}
    catch(error){message.textContent=error.message;message.hidden=false;}finally{editSaving=false;button.disabled=false;cancel.disabled=false;}
   });
   editPanel.scrollIntoView({block:'nearest'});f.elements.notes.focus({preventScroll:true});
  }
  root.querySelector('[data-nxcrm-list]').addEventListener('click',async ev=>{
   const edit=ev.target.closest('[data-nxcrm-edit]');if(edit&&root.contains(edit)){
    const row=getVisits(storage).find(x=>x.id===edit.dataset.nxcrmEdit);
    if(editSaving||editing?.id===row?.id)return;
    if(editing&&!confirm('Discard the current unsaved changes?'))return;
    openEdit(row,getContext());return;
   }
   const button=ev.target.closest('[data-nxcrm-archive]');if(!button||button.disabled||!root.contains(button))return;
   const row=getVisits(storage).find(x=>x.id===button.dataset.nxcrmArchive),ctx=getContext();
   if(editSaving||!canArchiveVisit(row,ctx)||!confirm('Remove this visit from active logs and planning? The original record stays in the audit history.'))return;
   button.disabled=true;const message=root.querySelector('[data-nxcrm-archive-message]');message.hidden=true;
   try{await archiveVisit(row,ctx,{storage});if(editing?.id===row.id)closeEdit();refreshLogFacets();renderList();root.querySelector('[data-nxcrm-announcement]').textContent='Visit removed from active logs.';}
   catch(error){message.textContent=error.message;message.hidden=false;button.disabled=false;}
  });
  const toggle=root.querySelector('[data-nxcrm-toggle]');
  const section=root.querySelector('#nx-crm-entry'), form=root.querySelector('[data-nxcrm-entry]');
  if(toggle&&form){
   function show(open){
    section.hidden=!open;toggle.setAttribute('aria-expanded',String(open));
    if(open){section.scrollIntoView({block:'nearest'});(form.elements.visitArea.previousElementSibling?.querySelector("input")||form.elements.visitArea).focus({preventScroll:true});}else toggle.focus({preventScroll:true});
   }
   toggle.addEventListener('click',()=>show(section.hidden));
   root.querySelector('[data-nxcrm-cancel]').addEventListener('click',()=>show(false));
   function syncCustom(){
    const custom=form.elements.customerId.value===other||form.elements.customerId.value.startsWith(other+':');
    for(const label of form.querySelectorAll('[data-nxcrm-custom]')){
     label.hidden=!custom;const input=label.querySelector('input');input.disabled=!custom;input.required=custom;
    }
    const type=effectiveType(),area=form.querySelector('[data-crm-consumption]'),id=form.elements.customerId.value;
    const sample=form.querySelector('[data-crm-sample]'),allowed=['doctor','pharmacy'].includes(type);
    sample.hidden=!allowed;
    for(const name of ['sampleProduct','sampleQty']){form.elements[name].disabled=!allowed;if(!allowed)form.elements[name].value='';}
    area.hidden=type!=='pharmacy'||!id||custom;
    area.innerHTML=area.hidden?'':`<h3>Purchase history and consumption</h3><p>All recorded sales periods. Enter consumption only if reported by the pharmacy.</p><div class="nx-crm-history-products">${pharmacySales(getContext(),id).map(p=>`<div><strong>${e(p.name)}</strong><small>${p.last?`${e(p.sold)} sold · Last sale: ${e(p.last)}`:'No previous sales'}</small><label>Actual consumption <input type="number" name="pull_${e(p.id)}" min="0" max="9999" step="1" inputmode="numeric" placeholder="Optional"></label></div>`).join('')}</div>`;
   }
   function effectiveType(){return form.elements.customerId.selectedOptions[0]?.dataset.type||form.elements.type.value;}
   function syncDestination(){
    const ctx=getContext(),type=form.elements.type.value,area=form.elements.visitArea.value,destination=form.elements.customerId;
    form.elements.type.disabled=!area;destination.disabled=!area;
    const rows=visitDestinations(ctx,area,type),groups=Object.entries(visitTypes).filter(([k])=>!type||k===type);
    destination.innerHTML='<option value="">'+(area?'Choose a destination':'Choose area first')+'</option>'+(!area?'':groups.map(([k,label])=>'<optgroup label="'+e(label)+'">'+rows.filter(x=>x.type===k).map(x=>'<option value="'+e(x.id)+'" data-type="'+e(k)+'">'+e(x.name)+'</option>').join('')+'<option value="'+e(type?other:other+':'+k)+'" data-type="'+e(k)+'">Other '+e(label.toLowerCase())+' - enter a destination</option></optgroup>').join(''));
    root.querySelector('[data-nxcrm-destination-note]').textContent=!area?'Select the area first.':rows.length?'Only destinations in this area are shown. Choose an existing place or enter another.':'No registered destinations in this area. Choose the appropriate Other option to log a visit.';
    syncCustom();
   }
   function resetDestinationDetails(){for(const name of ['siteName','sampleProduct','sampleQty'])form.elements[name].value='';}
   form.elements.visitArea.addEventListener('change',()=>{resetDestinationDetails();form.elements.type.value='';syncDestination();});
   form.elements.type.addEventListener('change',()=>{resetDestinationDetails();syncDestination();});
   form.elements.customerId.addEventListener('change',()=>{resetDestinationDetails();syncCustom();});
   syncDestination();
   form.elements.date.addEventListener('change',()=>{form.elements.followUp.min=form.elements.date.value;});
   form.addEventListener('submit',async ev=>{
    ev.preventDefault();
    const status=root.querySelector('[data-nxcrm-message]');
    status.hidden=true;const button=ev.submitter;if(button?.disabled)return;if(button)button.disabled=true;
    try{
     const payload=Object.fromEntries(new FormData(form));payload.type=effectiveType();if(payload.customerId?.startsWith(other+':'))payload.customerId=other;
     const visit=saveVisit(payload,getContext(),{storage,buildOnly:cloudLive()});
     if(cloudLive()){const id=globalThis.NexCloud.identity();await putShared(STORAGE_KEY,{...visit,repId:visit.rep,ownerUid:id.uid,...(visit.deliveredSample?{sampleStockStatus:'pending'}:{})});}
     form.reset();syncDestination();form.elements.followUp.min=form.elements.date.value;
     filter={};filterForm.reset();refreshLogFacets();renderList();show(false);
     root.querySelector('[data-nxcrm-announcement]').textContent='Visit saved.';
    }catch(error){status.hidden=false;status.textContent=error.message;}finally{if(button)button.disabled=false;}
   });
  }
  renderList();
 }
 loadForPage(root,[STORAGE_KEY],render);return {render};
}
