export const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const stockKey='nex-wellness.gifts.v1';
export const today=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Amman',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
export const jod=f=>'JOD '+(f/1000).toFixed(3);
export const roleOwner=c=>c.rep||(c.role==='supervisor'?'CRM-SUPERVISOR':c.role==='country'?'CRM-GM':'');
export const management=c=>['supervisor','country'].includes(c.role);
export const options=(a,placeholder='Select',selected='')=>`<option value="">${esc(placeholder)}</option>`+a.map(x=>`<option value="${esc(x.id)}" ${x.id===selected?'selected':''}>${esc(x.name)}</option>`).join('');
const cloudKeys=Object.freeze({'nex-wellness.gifts.v1':'gifts','nex-wellness.field-visits.v1':'visits','nex-wellness.forecast.v1':'forecasts','nex-wellness.targets.v1':'targets','nex-wellness.leaves.v1':'leaves','nex-wellness.payroll.v1':'payroll','nex-wellness.leave-balances.v1':'leaveBalances'});
export const cloudLive=()=>globalThis.NexCloud?.isLive()===true;
const cache=new Map();
const cloudId=()=>globalThis.NexCloud?.identity();
const cacheKey=key=>{const id=cloudId();if(!id?.uid)throw Error('Sign in to reload shared data.');return id.uid+'|'+id.role+'|'+key};
const gm=id=>['country','gm'].includes(id.role);
const manager=id=>gm(id)||id.role==='supervisor';
export const readLocal=(key,storage=globalThis.localStorage)=>{if(cloudLive())return cache.get(cacheKey(key))||[];try{const a=JSON.parse(storage?.getItem(key)||'[]');return Array.isArray(a)?a:[]}catch{return[]}};
export const writeLocal=(key,rows,storage=globalThis.localStorage)=>{if(cloudLive())throw Error('Cloud records must be saved individually.');storage.setItem(key,JSON.stringify(rows));};
function sharedQuery(key){const id=cloudId(),tag=cacheKey(key),col=cloudKeys[key];if(!col)throw Error('Unknown shared record type.');const hr=['leaves','payroll','leaveBalances'].includes(col);const opts=hr?(gm(id)?{}:{ownerField:'employeeUid',ownerValue:id.uid,...(col==='payroll'?{filters:{status:'final'}}:{})}):(manager(id)?{}:{ownerField:'repId',ownerValue:id.rep});return {tag,col,opts}}
export async function loadShared(key){
 if(!cloudLive())return;
 const {tag,col,opts}=sharedQuery(key);
 const rows=await globalThis.NexCloud.list(col,opts);
 if(cacheKey(key)!==tag)throw Error('Your session changed; reopen this page.');
 cache.set(tag,rows);
}
export async function putShared(key,row){
 const col=cloudKeys[key],tag=cacheKey(key);if(!col||!row.id)throw Error('Missing cloud record identity.');
 await globalThis.NexCloud.put(col,row.id,row);
 if(cacheKey(key)!==tag)throw Error('Your session changed; reopen this page.');
 const rows=cache.get(tag)||[];cache.set(tag,[...rows.filter(x=>x.id!==row.id),row]);
}
export function cloudRowsError(root,err){if(!root.isConnected)return;const status=root.querySelector('.nf-feedback,[data-nxcrm-announcement]');if(status){status.textContent='Cloud: '+err.message;status.setAttribute('role','alert');}else root.innerHTML='<div role="alert">'+esc('Cloud: '+err.message)+'</div>'}
export function loadForPage(root,keys,render){
 if(!cloudLive()){render();return;}
 root.innerHTML='<p role="status">Loading secure cloud data…</p>';
 Promise.all(keys.map(loadShared)).then(()=>{
  if(!root.isConnected)return;render();
  if(!globalThis.NexCloud.watch||typeof MutationObserver==='undefined')return;
  let dirty=false,stopped=false,scheduled=false;const subs=[];
  const mark=e=>{if(e.target.closest?.('form'))dirty=true;};
  root.addEventListener('input',mark);root.addEventListener('change',mark);
  const stop=()=>{if(stopped)return;stopped=true;for(const u of subs)u?.();observer.disconnect();root.removeEventListener('input',mark);root.removeEventListener('change',mark);};
  const observer=new MutationObserver(()=>{if(!root.isConnected)stop()});
  observer.observe(document.body,{childList:true,subtree:true});
  const refresh=()=>{if(stopped||!root.isConnected)return;if(scheduled)return;scheduled=true;queueMicrotask(()=>{scheduled=false;if(stopped||!root.isConnected)return;if(!dirty&&!root.contains(document.activeElement)){render();return;}if(root.querySelector('[data-nx-cloud-refresh]'))return;const b=document.createElement('button');b.type='button';b.className='button ghost';b.dataset.nxCloudRefresh='1';b.textContent='Shared records changed — refresh view';b.onclick=()=>{if(dirty&&!confirm('Refresh the view? Unsaved form entries will be discarded.'))return;dirty=false;render();};root.prepend(b);});};
  for(const key of keys){const {tag,col,opts}=sharedQuery(key);subs.push(globalThis.NexCloud.watch(col,rows=>{if(stopped||!root.isConnected){stop();return;}try{if(cacheKey(key)!==tag){stop();return;}const before=JSON.stringify(cache.get(tag)||[]);cache.set(tag,rows);if(before!==JSON.stringify(rows))refresh();}catch{stop()}},{...opts,onError:err=>cloudRowsError(root,err)}));}
 }).catch(err=>cloudRowsError(root,err));
}
export const positiveInt=(v,min=1,max=9999)=>/^\d+$/.test(String(v))&&Number(v)>=min&&Number(v)<=max?Number(v):null;
export const fils=(v,{allowZero=true}={})=>/^\d{1,7}(\.\d{1,3})?$/.test(String(v))&&(allowZero||Number(v)>0)?Math.round(Number(v)*1000):null;
export const monthOK=m=>/^20\d{2}-(0[1-9]|1[0-2])$/.test(m);
export const dayOK=d=>/^20\d{2}-\d\d-\d\d$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d+'T00:00:00Z').toISOString().slice(0,10)===d;
const clean=(v,n=120)=>String(v??'').trim().slice(0,n);
export function pharmacySales(ctx,customerId){
 const products=new Map((ctx.products||[]).map(x=>[x.id,{id:x.id,name:x.name,sold:0,last:''}]));
 for(const row of [...(ctx.salesRows||[]),...(ctx.postedRows||[])]){
  const p=products.get(row.productId);
  if(p&&row.customerId===customerId&&row.units>0&&row.value>0){p.sold+=row.units;if(row.date>p.last)p.last=row.date;}
 }
 return [...products.values()];
}
export function extraVisitFields(input,ctx,customer,type){
 const companion=clean(input.companion,30);
 if(companion&&(!ctx.rep||!['supervisor','country'].includes(companion)||(!ctx.live&&ctx.profiles&&!ctx.profiles.some(p=>p.id===companion))))throw Error('Choose the Commercial Supervisor or GM to record a joint visit.');
 const consumption=[];
 if(type==='pharmacy'){
  for(const p of pharmacySales(ctx,customer.id)){
   const value=input['pull_'+p.id];if(value==null||value==='')continue;
   const qty=positiveInt(value,0);if(qty===null)throw Error('Enter a whole non-negative quantity for consumption.');
   consumption.push({productId:p.id,name:p.name,qty,sold:p.sold,last:p.last});
  }
 }
 let sample=null;
 if(input.sampleProduct||input.sampleQty){
  const p=(ctx.products||[]).find(x=>x.id===input.sampleProduct), qty=positiveInt(input.sampleQty);
  if(!['doctor','pharmacy'].includes(type)||!p||qty===null)throw Error('Select a product and positive quantity for a direct sample to a doctor or pharmacy.');
  sample={productId:p.id,name:p.name,qty};
 }
 return {companion,consumption,deliveredSample:sample};
}
export function monthlyPlan(ctx,visits,month,area=''){
 if(!monthOK(month))throw Error('Choose a valid month.');
 const [y,m]=month.split('-').map(Number),days=new Date(Date.UTC(y,m,0)).getUTCDate();
 const accessible=ctx.rep?(x=>(x.repId||x.rep)===ctx.rep):()=>management(ctx);
 return [...(ctx.customers||[]),...(ctx.entities||[])].filter(x=>accessible(x)&&x.frequency>0&&(!area||x.area===area)).map(x=>{
  const planned=x.interval==='week'?Math.ceil(x.frequency*days/7):x.frequency;
  const done=visits.filter(v=>v.customerId===x.id&&v.date?.slice(0,7)===month&&v.rep===(x.repId||x.rep)&&!v.sample).length;
  return {...x,planned,done,remaining:Math.max(0,planned-done)};
 }).sort((a,b)=>b.remaining-a.remaining||a.name.localeCompare(b.name));
}
export function visibleGifts(rows,ctx,month){const who=roleOwner(ctx);return rows.filter(x=>x.owner===who&&x.date.slice(0,7)===month).sort((a,b)=>b.date.localeCompare(a.date));}
export const giftIsProduct=x=>x.giftKind==='product';
export const giftState=x=>giftIsProduct(x)?x.stockStatus==='issued'?'Issued':'Pending stock issue':'Recorded';
export function giftSummary(rows){
 const distributed=rows.filter(x=>!giftIsProduct(x)||x.stockStatus==='issued');
 return {distributedUnits:distributed.reduce((n,x)=>n+x.qty,0),pendingUnits:rows.filter(x=>giftIsProduct(x)&&x.stockStatus==='pending').reduce((n,x)=>n+x.qty,0),externalCostFils:distributed.filter(x=>!giftIsProduct(x)).reduce((n,x)=>n+x.qty*(Number.isSafeInteger(x.cost)?x.cost:0),0)};
}
export function giftRecipients(ctx,rows=[]){
 const counts=new Map();for(const g of rows)if(g.entityId)counts.set(g.entityId,(counts.get(g.entityId)||0)+1);
 return [...new Map([...(ctx.customers||[]),...(ctx.entities||[])].filter(x=>x.active!==false&&!x.aliasOf&&(!ctx.rep||(x.repId||x.rep)===ctx.rep)).map(x=>[x.id,x])).values()]
  .map(x=>({...x,count:counts.get(x.id)||0})).sort((a,b)=>a.name.localeCompare(b.name,'ar'));
}
export function makeGift(input,ctx,visits,{id=()=>crypto.randomUUID(),at=today()}={}){
 const owner=roleOwner(ctx),qty=positiveInt(input.qty),date=input.date,kind=input.giftKind||'external';
 if(!owner||!dayOK(date)||date>at||qty===null||!['external','product'].includes(kind))throw Error('Enter a valid gift type, date and positive whole quantity.');
 const linked=input.visitId?visits.find(v=>v.id===input.visitId&&v.rep===owner):null;
 if(input.visitId&&!linked)throw Error('Choose one of your own visits.');
 const entities=giftRecipients(ctx),target=entities.find(x=>x.id===input.entityId);
 if(input.entityId&&!target)throw Error('Choose an available recipient in your territory.');
 if(linked&&target&&linked.customerId!==target.id)throw Error('The recipient must match the linked visit.');
 const recipient=linked?.customerName||target?.name||clean(input.recipient,240);
 if(!recipient)throw Error('Choose an entity or enter the recipient.');
 const common={id:id(),owner,date,qty,recipient,visitId:linked?.id||'',entityId:linked?.customerId||target?.id||''};
 if(kind==='product'){
  const p=(ctx.products||[]).find(x=>x.id===input.productId&&x.active!==false);
  if(!p)throw Error('Select an active NEX product.');
  if(linked?.deliveredSample?.productId===p.id)throw Error('This product is already recorded as a sample on the linked visit. Do not record it twice.');
  return {...common,name:clean(p.name),giftKind:'product',productId:p.id,stockStatus:'pending'};
 }
 const cost=fils(input.cost),name=clean(input.name);
 if(cost===null||!name)throw Error('Enter the external gift name and internal unit cost.');
 return {...common,name,cost,giftKind:'external'};
}
const keyNorm=v=>String(v||'').normalize('NFKD').replace(/[\u0300-\u036f\u064b-\u065f\u0670]/g,'').replace(/[أإآ]/g,'ا').replace(/ى/g,'ي').toLocaleLowerCase();
function recipientPicker(entities){
 return '<div class="nf-picker" data-gift-picker><input type="hidden" name="entityId" value=""><button type="button" data-gift-picker-toggle class="nf-picker-toggle" aria-label="Choose existing recipient" aria-expanded="false" aria-controls="gift-recipient-popup"><span data-gift-picker-label>Choose an entity</span><span aria-hidden="true">⌄</span></button><div class="nf-picker-popup" id="gift-recipient-popup" hidden><label class="nf-picker-search"><span class="nf-picker-sr">Search recipients</span><input type="search" data-gift-picker-search placeholder="Search by name…" autocomplete="off" dir="auto"></label><div class="nf-picker-list" role="group" aria-label="Available recipients"><button type="button" data-gift-recipient="" data-name="">No existing recipient</button>'+entities.map(x=>'<button type="button" data-gift-recipient="'+esc(x.id)+'" data-name="'+esc(keyNorm(x.name))+'" title="'+esc(x.name)+'"><bdi>'+esc(x.name)+'</bdi><span class="nf-picker-badge" title="Gift records this month">'+x.count+'</span></button>').join('')+'<p data-gift-no-results hidden>No matching recipient.</p></div><small>Badges show your gift records this month.</small></div></div>';
}
function bindRecipientPicker(root,entities,onSelect=()=>{}){
 const picker=root.querySelector('[data-gift-picker]');if(!picker)return;
 const toggle=picker.querySelector('[data-gift-picker-toggle]'),popup=picker.querySelector('.nf-picker-popup'),search=picker.querySelector('[data-gift-picker-search]'),input=picker.querySelector('[name="entityId"]'),label=picker.querySelector('[data-gift-picker-label]');
 const results=[...picker.querySelectorAll('[data-gift-recipient]')];
 const close=(focus=false)=>{popup.hidden=true;toggle.setAttribute('aria-expanded','false');if(focus)toggle.focus();};
 const open=()=>{popup.hidden=false;toggle.setAttribute('aria-expanded','true');search.focus();};
 toggle.onclick=()=>popup.hidden?open():close();
 search.oninput=()=>{const q=keyNorm(search.value.trim());for(const r of results)r.hidden=!!q&&!r.dataset.name.includes(q);picker.querySelector('[data-gift-no-results]').hidden=results.some(r=>!r.hidden);};
 for(const r of results)r.onclick=()=>{input.value=r.dataset.giftRecipient;label.textContent=entities.find(x=>x.id===input.value)?.name||'Choose an entity';label.dir='auto';onSelect(input.value);close(true);};
 picker.onkeydown=e=>{if(e.key==='Escape'){e.preventDefault();close(true);}else if(e.key==='ArrowDown'&&!popup.hidden){e.preventDefault();const visible=results.filter(r=>!r.hidden),i=visible.indexOf(document.activeElement);visible[Math.min(i+1,visible.length-1)]?.focus();}else if(e.key==='ArrowUp'&&!popup.hidden){e.preventDefault();const visible=results.filter(r=>!r.hidden),i=visible.indexOf(document.activeElement);if(i<=0)search.focus();else visible[i-1]?.focus();}};
 picker.onfocusout=e=>{if(!picker.contains(e.relatedTarget))close();};
}
export const field=(label,body)=>`<label class="field"><span>${esc(label)}</span>${body}</label>`;
export const submit=label=>`<button type="submit" class="button primary">${esc(label)}</button>`;
export const panel=(title,body)=>`<section class="nf-card"><h2>${esc(title)}</h2>${body}</section>`;
export const heading=(title,desc,kicker='NEX WELLNESS · OPERATIONS')=>`<header class="nf-head"><small>${esc(kicker)}</small><h1>${esc(title)}</h1><p>${esc(desc)}</p></header>`;
export const table=(columns,rows)=>rows.length?`<div class="nf-scroll" tabindex="0" role="region" aria-label="${esc(columns[0])} list"><table class="nf-table"><thead><tr>${columns.map(x=>'<th>'+esc(x)+'</th>').join('')}</tr></thead><tbody>${rows.map(row=>'<tr>'+row.map(x=>'<td><bdi>'+esc(x)+'</bdi></td>').join('')+'</tr>').join('')}</tbody></table></div>`:'<p class="nf-muted">No records for this selection.</p>';
export function mountField(root,{context,visits,kind,issueGift}){
 let month=today().slice(0,7),area='',msg='',err=false,draftId=crypto.randomUUID(),saving=false;
 function render(){
  const c=context(), all=visits(), active=roleOwner(c), status=`<p class="nf-feedback" role="${err?'alert':'status'}">${esc(msg)}</p>`;
  if(kind==='plan'){
   const areas=[...new Set([...(c.customers||[]),...(c.entities||[])].filter(x=>!c.rep||(x.repId||x.rep)===c.rep).map(x=>x.area).filter(Boolean))].sort().map(a=>({id:a,name:a}));
   const rows=monthlyPlan(c,all,month,area);
   root.innerHTML=`<div class="nf">${heading('Monthly field plan','See planned visits by territory, based on each entity’s visit frequency.')}${panel('Plan filters',`<div class="nf-grid">${field('Month',`<input data-field-month type="month" value="${month}">`)}${field('Area',`<select data-field-area>${options(areas,'All areas',area)}</select>`)}</div>`)}${panel('Scheduled coverage',`<p class="nf-muted">${rows.reduce((n,x)=>n+x.remaining,0)} visits remaining · ${rows.length} entities with a visit frequency</p>`+table(['Entity','Area','Representative','Preferred time','Planned','Logged','Remaining'],rows.map(x=>[x.name,x.area,c.reps?.find(r=>r.id===x.repId)?.name||'—',x.bestTime||'—',x.planned,x.done,x.remaining])))}</div>`;
  }else{
   const allGifts=readLocal(stockKey),giftRows=visibleGifts(allGifts,c,month), linked=all.filter(v=>v.rep===active).slice().reverse().map(v=>({id:v.id,name:v.date+' · '+v.customerName}));
   const entities=giftRecipients(c,giftRows),products=(c.products||[]).filter(p=>p.active!==false),summary=giftSummary(giftRows);
   const pending=cloudLive()&&c.role==='country'&&issueGift?allGifts.filter(x=>giftIsProduct(x)&&x.stockStatus==='pending'):[];
   root.innerHTML=`<div class="nf">${heading('My gift register','External gifts are recorded at manual cost. NEX products are stock requests until GM confirms issue; recipients are never charged.')}${status}
   ${panel('Record a gift',`<form data-gift-form><div class="nf-grid">
   ${'<div class="field"><span>Existing recipient (optional)</span>'+recipientPicker(entities)+'</div>'}
   ${field('Other recipient (optional)','<input name="recipient" maxlength="120" dir="auto">')}
   ${field('Link one of my visits (optional)',`<select name="visitId">${options(linked,'No linked visit')}</select>`)}
   ${field('Gift source','<select name="giftKind"><option value="external">External / purchased gift</option><option value="product">NEX product from inventory</option></select>')}
   <div data-external-field>${field('Gift name','<input required name="name" maxlength="120" dir="auto">')}</div>
   <div data-product-field hidden>${field('NEX product',`<select name="productId" disabled>${options(products,'Choose a product')}</select>`)}<small>Actual FEFO inventory cost is recorded on issue in the GM finance ledger.</small></div>
   ${field('Date',`<input required name="date" type="date" value="${today()}" max="${today()}">`)}
   ${field('Quantity','<input required type="number" name="qty" min="1" max="9999" step="1">')}
   <div data-external-field>${field('Internal unit cost · JOD','<input required type="number" name="cost" min="0" max="9999999" step="0.001">')}</div>
   </div><p data-gift-stock-note class="nf-muted" hidden>Pending until GM confirms stock issue. Quantity is deducted only after a successful inventory transaction.</p>${submit('Record gift')}</form>`)}
   ${cloudLive()&&c.role==='country'&&issueGift?panel('Pending product gifts · all territories',pending.length?`<p class="nf-muted">Confirm only when the gift leaves stock. Reserved and expired units are excluded.</p><div class="nf-list">${pending.map(g=>`<div class="nf-entry"><bdi>${esc(g.recipient)} · ${esc(g.name)} × ${g.qty}</bdi><small>${esc(g.date)} · ${esc(c.reps?.find(r=>r.id===g.repId)?.name||g.owner)}</small><button data-gift-issue="${esc(g.id)}" type="button" class="button primary">Confirm stock issue</button></div>`).join('')}</div>`:'<p class="nf-muted">No pending product gifts.</p>'):''}
   ${panel('Monthly statement',field('Month',`<input data-field-month type="month" value="${month}">`)+`<p class="nf-muted">${summary.distributedUnits} gifts distributed · ${summary.pendingUnits} units pending · External gift internal total: <strong>${jod(summary.externalCostFils)}</strong></p>`+table(['Date','Recipient','Gift','Qty','Status','Unit cost','Internal cost','Linked visit'],giftRows.map(x=>[x.date,x.recipient,x.name,x.qty,giftState(x),giftIsProduct(x)?'Warehouse cost':jod(x.cost),giftIsProduct(x)?(x.stockStatus==='issued'?'GM finance ledger':'Not yet issued'):jod(x.qty*x.cost),x.visitId?'Yes':'—'])))}</div>`;
   bindRecipientPicker(root,entities,entityId=>{const form=root.querySelector('[data-gift-form]'),select=form.elements.visitId,current=select.value;select.innerHTML=options(all.filter(v=>v.rep===active&&(!entityId||v.customerId===entityId)).slice().reverse().map(v=>({id:v.id,name:v.date+' · '+v.customerName})),'No linked visit');if([...select.options].some(o=>o.value===current))select.value=current;});

  }
 }
 root.onchange=e=>{if(e.target.hasAttribute('data-field-month')&&monthOK(e.target.value)){month=e.target.value;render();}if(e.target.hasAttribute('data-field-area')){area=e.target.value;render();}if(e.target.name==='giftKind'){const product=e.target.value==='product',f=e.target.form;for(const n of f.querySelectorAll('[data-external-field]')){n.hidden=product;const x=n.querySelector('input');x.disabled=product;x.required=!product;}const n=f.querySelector('[data-product-field]'),x=n.querySelector('select');n.hidden=!product;x.disabled=!product;x.required=product;f.querySelector('[data-gift-stock-note]').hidden=!product;f.querySelector('button[type=submit]').textContent=product?'Request product gift':'Record gift';}};
 root.onclick=async e=>{const b=e.target.closest?.('[data-gift-issue]');if(!b||saving||!issueGift||!cloudLive()||cloudId()?.role!=='country')return;const g=readLocal(stockKey).find(x=>x.id===b.dataset.giftIssue);if(!g||g.stockStatus!=='pending')return;if(!confirm('Confirm warehouse issue: '+g.name+' × '+g.qty+'? Stock and actual cost will be posted exactly once.'))return;saving=true;b.disabled=true;try{await issueGift(g.id);await loadShared(stockKey);msg='Product gift issued in inventory.';err=false;render();}catch(x){const n=root.querySelector('.nf-feedback');n.textContent=x.message;n.setAttribute('role','alert');}finally{saving=false;b.disabled=false;}};
 root.onsubmit=async e=>{if(!e.target.matches('[data-gift-form]'))return;e.preventDefault();const submitter=e.submitter;if(saving||submitter?.disabled)return;saving=true;if(submitter)submitter.disabled=true;try{const g=makeGift(Object.fromEntries(new FormData(e.target)),context(),visits(),{id:()=>draftId});if(cloudLive()){const id=cloudId();await putShared(stockKey,{...g,repId:g.owner,ownerUid:id.uid});}else writeLocal(stockKey,[...readLocal(stockKey),g]);draftId=crypto.randomUUID();month=g.date.slice(0,7);msg=giftIsProduct(g)?'Product gift requested. Stock is not deducted until GM confirms issue.':'Gift recorded.';err=false;render();}catch(x){const n=root.querySelector('.nf-feedback');n.textContent=x.message;n.setAttribute('role','alert');}finally{saving=false;if(submitter)submitter.disabled=false;}};
 loadForPage(root,kind==='plan'?['nex-wellness.field-visits.v1']:[stockKey,'nex-wellness.field-visits.v1'],render);
}
