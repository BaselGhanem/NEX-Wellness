import {stockConsumptionPanel} from './nex-stock-consumption.mjs?v=2027010208';
import {tradeTaxTotals,TRADE_TAX_RATE} from './order-model.mjs?v=2027010208';
import {reconcileFacets} from './nex-filters.mjs?v=2027010208';
import {financeFacets} from './nex-finance.mjs?v=2027010208';
import {financePanel,encodeEvidence,verifyEvidence,settlementKind,settlementLabels,accountBalance} from './nex-finance.mjs?v=2027010208';
import {canReadScreen,canWriteScreen} from './nex-access.mjs?v=2027010208';
// Management-only stock and operational finance surface, integrated into Stock.
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=n=>'JOD '+(Number(n||0)/1000).toFixed(3);
const field=(title,control)=>'<label class="nw-field"><span>'+esc(title)+'</span>'+control+'</label>';
const opt=(value,title)=>'<option value="'+esc(value)+'">'+esc(title)+'</option>';
const input=(name,type='text',extra='')=>'<input name="'+name+'" type="'+type+'" '+extra+'>';
const form=(kind,title,body)=>'<section class="nw-paper"><h2>'+esc(title)+'</h2><form data-live-op="'+kind+'" class="nf-grid">'+body+'<button class="button primary" type="submit">Save</button></form></section>';
const total=(a,k)=>a.reduce((n,x)=>n+Number(x[k]||0),0);
const summaryStatuses=new Set(['approved','delivered','posted']);
const date=v=>{try{return v&&Number.isFinite(Date.parse(v))?new Intl.DateTimeFormat('en-GB',{dateStyle:'medium',timeZone:'Asia/Amman'}).format(new Date(v)):'';}catch{return ''; }};
export function internalOrderSummary(o,data){
 if(!summaryStatuses.has(o?.status))throw Error('Only approved, delivered or invoiced orders have an internal summary.');
 const customer=o.source?o.recipient:[...(data.entities||data.orderEntities||[]),...(data.customers||[])].find(c=>c.id===o.customerId)?.name||o.customerId;
 const products=new Map((data.products||[]).map(p=>[p.id,p.name]));
 const stage={approved:'Approved · stock reserved',delivered:'Delivered · awaiting invoice',posted:'Invoice recorded'}[o.status];
 const row=(key,value)=>value?'<div><small>'+esc(key)+'</small><strong>'+esc(value)+'</strong></div>':'';
 const lines=o.lines||[],ordered=lines.reduce((n,x)=>n+x.qty,0),bonus=lines.reduce((n,x)=>n+(x.bonus||0),0);
 const quote=tradeTaxTotals(lines.reduce((n,l)=>n+l.qty*l.priceFils,0));
 const returned=(o.returned||[]).reduce((a,r)=>{const x=a.get(r.productId)||[0,0];a.set(r.productId,[x[0]+r.qty,x[1]+r.bonus]);return a;},new Map());
 return '<!DOCTYPE html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>NEX · Internal order summary</title><style>@page{size:A4;margin:16mm}*{box-sizing:border-box}body{font:15px system-ui,sans-serif;color:#242128;max-width:850px;margin:28px auto;padding:20px}.brand{color:#9e3150;font-size:19px;letter-spacing:2px;font-weight:800}h1{font-size:28px;margin:10px 0 4px}p.notice{border-left:4px solid #9e3150;background:#fff4f5;padding:10px;font-size:13px}.grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px;margin:24px 0}.grid div{border-bottom:1px solid #ddd;padding:8px;overflow-wrap:anywhere}.grid small{display:block;color:#685d65}strong{display:block}table{border-collapse:collapse;width:100%;font-size:13px}thead{background:#f1e7eb}th,td{padding:9px;text-align:left;border-bottom:1px solid #ddd;overflow-wrap:anywhere}tfoot{font-weight:bold}button{padding:10px 20px;background:#9e3150;color:white;border:0;border-radius:8px;cursor:pointer}@media print{body{margin:0;padding:0}button{display:none}tr{break-inside:avoid}thead{display:table-header-group}}@media(max-width:600px){.grid{grid-template-columns:1fr}body{padding:10px}td,th{padding:6px}}</style><body><div class="brand">NEX WELLNESS</div><h1>Internal order summary</h1><p class="notice"><b>Internal record only — not a statutory tax invoice, e-invoice, or proof of payment.</b> Values are the quantities and agreed prices on the original order; returns are displayed separately. '+(!o.source?'Trade tax is a calculated quote only; recorded invoice and payment amounts are unchanged.':'')+'</p><button type="button" onclick="window.print()">Print / Save as PDF</button><div class="grid">'+row('Order reference',o.id)+row('Status',stage)+row('Customer',customer)+row('Customer ID',o.customerId)+row('Channel',o.source||'Trade')+row('External order reference',o.reference)+row('Order date',o.orderDate)+row('Recorded at',date(o.history?.[0]?.at))+row('Approved date',date(o.approvedAt))+row('Delivered date',date(o.deliveredAt))+row('Invoice date',o.postedDate)+row('Issued invoice reference',o.invoiceRef)+row('Payment terms',o.payment)+row('Cheque due',o.payment==='cheque'?o.chequeDate:'')+'</div><table><thead><tr><th>Product</th><th>Paid qty</th><th>Bonus</th><th>Returned (paid + bonus)</th><th>Unit JOD</th><th>Line JOD</th></tr></thead><tbody>'+lines.map(l=>'<tr><td>'+esc(products.get(l.productId)||l.productId)+'</td><td>'+esc(l.qty)+'</td><td>'+esc(l.bonus||0)+'</td><td>'+esc((returned.get(l.productId)||[0,0]).join(' + '))+'</td><td>'+esc(money(l.priceFils))+'</td><td>'+esc(money(l.qty*l.priceFils))+'</td></tr>').join('')+'</tbody><tfoot><tr><td>Original order total'+(!o.source?' before tax':'')+'</td><td>'+ordered+'</td><td>'+bonus+'</td><td></td><td></td><td>'+money(quote.subtotalFils)+'</td></tr>'+(!o.source?'<tr><td colspan="5">Tax ('+TRADE_TAX_RATE+'%)</td><td>'+money(quote.taxFils)+'</td></tr><tr><td colspan="5">Calculated total incl. tax</td><td>'+money(quote.totalWithTaxFils)+'</td></tr>':'')+'</tfoot></table><p>Internal use. No payment or fiscal document is issued by printing this page.</p></body></html>';
}
const download=(blob,name,preview=false)=>{
 const uri=URL.createObjectURL(blob),a=document.createElement('a');a.href=uri;
 if(preview){a.target='_blank';a.rel='noopener noreferrer';}else a.download=name;
 document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(uri),120000);
};
export function printInternalOrderSummary(order,data){download(new Blob([internalOrderSummary(order,data)],{type:'text/html;charset=utf-8'}),'NEX-order-summary.html',true);}
export function csvTable(headers,records){
 const cell=v=>{
  if(typeof v==='number')return Number.isFinite(v)?String(v):'';
  let t=String(v??'');if(/^\s*[=+@-]/.test(t)||/^[\t\r\n]/.test(t))t="'"+t;
  return '"'+t.replaceAll('"','""')+'"';
 };
 return '\ufeff'+[headers,...records].map(row=>row.map(cell).join(',')).join('\r\n')+'\r\n';
}
export function operationalCSV(kind,rows){
 const toJod=n=>Number(n||0)/1000;
 if(kind==='batches')return csvTable(['Product ID','Lot','Expiry','Remaining units','Unit cost JOD','Lot value JOD'],rows.stocks.flatMap(s=>s.batches.map(b=>[s.productId,b.lot,b.expiry,b.qty,toJod(b.costFils),toJod(b.qty*b.costFils)])));
 if(kind==='stock'){
  const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Amman',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
  return csvTable(['Product ID','On hand units','Unexpired units','Reserved units','Unreserved unexpired units','Book inventory value JOD'],rows.stocks.map(s=>{const onHand=s.batches.reduce((n,b)=>n+b.qty,0),unexpired=s.batches.filter(b=>b.expiry>=today).reduce((n,b)=>n+b.qty,0);return [s.productId,onHand,unexpired,s.reserved,Math.max(0,unexpired-s.reserved),toJod(s.batches.reduce((n,b)=>n+b.qty*b.costFils,0))]}));
 }
 if(kind==='inventory')return csvTable(['Time','SKU','Movement','Units','Lot','Order / visit / gift reference','Recorded cost JOD','Note'],rows.ledger.map(r=>[r.effectiveDate||r.at,r.productId,r.kind,r.units??0,r.lot,r.ref,r.costFils==null?'':toJod(r.costFils),r.note]));
 if(kind==='finance')return csvTable(['Time','Effective date','Type','Order','Visit','Gift','Amount JOD','Cost JOD','Method','Reference','Note'],rows.finance.map(r=>[r.at,r.effectiveDate||'',r.kind,r.orderId,r.visitId,r.giftId,toJod(r.amountFils),r.costFils==null?'':toJod(r.costFils),r.method,r.reference,r.note]));
 if(kind==='accounts')return csvTable(['Order','Invoice reference','Settlement category','Payment due','Waybill / terms reference','Original value JOD','Returns JOD','Collected JOD','Refund JOD','Pending cheques JOD','Balance JOD','Cost JOD','Returned cost JOD'],rows.accounts.map(a=>[a.orderId,a.invoiceRef,settlementLabels[settlementKind(a)],a.dueDate||'',a.settlementReference||'',toJod(a.receivableFils),toJod(a.returnedFils),toJod(a.paidFils),toJod(a.refundFils),toJod(a.chequePendingFils),toJod(accountBalance(a)),toJod(a.cogsFils),toJod(a.returnedCostFils)]));
 throw Error('Unknown export.');
}

export function mountLiveOperations(host,{data,stockCommand,financeCommand,orderCommand,reload,initial='warehouse',standalone=false,allowEvidence=true}){
 const cloud=globalThis.NexCloud,actor=cloud?.identity(),gm=actor?.role==='country',stockRead=canReadScreen(actor,'stock'),financeRead=canReadScreen(actor,'finance'),mayEdit=canWriteScreen(actor,'stock'),mayFinanceEdit=canWriteScreen(actor,'finance');if(!cloud?.isLive()||!['country','supervisor'].includes(actor?.role)||!host||(initial==='finance'?!financeRead:!stockRead))return;
 const productOptions=()=>data.products.map(p=>opt(p.id,p.name)).join('');
 let active=initial, busy=false, flash='', filter='all', financeExtra={}, search='', editingBatch=null, rows={stocks:[],ledger:[],accounts:[],finance:[],orders:[],private:[],visits:[],gifts:[],documents:[]};
 const node=document.createElement('section');node.className='nw-studio nw-live-operations';host.append(node);
 async function refresh(){
  try {
   const useStock=stockRead&&(!standalone||initial==='warehouse'),useFinance=financeRead&&(!standalone||initial==='finance');
   const allowed=[useStock,useStock,useFinance,useFinance,useFinance,useFinance&&gm,useStock&&gm,useStock&&gm];
   const [stocks,ledger,accounts,finance,orders,priv,visits,gifts]=await Promise.all(['inventoryPrivate','inventoryLedger','financeAccounts','financeLedger','orders','orderPrivate','visits','gifts'].map((c,i)=>allowed[i]?cloud.list(c,{}):Promise.resolve([])));
   let documents=[];if(useFinance){try{documents=await cloud.list('financeDocuments',{});}catch(e){flash='Private evidence register unavailable: '+e.message;}}
   rows={stocks,ledger,accounts,finance,orders,private:priv,visits,gifts,documents};draw();
  }catch(e){flash=e.message||'Could not load operations.';draw();}
 }
 function draw(){
  if(!node.isConnected)return;
  const stock=active==='warehouse',accountOptions=()=>rows.accounts.map(a=>opt(a.orderId,a.orderId+' / '+a.invoiceRef)).join('');
  let body=stock?'<div class="nf-tabs"><button type="button" class="button ghost" data-op-export="stock">Export stock balances CSV</button><button type="button" class="button ghost" data-op-export="batches">Export batches CSV</button><button type="button" class="button ghost" data-op-export="inventory">Export inventory ledger CSV</button></div>':'<div class="nf-tabs"><button type="button" class="button ghost" data-op-export="finance">Export finance ledger CSV</button><button type="button" class="button ghost" data-op-export="accounts">Export invoice balances CSV</button></div>';
  if(stock){
   body+=stockConsumptionPanel({products:data.products,sales:data.rows||[],stocks:rows.stocks,ledger:rows.ledger,salesAvailable:cloud.readAllowed?.('sales')??true,asOf:data.asOf});
   body+=mayEdit?form('stock','Receive or count a batch',field('Movement','<select name="type">'+opt('opening','Opening inventory')+opt('receipt','Receipt')+opt('count','Count correction')+'</select>')+
     field('Product','<select name="productId" required>'+productOptions()+'</select>')+field('Batch / lot',input('lot','text','required maxlength="120"'))+field('Expiry',input('expiry','date','required'))+field('Effective date',input('effectiveDate','date','required value="'+new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Amman',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date())+'"'))+field('Quantity (count = physical total)',input('qty','number','required min="0" step="1"'))+field('Actual unit cost (JOD)',input('cost','number','required min="0" step=".001"'))+field('Document / adjustment reason',input('reason','text','required maxlength="240"'))+'<div class="nx-stock-edit-context" data-stock-edit-context hidden><div><strong>Correct recorded batch quantity</strong><p>Enter the corrected total for this batch. The original movement stays in the ledger.</p><span data-stock-edit-current></span></div><button class="button ghost" type="button" data-stock-edit-cancel>Cancel edit</button></div>'):'<section class="nw-paper"><h2>Warehouse access · view only</h2><p>The GM controls permissions to receive and adjust physical counts.</p></section>';
   const pending=rows.visits.filter(v=>v.sampleStockStatus==='pending'&&v.deliveredSample);
   if(gm)body+=pending.length?form('sample','Pending sample stock issue',field('Visit and sample','<select name="visitId" required>'+pending.map(v=>opt(v.id,(v.customerName||v.customerId||v.id)+' / '+(v.deliveredSample.name||v.deliveredSample.productId)+' × '+v.deliveredSample.qty+' / '+v.date)).join('')+'</select>')):'<section class="nw-paper"><h2>Pending sample stock issue</h2><p>No pending samples.</p></section>';
   const pendingGifts=rows.gifts.filter(g=>g.giftKind==='product'&&g.stockStatus==='pending');
   if(gm)body+=pendingGifts.length?form('gift','Pending product gift stock issue',field('Recipient and gift','<select name="giftId" required>'+pendingGifts.map(g=>opt(g.id,(g.recipient||g.id)+' / '+g.name+' × '+g.qty+' / '+g.date)).join('')+'</select>')):'<section class="nw-paper"><h2>Pending product gift stock issue</h2><p>No pending product gifts.</p></section>';
   body+='<section class="nw-paper"><h2>Batch register</h2><div class="nw-line-scroll"><table class="nx-stock-batch-table"><thead><tr><th>Product</th><th>Lot</th><th>Expiry</th><th>Remaining</th><th>Unit cost</th>'+(mayEdit?'<th>Action</th>':'')+'</tr></thead><tbody>'+rows.stocks.flatMap(s=>s.batches.map(b=>'<tr><td data-label="Product">'+esc(data.products.find(p=>p.id===s.productId)?.name||s.productId)+'</td><td data-label="Lot">'+esc(b.lot)+'</td><td data-label="Expiry">'+esc(b.expiry)+'</td><td data-label="Remaining">'+esc(b.qty)+'</td><td data-label="Unit cost">'+money(b.costFils)+'</td>'+(mayEdit?'<td data-label="Action"><button class="button ghost nx-stock-edit-button" type="button" data-stock-edit="'+esc(s.productId)+'" data-stock-batch="'+esc(b.id)+'">Edit quantity</button></td>':'')+'</tr>')).join('')+'</tbody></table></div></section>';
   body+='<section class="nw-paper"><h2>Latest inventory movements</h2><div class="nw-line-scroll"><table><thead><tr><th>Effective date</th><th>Recorded</th><th>Product</th><th>Type</th><th>Units / difference</th><th>Before → after</th><th>Reference / reason</th>'+(mayEdit?'<th>Action</th>':'')+'</tr></thead><tbody>'+rows.ledger.slice().sort((a,b)=>b.at.localeCompare(a.at)).slice(0,50).map(r=>'<tr><td>'+esc(r.effectiveDate||r.at.slice(0,10))+'</td><td>'+esc(r.at.slice(0,10))+'</td><td>'+esc(r.productId)+'</td><td>'+esc(r.kind)+'</td><td>'+esc(r.units)+'</td><td>'+esc(r.beforeQty==null?'—':r.beforeQty+' → '+r.afterQty)+'</td><td>'+esc(r.ref||r.note||r.lot)+'</td>'+(mayEdit?'<td>'+(r.batchId&&rows.stocks.some(s=>s.productId===r.productId&&s.batches.some(b=>b.id===r.batchId))?'<button class="button ghost nx-stock-edit-button" type="button" data-stock-edit="'+esc(r.productId)+'" data-stock-batch="'+esc(r.batchId)+'">Correct count</button>':'')+'</td>':'')+'</tr>').join('')+'</tbody></table></div></section>';
  }else{
   if(standalone)body='<header class="nx-finance-hero"><span class="eyebrow">NEX WELLNESS / FINANCIAL OPERATIONS</span><h1>Finance &amp; collections</h1><p>Invoice balances, confirmed payments and settlement activity.</p></header>'+body;
   const billed=total(rows.accounts,'receivableFils'),returns=total(rows.accounts,'returnedFils'),cogs=total(rows.accounts,'cogsFils')-total(rows.accounts,'returnedCostFils'),expenses=total(rows.finance.filter(r=>['expense','sample','gift'].includes(r.kind)),'amountFils'),receivables=rows.accounts.reduce((n,a)=>n+Math.max(0,a.receivableFils-a.returnedFils-a.paidFils+a.refundFils),0);
   body+='<section class="nw-metrics">'+[['Net invoiced',billed-returns],['Receivables',receivables],['Gross profit',billed-returns-cogs],['Operational result',billed-returns-cogs-expenses]].map(([k,v])=>'<div><span>'+k+'</span><strong>'+money(v)+'</strong></div>').join('')+'</section>';
   body+=financePanel(rows,data,{filter,search,extra:financeExtra,mayEdit:mayFinanceEdit,allowEvidence});
   if(!mayFinanceEdit)body+='<section class="nw-paper"><h2>Finance access · view only</h2><p>Collection, classification and evidence upload are disabled.</p></section>';
   if(mayFinanceEdit)body+='<section class="nw-paper nx-finance-sync"><h2>Sync pharmacy collection visibility</h2><p>Rebuild only missing representative-safe invoice and receipt summaries from existing finance records. This does not create collections or alter original invoices.</p><button class="button ghost" type="button" data-pharmacy-sync>Sync confirmed records</button></section>';
   if(mayFinanceEdit)body+=form('expense','Record operating expense',field('Amount JOD',input('amount','number','required min=".001" step=".001"'))+field('Expense description',input('note','text','required maxlength="240"')));
   body+='<section class="nw-paper"><h2>Cheque register</h2><p>To clear or bounce a cheque, use its exact invoice, reference and amount in the movement form.</p><div class="nw-line-scroll"><table><thead><tr><th>Invoice</th><th>Reference</th><th>Due</th><th>Amount</th><th>Status</th></tr></thead><tbody>'+rows.accounts.flatMap(a=>(a.cheques||[]).map(c=>'<tr><td>'+esc(a.invoiceRef)+'</td><td>'+esc(c.reference)+'</td><td>'+esc(c.dueDate)+'</td><td>'+money(c.amountFils)+'</td><td>'+esc(c.status)+'</td></tr>')).join('')+'</tbody></table></div></section>';
   body+='<section class="nw-paper"><h2>Internal order summaries</h2><p>Approved, delivered and invoiced orders. Internal documents, not statutory invoices.</p><div class="nw-line-scroll"><table><thead><tr><th>Order</th><th>Status</th><th>Reference</th><th>Document</th></tr></thead><tbody>'+rows.orders.filter(o=>summaryStatuses.has(o.status)).map(o=>'<tr><td>'+esc(o.id)+'</td><td>'+esc(o.status)+'</td><td>'+esc(o.invoiceRef||o.reference||'')+'</td><td><button type="button" class="button ghost" data-op-print="'+esc(o.id)+'">Print summary</button></td></tr>').join('')+'</tbody></table></div></section>';
   const returnOptions=rows.orders.filter(o=>o.status==='posted').flatMap(o=>(rows.private.find(x=>x.orderId===o.id)?.allocations||[]).map(a=>opt(JSON.stringify([o.id,o.version,a.productId,a.batchId]),o.invoiceRef+' / '+a.productId+' / '+a.lot+' ('+a.qty+' issued)'))).join('');
   if(gm&&mayFinanceEdit)body+=form('return','Return against original invoice',field('Issued batch','<select name="source" required>'+returnOptions+'</select>')+field('Paid units',input('qty','number','required min="0" step="1" value="0"'))+field('Bonus units',input('bonus','number','required min="0" step="1" value="0"'))+field('Disposition','<select name="disposition">'+opt('resalable','Resalable stock')+opt('damaged','Damaged / no restock')+'</select>')+field('Reason',input('reason','text','required maxlength="240"')));
   body+='<section class="nw-paper"><h2>Financial movements</h2><div class="nw-line-scroll"><table><thead><tr><th>Date</th><th>Kind</th><th>Order</th><th>Amount</th><th>Reference</th></tr></thead><tbody>'+rows.finance.slice().sort((a,b)=>b.at.localeCompare(a.at)).slice(0,100).map(r=>'<tr><td>'+esc(r.at.slice(0,10))+'</td><td>'+esc(r.kind)+'</td><td>'+esc(r.orderId||'')+'</td><td>'+money(r.amountFils)+'</td><td>'+esc(r.reference||r.giftId||r.visitId||r.note||'')+'</td></tr>').join('')+'</tbody></table></div><p>Internal operational result, not statutory accounts or e-invoicing.</p></section>';
  }
  node.innerHTML=(standalone?'':'<div class="nf-tabs">'+(stockRead?'<button type="button" class="button '+(stock?'primary':'ghost')+'" data-op-tab="warehouse">Warehouse ledger</button>':'')+(financeRead?'<button type="button" class="button '+(!stock?'primary':'ghost')+'" data-op-tab="finance">Finance & returns</button>':'')+'</div>')+'<p role="status">'+esc(flash)+'</p>'+body;
 }
 node.addEventListener('change',e=>{
  if(e.target.matches('[data-finance-filter],[data-finance-facet]')){
   const k=e.target.matches('[data-finance-filter]')?'category':e.target.dataset.financeFacet,value=e.target.value==='all'?'':e.target.value;
   const next=reconcileFacets(rows.accounts,financeFacets(rows,data,new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Amman',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date())),{...financeExtra,category:filter==='all'?'':filter},{[k]:value});
   filter=next.category||'all';financeExtra=Object.fromEntries(Object.entries(next).filter(([k])=>k!=='category'));draw();
  }
  if(e.target.matches('[data-finance-search]')){search=e.target.value;draw();}
  if(e.target.matches('[data-live-op=classify] [name=orderId]')){const f=e.target.form,a=rows.accounts.find(x=>x.orderId===e.target.value);f.elements.settlementType.value=settlementKind(a)==='cod'?'direct':settlementKind(a);f.elements.dueDate.value=a?.dueDate||'';f.elements.settlementReference.value=a?.settlementReference||'';}
  if(e.target.matches('[data-live-op=attach] [name=kind],[data-live-op=attach] [name=orderId]')){
   const f=e.target.form,m=f.elements.movementId,order=f.elements.orderId.value,voucher=f.elements.kind.value==='voucher';
   m.required=voucher;m.disabled=!voucher||!order;m.value='';
   if(!m.dataset.allOptions)m.dataset.allOptions=m.innerHTML;
   const tmp=document.createElement('select');tmp.innerHTML=m.dataset.allOptions;
   m.innerHTML='<option value="">'+(voucher?'Choose recorded movement':'Not applicable')+'</option>'+[...tmp.options].filter(o=>o.dataset.invoiceOrder===order&&voucher&&order).map(o=>o.outerHTML).join('');
  }
 });
 node.addEventListener('click',async e=>{
  if(busy)return;
  const edit=e.target.closest('[data-stock-edit],[data-stock-edit-cancel]');
  if(edit){if(!mayEdit||cloud.previewing?.())return;const f=node.querySelector('[data-live-op=stock]');if(!f)return;
   if(edit.hasAttribute('data-stock-edit-cancel')){editingBatch=null;draw();return;}
   const stock=rows.stocks.find(s=>s.productId===edit.dataset.stockEdit),batch=stock?.batches.find(b=>b.id===edit.dataset.stockBatch);
   if(!batch)return;
   editingBatch={productId:stock.productId,id:batch.id,lot:batch.lot,expiry:batch.expiry,cost:batch.costFils/1000,qty:batch.qty};
   f.classList.add('is-stock-editing');f.closest('section')?.querySelector('h2')?.replaceChildren('Edit batch quantity');f.elements.type.value='count';f.elements.type.disabled=true;f.elements.productId.value=stock.productId;f.elements.productId.disabled=true;
   f.elements.lot.value=batch.lot;f.elements.lot.readOnly=true;f.elements.expiry.value=batch.expiry;f.elements.expiry.readOnly=true;
   f.elements.cost.value=String(batch.costFils/1000);f.elements.cost.readOnly=true;f.elements.qty.value=String(batch.qty);f.elements.reason.value='';
   f.elements.effectiveDate.value=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Amman',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
   const panel=f.querySelector('[data-stock-edit-context]');panel.hidden=false;panel.querySelector('[data-stock-edit-current]').textContent=(data.products.find(p=>p.id===stock.productId)?.name||stock.productId)+' · Lot '+batch.lot+' · Expiry '+batch.expiry+' · Current: '+batch.qty+' units · '+money(batch.costFils)+' / unit';
   f.querySelector('button[type=submit]').textContent='Save correction';f.elements.qty.focus({preventScroll:true});f.closest('section').scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});return;
  }
  const b=e.target.closest('[data-op-tab],[data-op-export],[data-op-print],[data-finance-download],[data-pharmacy-sync]');if(!b)return;
  if(b.dataset.opTab){if(standalone||(b.dataset.opTab==='finance'?!financeRead:!stockRead))return;active=b.dataset.opTab;draw();}
  if(b.dataset.opExport){const kind=b.dataset.opExport;download(new Blob([operationalCSV(kind,rows)],{type:'text/csv;charset=utf-8'}),'NEX-'+kind+'-'+new Date().toISOString().slice(0,10)+'.csv');}
  if(b.dataset.opPrint){const o=rows.orders.find(x=>x.id===b.dataset.opPrint);if(o)printInternalOrderSummary(o,data);}
  if(b.hasAttribute('data-pharmacy-sync')&&mayFinanceEdit&&!cloud.previewing?.()){
   busy=true;b.disabled=true;
   try{const r=await financeCommand({type:'sync-pharmacy-collections'});flash='Synced '+r.summaries+' invoice summaries and '+r.movements+' actual collection records.';await refresh();}
   catch(error){flash=error.message;const p=node.querySelector('[role=status]');if(p)p.textContent=flash;}
   finally{busy=false;b.disabled=false;}
  }
  if(b.dataset.financeDownload&&financeRead&&!cloud.previewing?.()){
   busy=true;b.disabled=true;
   try{const meta=rows.documents.find(x=>x.id===b.dataset.financeDownload);if(!meta)throw Error('Document metadata not found.');const saved=await cloud.get('financeDocumentFiles',meta.id);const bytes=await verifyEvidence(saved,meta);download(new Blob([bytes],{type:meta.mime}),meta.name);}
   catch(error){flash=error.message;const p=node.querySelector('[role=status]');if(p)p.textContent=flash;}
   finally{busy=false;b.disabled=false;}
  }
 });
 node.addEventListener('submit',async e=>{
  const f=e.target,k=f.dataset.liveOp;if(!k)return;e.preventDefault();if(busy||cloud.previewing?.()||(k==='stock'?!mayEdit:['return','sample','gift'].includes(k)?!gm:!mayFinanceEdit))return;busy=true;flash='';
  const b=f.querySelector('button[type=submit]');b.disabled=true;
  try{
   const c=Object.fromEntries(new FormData(f)),amount=(x)=>{const v=Number(x);if(!/^\d+(\.\d{1,3})?$/.test(x)||!Number.isSafeInteger(Math.round(v*1000)))throw Error('Enter an amount in JOD with at most 3 decimals.');return Math.round(v*1000);};
   if(k==='sample')await stockCommand({type:'sample-issue',visitId:c.visitId});
   if(k==='gift'){if(!confirm('Confirm the selected gift leaves inventory now?'))return;await stockCommand({type:'gift-issue',giftId:c.giftId});}
   if(k==='stock'){
    const scoped=editingBatch?{type:'count',productId:editingBatch.productId,lot:editingBatch.lot,expiry:editingBatch.expiry,cost:String(editingBatch.cost),expectedQty:editingBatch.qty}:{};
    await stockCommand({...c,...scoped,costFils:amount(scoped.cost??c.cost)});editingBatch=null;
   }
   if(k==='expense'||k==='finance')await financeCommand({...c,type:k==='expense'?'expense':c.type,amountFils:amount(c.amount)});
   if(k==='classify')await financeCommand({...c,type:'classify'});
   if(k==='attach'){const file=await encodeEvidence(f.elements.document.files?.[0]);await financeCommand({type:'attach',orderId:c.orderId,kind:c.kind,movementId:c.kind==='invoice'?'':c.movementId,file});}
   if(k==='return'){const [id,version,productId,batchId]=JSON.parse(c.source);await orderCommand({...c,id,version,productId,batchId,type:'return-stock'});}
   flash='Saved to cloud.';await refresh();if(k==='stock'||k==='return'||k==='sample'||k==='gift')await reload?.();
  }catch(error){flash=error.message;const p=node.querySelector('[role=status]');if(p)p.textContent=flash;}
  finally{busy=false;b.disabled=false;}
 });
 draw();void refresh();
}
