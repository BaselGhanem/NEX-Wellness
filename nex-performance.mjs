import {facetRows,facetOptions,reconcileFacets} from './nex-filters.mjs?v=2027010208';
import {visitAreaOptions,visitDestinations} from './nex-crm.mjs?v=2027010208';
import {assignedAreaOptions} from './nex-foundation.mjs?v=2027010208';
import {canReadScreen,canWriteScreen} from './nex-access.mjs?v=2027010208';
import {onlineSources,orderTotal,stockRows,publicPriceFils} from './order-model.mjs?v=2027010208';
import {esc,today,jod,management,options,readLocal,writeLocal,cloudLive,putShared,loadForPage,positiveInt,fils,monthOK,field,submit,panel,heading,table} from './nex-field.mjs?v=2027010208';
const FORECAST='nex-wellness.forecast.v1',TARGETS='nex-wellness.targets.v1';
function upsert(rows,row,keys){return [...rows.filter(x=>!keys.every(k=>x[k]===row[k])),row];}
const NEW_PHARMACY='__new_pharmacy__';
export function forecastPharmacies(c,area){
 return visitDestinations(c,area,'pharmacy').filter(p=>p.repId===c.rep);
}
export function forecastRegistrationArea(c,area){
 const a=visitAreaOptions(c).find(x=>x.id===area);
 return a&&assignedAreaOptions(c,c.rep).find(x=>x.area===a.area&&x.governorate===a.governorate);
}
function forecastValues(x,c){
 const product=(c.products||[]).find(p=>p.id===x.productId&&p.active!==false),qty=positiveInt(x.qty,0,999999);
 if(!c.rep||!product||!monthOK(x.month)||qty===null)throw Error('Choose a product, month and whole forecast quantity.');
 return {product,qty};
}
// The monthly submission is a single immutable lock document in forecasts.
// A missing status on pre-existing rows means Final (never silently make history editable).
const forecastRep=r=>r.repId||r.rep;
const isSubmission=r=>r?.kind==='submission';
export const forecastSubmissionId=(rep,month)=>['submission',rep,month].join('__');
export function forecastRowId(rep,month,customer,product){return [rep,month,customer,product].join('__');}
const sameForecast=(r,x,rep)=>!isSubmission(r)&&forecastRep(r)===rep&&r.month===x.month&&r.customerId===x.customerId&&r.productId===x.productId;
export function forecastLocked(rows,rep,month){return rows.some(r=>isSubmission(r)&&forecastRep(r)===rep&&r.month===month&&r.status==='final'&&r.id===forecastSubmissionId(rep,month));}
export function forecastStatus(rows,r){if(isSubmission(r)||r.status==='deleted')return 'deleted';return r.status==='draft'&&!forecastLocked(rows,forecastRep(r),r.month)?'draft':'final';}
export function forecastLines(rows,month,rep=''){return rows.filter(r=>!isSubmission(r)&&r.status!=='deleted'&&r.month===month&&(!rep||forecastRep(r)===rep));}
function assertForecastOpen(rows,rep,month){if(forecastLocked(rows,rep,month))throw Error('This monthly forecast is final. No changes can be made.');}
const forecastActor=(c,actorUid)=>actorUid||c.actorUid||('demo:'+c.rep);
const forecastNow=value=>value||new Date().toISOString();
export function recordForecast(rows,x,c,at,actorUid){
 const customer=forecastPharmacies(c,x.forecastArea).find(p=>p.id===x.customerId);
 const {product,qty}=forecastValues(x,c);
 if(!customer)throw Error('Choose the assigned area first, then an assigned pharmacy.');
 assertForecastOpen(rows,c.rep,x.month);
 const old=rows.find(r=>sameForecast(r,x,c.rep));
 if(old&&old.status!=='draft'&&old.status!=='deleted')throw Error('This forecast row is already final and cannot be changed.');
 if(x.editId&&(!old||old.id!==x.editId||old.status!=='draft'))throw Error('This draft changed. Refresh before editing.');
 const id=forecastRowId(c.rep,x.month,customer.id,product.id);
 if(id.length>=200||id.includes('/')||rows.some(r=>r.id===id&&!sameForecast(r,x,c.rep)))throw Error('This forecast key conflicts with an existing record.');
 const now=forecastNow(at),actor=forecastActor(c,actorUid);
 const row={id,kind:'line',rep:c.rep,repId:c.rep,customerId:customer.id,customerName:customer.name,productId:product.id,productName:product.name,month:x.month,qty,status:'draft',version:(old?.version||0)+1,createdAt:old?.createdAt||now,createdBy:old?.createdBy||actor,updatedAt:now,updatedBy:actor,...(old?.deletedAt?{deletedAt:old.deletedAt,deletedBy:old.deletedBy}: {})};
 return [...rows.filter(r=>!sameForecast(r,x,c.rep)),row];
}
export function removeForecastDraft(rows,id,c,at,actorUid){
 const row=rows.find(r=>r.id===id&&!isSubmission(r)&&forecastRep(r)===c.rep);
 if(!c.rep||!row||row.status!=='draft')throw Error('Only your own saved draft may be deleted.');
 assertForecastOpen(rows,c.rep,row.month);
 const now=forecastNow(at),actor=forecastActor(c,actorUid);
 const deleted={...row,status:'deleted',version:row.version+1,updatedAt:now,updatedBy:actor,deletedAt:now,deletedBy:actor};
 return [...rows.filter(r=>r.id!==id),deleted];
}
export function submitForecastMonth(rows,rep,month,at,actorUid){
 if(!rep||!monthOK(month))throw Error('Choose a valid reporting month.');
 assertForecastOpen(rows,rep,month);
 const draft=forecastLines(rows,month,rep).find(r=>r.status==='draft');
 if(!draft?.id)throw Error('Save at least one draft before final submission.');
 const id=forecastSubmissionId(rep,month);
 if(rows.some(r=>r.id===id))throw Error('A conflicting submission exists; refresh this page.');
 const final={id,kind:'submission',rep,repId:rep,month,status:'final',anchorId:draft.id,submittedAt:forecastNow(at),submittedBy:actorUid||('demo:'+rep)};
 return [...rows,final];
}
export function recordTarget(rows,x,c){
 const sales=fils(x.sales),visits=positiveInt(x.visits,0,99999);
 if(!management(c)||!(c.reps||[]).some(r=>r.id===x.rep)||!monthOK(x.month)||sales===null||visits===null)throw Error('Choose a representative, month, sales target and visit target.');
 return [...rows.filter(t=>t.productId||(t.rep||t.repId)!==x.rep||t.month!==x.month),{rep:x.rep,month:x.month,sales,visits}];
}
export const isDetailedTarget=t=>Boolean(t?.productId&&t.area);
const repOf=t=>t.repId||t.rep;
const areaKey=(governorate,area)=>JSON.stringify([governorate||'',area||'']);
export function targetAreas(c,rep){
 const clients=[...(c.customers||[]),...(c.entities||[]),...(c.territoryAreas?.[rep]||[]).map(a=>({...a,repId:rep}))];
 return [...new Map(clients.filter(e=>e.active!==false&&!e.aliasOf&&(e.repId||e.rep)===rep&&e.area).map(e=>[areaKey(e.governorate,e.area),{id:areaKey(e.governorate,e.area),name:[e.governorate,e.area].filter(Boolean).join(' / '),area:e.area,governorate:e.governorate||''}])).values()].sort((a,b)=>a.name.localeCompare(b.name));
}
export function recordDetailedTarget(rows,x,c){
 const rep=(c.reps||[]).find(r=>r.id===x.rep&&r.active!==false&&r.id!=='ONLINE'),product=(c.products||[]).find(p=>p.id===x.productId&&p.active!==false),area=targetAreas(c,x.rep).find(a=>a.id===x.areaKey),sales=fils(x.sales),targetUnits=positiveInt(x.targetUnits,0,999999);
 if(!management(c)||!rep||!product||!area||!monthOK(x.month)||sales===null||targetUnits===null)throw Error('Choose an active representative, assigned area, SKU, month and valid unit/value targets.');
 const row={rep:rep.id,repId:rep.id,month:x.month,productId:product.id,area:area.area,governorate:area.governorate,targetUnits,sales};
 row.id=['detail',rep.id,x.month,product.id,encodeURIComponent(area.id)].join('__');
 if(row.id.length>=200||row.id.includes('/'))throw Error('The area or SKU key is too long for a target record.');
 const same=t=>isDetailedTarget(t)&&repOf(t)===row.rep&&t.month===row.month&&t.productId===row.productId&&areaKey(t.governorate,t.area)===area.id;
 if(rows.some(t=>t.id===row.id&&!same(t)))throw Error('The target key conflicts with an existing record.');
 const existing=rows.find(same);
 if(existing?.id)row.id=existing.id;
 return [...rows.filter(t=>!same(t)),row];
}
function commercialSales(c){return c.live?(c.salesRows||[]):[...(c.salesRows||[]),...(c.postedRows||[])];}
export function detailMetrics(c,targets,month){
 const visible=targets.filter(t=>isDetailedTarget(t)&&t.month===month&&(management(c)||repOf(t)===c.rep));
 const map=new Map(),buyers=new Map([...(c.customers||[]),...(c.entities||[])].map(e=>[e.id,e]));
 for(const s of commercialSales(c)){
  if(!s.date?.startsWith(month))continue;
  const e=buyers.get(s.customerId),area=s.area||e?.area,gov=s.governorate||e?.governorate||'';
  if(!area)continue;
  const k=JSON.stringify([s.repId,s.productId,areaKey(gov,area)]),v=map.get(k)||{units:0,sales:0};
  v.units+=Number(s.units)||0;v.sales+=Math.round((Number(s.value)||0)*1000);map.set(k,v);
 }
 return visible.map(t=>({...t,rep:repOf(t),name:c.reps?.find(r=>r.id===repOf(t))?.name||repOf(t),product:c.products?.find(p=>p.id===t.productId)?.name||t.productId,...{actualUnits:map.get(JSON.stringify([repOf(t),t.productId,areaKey(t.governorate,t.area)]))?.units||0,actualSales:map.get(JSON.stringify([repOf(t),t.productId,areaKey(t.governorate,t.area)]))?.sales||0}}));
}
export function repMetrics(c,visits,forecasts,targets,month){
 const reps=(c.reps||[]).filter(r=>management(c)||c.rep===r.id), by=new Map(reps.map(r=>{
  const own=targets.filter(t=>repOf(t)===r.id&&t.month===month),detailed=own.filter(isDetailedTarget),legacy=own.find(t=>!isDetailedTarget(t));
  const target=detailed.length?{sales:detailed.reduce((n,t)=>n+Number(t.sales||0),0),targetUnits:detailed.reduce((n,t)=>n+Number(t.targetUnits||0),0),visits:legacy?.visits}:legacy;
  return [r.id,{rep:r.id,name:r.name,sales:0,units:0,visits:0,forecast:0,target,legacy,detailed:detailed.length>0}];
 }));
 for(const row of commercialSales(c)){const x=by.get(row.repId);if(x&&row.date?.startsWith(month)){x.sales+=Math.round(row.value*1000);x.units+=Number(row.units)||0;}}
 for(const row of visits){const x=by.get(row.rep);if(x&&!row.sample&&row.date?.startsWith(month))x.visits++;}
 for(const row of forecastLines(forecasts,month)){const x=by.get(forecastRep(row));if(x&&forecastStatus(forecasts,row)==='final')x.forecast+=Number(row.qty)||0;}
 return [...by.values()];
}
const select=(name,rows,placeholder,selected='')=>`<select required name="${name}">${options(rows,placeholder,selected)}</select>`;
const ratio=(a,b)=>b>0?(100*a/b).toFixed(1)+'%':'—';
export function mountPerformance(root,{context,visits,kind,canAddPharmacy=()=>false,addPharmacy}){
 function syncForecastPharmacies(form){
  const c=context(),area=form.elements.forecastArea.value,pharmacies=forecastPharmacies(c,area);
  const choices=canAddPharmacy()&&forecastRegistrationArea(c,area)?[...pharmacies,{id:NEW_PHARMACY,name:'+ Add a new pharmacy'}]:pharmacies;
  form.elements.customerId.innerHTML=options(choices,area?'Choose pharmacy':'Choose area first');
  form.elements.customerId.disabled=!area;form.elements.customerId.value='';
  syncNewPharmacy(form);
 }
 function syncNewPharmacy(form){
  const input=form.elements.newPharmacyName,show=form.elements.customerId.value===NEW_PHARMACY;
  input.closest('label').hidden=!show;input.required=show;input.disabled=!show;
  if(!show)input.value='';
 }
 let month=today().slice(0,7),flash='',selectedRep='',selectedArea='',selectedProduct='',targetEdit=false,reportFilters={},forecastEdit='',forecastBusy=false;
 function render(){
  const c=context(), forecasts=readLocal(FORECAST),targets=readLocal(TARGETS),team=management(c), canEdit=team&&(!cloudLive()||(!globalThis.NexCloud.previewing?.()&&canWriteScreen(globalThis.NexCloud.identity(),'targets'))), rows=repMetrics(c,visits(),forecasts,targets,month);
  const filterControls=(items,fields,labels={})=>{
   reportFilters=reconcileFacets(items,fields,reportFilters);
   const choices=facetOptions(items,fields,reportFilters,labels);
   return '<div class="nf-grid">'+Object.entries(choices).map(([k,values])=>field({rep:'Representative',area:'Area',product:'SKU',customer:'Pharmacy'}[k],'<select data-sales-facet="'+k+'">'+options(values,'All',reportFilters[k]||'')+'</select>')).join('')+'</div>';
  };
  const period=field('Reporting month',`<input data-sales-month type="month" value="${month}">`);
  let body='';
  if(kind==='forecast'){
   const list=forecastLines(forecasts,month,team?'':c.rep),fields={...(team?{rep:forecastRep}:{}),area:f=>c.customers.find(x=>x.id===f.customerId)?.area,customer:f=>f.customerId,product:f=>f.productId};
   const report=filterControls(list,fields,{rep:f=>c.reps.find(r=>r.id===forecastRep(f))?.name||forecastRep(f),customer:f=>f.customerName,product:f=>f.productName});
   const areas=c.rep?visitAreaOptions(c):[],locked=forecastLocked(forecasts,c.rep,month), canDraft=!!c.rep&&!team&&!locked&&(!cloudLive()||(!globalThis.NexCloud.previewing?.()&&canWriteScreen(globalThis.NexCloud.identity(),'forecast')));
   const edit=canDraft?list.find(f=>f.id===forecastEdit&&forecastStatus(forecasts,f)==='draft'):null;
   const filtered=facetRows(list,fields,reportFilters),drafts=list.filter(f=>forecastStatus(forecasts,f)==='draft');
   const lineTable=filtered.length?'<div class="nf-scroll" tabindex="0" role="region" aria-label="Forecast detail"><table class="nf-table nx-forecast-table"><thead><tr>'+['Representative','Pharmacy','Product','Expected quantities','Status',...(canDraft?['Actions']:[])].map(x=>'<th>'+esc(x)+'</th>').join('')+'</tr></thead><tbody>'+filtered.map(f=>{const status=forecastStatus(forecasts,f);return '<tr>'+[c.reps.find(r=>r.id===forecastRep(f))?.name||forecastRep(f),f.customerName,f.productName,f.qty,status==='final'?'Final':'Draft'].map((x,i)=>'<td data-label="'+['Representative','Pharmacy','Product','Expected units','Status'][i]+'">'+(i===4?'<span class="nx-forecast-status" data-state="'+status+'">'+esc(x)+'</span>':'<bdi>'+esc(x)+'</bdi>')+'</td>').join('')+(canDraft?'<td data-label="Actions">'+ (status==='draft'?'<div class="nf-tabs"><button type="button" class="button ghost" data-forecast-edit="'+esc(f.id)+'">Edit</button><button type="button" class="button ghost" data-forecast-delete="'+esc(f.id)+'">Delete</button></div>':'—')+'</td>':'')+'</tr>'}).join('')+'</tbody></table></div>':'<p class="nf-muted">No records for this selection.</p>';
   const form=canDraft?(edit?panel('Edit forecast draft','<p class="nf-muted">'+esc(edit.customerName)+' · '+esc(edit.productName)+' · '+esc(edit.month)+'</p><form data-sales-form="forecast-edit"><div class="nf-grid">'+field('Expected sales units','<input name="qty" type="number" step="1" min="0" max="999999" required value="'+esc(edit.qty)+'">')+'</div><div class="nf-tabs">'+submit('Save changes')+'<button type="button" class="button ghost" data-forecast-cancel>Cancel</button></div></form><p class="nf-muted">To change pharmacy, product or month, delete this draft and add a new one.</p>'):panel('Enter monthly forecast','<p class="nf-muted">Save each pharmacy and SKU as a draft. You can change or remove draft lines before submitting the entire month.</p><form data-sales-form="forecast"><div class="nf-grid">'+field('Month','<input type="month" required name="month" value="'+month+'">')+field('Area',select('forecastArea',areas,'Choose assigned area first'))+field('Pharmacy','<select required disabled name="customerId"><option value="">Choose area first</option></select>')+field('New pharmacy name (adds to directory on save)','<input name="newPharmacyName" maxlength="120" minlength="3" dir="auto" disabled>')+field('Product',select('productId',c.products.filter(p=>p.active!==false),'Choose product'))+field('Expected sales units','<input name="qty" type="number" step="1" min="0" max="999999" required>')+'</div>'+submit('Save draft')+'</form>')):'';
   const finalAction=c.rep&&!team?(locked?'<p class="nf-muted nx-forecast-locked" role="status"><strong>Final submission locked</strong> · This month can no longer be edited or reopened by the representative.</p>':canDraft?'<div class="nx-forecast-final"><div class="nf-tabs"><button type="button" class="button primary" data-forecast-submit '+(drafts.length?'':'disabled')+'>Submit final forecast ('+drafts.length+' draft'+(drafts.length===1?'':'s')+')</button></div><p class="nf-muted">Final submission locks all records for the reporting month, including lines outside the current filters.</p></div>':''):'<p class="nf-muted">Final forecasts count toward performance; draft lines are for review only.</p>';
   body=panel('Reporting period',period)+form+panel('Forecast detail',report+lineTable+finalAction);
   root.innerHTML=`<div class="nf nx-forecast-view">${heading('Sales forecast','Draft, edit and remove forecast lines, then submit the complete month. Previously finalized rows remain locked. Forecasts do not change actual sales.')}<p class="nf-feedback" role="status">${esc(flash)}</p>${body}</div>`;
   const f=root.querySelector('[data-sales-form=forecast]');if(f)syncNewPharmacy(f);
  } else {
   const online=(c.orders?.orders||[]).filter(o=>o.source&&o.status==='posted'&&o.postedDate?.startsWith(month));
   const detail=detailMetrics(c,targets,month),fields={...(team?{rep:t=>t.rep}:{}),area:t=>areaKey(t.governorate,t.area),product:t=>t.productId},repLabels={rep:t=>t.name,area:t=>[t.governorate,t.area].filter(Boolean).join(' / '),product:t=>t.product};
   const report=filterControls(detail,fields,repLabels),filtered=facetRows(detail,fields,reportFilters);
   const reps=c.reps.filter(r=>r.active!==false&&r.id!=='ONLINE'),products=c.products.filter(p=>p.active!==false),areas=targetAreas(c,selectedRep);
   const edit=targetEdit?detail.find(t=>t.rep===selectedRep&&t.productId===selectedProduct&&areaKey(t.governorate,t.area)===selectedArea):null;
   const repChoices=reps.map(r=>({id:r.id,name:r.name}));
   body=panel('Reporting period',period)
    +(canEdit?panel('SKU / area sales targets',`<p class="nf-muted">Choose the representative, assigned area and product. Enter the net units target and net sales value independently, in JOD. This creates or updates one exact month/rep/area/SKU record.</p><form data-sales-form="detail"><div class="nf-grid">${field('Month',`<input type="month" name="month" required value="${month}">`)}${field('Medical representative',select('rep',repChoices,'Choose representative',selectedRep))}${field('Assigned area',select('areaKey',areas,'Choose assigned area',selectedArea))}${field('SKU',select('productId',products,'Choose product',selectedProduct))}${field('Sales target · net units',`<input name="targetUnits" type="number" min="0" max="999999" step="1" required value="${esc(edit?.targetUnits??'')}">`)}${field('Sales target · JOD',`<input name="sales" type="number" min="0" max="9999999" step="0.001" required value="${edit?edit.sales/1000:''}">`)}</div>${submit('Save SKU target')}</form>`):'')
    +panel('Detailed sales performance',`<p class="nf-muted">Only assigned targets shown. Actuals use invoiced net units and net value; bonus is excluded from unit attainment. Area is taken from the sale when recorded, otherwise today's client directory.</p>`+
     report+table(['Representative','Governorate / area','SKU','Actual units','Unit target','Unit attainment','Actual net JOD','Value target','Value attainment'],filtered.map(t=>[t.name,[t.governorate,t.area].filter(Boolean).join(' / '),t.product,t.actualUnits,t.targetUnits,ratio(t.actualUnits,t.targetUnits),jod(t.actualSales),jod(t.sales),ratio(t.actualSales,t.sales)]))+
     (canEdit&&detail.length?`<div class="nf-tabs">${filtered.map(t=>`<button class="button ghost" type="button" data-target-edit="${detail.indexOf(t)}">Edit ${esc(t.name)} · ${esc(t.area)} · ${esc(t.product)}</button>`).join('')}</div>`:''))
    +(canEdit?panel('Monthly visit target / legacy sales budget',`<form data-sales-form="target"><div class="nf-grid">${field('Month',`<input type="month" name="month" required value="${month}">`)}${field('Representative',select('rep',repChoices,'Choose representative'))}${field('Legacy monthly sales budget · JOD','<input name="sales" type="number" min="0" max="9999999" step="0.001" required>')}${field('Visit target','<input name="visits" type="number" min="0" max="99999" step="1" required>')}</div>${submit('Save targets')}</form>`):'')
    +panel('Monthly performance',`<p class="nf-muted">Detailed SKU targets determine the sales plan when entered for that representative and month. The previous representative-level budget is preserved and displayed separately, not added again. Visit target stays independent.</p>`+
     table(['Representative','Actual net units','Unit target','Unit attainment','Actual net sales','Sales target','Sales attainment','Legacy budget','Logged visits','Visit target','Visit attainment','Forecast units'],rows.map(x=>[x.name,x.units,x.target?.targetUnits??'—',ratio(x.units,x.target?.targetUnits),jod(x.sales),x.target?jod(x.target.sales):'—',ratio(x.sales,x.target?.sales),x.legacy?jod(x.legacy.sales):'—',x.visits,x.target?.visits??'—',ratio(x.visits,x.target?.visits),x.forecast])));
   if(team)body+=panel('Posted online sales by source',table(['Source','Orders','Value'],Object.entries(onlineSources).map(([id,name])=>{const f=online.filter(o=>o.source===id);return [name,f.length,jod(f.reduce((n,o)=>n+orderTotal(o),0))];})));
   root.innerHTML=`<div class="nf">${heading('Targets and performance','Track sales units and value by SKU, area and representative. Forecast and visits stay separate.')}<p class="nf-feedback" role="status">${esc(flash)}</p>${body}</div>`;
  }
 }
 root.onchange=e=>{
  if(e.target.hasAttribute('data-sales-month')&&monthOK(e.target.value)){month=e.target.value;targetEdit=false;forecastEdit='';render();return;}
  if(e.target.dataset.salesFacet){const c=context(),team=management(c),list=kind==='forecast'?forecastLines(readLocal(FORECAST),month,team?'':c.rep):detailMetrics(c,readLocal(TARGETS),month),fields=kind==='forecast'?{...(team?{rep:forecastRep}:{}),area:f=>c.customers.find(x=>x.id===f.customerId)?.area,customer:f=>f.customerId,product:f=>f.productId}:{...(team?{rep:t=>t.rep}:{}),area:t=>areaKey(t.governorate,t.area),product:t=>t.productId};reportFilters=reconcileFacets(list,fields,reportFilters,{[e.target.dataset.salesFacet]:e.target.value});render();return;}
  if(e.target.name==='forecastArea'){syncForecastPharmacies(e.target.form);return;}
  if(e.target.name==='customerId'&&e.target.form?.dataset.salesForm==='forecast'){syncNewPharmacy(e.target.form);return;}
  const f=e.target.closest('[data-sales-form=detail]');if(!f)return;
  if(e.target.name==='rep'){selectedRep=e.target.value;selectedArea='';targetEdit=false;f.elements.areaKey.innerHTML=options(targetAreas(context(),selectedRep),'Choose assigned area');}
  if(e.target.name==='areaKey')selectedArea=e.target.value;
  if(e.target.name==='productId')selectedProduct=e.target.value;
 };
 function forecastWriteAllowed(c){return c.rep&&!management(c)&&(!cloudLive()||(!globalThis.NexCloud.previewing?.()&&canWriteScreen(globalThis.NexCloud.identity(),'forecast')));}
 async function persistForecast(rows){const row=rows.at(-1);if(cloudLive())await putShared(FORECAST,row);else writeLocal(FORECAST,rows);}
 const actorUid=()=>cloudLive()?globalThis.NexCloud.identity()?.uid:undefined;
 function showForecastError(err){const el=root.querySelector('.nf-feedback');if(el){el.textContent=err.message;el.setAttribute('role','alert');}}
 root.onclick=async e=>{
  const f=e.target.closest('[data-forecast-edit],[data-forecast-delete],[data-forecast-submit],[data-forecast-cancel]');
  if(f){const c=context();if(!forecastWriteAllowed(c)||forecastBusy)return;
   try{
    if(f.hasAttribute('data-forecast-cancel')){forecastEdit='';render();return;}
    const rows=readLocal(FORECAST);assertForecastOpen(rows,c.rep,month);
    if(f.hasAttribute('data-forecast-edit')){const line=rows.find(r=>r.id===f.dataset.forecastEdit&&forecastRep(r)===c.rep&&r.month===month&&r.status==='draft');if(!line)throw Error('Draft not found; refresh.');forecastEdit=line.id;render();root.querySelector('[data-sales-form=forecast-edit]')?.scrollIntoView({block:'nearest'});return;}
    if(f.hasAttribute('data-forecast-delete')){
     const line=rows.find(r=>r.id===f.dataset.forecastDelete&&forecastRep(r)===c.rep&&r.month===month&&r.status==='draft');
     if(!line)throw Error('Draft not found; refresh.');
     if(!confirm('Delete this draft forecast for '+line.customerName+' / '+line.productName+'?'))return;
     forecastBusy=true;f.disabled=true;await persistForecast(removeForecastDraft(rows,line.id,c,undefined,actorUid()));if(forecastEdit===line.id)forecastEdit='';flash='Draft deleted.';render();return;
    }
    if(!confirm('Submit the entire forecast for '+month+'? All draft lines will become final. You cannot edit, delete or add rows to this month afterwards.'))return;
    forecastBusy=true;f.disabled=true;await persistForecast(submitForecastMonth(rows,c.rep,month,undefined,actorUid()));forecastEdit='';flash='Final forecast submitted. This month is locked.';render();return;
   }catch(err){showForecastError(err)}finally{forecastBusy=false;f.disabled=false}return;
  }
  const b=e.target.closest('[data-target-edit]');if(!b)return;const c=context();if(!management(c)||cloudLive()&&(!canWriteScreen(globalThis.NexCloud.identity(),'targets')||globalThis.NexCloud.previewing?.()))return;const t=detailMetrics(c,readLocal(TARGETS),month)[Number(b.dataset.targetEdit)];if(!t)return;selectedRep=t.rep;selectedArea=areaKey(t.governorate,t.area);selectedProduct=t.productId;targetEdit=true;render();root.querySelector('[data-sales-form=detail]')?.scrollIntoView({block:'nearest'});
 };
 root.onsubmit=async e=>{const mode=e.target.dataset.salesForm;if(!mode)return;e.preventDefault();const x=Object.fromEntries(new FormData(e.target)),btn=e.submitter;let c=context();if(btn?.disabled||forecastBusy)return;if(btn)btn.disabled=true;const isForecast=mode.startsWith('forecast');if(isForecast)forecastBusy=true;try{
 const key=isForecast?FORECAST:TARGETS;
 if(isForecast&&!forecastWriteAllowed(c))throw Error('You have viewing access only.');
 if(!isForecast&&cloudLive()&&(!canWriteScreen(globalThis.NexCloud.identity(),'targets')||globalThis.NexCloud.previewing?.()))throw Error('You have viewing access only.');
 if(mode==='forecast-edit'){
  const rows=readLocal(FORECAST),line=rows.find(r=>r.id===forecastEdit&&forecastRep(r)===c.rep&&r.month===month&&r.status==='draft');
  if(!line)throw Error('Draft changed. Refresh before editing.');
  const area=visitAreaOptions(c).find(a=>forecastPharmacies(c,a.id).some(p=>p.id===line.customerId));if(!area)throw Error('This pharmacy is no longer assigned; delete the draft instead.');
  Object.assign(x,{editId:line.id,month:line.month,forecastArea:area.id,customerId:line.customerId,productId:line.productId});
 }
 if(isForecast){
  // Validate the complete input and month before any directory side effect.
  forecastValues(x,c);assertForecastOpen(readLocal(FORECAST),c.rep,x.month);
 }
 if(mode==='forecast'&&x.customerId===NEW_PHARMACY){
  const area=forecastRegistrationArea(c,x.forecastArea);
  if(!area||!canAddPharmacy()||!addPharmacy)throw Error('You cannot add a pharmacy in this area. Ask your supervisor.');
  if(String(x.newPharmacyName||'').trim().length<3)throw Error('Enter the new pharmacy name (at least 3 characters).');
  const created=await addPharmacy({name:x.newPharmacyName,area:area.id});
  c=context();x.customerId=created.id;
  // If saving the forecast fails, keep the real pharmacy selected for a safe retry.
  if(root.isConnected&&e.target.isConnected){syncForecastPharmacies(e.target);e.target.elements.customerId.value=created.id;e.target.elements.customerId.dispatchEvent(new Event('change',{bubbles:true}));}
 }
 if(isForecast){const rows=recordForecast(readLocal(FORECAST),x,c,undefined,actorUid());await persistForecast(rows);forecastEdit='';flash='Forecast draft saved.';}
 else{const rows=mode==='detail'?recordDetailedTarget(readLocal(key),x,c):recordTarget(readLocal(key),x,c);if(cloudLive()){const r=rows.at(-1);await putShared(key,{...r,id:r.id||[r.rep,r.month].join('__'),repId:r.rep});}else writeLocal(key,rows);flash=mode==='detail'?'SKU target saved.':'Targets saved.';}
 month=x.month;targetEdit=false;render();
 }catch(err){showForecastError(err)}finally{forecastBusy=false;if(btn)btn.disabled=false;}};
 loadForPage(root,[FORECAST,TARGETS,'nex-wellness.field-visits.v1'],render);
}
export function mountOnline(root,{context,save}){
 let selection='',editing=false,feedback='',busy=false,displayedVersion=null,quotes=new Map(),preserved=null,channel='';
 const sources=Object.entries(onlineSources).map(([id,name])=>({id,name}));
 function render(){
 const c=context(),actor=globalThis.NexCloud?.identity?.(),canWrite=c.role==='supervisor'&&(!cloudLive()||canWriteScreen(actor,'online')),canApprove=c.role==='country';
 if(!management(c)||cloudLive()&&!canReadScreen(actor,'online')){root.innerHTML='<p class="nf-muted">Online orders are not available for this account.</p>';return;}
 const all=(c.orders?.orders||[]).filter(o=>Object.hasOwn(onlineSources,o.source)),list=all.filter(o=>!channel||o.source===channel),current=all.find(o=>o.id===selection),old=editing?current:null;
 displayedVersion=current?.version??null;
 const saved=new Map((old?.lines||[]).map(l=>[l.productId,l.priceFils]));
 quotes=new Map(c.products.map(p=>[p.id,saved.get(p.id)??publicPriceFils(p)]));root.dataset.nxDirty='false';
 const available=new Map(stockRows(c.orders,c,{excludeId:old?.id}).map(x=>[x.id,x.available]));
 const form=canWrite?panel(old?'Edit online order':'Record online order',`<form data-online-form="record"><div class="nf-grid">
 ${field('Sales channel',old?`<input type="hidden" name="source" value="${esc(old.source)}"><input readonly value="${esc(onlineSources[old.source])}" aria-label="Original sales channel">`:select('source',sources,'Choose channel',channel))}
 ${field('Order reference',`<input name="reference" required maxlength="80" value="${esc(old?.reference)}" ${old?'readonly':''}>`)}
 ${field('Buyer name',`<input name="recipient" required maxlength="120" value="${esc(old?.recipient)}" dir="auto">`)}
 ${field('Payment method',`<select name="payment"><option value="cash">Cash</option><option value="cheque" ${old?.payment==='cheque'?'selected':''}>Cheque</option></select>`)}
 ${field('Cheque date (if cheque)',`<input type="date" name="chequeDate" value="${esc(old?.chequeDate)}">`)}
 </div><div class="nx-online-products"><h3>Products <span>Public unit prices</span></h3><div class="nx-online-product-grid">${c.products.filter(p=>!cloudLive()||p.active!==false||old?.lines.some(l=>l.productId===p.id)).map(p=>{const l=old?.lines.find(x=>x.productId===p.id),quote=quotes.get(p.id);return `<label class="nx-online-line"><span><strong>${esc(p.name)}</strong><small>${esc(p.id)} · ${p.active===false?'Inactive':(available.get(p.id)||0)+' available'}</small></span><b>${quote==null?'Unconfigured':jod(quote)}</b><span class="nx-online-qty">Qty <input type="number" name="sku_${esc(p.id)}" min="0" max="999" step="1" value="${esc(l?.qty)}" placeholder="0" ${quote==null?'disabled':''}></span></label>`;}).join('')}</div></div>
 <div class="nx-online-submit"><div><small>Order total · public value</small><strong data-online-total>JOD 0.000</strong></div>${submit(old?'Save changes':'Record and send to GM')}</div></form>`):'';
 const detail=current?panel('Order '+current.id,`<p>${esc(onlineSources[current.source])} · ${esc(current.reference)} · ${esc(current.recipient)} · ${esc(current.status)} · ${jod(orderTotal(current))}</p><p>${esc(current.payment==='cheque'?'Cheque · '+current.chequeDate:'Cash')}</p>`+
 table(['Product','Quantity','Unit price','Line total'],current.lines.map(x=>[c.products.find(p=>p.id===x.productId)?.name||x.productId,x.qty,jod(x.priceFils),jod(x.qty*x.priceFils)]))+
 (current.status==='commercial'&&canApprove?`<form data-online-form="decision"><div class="nf-grid">${field('Reason for rejection','<input maxlength="240" name="reason">')}</div><div class="nf-tabs"><button class="button primary" name="verdict" value="approve" type="submit">${cloudLive()?'Approve order':'Approve and post'}</button><button name="verdict" value="reject" class="button ghost" type="submit">Reject</button></div></form>`:'')+
 (cloudLive()&&canApprove&&current.status==='approved'?`<form data-online-form="delivery"><p>Confirm only after goods have been delivered.</p><button class="button primary" name="verdict" value="deliver" type="submit">Confirm delivery</button></form><form data-online-form="decision">${field('Reason for rejection','<input name="reason" required maxlength="240">')}<button class="button ghost" name="verdict" value="reject" type="submit">Reject and release</button></form>`:'')+(cloudLive()&&canApprove&&current.status==='delivered'?`<form data-online-form="invoice">${field('Actual invoice reference','<input name="invoiceRef" required maxlength="120">')}<button class="button primary" type="submit">Post invoice</button></form>`:'')+
 (current.status==='commercial'&&canWrite?'<button class="button ghost" type="button" data-online-edit>Edit order</button>':'')+
 (current.history.at(-1)?.note?`<p class="nf-muted">${esc(current.history.at(-1).note)}</p>`:'')):'';
 const channelCards=[{id:'',name:'All online'},...sources].map(({id,name})=>{const rows=all.filter(o=>!id||o.source===id),posted=rows.filter(o=>o.status==='posted'),pending=rows.filter(o=>['commercial','approved','delivered'].includes(o.status));return `<button type="button" class="nx-channel-card" data-online-channel="${esc(id)}" aria-pressed="${id===channel}"><span class="nx-channel-label">${esc(name)}</span><strong>${jod(posted.reduce((n,o)=>n+orderTotal(o),0))}</strong><small>${posted.length} invoiced · ${pending.length} pending</small></button>`;}).join('');
 root.innerHTML=`<div class="nf nx-online-view">${heading('Online sales channels','Website and Instagram orders use public prices. Each channel is tracked independently.')}<div class="nx-channel-grid" aria-label="Filter online orders by channel">${channelCards}</div><p class="nf-feedback" role="status">${esc(feedback)}</p>${form}
 ${panel(channel?onlineSources[channel]+' order register':'Online order register',list.length?`<div class="nf-list nx-online-register">${list.map(o=>`<button type="button" class="nf-entry" data-online-id="${esc(o.id)}" aria-pressed="${o.id===selection}"><strong dir="auto">${esc(o.recipient)} · ${esc(onlineSources[o.source])}</strong><small>${esc(o.reference)} · ${esc(o.status)} · ${jod(orderTotal(o))}</small></button>`).join('')}</div>`:'<p>No orders in this channel yet.</p>')}${detail}</div>`;
 if(preserved){const f=root.querySelector('[data-online-form=record]');for(const el of f?.elements||[])if(el.name&&Object.hasOwn(preserved,el.name))el.value=preserved[el.name];preserved=null;root.dataset.nxDirty='true';}
 updateQuote();
 }
 function updateQuote(){const form=root.querySelector('[data-online-form=record]'),target=root.querySelector('[data-online-total]');if(!form||!target)return;let total=0;for(const [sku,price] of quotes)total+=(Number(form.elements['sku_'+sku]?.value)||0)*(price||0);target.textContent=jod(total);}
 root.oninput=()=>{root.dataset.nxDirty='true';updateQuote();};
 root.onchange=()=>{root.dataset.nxDirty='true';};
 root.onclick=e=>{if(busy)return;const b=e.target.closest('[data-online-id],[data-online-edit],[data-online-channel]');if(!b)return;if(b.hasAttribute('data-online-channel')){const currentForm=root.querySelector('[data-online-form=record]');if(root.dataset.nxDirty==='true'&&currentForm){preserved=Object.fromEntries(new FormData(currentForm));if(!editing&&b.dataset.onlineChannel)preserved.source=b.dataset.onlineChannel;}channel=b.dataset.onlineChannel;if(!editing&&channel&&context().orders.orders.find(o=>o.id===selection)?.source!==channel)selection='';}else if(b.dataset.onlineId){selection=b.dataset.onlineId;editing=false;}else editing=true;feedback='';render();};
 root.onsubmit=async e=>{const type=e.target.dataset.onlineForm;if(!type)return;e.preventDefault();if(busy)return;busy=true;const c=context(),o=c.orders.orders.find(x=>x.id===selection),x=Object.fromEntries(new FormData(e.target));try{if(cloudLive()){if(o&&o.version!==displayedVersion&&(type!=='record'||editing))throw Error('The order changed while you were reviewing it. Reopen the record before continuing.');if(type==='record'){const chosen=c.products.filter(p=>Number(x['sku_'+p.id]||0)>0);if(chosen.some(p=>p.active===false))throw Error('Remove inactive products before saving.');if(chosen.some(p=>quotes.get(p.id)!==(editing?o?.lines?.find(l=>l.productId===p.id)?.priceFils??publicPriceFils(p):publicPriceFils(p)))){preserved=x;feedback='Public prices changed. Review the new amounts and save again.';render();return;}}}const cmd=type==='record'?{...x,type:editing?'online-edit':'online-create',...(cloudLive()?{priceFils:Object.fromEntries(quotes)}:{}),id:editing?o?.id:undefined,version:editing?o?.version:undefined,lines:c.products.map(p=>({productId:p.id,qty:Number(x['sku_'+p.id]||0)})).filter(l=>l.qty>0)}:{type:type==='delivery'?'online-deliver':type==='invoice'?'online-post':e.submitter?.value==='reject'?'online-reject':'online-approve',id:o?.id,version:o?.version,reason:x.reason,invoiceRef:x.invoiceRef};const result=await save(cmd);selection=result.order.id;if(channel&&result.order.source!==channel)channel=result.order.source;editing=false;feedback='Online order saved.';render();}catch(err){const s=root.querySelector('.nf-feedback');s.textContent=err.message;s.setAttribute('role','alert');}finally{busy=false;}};
 render();
}
