// Safe, commercial-only receipt projections. Never expose invoice costs, cheque
// numbers, supporting documents, notes, or finance-account internals to reps.
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=fils=>'JOD '+(fils/1000).toFixed(3);
const positiveWhole=x=>Number.isSafeInteger(x)&&x>=0;
const dateOK=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x+'T00:00:00Z').toISOString().slice(0,10)===x;
const paymentLabels={cash:'Cash',cheque:'Cheque',bank:'Bank transfer',courier:'Courier remittance'};
export function pharmacyInvoiceSummary(order,account,entity){
 if(order&&Object.hasOwn(order,'source')||order?.status!=='posted'||account?.settlementType!=='credit'&&entity?.type!=='pharmacy'||entity&&entity.id!==order.customerId||!order.repId||account?.orderId!==order.id)return null;
 const values=[account.receivableFils,account.returnedFils,account.paidFils,account.refundFils,account.chequePendingFils];
 if(!values.every(positiveWhole)||typeof account.invoiceRef!=='string')return null;
 return {id:order.id,orderId:order.id,repId:order.repId,customerId:order.customerId,invoiceRef:account.invoiceRef,
  payment:['cash','cheque'].includes(order.payment)?order.payment:'unknown',invoicedFils:account.receivableFils-account.returnedFils,collectedFils:account.paidFils-account.refundFils,pendingChequeFils:account.chequePendingFils,...(['credit','cod','direct','unclassified'].includes(account.settlementType)?{settlementType:account.settlementType,dueDate:dateOK(account.dueDate)?account.dueDate:''}:{})};
}
export function pharmacyReceipt(order,account,entity,event,id){
 if(!pharmacyInvoiceSummary(order,account,entity)||event?.orderId!==order.id||!positiveWhole(event.amountFils)||event.amountFils===0)return null;
 const kind=event.kind,method=kind==='clear-cheque'?'cheque':event.method;
 if(!Object.hasOwn(paymentLabels,method)||!(kind==='collect'&&method!=='cheque'||kind==='clear-cheque'||kind==='refund'))return null;
 // Legacy ledger rows can lack an effective date. Use their recorded date (UTC)
 // only if valid; don't invent a date or a payment.
 const date=event.effectiveDate||String(event.at||'').slice(0,10);
 if(!dateOK(date))return null;
 return {id,orderId:order.id,repId:order.repId,customerId:order.customerId,method,date,amountFils:kind==='refund'?-event.amountFils:event.amountFils};
}
export function scopedPharmacyReceipts({receipts,orders,customers,reps,filters={},start,end,actor}){
 if(!Array.isArray(receipts))return null;
 // Receipts are invoice-wide. It is not valid to attribute a cash movement to
 // a particular SKU when an invoice contains several products.
 if(filters.item||filters.unit||filters.category)return null;
 const directory=new Map((customers||[]).filter(c=>c.type==='pharmacy').map(c=>[c.id,c])), roster=new Map((reps||[]).map(r=>[r.id,r]));
 return receipts.filter(r=>{
  const c=directory.get(r.customerId),rep=roster.get(r.repId);
  if(!c||!dateOK(r.date)||!Number.isSafeInteger(r.amountFils)||r.date<start||r.date>end)return false;
  if(actor?.repId&&(r.repId!==actor.repId||c.repId!==actor.repId))return false;
  if(filters.orderRef&&r.orderId!==filters.orderRef)return false;
  return Object.entries({customer:c.id,area:c.area,governorate:c.governorate,segment:c.segment,rep:r.repId,team:rep?.team,supervisor:rep?.supervisor}).every(([k,v])=>!filters[k]||filters[k]===v);
 });
}
export function pharmacyReceiptKpi(opts){
 const rows=scopedPharmacyReceipts(opts);
 if(rows===null)return {value:'—',subtitle:Array.isArray(opts.receipts)?'Clear product filters; receipts are invoice-wide':'Collection records unavailable'};
 if(!Array.isArray(opts.summaries))return {value:'—',subtitle:'Invoice collection records unavailable'};
 const {actor,orders,customers,receipts,summaries,filters={}}=opts;
 const pharmacies=new Map((customers||[]).filter(c=>c.type==='pharmacy'&&(!actor?.repId||c.repId===actor.repId)).map(c=>[c.id,c]));
 const reps=new Map((opts.reps||[]).map(r=>[r.id,r]));
 const relevant=(orders||[]).filter(o=>{const c=pharmacies.get(o.customerId),r=reps.get(o.repId);return o.status==='posted'&&!o.source&&c&&(!actor?.repId||o.repId===actor.repId)&&(!filters.orderRef||o.id===filters.orderRef)&&Object.entries({customer:c.id,area:c.area,governorate:c.governorate,segment:c.segment,rep:o.repId,team:r?.team,supervisor:r?.supervisor}).every(([k,v])=>!filters[k]||filters[k]===v);});
 const byOrder=new Map(summaries.map(s=>[s.orderId,s]));
 const ledgerSums=new Map();for(const r of receipts)ledgerSums.set(r.orderId,(ledgerSums.get(r.orderId)||0)+r.amountFils);
 if(relevant.some(o=>!byOrder.has(o.id)||byOrder.get(o.id).collectedFils!==(ledgerSums.get(o.id)||0)))return {value:'—',subtitle:'Recorded receipt history needs finance verification / sync'};
 const received=rows.reduce((sum,r)=>sum+r.amountFils,0);
 return {value:money(received),subtitle:'Actual recorded receipts less refunds · receipt dates; pending cheques excluded'};
}
export function pharmacyCollectionPanel({customer,orders,summaries,receipts,actor}){
 if(customer?.type!=='pharmacy'||actor?.repId&&customer.repId!==actor.repId)return '';
 if(!Array.isArray(summaries)||!Array.isArray(receipts))return '<section class="panel nx-payments-panel"><div class="panel-head"><div><h2>Payments and collections</h2><p>Collection records unavailable.</p></div></div></section>';
 const visible=(orders||[]).filter(o=>!o.source&&o.customerId===customer.id&&(!actor?.repId||o.repId===actor.repId)&&!['draft','rejected'].includes(o.status));
 const byOrder=new Map(summaries.filter(s=>s.customerId===customer.id&&(!actor?.repId||s.repId===actor.repId)).map(s=>[s.orderId,s]));
 const row=o=>{
  const s=byOrder.get(o.id),terms=s?.settlementType==='credit'?'Credit': ['cod','direct'].includes(s?.settlementType)?'Direct Payment':paymentLabels[o.payment]||'Unknown';
  const actual=receipts.filter(r=>r.orderId===o.id&&r.customerId===customer.id&&(!actor?.repId||r.repId===actor.repId)&&r.amountFils>0).map(r=>paymentLabels[r.method]).filter(Boolean);
  const received=[...new Set(actual)].join(' / ');
  const balance=s?s.invoicedFils-s.collectedFils:null;
  const status=!s?'Not verified':s.pendingChequeFils>0?(s.collectedFils>0?'Partly collected · cheque pending':'Cheque pending'):(balance<=0?'Settled':s.collectedFils>0?'Partly collected':'Not collected');
  const tone=!s?'unknown':balance<=0&&s.pendingChequeFils===0?'settled':s.collectedFils>0?'partial':s.pendingChequeFils>0?'pending':'unpaid';
  const vals=[o.invoiceRef||o.id,terms,received||'—',s?money(s.collectedFils):'—',s?money(s.pendingChequeFils):'—',s?money(balance):'—',status];
  return '<tr>'+vals.map((v,i)=>'<td data-label="'+['Invoice / order','Payment terms','Methods received','Net collected','Pending cheques','Balance','Collection status'][i]+'">'+(i===6?'<span class="nx-payment-status" data-state="'+tone+'">'+esc(v)+'</span>':'<bdi>'+esc(v)+'</bdi>')+'</td>').join('')+'</tr>';
 };
 return '<section class="panel nx-payments-panel"><div class="panel-head"><div><h2>Payments and collections</h2><p>All recorded invoices and orders for this pharmacy; only confirmed funds count as collected. Historical imported sales do not prove payment.</p></div></div><div class="nw-line-scroll"><table class="nx-payments-table"><thead><tr><th>Invoice / order</th><th>Payment terms</th><th>Methods received</th><th>Net collected</th><th>Pending cheques</th><th>Balance</th><th>Collection status</th></tr></thead><tbody>'+(visible.length?visible.map(row).join(''):'<tr><td colspan="7">No operational orders for this pharmacy.</td></tr>')+'</tbody></table></div></section>';
}

// Order-detail display uses the commercial projection for reps and only the
// single authorized finance account for management. No payment is inferred
// from Cash/Cheque terms, delivery or the displayed tax quote.
export function orderFinanceProjection(order,account){
 if(order?.status!=='posted'||!account||account.orderId!==order.id||account.invoiceRef!==order.invoiceRef)return null;
 if(![account.receivableFils,account.returnedFils,account.paidFils,account.refundFils,account.chequePendingFils].every(positiveWhole))return null;
 return {id:order.id,orderId:order.id,repId:order.repId,customerId:order.customerId,invoiceRef:account.invoiceRef,
  invoicedFils:account.receivableFils-account.returnedFils,collectedFils:account.paidFils-account.refundFils,pendingChequeFils:account.chequePendingFils,
  settlementType:['credit','cod','direct'].includes(account.settlementType)?account.settlementType:'unclassified'};
}
export function orderCollectionStatus(order,summary,actor){
 if(order?.status!=='posted')return {state:'unknown',status:'Not invoiced',detail:'Collection is recorded against the issued invoice, not the order payment terms.'};
 if(!summary||summary.orderId!==order.id||summary.repId!==order.repId||summary.customerId!==order.customerId||summary.invoiceRef!==order.invoiceRef||
  (actor?.repId&&actor.repId!==order.repId)||![summary.invoicedFils,summary.collectedFils,summary.pendingChequeFils].every(Number.isSafeInteger)||summary.pendingChequeFils<0)
  return {state:'unknown',status:'Collection not verified',detail:'No verified invoice balance is available. Do not assume paid or unpaid.'};
 const balance=summary.invoicedFils-summary.collectedFils;
 const settlement=({credit:'Credit · Receivables',cod:'Direct Payment',direct:'Direct Payment',unclassified:'Unclassified'})[summary.settlementType]||'Not available';
 const status=balance<0?'Customer credit':balance===0?(summary.pendingChequeFils>0?'No balance due · cheque pending':summary.invoicedFils===0?'Closed · no balance due':'Fully collected'):summary.pendingChequeFils>0?(summary.collectedFils>0?'Partly collected · cheque pending':'Not collected · cheque pending'):summary.collectedFils>0?'Partly collected':'Not collected';
 const state=balance<0?'settled':balance===0&&summary.pendingChequeFils===0?'settled':summary.collectedFils>0?'partial':summary.pendingChequeFils>0?'pending':'unpaid';
 return {state,status,settlement,netInvoice:summary.invoicedFils,collected:summary.collectedFils,pendingCheque:summary.pendingChequeFils,balance};
}
export function orderCollectionDetail({order,summary,actor,loading=false}){
 const c=orderCollectionStatus(order,summary,actor);
 const fields=Object.hasOwn(c,'balance')?[
  ['Net invoice',money(c.netInvoice)],['Confirmed collected',money(c.collected)],['Outstanding receivable',money(Math.max(0,c.balance))],
  ['Pending cheques',money(c.pendingCheque)],...(c.balance<0?[['Customer credit',money(-c.balance)]]:[])
 ]:[];
 const status=loading&&!fields.length&&order?.status==='posted'?'Checking invoice…':c.status;
 return '<div class="nw-collection-head"><div><span class="eyebrow">PAYMENT TRACKING</span><h3>Collection status</h3></div><span class="nw-collection-status" data-state="'+esc(c.state)+'">'+esc(status)+'</span></div>'+
 (fields.length?'<dl class="nw-collection-grid">'+fields.map(([k,v])=>'<div><dt>'+esc(k)+'</dt><dd>'+esc(v)+'</dd></div>').join('')+'</dl><p class="nw-collection-caption">Settlement: <strong>'+esc(c.settlement)+'</strong> · Pending cheques are not confirmed receipts. Invoice values only, separate from the calculated tax quote.</p>':
  '<p class="nw-collection-caption">'+esc(loading&&order?.status==='posted'?'Checking available invoice records.':c.detail)+'</p>');
}
