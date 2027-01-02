import {orderCollectionDetail} from './nex-pharmacy-collections.mjs?v=2027010209';
import {facetOptions,facetRows,reconcileFacets} from './nex-filters.mjs?v=2027010209';
import {ammanDate,productionStages} from './live-orders.mjs?v=2027010209';
import {mountLiveOperations,printInternalOrderSummary} from './live-operations.mjs?v=2027010209';
import {stages,label,person,orderTotal,orderAccountRows,isTradeBuyer,DEMO_DATE,stageForRole,orderVisible,availableBuyers,stockRows,tradeBuyerLabel,tradeTaxTotals,TRADE_TAX_RATE} from './order-model.mjs?v=2027010209';
import {isRep} from './team.mjs?v=2027010209';
import {areaOptions,assignedAreaOptions} from './nex-foundation.mjs?v=2027010209';
import {catalogForProduct} from './brand.mjs?v=2027010209';
const esc=v=>String(v??'').replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
const money=f=>new Intl.NumberFormat('en-JO',{style:'currency',currency:'JOD',minimumFractionDigits:3,maximumFractionDigits:3}).format(f/1000);
const normalize=v=>String(v??'').normalize('NFKC').toLowerCase().replace(/[\u0640\u064b-\u065f]/g,'').replace(/[أإآ]/g,'ا').trim();
const dateTime=ts=>{const d=new Date(ts);return Number.isFinite(+d)?new Intl.DateTimeFormat('en-JO',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZone:'Asia/Amman'}).format(d):'Date unavailable';};
const shortOrderRef=v=>String(v??'').replace(/^(NW-[0-9a-f]{8})-[0-9a-f-]+([0-9a-f]{4})$/i,'$1…$2');
const ar=v=>'<bdi lang="ar">'+esc(v)+'</bdi>';
const button=(name,text,cls='ghost',value='')=>'<button type="button" class="button '+cls+'" data-ow="'+name+'" data-value="'+esc(value)+'">'+esc(text)+'</button>';
export function buildOrderStudio({data,host,read,save,showSale,canAddPharmacy=()=>false,addPharmacy,actor=()=>null,canManageOrders=()=>false,readOrderFinance=null,canReadOrderFinance=()=>false}){
 const getCustomer=id=>(data.entities||data.orderEntities||[]).find(c=>c.id===id)||data.customers.find(c=>c.id===id);
 // Live snapshots can replace the master arrays after this studio is mounted.
 const getProduct=id=>data.products.find(p=>p.id===id), repName=id=>data.reps.find(r=>r.id===id)?.name||id;
 let state=null, sessionRole='mr', tab='all', orderFacets={}, selected='', mode='list', term='', problem='', info='', busy=false, form=null, loading=false, refreshToken=0, displayedVersion=null,financeToken=0,financeSummary=null,financeLoading=false;
 const stageList=()=>state?.live?productionStages:stages;
 const manager=()=>!!state?.live&&['supervisor','country'].includes(sessionRole)&&canManageOrders();
 const canCreate=()=>isRep(sessionRole)||manager();
 const ownDraft=o=>o?.status==='draft'&&(isRep(sessionRole)||manager()&&o.createdBy===actor()?.uid);
 const buyersFor=()=>manager()?orderAccountRows(data).filter(c=>isTradeBuyer(c)&&(!form?.repId||c.repId===form.repId)):availableBuyers(sessionRole,data);
 const today=()=>ammanDate(new Date().toISOString());
 const visible=()=>state?.orders.filter(o=>orderVisible(sessionRole,o,data)||manager()&&!o.source&&o.status==='draft'&&o.createdBy===actor()?.uid)||[];
 const current=()=>visible().find(o=>o.id===selected);
 const orderQuote=o=>tradeTaxTotals(orderTotal(o));
 const pill=status=>'<span class="nw-state nw-'+esc(status)+'">'+esc(label(status))+'</span>';
 function safeCollection(o){
  if(!o)return null;
  const a=actor();
  if(a?.repId&&a.repId!==o.repId)return null;
  return (canReadOrderFinance()&&financeSummary?.orderId===o.id?financeSummary:null)||
   (Array.isArray(state?.pharmacyCollections)?state.pharmacyCollections.find(r=>r.orderId===o.id&&r.customerId===o.customerId&&r.repId===o.repId):null);
 }
 function collectionMarkup(o){return orderCollectionDetail({order:o,summary:safeCollection(o),actor:actor(),loading:financeLoading});}
 function paintCollection(){const panel=host.querySelector('[data-nw-collection]');if(mode==='detail'&&panel&&current())panel.innerHTML=collectionMarkup(current());}
 async function refreshCollection(){
  const token=++financeToken,o=current();financeSummary=null;financeLoading=!!(state?.live&&o?.status==='posted'&&readOrderFinance&&canReadOrderFinance());
  paintCollection();if(!financeLoading)return;
  try{const result=await readOrderFinance(o);if(token===financeToken&&selected===o.id&&mode==='detail'&&canReadOrderFinance())financeSummary=result;}
  catch{/* The verified commercial projection remains a safe fallback. */}
  finally{if(token===financeToken){financeLoading=false;paintCollection();}}
 }
 function openOrder(id,rerender=true){selected=id;mode='detail';problem='';info='';financeSummary=null;financeLoading=false;++financeToken;if(rerender){draw();void refreshCollection()}}
 function edit(order){
  form={id:order?.id,version:order?.version,customerId:order?.customerId||'',repId:order?.repId||'',orderDate:order?.orderDate||today(),backdateReason:order?.backdateReason||'',lookup:'',buyerKind:'',area:order?getCustomer(order.customerId)?.area||'':'',priceFils:Object.fromEntries(state?.live?data.products.map(p=>[p.id,Math.round(p.price*1000)]):(order?.lines||[]).map(l=>[l.productId,l.priceFils])),qty:Object.fromEntries((order?.lines||[]).map(l=>[l.productId,l.qty])),bonus:Object.fromEntries((order?.lines||[]).map(l=>[l.productId,l.bonus||0])),newPharmacy:false,newName:'',newArea:'',newType:'pharmacy',payment:order?.payment||'cash',chequeDate:order?.chequeDate||'',settlementType:order?.settlementType||'direct',dueDate:order?.dueDate||'',note:order?.note||''};
  mode='form';problem='';info='';draw();
  host.querySelector('#nw-customer-search')?.focus();
 }
 function header(){
  const rows=visible(), waiting=rows.filter(o=>['supervisor','commercial'].includes(o.status)), posted=rows.filter(o=>o.status==='posted');
  const postedQuote=posted.reduce((s,o)=>{const q=orderQuote(o);return {subtotalFils:s.subtotalFils+q.subtotalFils,taxFils:s.taxFils+q.taxFils,totalWithTaxFils:s.totalWithTaxFils+q.totalWithTaxFils}},{subtotalFils:0,taxFils:0,totalWithTaxFils:0});
  return `<header class="nw-head"><div><div class="eyebrow">NEX WELLNESS / COMMERCIAL OPERATIONS</div><h1>Orders</h1><p>Create a trade order, see who needs to approve it, and post cleared orders to sales.</p></div><div class="nw-seal"><span>ORDERS TO SALES</span><strong>One workflow.</strong><small>Approvals and sales posting</small></div></header>
  <section class="nw-metrics" aria-label="Order overview">
   <div><span>In approval</span><strong>${waiting.length}</strong><small>Across the review stages</small></div>
   <div><span>With GM</span><strong>${waiting.filter(o=>o.status==='commercial').length}</strong><small>Commercial & financial review</small></div>
   <div><span>Posted to sales · before tax</span><strong>${money(postedQuote.subtotalFils)}</strong><small>${posted.length} orders · Calculated incl. ${TRADE_TAX_RATE}% tax: ${money(postedQuote.totalWithTaxFils)}</small></div>
  </section>`;
 }
 const contextTitle={mr:'My orders',supervisor:'Team orders',country:'GM approval inbox'};
 const stageCaption={mr:'Only pharmacies and clinics assigned to you.',supervisor:'Submitted orders from the four NEX representatives.',country:'Review pricing, payment terms and stock before approving.'};
 const orderFields=()=>({stage:o=>o.status,...(!isRep(sessionRole)?{rep:o=>o.repId||getCustomer(o.customerId)?.repId}:{}),area:o=>getCustomer(o.customerId)?.area,customer:o=>o.customerId});
 function searchOrders(){const k=normalize(term);return visible().filter(o=>!k||normalize(o.id+' '+getCustomer(o.customerId)?.name+' '+getCustomer(o.customerId)?.area+' '+(o.orderDate||'')+' '+(o.postedDate||'')).includes(k));}
 function selectedOrderFilters(){return {...orderFacets,stage:tab==='all'?'':tab};}
 function orderOptions(){return facetOptions(visible(),orderFields(),selectedOrderFilters(),{stage:o=>label(o.status),rep:o=>repName(o.repId||getCustomer(o.customerId)?.repId),customer:o=>getCustomer(o.customerId)?.name||o.customerId});}
 function syncOrderFilters(patch={}){
  const fields=orderFields(),next=reconcileFacets(visible(),fields,selectedOrderFilters(),patch);tab=next.stage||'all';orderFacets=Object.fromEntries(Object.entries(next).filter(([k])=>k!=='stage'));
  const options=orderOptions();for(const select of host.querySelectorAll('[data-order-facet],#nw-stage')){const k=select.id==='nw-stage'?'stage':select.dataset.orderFacet;const list=[...(options[k]||[])];if(k==='stage'&&tab!=='all'&&!list.some(x=>x.id===tab))list.push({id:tab,name:label(tab)});select.innerHTML='<option value="'+(k==='stage'?'all':'')+'">All '+(k==='stage'?'orders':k==='rep'?'representatives':k==='area'?'areas':'accounts')+'</option>'+list.map(a=>'<option value="'+esc(a.id)+'">'+esc(a.name)+'</option>').join('');select.value=k==='stage'?tab:orderFacets[k]||'';}
  host.querySelector('#nw-order-list').innerHTML=listRows();
 }
 function listRows(){
  const matches=facetRows(searchOrders(),orderFields(),selectedOrderFilters());
  return matches.length?matches.map(o=>{
   const c=getCustomer(o.customerId);
   return `<button class="nw-order-row" type="button" data-ow="open" data-value="${esc(o.id)}"><span class="nw-row-id"><span class="nw-order-ref" title="${esc(o.id)}" aria-label="${esc(o.id)}">${esc(shortOrderRef(o.id))}</span><small>${o.orderDate?esc(o.orderDate):""}</small></span><span class="nw-row-account">${ar(c?.name||o.customerId)}<small>${esc(c?.area)} · ${esc(repName(c?.repId||o.repId))}</small></span>${pill(o.status)}<strong class="nw-row-value"><small>Before tax</small><span>${money(orderTotal(o))}</span><small>Incl. ${TRADE_TAX_RATE}% tax</small><span class="nw-row-tax-total">${money(orderQuote(o).totalWithTaxFils)}</span></strong><span aria-hidden="true" class="nw-row-arrow">↗</span></button>`;
  }).join(''):'<div class="nw-empty"><strong>No orders here yet.</strong><p>Try another stage or clear your search.</p></div>';
 }
 function list(){
  const options=orderOptions(),buckets=[['all','All orders'],...(options.stage||[]).map(x=>[x.id,x.name])];if(tab!=='all'&&!buckets.some(([id])=>id===tab))buckets.push([tab,label(tab)]);
  return `<section class="nw-paper"><div class="nw-section-head"><div><h2>${contextTitle[isRep(sessionRole)?'mr':sessionRole]}</h2><p>${stageCaption[isRep(sessionRole)?'mr':sessionRole]}</p></div>${canCreate()?button('new','+ New order','primary'):''}</div>
  <div class="nw-inbox-controls"><label><span>Search orders</span><input id="nw-search" type="search" placeholder="Search account, area or order ID" value="${esc(term)}"></label><label><span>Stage</span><select id="nw-stage">${buckets.map(([id,name])=>`<option value="${id}" ${id===tab?'selected':''}>${esc(name)} (${visible().filter(o=>id==='all'||o.status===id).length})</option>`).join('')}</select></label>${Object.entries(options).filter(([k])=>k!=='stage').map(([k,rows])=>`<label><span>${k==='rep'?'Representative':k==='area'?'Area':'Account'}</span><select data-order-facet="${k}"><option value="">All</option>${rows.map(a=>`<option value="${esc(a.id)}" ${orderFacets[k]===a.id?'selected':''}>${esc(a.name)}</option>`).join('')}</select></label>`).join('')}</div>
  <div id="nw-order-list">${listRows()}</div></section>`;
 }
 function timeline(o){
  const last=stageList().findIndex(x=>x[0]===o.status);
  return `<ol class="nw-track" aria-label="Approval progress">${stageList().map(([id,,title],i)=>`<li class="${i<last?'passed':i===last?'current':''}" ${i===last?'aria-current="step"':''}><span>${i<last?'✓':String(i+1).padStart(2,'0')}</span><b>${esc(id==='posted'?'In sales':title)}</b></li>`).join('')}</ol>`;
 }
 function detail(o){
  const c=getCustomer(o.customerId), active=stageForRole[sessionRole]===o.status, approval=['supervisor','commercial'].includes(o.status);
  const legal=['draft','supervisor','commercial'].includes(o.status);
  const roleHint=!active&&!ownDraft(o)&&legal?`<p>Next action belongs to <strong>${esc(person(o.status))}</strong>.</p>`:'';
  const actions=active&&approval?`<label for="nw-reason">Decision note</label><textarea id="nw-reason" rows="2" maxlength="240" placeholder="Required for send back or reject"></textarea><div class="nw-actions">${button('decide',o.status==='commercial'?(state?.live?'Approve and reserve stock':'Approve and post to sales'):'Approve and send to GM','primary','approve')}${button('decide','Send back one stage','ghost','return')}${approval?button('decide','Reject order','ghost','reject'):''}</div>`:'';
  return `<section class="nw-paper nw-detail"><div class="nw-detail-top">${button('back','← Order inbox')} ${pill(o.status)}</div>
    <div class="nw-detail-title"><div><span class="eyebrow">${esc(o.id)} / TRADE ORDER</span><h2>${ar(c?.name||o.customerId)}</h2><p>${esc(c?.id||o.customerId)} · ${esc(tradeBuyerLabel(c))} · ${esc(c?.area)}, ${esc(c?.governorate)} · ${esc(repName(c?.repId||o.repId))}</p></div><div><div class="nw-tax-summary" aria-label="Order tax calculation"><span>Before tax: <b>${money(orderTotal(o))}</b></span><span>Tax (${TRADE_TAX_RATE}%): <b>${money(orderQuote(o).taxFils)}</b></span><span class="eyebrow">TOTAL INCL. TAX</span><strong>${money(orderQuote(o).totalWithTaxFils)}</strong><small>Calculated quote only</small></div></div></div>${timeline(o)}
    <div class="nw-payment-summary"><span><b>Payment terms:</b> ${o.settlementType==='credit'?'Credit':o.settlementType==='direct'||o.settlementType==='cod'?'Direct Payment':o.payment==='cheque'?'Cheque (legacy)':'Cash (legacy)'}</span>${o.settlementType==='credit'&&o.dueDate?`<span><b>Credit due:</b> <time datetime="${esc(o.dueDate)}">${esc(o.dueDate)}</time></span>`:''}${o.payment==='cheque'?`<span><b>Cheque date:</b> <time datetime="${esc(o.chequeDate)}">${esc(o.chequeDate)}</time></span>`:''}<span><b>Bonus units:</b> ${o.lines.reduce((sum,l)=>sum+(l.bonus||0),0)}</span></div>
    ${state?.live?`<section class="nw-collection" data-nw-collection aria-label="Collection status">${collectionMarkup(o)}</section>`:''}
    ${state?.live&&o.orderDate?`<div class="nw-payment-summary"><span><b>Order date:</b> ${esc(o.orderDate)}</span>${o.backdateReason?`<span><b>Earlier date reason:</b> ${esc(o.backdateReason)}</span>`:''}<span><b>Entered:</b> ${esc(dateTime(o.history[0]?.at))}</span></div>`:''}
    ${o.note?`<p class="nw-order-note">${esc(o.note)}</p>`:''}
    <div class="nw-line-scroll"><table><thead><tr><th>Product</th><th>Paid units</th><th>Bonus units</th><th>Trade price excl. tax</th><th>Line total excl. tax</th></tr></thead><tbody>${o.lines.map(l=>`<tr><td>${esc(getProduct(l.productId)?.name||l.productId)}</td><td>${l.qty}</td><td>${l.bonus||0}</td><td>${money(l.priceFils)}</td><td>${money(l.qty*l.priceFils)}</td></tr>`).join('')}</tbody></table></div>
    <div class="nw-decision"><h3>${o.status==='posted'?'Recorded in sales':o.status==='rejected'?'Order closed':'Next action'}</h3>
    ${roleHint}${ownDraft(o)?'<div class="nw-actions">'+button('decide','Submit to Commercial Supervisor','primary','submit')+button('edit','Edit draft')+'</div>':''}${actions}
    ${state?.live&&sessionRole==='country'&&o.status==='approved'?'<div class="nw-actions">'+button('decide','Confirm delivery','primary','deliver')+'<input id="nw-reason" aria-label="Cancellation reason" placeholder="Cancellation reason">'+button('decide','Cancel reservation','ghost','reject')+'</div>':''}
    ${state?.live&&sessionRole==='country'&&o.status==='delivered'?'<div class="nw-tender-fields"><label for="nw-invoice">Issued invoice reference<input id="nw-invoice" maxlength="80"></label><label for="nw-invoice-date">Actual invoice date<input type="date" id="nw-invoice-date" value="'+today()+'" max="'+today()+'" min="'+esc(o.orderDate||'2000-01-01')+'"></label></div><p class="nw-entry-note">Use the date on the issued invoice. Sales are recorded on this date, not the order-entry date. Do not re-enter invoices already included in the historical sales import.</p><label for="nw-reason">Reason (required for a previous invoice date)</label><textarea id="nw-reason" rows="2" maxlength="240"></textarea>'+button('decide','Record issued invoice','primary','post'):''}
    ${o.status==='posted'?'<p>These lines are included exactly once in the sales dashboard on '+esc(o.postedDate)+'.</p>'+((isRep(sessionRole)||['supervisor','country'].includes(sessionRole))?button('sales','View this order in sales','primary'):''):''}
    ${o.status==='rejected'?'<p>No sales movement was recorded.</p>':''}
    ${state?.live&&['approved','delivered','posted'].includes(o.status)?button('print','Print internal summary','ghost'):''}</div>
    <details class="nw-history" open><summary>Audit trail <span>${o.history.length} events</span></summary><ol>${o.history.slice().reverse().map(a=>`<li><div><strong>${esc(a.action)}</strong><span>${esc(person(a.role))} · ${esc(label(a.to))}</span>${a.note?'<p>'+esc(a.note)+'</p>':''}</div><time datetime="${esc(a.at)}">${esc(dateTime(a.at))}</time></li>`).join('')}</ol></details></section>`;
 }
 function choices(){
  const key=normalize(form.lookup);
  const allowed=buyersFor().filter(c=>(!form.area||c.area===form.area)&&(!form.buyerKind||(form.buyerKind==='pharmacy')===((c.type||'pharmacy')==='pharmacy')));
  let options=key?allowed.filter(c=>normalize(c.name+' '+c.area+' '+c.governorate).includes(key)):allowed.slice(0,6);
  return options.length?options.slice(0,8).map(c=>`<button type="button" class="nw-account-choice" data-ow="choose" data-value="${esc(c.id)}"><strong>${ar(c.name)}</strong><small>${esc(c.id)} · ${esc(tradeBuyerLabel(c))} · ${esc(c?.area)}</small></button>`).join(''):'<p>No matching pharmacies or clinics. Search your assigned accounts or add a new account if enabled.</p>';
 }
 const unitPrice=p=>form.priceFils[p.id]??Math.round(p.price*1000);
 const orderProducts=()=>data.products.filter(p=>!state?.live||p.active!==false||Number(form.qty[p.id])||Number(form.bonus[p.id]));
 function totals(){
  return tradeTaxTotals(data.products.reduce((n,p)=>{const q=Number(form.qty[p.id]);return n+(Number.isInteger(q)&&q>0&&q<=999?q*unitPrice(p):0)},0));
 }
 function updateTotals(){const q=totals();host.querySelector('#nw-total').textContent=money(q.subtotalFils);host.querySelector('#nw-tax').textContent=money(q.taxFils);host.querySelector('#nw-total-tax').textContent=money(q.totalWithTaxFils);}
 function formView(){
  const c=buyersFor().find(x=>x.id===form.customerId);if(form.customerId&&!c)form.customerId='';
  const buyers=buyersFor(),areaBuyers=buyers.filter(x=>!form.buyerKind||(form.buyerKind==='pharmacy')===((x.type||'pharmacy')==='pharmacy')),typeBuyers=buyers.filter(x=>!form.area||x.area===form.area);
  const privateStock=state?.live&&isRep(sessionRole);
  const inventory=privateStock?new Map():new Map(stockRows(state,data,{excludeId:form.id}).map(x=>[x.id,x.available]));
  return `<section class="nw-paper nw-edit"><div class="nw-section-head"><div><h2>${form.id?'Edit draft':'Build a trade order'}</h2><p>Choose a pharmacy or clinic, confirm payment terms and add products.</p></div>${button('cancel','Cancel')}</div>
   ${manager()?`<label class="nw-field"><span>Enter order for representative</span><select id="nw-order-rep" ${form.id?'disabled':''}><option value="">All representatives</option>${data.reps.filter(r=>orderAccountRows(data).some(c=>isTradeBuyer(c)&&c.repId===r.id)).map(r=>`<option value="${esc(r.id)}" ${form.repId===r.id?'selected':''}>${esc(r.name)}</option>`).join('')}</select></label>`:''}
    ${state?.live?`<fieldset class="nw-tender"><legend>Order date</legend><div class="nw-tender-fields"><label class="nw-field"><span>Actual order date</span><input type="date" id="nw-order-date" required min="2000-01-01" max="${today()}" value="${esc(form.orderDate)}"></label><label class="nw-field"><span>Reason (required for previous date)</span><input id="nw-backdate-reason" maxlength="240" value="${esc(form.backdateReason)}" placeholder="Late entry / actual document reference"></label></div><p class="nw-entry-note">Keep the actual order date. The audit trail records when this entry was made. Sales only appear after GM records the issued invoice.</p></fieldset>`:''}
    <div class="nx-order-buyer-fields"><label class="nw-field"><span>Area (optional filter)</span><select id="nw-order-area"><option value="">All assigned areas</option>${[...new Set([...areaBuyers.map(x=>x.area),form.area].filter(Boolean))].sort((a,b)=>a.localeCompare(b,'ar')).map(a=>`<option value="${esc(a)}" ${form.area===a?'selected':''}>${esc(a)}</option>`).join('')}</select></label>
   <label class="nw-field"><span>Account type (optional filter)</span><select id="nw-buyer-kind"><option value="">All pharmacies and clinics</option>${(form.buyerKind==='pharmacy'||typeBuyers.some(x=>(x.type||'pharmacy')==='pharmacy'))?'<option value="pharmacy" '+(form.buyerKind==='pharmacy'?'selected':'')+'>Pharmacy</option>':''}${(form.buyerKind==='clinic'||typeBuyers.some(x=>(x.type||'pharmacy')!=='pharmacy'))?'<option value="clinic" '+(form.buyerKind==='clinic'?'selected':'')+'>Clinic / Doctor / Medical center</option>':''}</select></label>
   <label class="nw-field"><span>Pharmacy or clinic</span><input type="search" id="nw-customer-search" autocomplete="off" placeholder="Search pharmacy or clinic name" value="${esc(form.lookup)}"></label></div>
   ${c?`<p class="nw-chosen">Selected: ${ar(c.name)} · ${esc(c.id)} · ${esc(tradeBuyerLabel(c))} · ${esc(c?.area)}</p>`:''}<div id="nw-account-options">${choices()}</div>
   ${isRep(sessionRole)&&canAddPharmacy()&&addPharmacy?'<div class="nx-order-add-actions">'+button('new-pharmacy',form.newPharmacy&&form.newType==='pharmacy'?'Close new pharmacy':'+ Add new pharmacy','ghost')+button('new-clinic',form.newPharmacy&&form.newType==='clinic'?'Close new clinic':'+ Add new clinic','ghost')+'</div>'+(form.newPharmacy?`<section class="nw-paper"><h3>Register ${form.newType==='clinic'?'clinic':'pharmacy'}</h3><p>No visit required. The account is assigned to you immediately.</p><label class="nw-field"><span>${form.newType==='clinic'?'Clinic':'Pharmacy'} name</span><input id="nw-new-name" maxlength="120" value="${esc(form.newName)}" dir="auto"></label><label class="nw-field"><span>Area</span><select id="nw-new-area"><option value="">Choose an area</option>${assignedAreaOptions(data,data.roles?.find(r=>r.id===sessionRole)?.repId).map(a=>`<option value="${esc(a.id)}" ${form.newArea===a.id?'selected':''}>${esc(a.name||a.id)}</option>`).join('')}</select></label>${button('register-pharmacy',form.newType==='clinic'?'Add clinic and continue':'Add pharmacy and continue','primary')}</section>`:''):''}
   <fieldset class="nw-tender"><legend>Payment terms</legend><div class="nw-tender-fields">
     <label class="nw-field"><span>Payment terms</span><select id="nw-settlement"><option value="direct" ${form.settlementType==='direct'?'selected':''}>Direct Payment</option><option value="credit" ${form.settlementType==='credit'?'selected':''}>Credit</option></select></label>
     <label class="nw-field" id="nw-due-field" ${form.settlementType==='credit'?'':'hidden'}><span>Credit due date</span><input type="date" id="nw-due-date" value="${esc(form.dueDate)}" ${form.settlementType==='credit'?'required':''}></label>
     <label class="nw-field"><span>Payment method</span><select id="nw-payment"><option value="cash" ${form.payment==='cash'?'selected':''}>Cash</option><option value="cheque" ${form.payment==='cheque'?'selected':''}>Cheque</option></select></label>
     <label class="nw-field" id="nw-cheque-field" ${form.payment==='cheque'?'':'hidden'}><span>Cheque date</span><input type="date" id="nw-cheque-date" value="${esc(form.chequeDate)}" ${form.payment==='cheque'?'required':''}></label>
   </div></fieldset>
   <h3 class="nw-entry-title">${privateStock?'Products':'Products & availability'}</h3><p class="nw-entry-note">${privateStock?'Enter paid and bonus quantities. Warehouse availability is reviewed by management before final approval.':state?.live?'Bonus units are free and count toward stock. Availability is provisional until GM approval reserves the order.':'Bonus units are free and count toward stock. Stock is reserved when the order is submitted.'}</p>
   <div class="nw-products">${orderProducts().map(p=>{const brand=catalogForProduct(p.id), name=state?.live?p.name:brand?.short||p.name, available=inventory.get(p.id)||0;return `<div class="nw-product" data-nw-product="${esc(p.id)}">${brand?.card?`<img alt="" src="${esc(brand.card)}">`:'<span aria-hidden="true">SKU</span>'}<span><strong>${esc(name)}${p.active===false?' · Inactive — remove from draft':''}</strong><small>${money(unitPrice(p))} / paid unit excl. tax</small>${privateStock?'':`<small class="nw-stock-caption" data-available="${available}">${available} available</small>`}</span><label><span>Paid units</span><input type="number" min="0" max="999" step="1" inputmode="numeric" aria-label="${esc(name)} paid units" data-nw-qty="${esc(p.id)}" value="${esc(form.qty[p.id]||'')}" placeholder="0"></label><label><span>Bonus</span><input type="number" min="0" max="999" step="1" inputmode="numeric" aria-label="${esc(name)} bonus units" data-nw-bonus="${esc(p.id)}" value="${esc(form.bonus[p.id]||'')}" placeholder="0"></label></div>`}).join('')}</div>
   <label class="nw-field"><span>Order note (optional)</span><textarea id="nw-order-note" rows="2" maxlength="240" placeholder="Example: replenishment for a winter skincare display">${esc(form.note)}</textarea></label>
   <div class="nw-form-foot"><div class="nw-tax-summary nx-order-tender-total" aria-live="polite"><span>Before tax: <b id="nw-total">${money(totals().subtotalFils)}</b></span><span>Tax (${TRADE_TAX_RATE}%): <b id="nw-tax">${money(totals().taxFils)}</b></span><span class="eyebrow">TOTAL INCL. TAX</span><strong id="nw-total-tax">${money(totals().totalWithTaxFils)}</strong><small>Bonus units are free; tax is calculated on paid units only.</small></div>${button('save','Save draft','primary')}</div>
  </section>`;
 }
 function checkInputs(){
  if(mode!=='form'||!form||(state?.live&&isRep(sessionRole)))return;
  const live=new Map(stockRows(state,data,{excludeId:form.id}).map(x=>[x.id,x.available]));
  for(const el of host.querySelectorAll('[data-nw-product]')){
   const id=el.dataset.nwProduct, caption=el.querySelector('[data-available]'), available=live.get(id)||0;
   const units=(Number(form.qty[id])||0)+(Number(form.bonus[id])||0);
   const over=units>available;
   caption.dataset.available=available;
   caption.textContent=over?available+' available · '+(units-available)+' over stock':available+' available';
   caption.classList.toggle('nw-stock-alert',over);
  }
 }
 function draw(){
  displayedVersion=mode==='detail'?current()?.version:null;
  host.innerHTML='<div class="nw-studio">'+header()+(!state?'<div class="nw-paper nw-empty">'+(problem?'Could not load orders. '+button('retry','Retry'):'Loading orders…')+'</div>':
   '<p id="nw-feedback" class="nw-feedback" role="'+(problem?'alert':'status')+'" '+(!problem&&!info?'hidden':'')+'>'+esc(problem||info)+'</p>'+
   (mode==='form'?formView():mode==='detail'&&current()?detail(current()):list()))+'</div>';
  checkInputs();
 }
 async function load({redraw=true}={}){
  const token=++refreshToken;
  try {
   const next=await read();
   if(token===refreshToken){state=next;if(redraw&&host.querySelector('.nw-studio')&&mode!=='form')draw()}
  } catch(error) {
   if(token===refreshToken){problem=error.message||'Local storage is not available.';if(redraw&&host.querySelector('.nw-studio'))draw()}
  }
 }
 async function submit(action,b){
  if(busy)return;
  busy=true;b.disabled=true;problem='';info='';
  try{
   const o=current();
   let cmd;
   if(action==='save'){
    const selectedIds=new Set([...Object.keys(form.qty),...Object.keys(form.bonus)]);
    const lines=[...selectedIds].map(productId=>({productId,qty:Number(form.qty[productId]||0),bonus:Number(form.bonus[productId]||0)})).filter(l=>l.qty!==0||l.bonus!==0);
    if(state?.live){
     if(lines.length>5)throw Error('Live orders support a maximum of five distinct products.');
     if(lines.some(l=>!getProduct(l.productId)||getProduct(l.productId).active===false))throw Error('An order product is unavailable. Remove its quantity and bonus before saving.');
     const changed=lines.some(l=>form.priceFils[l.productId]!==Math.round(getProduct(l.productId).price*1000));
     if(changed){form.priceFils=Object.fromEntries(data.products.map(p=>[p.id,Math.round(p.price*1000)]));problem='Trade prices changed while this draft was open. Review the updated amounts, then save again.';draw();return;}
    }
    cmd={...form,type:form.id?'edit':'create',lines};
   }else{if(!o||o.version!==displayedVersion){problem='The order changed while you were reviewing it. Reopen and review the latest state.';draw();return;}cmd={type:b.dataset.value,id:o.id,version:displayedVersion,reason:host.querySelector('#nw-reason')?.value||'',invoiceRef:host.querySelector('#nw-invoice')?.value||'',invoiceDate:host.querySelector('#nw-invoice-date')?.value||''};}
   const result=await save(cmd);
   ++refreshToken; state=result.state;if(manager()&&result.order.status==='draft')tab='all';openOrder(result.order.id,false);
   info=result.order.status==='posted'?'Order posted. Sales and movement totals are updated.':result.order.history.at(-1).action+' · '+label(result.order.status);
   if(host.querySelector('.nw-studio')){draw();void refreshCollection();}
  }catch(error){
   const feedback=host.querySelector('#nw-feedback');problem=error.message||'Could not save the order.';
   if(feedback){feedback.textContent=problem;feedback.hidden=false;feedback.setAttribute('role','alert');feedback.scrollIntoView({block:'nearest'})}
  }finally{busy=false;b.disabled=false}
 }
 host.addEventListener('click',e=>{
  const b=e.target.closest('button[data-ow]');if(!b||busy)return;
  const action=b.dataset.ow,v=b.dataset.value;
  if(action==='retry'){problem='';draw();void load();return}
  if(action==='new'&&canCreate()){edit();return}
  if(action==='open'&&visible().some(o=>o.id===v)){openOrder(v);return}
  if(action==='back'||action==='cancel'){mode=action==='cancel'&&form?.id?'detail':'list';problem='';info='';++financeToken;financeSummary=null;financeLoading=false;draw();if(mode==='detail')void refreshCollection();return}
  if(action==='edit'&&ownDraft(current())){edit(current());return}
  if(action==='choose'&&buyersFor().some(c=>c.id===v&&(!form.area||c.area===form.area))){form.customerId=v;if(manager())form.repId=getCustomer(v)?.repId||'';form.lookup='';draw();host.querySelector('.nw-chosen')?.scrollIntoView({block:'nearest'});return}
  if(action==='sales'&&current()?.status==='posted'&&(isRep(sessionRole)||['supervisor','country'].includes(sessionRole))){showSale(current());return}
  if(action==='print'&&state?.live&&current()&&['approved','delivered','posted'].includes(current().status)){
    printInternalOrderSummary(current(),data);return;
  }
  if(['new-pharmacy','new-clinic'].includes(action)&&canAddPharmacy()&&addPharmacy){const kind=action==='new-clinic'?'clinic':'pharmacy';form.newPharmacy=!form.newPharmacy||form.newType!==kind;form.newType=kind;form.newName=form.newName||form.lookup;draw();return}
  if(action==='register-pharmacy'&&canAddPharmacy()&&addPharmacy){
   busy=true;b.disabled=true;
   void (async()=>{try{const row=await addPharmacy({name:form.newName,area:form.newArea,entityType:form.newType});form.customerId=row.id;form.area=row.area||'';form.lookup='';form.buyerKind=form.newType;form.newPharmacy=false;form.newName='';form.newArea='';problem='';info='New '+form.newType+' added. Continue your order; no visit is required.';draw();}
   catch(e){problem=e.message;draw();}finally{busy=false;b.disabled=false}})();return;
  }
  if(action==='save'||action==='decide')void submit(action,b);
 });
 host.addEventListener('input',e=>{
  const t=e.target;
  if(t.id==='nw-search'){term=t.value;host.querySelector('#nw-order-list').innerHTML=listRows()}
  if(t.id==='nw-customer-search'){form.lookup=t.value;host.querySelector('#nw-account-options').innerHTML=choices()}
  if(t.id==='nw-new-name')form.newName=t.value;
  if(t.id==='nw-new-area')form.newArea=t.value;
  if(t.id==='nw-order-note')form.note=t.value;
  if(t.id==='nw-order-date')form.orderDate=t.value;
  if(t.id==='nw-backdate-reason')form.backdateReason=t.value;
  if(t.id==='nw-cheque-date')form.chequeDate=t.value;
  if(t.dataset.nwQty){form.qty[t.dataset.nwQty]=t.value;updateTotals();checkInputs()}
  if(t.dataset.nwBonus){form.bonus[t.dataset.nwBonus]=t.value;checkInputs()}
 });
 host.addEventListener('change',e=>{
  if(e.target.id==='nw-order-rep'&&form){form.repId=e.target.value;form.customerId='';form.area='';form.lookup='';form.buyerKind='';draw();}
  if(e.target.id==='nw-order-date'&&form)form.orderDate=e.target.value;
  if(e.target.id==='nw-new-area')form.newArea=e.target.value;
  if(e.target.id==='nw-stage')syncOrderFilters({stage:e.target.value==='all'?'':e.target.value});
  if(e.target.dataset.orderFacet)syncOrderFilters({[e.target.dataset.orderFacet]:e.target.value});
  if(e.target.id==='nw-order-area'&&form){form.area=e.target.value;form.lookup='';if(form.customerId&&form.area&&getCustomer(form.customerId)?.area!==form.area)form.customerId='';draw();}
  if(e.target.id==='nw-buyer-kind'&&form){form.buyerKind=e.target.value;form.lookup='';const c=getCustomer(form.customerId);if(form.buyerKind&&c&&((c.type||'pharmacy')==='pharmacy')!==(form.buyerKind==='pharmacy'))form.customerId='';draw();}
  if(e.target.id==='nw-settlement'){form.settlementType=e.target.value;const credit=form.settlementType==='credit';host.querySelector('#nw-due-field').hidden=!credit;host.querySelector('#nw-due-date').required=credit;if(!credit){form.dueDate='';host.querySelector('#nw-due-date').value='';}}
  if(e.target.id==='nw-due-date')form.dueDate=e.target.value;
  if(e.target.id==='nw-payment'){form.payment=e.target.value;const cheque=form.payment==='cheque';host.querySelector('#nw-cheque-field').hidden=!cheque;host.querySelector('#nw-cheque-date').required=cheque;}
 });
 return {render(nextRole){if(sessionRole!==nextRole){++financeToken;financeSummary=null;financeLoading=false;sessionRole=nextRole;mode='list';selected='';term='';orderFacets={};form=null;info='';problem='';tab=nextRole==='country'?'commercial':nextRole==='supervisor'?'supervisor':'all'}draw();if(mode==='detail')void refreshCollection();if(!state&&!loading){loading=true;void load().finally(()=>loading=false)}},
  openPriority(asRole){
   if(sessionRole!==asRole||busy)return;
   if(isRep(sessionRole)){edit();return;}
   if(!['supervisor','country'].includes(sessionRole))return;
   mode='list';selected='';term='';form=null;problem='';info='';tab=stageForRole[sessionRole];draw();
   host.querySelector('#nw-stage')?.focus();
  },
  focusOrder(id,asRole){
   if(sessionRole!==asRole||!visible().some(o=>o.id===id))return false;
   openOrder(id);
   const title=host.querySelector('.nw-detail-title h2');
   if(title){title.tabIndex=-1;title.focus({preventScroll:true});title.scrollIntoView({block:'nearest'})}
   return true;
  },
  resetScope(){++financeToken;financeSummary=null;financeLoading=false;sessionRole='';mode='list';selected='';term='';orderFacets={};form=null;problem='';info='';++refreshToken;},prime(next){state=next}, remote(next){++refreshToken;state=next;if(host.querySelector('#nw-order-list')&&mode==='list')draw();else if(host.querySelector('[data-nw-collection]')&&mode==='detail')void refreshCollection();else checkInputs()},masterChanged(){if(host.querySelector('#nw-order-list')&&mode==='list'&&!busy)draw();else if(mode==='form'&&host.querySelector('#nw-account-options'))host.querySelector('#nw-account-options').innerHTML=choices()}};
}

export function buildNexStock({data,host,read,stockCommand,financeCommand,orderCommand}){
 let revision=0;
 function stockView(state,issue=''){
  return `<div class="nw-studio nw-stock"><header class="nw-head"><div><div class="eyebrow">NEX WELLNESS / COMMERCIAL OPERATIONS</div><h1>Stock</h1><p>Shared inventory for order planning. Available stock excludes units reserved by submitted orders.</p></div><div class="nw-seal"><span>INVENTORY VISIBILITY</span><strong>Clear to sell.</strong><small>Units · warehouse availability</small></div></header>
   ${!state?`<section class="nw-paper" role="status">${esc(issue||'Opening inventory…')}</section>`:(()=>{
    const rows=stockRows(state,data),sum=k=>rows.reduce((q,s)=>q+s[k],0);
    return `<section class="nw-metrics" aria-label="Stock overview"><div><span>Physically on hand</span><strong>${sum('onHand')}</strong><small>All portfolio products</small></div><div><span>Reserved</span><strong>${sum('reserved')}</strong><small>Submitted orders awaiting approval</small></div><div><span>Available to order</span><strong>${sum('available')}</strong><small>After reservations</small></div></section>
      <section class="nw-paper"><div class="nw-section-head"><div><h2>Product availability</h2><p>Paid and bonus units both affect availability.</p></div></div><ul class="nw-stock-list">${rows.map(s=>{const item=catalogForProduct(s.id);return `<li>${item?.card?`<img src="${esc(item.card)}" alt="">`:'<span aria-hidden="true">SKU</span>'}<div class="nw-stock-product"><strong>${esc(s.name)}</strong><small>${esc(s.id.toUpperCase())}</small></div><dl class="nw-stock-counters"><div><dt>On hand</dt><dd>${s.onHand}</dd></div><div><dt>Reserved</dt><dd>${s.reserved}</dd></div><div><dt>Available</dt><dd>${s.available}</dd></div></dl></li>`}).join('')}</ul></section>`;
   })()}</div>`;
 }
 return {render(state){
  const token=++revision;
  host.innerHTML=stockView(state);
  if(state?.live&&stockCommand)mountLiveOperations(host,{data,stockCommand,financeCommand,orderCommand,initial:'warehouse',standalone:true,reload:async()=>{const s=await read();if(token===revision&&host.querySelector('.nw-stock')){const shell=host.querySelector('.nw-stock');shell.outerHTML=stockView(s);}}});
  if(state||!read)return;
  Promise.resolve().then(read).then(s=>{
   if(token===revision&&host.querySelector('.nw-stock'))host.innerHTML=stockView(s);
  }).catch(()=>{
   if(token===revision&&host.querySelector('.nw-stock'))host.innerHTML=stockView(null,'Stock is unavailable. Reopen this page to try again.');
  });
 }};
}
