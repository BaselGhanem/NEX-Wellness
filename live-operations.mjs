// Management-only stock and operational finance surface, integrated into Stock.
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=n=>'JOD '+(Number(n||0)/1000).toFixed(3);
const field=(title,control)=>'<label class="nw-field"><span>'+esc(title)+'</span>'+control+'</label>';
const opt=(value,title)=>'<option value="'+esc(value)+'">'+esc(title)+'</option>';
const input=(name,type='text',extra='')=>'<input name="'+name+'" type="'+type+'" '+extra+'>';
const form=(kind,title,body)=>'<section class="nw-paper"><h2>'+esc(title)+'</h2><form data-live-op="'+kind+'" class="nf-grid">'+body+'<button class="button primary" type="submit">Save</button></form></section>';
const total=(a,k)=>a.reduce((n,x)=>n+Number(x[k]||0),0);
export function mountLiveOperations(host,{data,stockCommand,financeCommand,orderCommand,reload}){
 const cloud=globalThis.NexCloud;if(!cloud?.isLive()||cloud.identity()?.role!=='country'||!host)return;
 const productOptions=()=>data.products.map(p=>opt(p.id,p.name)).join('');
 let active='warehouse', busy=false, flash='', rows={stocks:[],ledger:[],accounts:[],finance:[],orders:[],private:[],visits:[]};
 const node=document.createElement('section');node.className='nw-studio nw-live-operations';host.append(node);
 async function refresh(){
  try {
   const [stocks,ledger,accounts,finance,orders,priv,visits]=await Promise.all(['inventoryPrivate','inventoryLedger','financeAccounts','financeLedger','orders','orderPrivate','visits'].map(c=>cloud.list(c,{})));
   rows={stocks,ledger,accounts,finance,orders,private:priv,visits};draw();
  }catch(e){flash=e.message||'Could not load operations.';draw();}
 }
 function draw(){
  if(!node.isConnected)return;
  const stock=active==='warehouse',accountOptions=()=>rows.accounts.map(a=>opt(a.orderId,a.orderId+' / '+a.invoiceRef)).join('');
  let body='';
  if(stock){
   body+=form('stock','Receive or count a batch',field('Movement','<select name="type">'+opt('opening','Opening inventory')+opt('receipt','Receipt')+opt('count','Count correction')+'</select>')+
     field('Product','<select name="productId" required>'+productOptions()+'</select>')+field('Batch / lot',input('lot','text','required maxlength="120"'))+field('Expiry',input('expiry','date','required'))+field('Quantity',input('qty','number','required min="0" step="1"'))+field('Actual unit cost (JOD)',input('cost','number','required min="0" step=".001"'))+field('Document / adjustment reason',input('reason','text','maxlength="240"')));
   const pending=rows.visits.filter(v=>v.sampleStockStatus==='pending'&&v.deliveredSample);
   body+=pending.length?form('sample','Pending sample stock issue',field('Visit and sample','<select name="visitId" required>'+pending.map(v=>opt(v.id,(v.customerName||v.customerId||v.id)+' / '+(v.deliveredSample.name||v.deliveredSample.productId)+' × '+v.deliveredSample.qty+' / '+v.date)).join('')+'</select>')):'<section class="nw-paper"><h2>Pending sample stock issue</h2><p>No pending samples.</p></section>';
   body+='<section class="nw-paper"><h2>Batch register</h2><div class="nw-line-scroll"><table><thead><tr><th>Product</th><th>Lot</th><th>Expiry</th><th>Remaining</th><th>Unit cost</th></tr></thead><tbody>'+rows.stocks.flatMap(s=>s.batches.map(b=>'<tr><td>'+esc(data.products.find(p=>p.id===s.productId)?.name||s.productId)+'</td><td>'+esc(b.lot)+'</td><td>'+esc(b.expiry)+'</td><td>'+esc(b.qty)+'</td><td>'+money(b.costFils)+'</td></tr>')).join('')+'</tbody></table></div></section>';
   body+='<section class="nw-paper"><h2>Latest inventory movements</h2><div class="nw-line-scroll"><table><thead><tr><th>Time</th><th>Product</th><th>Type</th><th>Units</th><th>Reference</th></tr></thead><tbody>'+rows.ledger.slice().sort((a,b)=>b.at.localeCompare(a.at)).slice(0,50).map(r=>'<tr><td>'+esc(r.at.slice(0,10))+'</td><td>'+esc(r.productId)+'</td><td>'+esc(r.kind)+'</td><td>'+esc(r.units)+'</td><td>'+esc(r.ref||r.note||r.lot)+'</td></tr>').join('')+'</tbody></table></div></section>';
  }else{
   const billed=total(rows.accounts,'receivableFils'),returns=total(rows.accounts,'returnedFils'),cogs=total(rows.accounts,'cogsFils')-total(rows.accounts,'returnedCostFils'),expenses=total(rows.finance.filter(r=>['expense','sample'].includes(r.kind)),'amountFils'),receivables=rows.accounts.reduce((n,a)=>n+Math.max(0,a.receivableFils-a.returnedFils-a.paidFils+a.refundFils),0);
   body+='<section class="nw-metrics">'+[['Net invoiced',billed-returns],['Receivables',receivables],['Gross profit',billed-returns-cogs],['Operational result',billed-returns-cogs-expenses]].map(([k,v])=>'<div><span>'+k+'</span><strong>'+money(v)+'</strong></div>').join('')+'</section>';
   body+=form('finance','Collection / cheque / customer refund',field('Invoice','<select name="orderId" required>'+accountOptions()+'</select>')+field('Action','<select name="type">'+['collect','clear-cheque','bounce-cheque','refund'].map(x=>opt(x,x)).join('')+'</select>')+field('Method','<select name="method">'+['cash','bank','cheque'].map(x=>opt(x,x)).join('')+'</select>')+field('Amount JOD',input('amount','number','required min=".001" step=".001"'))+field('Cheque or receipt reference',input('reference','text'))+field('Cheque due date',input('chequeDate','date'))+field('Note',input('note','text')));
   body+=form('expense','Record operating expense',field('Amount JOD',input('amount','number','required min=".001" step=".001"'))+field('Expense description',input('note','text','required maxlength="240"')));
   body+='<section class="nw-paper"><h2>Invoice balances</h2><div class="nw-line-scroll"><table><thead><tr><th>Invoice</th><th>Billed</th><th>Returns</th><th>Collected net</th><th>Pending cheques</th><th>Balance / credit</th></tr></thead><tbody>'+rows.accounts.map(a=>'<tr><td>'+esc(a.invoiceRef)+'</td><td>'+money(a.receivableFils)+'</td><td>'+money(a.returnedFils)+'</td><td>'+money(a.paidFils-a.refundFils)+'</td><td>'+money(a.chequePendingFils)+'</td><td>'+money(a.receivableFils-a.returnedFils-a.paidFils+a.refundFils)+'</td></tr>').join('')+'</tbody></table></div></section>';
   body+='<section class="nw-paper"><h2>Cheque register</h2><p>To clear or bounce a cheque, use its exact invoice, reference and amount in the movement form.</p><div class="nw-line-scroll"><table><thead><tr><th>Invoice</th><th>Reference</th><th>Due</th><th>Amount</th><th>Status</th></tr></thead><tbody>'+rows.accounts.flatMap(a=>(a.cheques||[]).map(c=>'<tr><td>'+esc(a.invoiceRef)+'</td><td>'+esc(c.reference)+'</td><td>'+esc(c.dueDate)+'</td><td>'+money(c.amountFils)+'</td><td>'+esc(c.status)+'</td></tr>')).join('')+'</tbody></table></div></section>';
   const returnOptions=rows.orders.filter(o=>o.status==='posted').flatMap(o=>(rows.private.find(x=>x.orderId===o.id)?.allocations||[]).map(a=>opt(JSON.stringify([o.id,o.version,a.productId,a.batchId]),o.invoiceRef+' / '+a.productId+' / '+a.lot+' ('+a.qty+' issued)'))).join('');
   body+=form('return','Return against original invoice',field('Issued batch','<select name="source" required>'+returnOptions+'</select>')+field('Paid units',input('qty','number','required min="0" step="1" value="0"'))+field('Bonus units',input('bonus','number','required min="0" step="1" value="0"'))+field('Disposition','<select name="disposition">'+opt('resalable','Resalable stock')+opt('damaged','Damaged / no restock')+'</select>')+field('Reason',input('reason','text','required maxlength="240"')));
   body+='<section class="nw-paper"><h2>Financial movements</h2><div class="nw-line-scroll"><table><thead><tr><th>Date</th><th>Kind</th><th>Order</th><th>Amount</th><th>Reference</th></tr></thead><tbody>'+rows.finance.slice().sort((a,b)=>b.at.localeCompare(a.at)).slice(0,100).map(r=>'<tr><td>'+esc(r.at.slice(0,10))+'</td><td>'+esc(r.kind)+'</td><td>'+esc(r.orderId||'')+'</td><td>'+money(r.amountFils)+'</td><td>'+esc(r.reference||r.note||'')+'</td></tr>').join('')+'</tbody></table></div><p>Internal operational result, not statutory accounts or e-invoicing.</p></section>';
  }
  node.innerHTML='<div class="nf-tabs"><button type="button" class="button '+(stock?'primary':'ghost')+'" data-op-tab="warehouse">Warehouse ledger</button><button type="button" class="button '+(!stock?'primary':'ghost')+'" data-op-tab="finance">Finance & returns</button></div><p role="status">'+esc(flash)+'</p>'+body;
 }
 node.addEventListener('click',e=>{const b=e.target.closest('[data-op-tab]');if(b&&!busy){active=b.dataset.opTab;draw();}});
 node.addEventListener('submit',async e=>{
  const f=e.target,k=f.dataset.liveOp;if(!k)return;e.preventDefault();if(busy)return;busy=true;flash='';
  const b=f.querySelector('button[type=submit]');b.disabled=true;
  try{
   const c=Object.fromEntries(new FormData(f)),amount=(x)=>{const v=Number(x);if(!/^\d+(\.\d{1,3})?$/.test(x)||!Number.isSafeInteger(Math.round(v*1000)))throw Error('Enter an amount in JOD with at most 3 decimals.');return Math.round(v*1000);};
   if(k==='sample')await stockCommand({type:'sample-issue',visitId:c.visitId});
   if(k==='stock')await stockCommand({...c,costFils:amount(c.cost)});
   if(k==='expense'||k==='finance')await financeCommand({...c,type:k==='expense'?'expense':c.type,amountFils:amount(c.amount)});
   if(k==='return'){const [id,version,productId,batchId]=JSON.parse(c.source);await orderCommand({...c,id,version,productId,batchId,type:'return-stock'});}
   flash='Saved to cloud.';await refresh();if(k==='stock'||k==='return'||k==='sample')await reload?.();
  }catch(error){flash=error.message;const p=node.querySelector('[role=status]');if(p)p.textContent=flash;}
  finally{busy=false;b.disabled=false;}
 });
 draw();void refresh();
}
