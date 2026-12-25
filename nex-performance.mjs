import {onlineSources,orderTotal,stockRows} from './order-model.mjs?v=8';
import {esc,today,jod,management,options,readLocal,writeLocal,cloudLive,putShared,loadForPage,positiveInt,fils,monthOK,field,submit,panel,heading,table} from './nex-field.mjs?v=1';
const FORECAST='nex-wellness.forecast.v1',TARGETS='nex-wellness.targets.v1';
function upsert(rows,row,keys){return [...rows.filter(x=>!keys.every(k=>x[k]===row[k])),row];}
export function recordForecast(rows,x,c){
 const customer=(c.customers||[]).find(p=>p.id===x.customerId&&p.repId===c.rep);
 const product=(c.products||[]).find(p=>p.id===x.productId),qty=positiveInt(x.qty,0,999999);
 if(!c.rep||!customer||!product||!monthOK(x.month)||qty===null)throw Error('Choose an assigned pharmacy, product, month and whole forecast quantity.');
 return upsert(rows,{rep:c.rep,customerId:customer.id,customerName:customer.name,productId:product.id,productName:product.name,month:x.month,qty},['rep','customerId','productId','month']);
}
export function recordTarget(rows,x,c){
 const sales=fils(x.sales),visits=positiveInt(x.visits,0,99999);
 if(!management(c)||!(c.reps||[]).some(r=>r.id===x.rep)||!monthOK(x.month)||sales===null||visits===null)throw Error('Choose a representative, month, sales target and visit target.');
 return upsert(rows,{rep:x.rep,month:x.month,sales,visits},['rep','month']);
}
export function repMetrics(c,visits,forecasts,targets,month){
 const reps=(c.reps||[]).filter(r=>management(c)||c.rep===r.id), by=new Map(reps.map(r=>[r.id,{rep:r.id,name:r.name,sales:0,visits:0,forecast:0,target:targets.find(t=>t.rep===r.id&&t.month===month)}]));
 for(const row of [...(c.salesRows||[]),...(c.postedRows||[])]){const x=by.get(row.repId);if(x&&row.date?.startsWith(month))x.sales+=Math.round(row.value*1000);}
 for(const row of visits){const x=by.get(row.rep);if(x&&!row.sample&&row.date?.startsWith(month))x.visits++;}
 for(const row of forecasts){const x=by.get(row.rep);if(x&&row.month===month)x.forecast+=row.qty;}
 return [...by.values()];
}
const select=(name,rows,placeholder,selected='')=>`<select required name="${name}">${options(rows,placeholder,selected)}</select>`;
const ratio=(a,b)=>b>0?(100*a/b).toFixed(1)+'%':'—';
export function mountPerformance(root,{context,visits,kind}){
 let month=today().slice(0,7),flash='';
 function render(){
  const c=context(), forecasts=readLocal(FORECAST),targets=readLocal(TARGETS),team=management(c), rows=repMetrics(c,visits(),forecasts,targets,month);
  const period=field('Reporting month',`<input data-sales-month type="month" value="${month}">`);
  let body='';
  if(kind==='forecast'){
   const list=forecasts.filter(f=>f.month===month&&(team||f.rep===c.rep));
   body=(c.rep?panel('Enter monthly forecast',`<form data-sales-form="forecast"><div class="nf-grid">${field('Month',`<input type="month" required name="month" value="${month}">`)}${field('Pharmacy',select('customerId',c.customers.filter(x=>x.repId===c.rep),'Assigned pharmacy'))}${field('Product',select('productId',c.products,'Choose product'))}${field('Expected sales units','<input name="qty" type="number" step="1" min="0" max="999999" required>')}</div>${submit('Save forecast')}</form>`):'')
    +panel('Forecast detail',period+table(['Representative','Pharmacy','Product','Expected quantities'],list.map(f=>[c.reps.find(r=>r.id===f.rep)?.name||f.rep,f.customerName,f.productName,f.qty])));
   root.innerHTML=`<div class="nf">${heading('Sales forecast','Forecast entered by representative, month, pharmacy and product. Actual sales are not changed.')}<p class="nf-feedback" role="status">${esc(flash)}</p>${body}</div>`;
  } else {
   const online=(c.orders?.orders||[]).filter(o=>o.source&&o.status==='posted'&&o.postedDate?.startsWith(month));
   body=(team?panel('Set monthly targets',`<form data-sales-form="target"><div class="nf-grid">${field('Month',`<input type="month" name="month" required value="${month}">`)}${field('Representative',select('rep',c.reps,'Choose representative'))}${field('Net sales target · JOD','<input name="sales" type="number" min="0" max="9999999" step="0.001" required>')}${field('Visit target','<input name="visits" type="number" min="0" max="99999" step="1" required>')}</div>${submit('Save targets')}</form>`):'')+panel('Monthly performance',period+
   table(['Representative','Actual net sales','Sales target','Sales attainment','Logged visits','Visit target','Visit attainment','Forecast units'],rows.map(x=>[x.name,jod(x.sales),x.target?jod(x.target.sales):'—',ratio(x.sales,x.target?.sales),x.visits,x.target?.visits??'—',ratio(x.visits,x.target?.visits),x.forecast])));
   if(team)body+=panel('Posted online sales by source',table(['Source','Orders','Value'],Object.entries(onlineSources).map(([id,name])=>{const f=online.filter(o=>o.source===id);return [name,f.length,jod(f.reduce((n,o)=>n+orderTotal(o),0))];})));
   root.innerHTML=`<div class="nf">${heading('Targets and performance','Track sales value and visits separately. Forecast is shown in units, not as booked sales.')}<p class="nf-feedback" role="status">${esc(flash)}</p>${body}</div>`;
  }
 }
 root.onchange=e=>{if(e.target.hasAttribute('data-sales-month')&&monthOK(e.target.value)){month=e.target.value;render();}};
 root.onsubmit=async e=>{const mode=e.target.dataset.salesForm;if(!mode)return;e.preventDefault();const x=Object.fromEntries(new FormData(e.target)),c=context(),btn=e.submitter;if(btn?.disabled)return;if(btn)btn.disabled=true;try{const key=mode==='forecast'?FORECAST:TARGETS;const rows=mode==='forecast'?recordForecast(readLocal(key),x,c):recordTarget(readLocal(key),x,c);if(cloudLive()){const r=rows.at(-1);const id=[r.rep,r.month,...(mode==='forecast'?[r.customerId,r.productId]:[])].join('__');await putShared(key,{...r,id,repId:r.rep});}else writeLocal(key,rows);month=x.month;flash=mode==='forecast'?'Forecast saved.':'Targets saved.';render();}catch(err){const s=root.querySelector('.nf-feedback');s.textContent=err.message;s.setAttribute('role','alert');}finally{if(btn)btn.disabled=false;}};
 loadForPage(root,[FORECAST,TARGETS,'nex-wellness.field-visits.v1'],render);
}
export function mountOnline(root,{context,save}){
 let selection='',editing=false,feedback='',busy=false,displayedVersion=null,quotes=new Map(),preserved=null;
 const sources=Object.entries(onlineSources).map(([id,name])=>({id,name}));
 function render(){
 const c=context(), canWrite=c.role==='supervisor',canApprove=c.role==='country';
 if(!management(c))return;
 const list=(c.orders?.orders||[]).filter(o=>o.source), current=list.find(o=>o.id===selection),old=editing?current:null;
 displayedVersion=current?.version??null;quotes=new Map(c.products.map(p=>[p.id,Math.round(p.price*1000)]));root.dataset.nxDirty='false';
 const available=new Map(stockRows(c.orders,c,{excludeId:old?.id}).map(x=>[x.id,x.available]));
 const form=canWrite?panel(old?'Edit online order':'Record online order',`<form data-online-form="record"><div class="nf-grid">
 ${field('Source',select('source',sources,'Choose source',old?.source))}
 ${field('Order reference',`<input name="reference" required maxlength="80" value="${esc(old?.reference)}">`)}
 ${field('Buyer name',`<input name="recipient" required maxlength="120" value="${esc(old?.recipient)}" dir="auto">`)}
 ${field('Payment method',`<select name="payment"><option value="cash">Cash</option><option value="cheque" ${old?.payment==='cheque'?'selected':''}>Cheque</option></select>`)}
 ${field('Cheque date (if cheque)',`<input type="date" name="chequeDate" value="${esc(old?.chequeDate)}">`)}
 </div><div class="nf-grid">${c.products.filter(p=>!cloudLive()||p.active!==false||old?.lines.some(l=>l.productId===p.id)).map(p=>{const l=old?.lines.find(x=>x.productId===p.id);return field(p.name+(p.active===false?' · Inactive — remove from draft':'')+' · '+jod(cloudLive()?quotes.get(p.id):l?.priceFils??Math.round(p.price*1000))+' · '+(available.get(p.id)||0)+' available',`<input type="number" name="sku_${esc(p.id)}" min="0" max="999" step="1" value="${esc(l?.qty)}" placeholder="0">`);}).join('')}</div>
 ${submit(old?'Save changes':'Record and send to GM')}</form>`):'';
 const detail=current?panel('Order '+current.id,`<p>${esc(onlineSources[current.source])} · ${esc(current.reference)} · ${esc(current.recipient)} · ${esc(current.status)} · ${jod(orderTotal(current))}</p><p>${esc(current.payment==='cheque'?'Cheque · '+current.chequeDate:'Cash')}</p>`+
 table(['Product','Quantity','Unit price','Line total'],current.lines.map(x=>[c.products.find(p=>p.id===x.productId)?.name||x.productId,x.qty,jod(x.priceFils),jod(x.qty*x.priceFils)]))+
 (current.status==='commercial'&&canApprove?`<form data-online-form="decision"><div class="nf-grid">${field('Reason for rejection','<input maxlength="240" name="reason">')}</div><div class="nf-tabs"><button class="button primary" name="verdict" value="approve" type="submit">${cloudLive()?'Approve order':'Approve and post'}</button><button name="verdict" value="reject" class="button ghost" type="submit">Reject</button></div></form>`:'')+
 (cloudLive()&&canApprove&&current.status==='approved'?`<form data-online-form="delivery"><p>Confirm only after goods have been delivered.</p><button class="button primary" name="verdict" value="deliver" type="submit">Confirm delivery</button></form><form data-online-form="decision">${field('Reason for rejection','<input name="reason" required maxlength="240">')}<button class="button ghost" name="verdict" value="reject" type="submit">Reject and release</button></form>`:'')+(cloudLive()&&canApprove&&current.status==='delivered'?`<form data-online-form="invoice">${field('Actual invoice reference','<input name="invoiceRef" required maxlength="120">')}<button class="button primary" type="submit">Post invoice</button></form>`:'')+
 (current.status==='commercial'&&canWrite?'<button class="button ghost" type="button" data-online-edit>Edit order</button>':'')+
 (current.history.at(-1)?.note?`<p class="nf-muted">${esc(current.history.at(-1).note)}</p>`:'')):'';
 root.innerHTML=`<div class="nf">${heading('Online orders','Enter Instagram and website orders manually. There is no automatic sync.')}<p class="nf-feedback" role="status">${esc(feedback)}</p>${form}
 ${panel('Order register',list.length?`<div class="nf-list">${list.map(o=>`<button type="button" class="nf-entry" data-online-id="${esc(o.id)}" aria-pressed="${o.id===selection}"><strong>${esc(o.recipient)} · ${esc(onlineSources[o.source])}</strong><small>${esc(o.reference)} · ${esc(o.status)} · ${jod(orderTotal(o))}</small></button>`).join('')}</div>`:'<p>No online orders yet.</p>')}${detail}</div>`;
 if(preserved){const f=root.querySelector('[data-online-form=record]');for(const el of f?.elements||[])if(el.name&&Object.hasOwn(preserved,el.name))el.value=preserved[el.name];preserved=null;root.dataset.nxDirty='true';}
 }
 root.oninput=()=>{root.dataset.nxDirty='true';};
 root.onchange=()=>{root.dataset.nxDirty='true';};
 root.onclick=e=>{if(busy)return;const b=e.target.closest('[data-online-id],[data-online-edit]');if(!b)return;if(b.dataset.onlineId){selection=b.dataset.onlineId;editing=false;}else editing=true;feedback='';render();};
 root.onsubmit=async e=>{const type=e.target.dataset.onlineForm;if(!type)return;e.preventDefault();if(busy)return;busy=true;const c=context(),o=c.orders.orders.find(x=>x.id===selection),x=Object.fromEntries(new FormData(e.target));try{if(cloudLive()){if(o&&o.version!==displayedVersion&&(type!=='record'||editing))throw Error('The order changed while you were reviewing it. Reopen the record before continuing.');if(type==='record'){const chosen=c.products.filter(p=>Number(x['sku_'+p.id]||0)>0);if(chosen.some(p=>p.active===false))throw Error('Remove inactive products before saving.');if(chosen.some(p=>quotes.get(p.id)!==Math.round(p.price*1000))){preserved=x;feedback='Trade prices changed. Review the new amounts and save again.';render();return;}}}const cmd=type==='record'?{...x,type:editing?'online-edit':'online-create',...(cloudLive()?{priceFils:Object.fromEntries(quotes)}:{}),id:editing?o?.id:undefined,version:editing?o?.version:undefined,lines:c.products.map(p=>({productId:p.id,qty:Number(x['sku_'+p.id]||0)})).filter(l=>l.qty>0)}:{type:type==='delivery'?'online-deliver':type==='invoice'?'online-post':e.submitter?.value==='reject'?'online-reject':'online-approve',id:o?.id,version:o?.version,reason:x.reason,invoiceRef:x.invoiceRef};const result=await save(cmd);selection=result.order.id;editing=false;feedback='Online order saved.';render();}catch(err){const s=root.querySelector('.nf-feedback');s.textContent=err.message;s.setAttribute('role','alert');}finally{busy=false;}};
 render();
}
