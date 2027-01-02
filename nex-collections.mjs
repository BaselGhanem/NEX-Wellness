import {canWriteScreen} from './nex-access.mjs?v=2027010208';
import {pharmacyInvoiceSummary,pharmacyReceipt} from './nex-pharmacy-collections.mjs?v=2027010208';
import {creditRows,creditToday,dueAmount,uncommittedAmount} from './nex-collections-model.mjs?v=2027010208';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const jod=v=>(Number(v||0)/1000).toLocaleString('en-JO',{minimumFractionDigits:3,maximumFractionDigits:3});
const dateLabel=v=>v?String(v):'Not set';
const methods={cash:'Cash',bank:'Bank transfer',cheque:'Cheque',courier:'Courier remittance'};
const option=(v,l)=>'<option value="'+esc(v)+'">'+esc(l)+'</option>';
export function mountCollections(root,{data,cloud,read,financeCommand,advanced,initialOrderId=''}){
 const actor=cloud.identity(),mayEdit=canWriteScreen(actor,'finance')&&!cloud.previewing?.(),manager=['country','supervisor'].includes(actor.role);
 let state=null,loading=true,error='',flash='',customer='',query='',invoice=initialOrderId,busy=false,verifiedLegacy=false;
 const entities=[...new Map([...(data.customers||[]),...(data.entities||data.orderEntities||[])].map(x=>[x.id,x])).values()];
 const current=()=>creditRows(state,entities,actor);
 const totals=rows=>rows.reduce((a,r)=>({billed:a.billed+r.invoicedFils,collected:a.collected+r.collectedFils,due:a.due+dueAmount(r),pending:a.pending+r.pendingChequeFils}),{billed:0,collected:0,due:0,pending:0});
 const money=(v)=>'<bdi class="nxc-money">JOD '+jod(v)+'</bdi>';
 function draw(){
  if(!root.isConnected)return;
  const rows=current(),open=rows.filter(r=>dueAmount(r)>0),groups=[...new Map(open.map(r=>[r.customerId,r])).values()].sort((a,b)=>a.customer.localeCompare(b.customer,'ar'));
  if(!customer&&invoice)customer=rows.find(r=>r.orderId===invoice)?.customerId||'';
  if(customer&&!groups.some(r=>r.customerId===customer))customer='';
  const selected=open.find(x=>x.orderId===invoice&&(!customer||x.customerId===customer));if(!selected)invoice='';
  const totalsAll=totals(rows),matches=groups.filter(r=>!query||[r.customer,r.area].join(' ').toLowerCase().includes(query.toLowerCase().trim()));
  const accounts=matches.map(c=>{const items=open.filter(r=>r.customerId===c.customerId),t=totals(items),late=items.some(r=>r.dueDate&&r.dueDate<creditToday());
   return '<article class="nxc-client"><button type="button" class="nxc-client-button" data-collection-customer="'+esc(c.customerId)+'" aria-expanded="'+(customer===c.customerId)+'"><span class="nxc-client-name"><strong dir="auto">'+esc(c.customer)+'</strong><small dir="auto">'+esc(c.area||'')+' · '+items.length+' open invoice'+(items.length===1?'':'s')+'</small></span><span><small>Outstanding</small>'+money(t.due)+'</span><span class="nxc-status '+(late?'late':'')+'">'+(late?'Overdue':'Outstanding')+'</span><span class="nxc-arrow" aria-hidden="true">›</span></button>'+
   (customer===c.customerId?'<div class="nxc-invoices">'+items.sort((a,b)=>(a.dueDate||'9999').localeCompare(b.dueDate||'9999')).map(r=>'<button type="button" class="nxc-invoice '+(invoice===r.orderId?'selected':'')+'" data-collection-invoice="'+esc(r.orderId)+'"><span><strong>'+esc(r.invoiceRef)+'</strong><small>Due '+esc(dateLabel(r.dueDate))+'</small></span><span>'+money(dueAmount(r))+'<small>'+money(r.collectedFils)+' collected</small></span></button>').join('')+'</div>':'')+'</article>';
  }).join('');
  const card=(title,value,sub,tone='')=>'<div class="nxc-kpi '+tone+'"><span>'+esc(title)+'</span><strong>'+money(value)+'</strong><small>'+esc(sub)+'</small></div>';
  const form=mayEdit&&selected?'<form class="nxc-form" data-collection-form><div class="nxc-form-summary"><strong dir="auto">'+esc(selected.customer)+'</strong><small>'+esc(selected.invoiceRef)+' · Due '+esc(dateLabel(selected.dueDate))+'</small></div><div class="nxc-form-balances"><div><small>Outstanding</small>'+money(dueAmount(selected))+'</div><div><small>Available to collect</small>'+money(uncommittedAmount(selected))+'</div></div><label>Amount collected (JOD)<input name="amount" type="number" min=".001" max="'+(uncommittedAmount(selected)/1000).toFixed(3)+'" step=".001" inputmode="decimal" required placeholder="0.000"></label><label>Payment method<select name="method"><option value="cash">Cash</option><option value="bank">Bank transfer</option><option value="cheque">Cheque received</option></select></label><label>Collection date<input name="effectiveDate" type="date" max="'+creditToday()+'" value="'+creditToday()+'" required></label><div data-collection-cheque hidden><label>Cheque reference<input name="reference" maxlength="120"></label><label>Cheque due date<input name="chequeDate" type="date"></label><p>Pending cheque is not a confirmed collection until cleared.</p></div><button class="button primary nxc-submit" type="submit" '+(uncommittedAmount(selected)<=0?'disabled':'')+'>Record collection</button></form>':'<div class="nxc-empty compact"><strong>'+(mayEdit?'Select an invoice':'View only')+'</strong><p>'+(mayEdit?'Choose an outstanding invoice to record the receipt.':'Your permissions allow viewing collections.')+'</p></div>';
  const history=rows.filter(r=>!customer||r.customerId===customer).flatMap(r=>r.history.map(h=>({...h,customer:r.customer,invoiceRef:r.invoiceRef}))).sort((a,b)=>b.date.localeCompare(a.date)||b.id.localeCompare(a.id));
  root.innerHTML='<div class="nxc"><header class="nxc-hero"><span class="eyebrow">NEX WELLNESS / RECEIVABLES</span><h1>Collections</h1><p>Track credit balances and record actual money received.</p></header>'+
   '<div class="nxc-message" role="status" '+(!flash&&!error?'hidden':'')+'>'+esc(error||flash)+'</div>'+
   (loading?'<div class="nxc-empty"><strong>Loading verified balances…</strong></div>':state?.pharmacyCollections===null||state?.pharmacyReceipts===null?'<div class="nxc-empty"><strong>Collections unavailable</strong><p>Refresh to load verified balances. Do not assume amounts.</p><button class="button ghost" data-collection-refresh type="button">Retry</button></div>':
   '<section class="nxc-kpis">'+card('Credit invoiced',totalsAll.billed,'Verified invoice values')+card('Confirmed collected',totalsAll.collected,'Actual receipts less refunds','green')+card('Outstanding',totalsAll.due,groups.length+(groups.length===1?' customer':' customers'),'accent')+'</section>'+
   (totalsAll.pending?'<div class="nxc-pending">'+money(totalsAll.pending)+' in pending cheques is not included in confirmed collections.</div>':'')+
   '<section class="nxc-workspace"><div class="nxc-card"><header><div><span class="eyebrow">CREDIT CUSTOMERS</span><h2>Outstanding customers</h2></div><span class="nxc-count">'+groups.length+'</span></header><label class="nxc-search"><span>Find a customer</span><input data-collection-query type="search" value="'+esc(query)+'" placeholder="Customer or area" dir="auto"></label><div class="nxc-clients">'+(accounts||'<div class="nxc-empty compact"><strong>No outstanding credit invoices</strong><p>Direct Payment orders do not appear here. Only verified credit balances are listed.</p></div>')+'</div></div><div class="nxc-card"><header><div><span class="eyebrow">ACTUAL RECEIPT</span><h2>Record collection</h2></div></header>'+form+'</div></section>'+
   '<section class="nxc-card nxc-history"><header><div><span class="eyebrow">VERIFIED MOVEMENTS</span><h2>Collection history</h2></div><button class="button ghost" type="button" data-collection-all>All customers</button></header>'+
   (history.length?'<div class="nxc-history-table"><div class="nxc-history-head"><span>Customer / invoice</span><span>Date</span><span>Method</span><span>Amount</span></div>'+history.map(h=>'<div class="nxc-history-row"><span><strong dir="auto">'+esc(h.customer)+'</strong><small>'+esc(h.invoiceRef)+'</small></span><span>'+esc(h.date)+'</span><span>'+esc(h.amountFils<0?'Refund':methods[h.method]||h.method)+'</span><strong>'+money(h.amountFils)+'</strong></div>').join('')+'</div>':'<div class="nxc-empty compact"><strong>No confirmed collection movements yet</strong><p>Receipts will appear here once money has actually been recorded.</p></div>')+'</section>')+
   (manager&&advanced?'<section class="nxc-card nxc-advanced"><details><summary>Management controls <span>Historical classification, cheque handling, returns and financial records</span></summary><div data-collection-advanced></div></details></section>':'')+'</div>';
  root.querySelector('.nxc-advanced details')?.addEventListener('toggle',e=>{if(e.target.open&&!e.target.dataset.mounted){e.target.dataset.mounted='1';advanced(e.target.querySelector('[data-collection-advanced]'));}});
 }
 async function reload(){
  loading=true;draw();try{
   state=await read();error='';
   if(manager&&!verifiedLegacy){
    verifiedLegacy=true;
    // Legacy finance accounts may not yet contain the new safe classification
    // fields in their commercial copies. A manager uses the authoritative facts,
    // never assumes any old imported sale is unpaid or creates a fake receipt.
    const accounts=await cloud.list('financeAccounts',{}),orders=new Map((state.orders||[]).map(o=>[o.id,o])),directory=new Map(entities.map(c=>[c.id,c]));
    const actual=accounts.filter(a=>a.settlementType==='credit').flatMap(a=>{const o=orders.get(a.orderId),s=pharmacyInvoiceSummary(o,a,directory.get(o?.customerId));return s?[s]:[];});
    const known=new Map((state.pharmacyCollections||[]).map(s=>[s.orderId,s]));
    const missing=actual.some(s=>!known.has(s.orderId)||Object.entries(s).some(([k,v])=>known.get(s.orderId)[k]!==v));
    if(missing&&mayEdit){try{await financeCommand({type:'sync-pharmacy-collections'});state=await read();}catch(e){flash='Legacy synchronization could not complete. Manager-only verified balances are displayed below; representatives may not see those records yet.';}}
    const verified=new Map((state.pharmacyCollections||[]).map(s=>[s.orderId,s]));
    for(const s of actual){if(!verified.has(s.orderId)||verified.get(s.orderId).settlementType!=='credit')verified.set(s.orderId,s);}
    if(missing){const ledger=await cloud.list('financeLedger',{}),byAccount=new Map(accounts.map(a=>[a.orderId,a])),receipts=new Map((state.pharmacyReceipts||[]).map(r=>[r.id,r]));for(const e of ledger){const o=orders.get(e.orderId),a=byAccount.get(e.orderId),r=pharmacyReceipt(o,a,directory.get(o?.customerId),e,e.id);if(r)receipts.set(r.id,r);}state={...state,pharmacyCollections:[...verified.values()],pharmacyReceipts:[...receipts.values()]};}
   }
  }catch(e){error=e.message;state={pharmacyCollections:null,pharmacyReceipts:null};}finally{loading=false;draw();}
 }
 root.addEventListener('click',e=>{
  const btn=e.target.closest('button');if(!btn||busy)return;
  if(btn.hasAttribute('data-collection-customer')){customer=customer===btn.dataset.collectionCustomer?'':btn.dataset.collectionCustomer;invoice='';draw();}
  if(btn.hasAttribute('data-collection-invoice')){invoice=btn.dataset.collectionInvoice;draw();root.querySelector('.nxc-form')?.scrollIntoView({block:'nearest',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});}
  if(btn.hasAttribute('data-collection-all')){customer='';invoice='';query='';draw();}
  if(btn.hasAttribute('data-collection-refresh'))void reload();
 });
 root.addEventListener('input',e=>{
  if(e.target.matches('[data-collection-query]')){query=e.target.value;draw();const input=root.querySelector('[data-collection-query]');input?.focus();input?.setSelectionRange(query.length,query.length);}
 });
 root.addEventListener('change',e=>{
  if(e.target.matches('[data-collection-form] [name=method]')){const box=e.target.form.querySelector('[data-collection-cheque]'),pending=e.target.value==='cheque';box.hidden=!pending;box.querySelectorAll('input').forEach(x=>x.required=pending);}
 });
 root.addEventListener('submit',async e=>{
  if(!e.target.matches('[data-collection-form]'))return;e.preventDefault();if(busy||!mayEdit)return;
  const f=e.target,cmd=Object.fromEntries(new FormData(f)),amount=Number(cmd.amount),amountFils=Math.round(amount*1000);
  const selected=current().find(x=>x.orderId===invoice);
  if(!selected||!Number.isFinite(amount)||amountFils<=0||amountFils>uncommittedAmount(selected)){error='Enter a valid amount within the available balance.';draw();return;}
  busy=true;f.querySelector('button[type=submit]').disabled=true;const eventId=f.dataset.eventId||('cc_'+crypto.randomUUID());f.dataset.eventId=eventId;
  try{const result=await financeCommand({...cmd,type:'credit-collect',amountFils,orderId:invoice,eventId});flash=result.pending?'Cheque recorded as pending. Confirmed collected amount is unchanged.':'Collection recorded. Remaining JOD '+jod(result.remainingFils);invoice='';await reload();}
  catch(err){error='Not confirmed: '+err.message+' Refresh and review history before attempting again.';await reload();error='Not confirmed: '+err.message+' Review updated history before recording again.';draw();}
  finally{busy=false;}
 });
 void reload();
}
