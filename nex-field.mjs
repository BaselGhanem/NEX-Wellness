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
export function makeGift(input,ctx,visits,{id=()=>crypto.randomUUID(),at=today()}={}){
 const owner=roleOwner(ctx),qty=positiveInt(input.qty),cost=fils(input.cost),name=clean(input.name),date=input.date;
 if(!owner||!dayOK(date)||date>at||qty===null||cost===null||!name)throw Error('Enter a date, gift, quantity and internal unit cost.');
 const linked=input.visitId?visits.find(v=>v.id===input.visitId&&v.rep===owner):null;
 if(input.visitId&&!linked)throw Error('Choose one of your own visits.');
 const entities=[...(ctx.customers||[]),...(ctx.entities||[])];
 const target=entities.find(x=>x.id===input.entityId&&(management(ctx)||(x.repId||x.rep)===ctx.rep));
 const recipient=linked?.customerName||target?.name||clean(input.recipient);
 if(!recipient)throw Error('Choose an entity or enter the recipient.');
 return {id:id(),owner,date,name,qty,cost,recipient,visitId:linked?.id||'',entityId:linked?.customerId||target?.id||''};
}
export const field=(label,body)=>`<label class="field"><span>${esc(label)}</span>${body}</label>`;
export const submit=label=>`<button type="submit" class="button primary">${esc(label)}</button>`;
export const panel=(title,body)=>`<section class="nf-card"><h2>${esc(title)}</h2>${body}</section>`;
export const heading=(title,desc,kicker='NEX WELLNESS · OPERATIONS')=>`<header class="nf-head"><small>${esc(kicker)}</small><h1>${esc(title)}</h1><p>${esc(desc)}</p></header>`;
export const table=(columns,rows)=>rows.length?`<div class="nf-scroll" tabindex="0" role="region" aria-label="${esc(columns[0])} list"><table class="nf-table"><thead><tr>${columns.map(x=>'<th>'+esc(x)+'</th>').join('')}</tr></thead><tbody>${rows.map(row=>'<tr>'+row.map(x=>'<td><bdi>'+esc(x)+'</bdi></td>').join('')+'</tr>').join('')}</tbody></table></div>`:'<p class="nf-muted">No records for this selection.</p>';
export function mountField(root,{context,visits,kind}){
 let month=today().slice(0,7),area='',msg='',err=false;
 function render(){
  const c=context(), all=visits(), active=roleOwner(c), status=`<p class="nf-feedback" role="${err?'alert':'status'}">${esc(msg)}</p>`;
  if(kind==='plan'){
   const areas=[...new Set([...(c.customers||[]),...(c.entities||[])].filter(x=>!c.rep||(x.repId||x.rep)===c.rep).map(x=>x.area).filter(Boolean))].sort().map(a=>({id:a,name:a}));
   const rows=monthlyPlan(c,all,month,area);
   root.innerHTML=`<div class="nf">${heading('Monthly field plan','See planned visits by territory, based on each entity’s visit frequency.')}${panel('Plan filters',`<div class="nf-grid">${field('Month',`<input data-field-month type="month" value="${month}">`)}${field('Area',`<select data-field-area>${options(areas,'All areas',area)}</select>`)}</div>`)}${panel('Scheduled coverage',`<p class="nf-muted">${rows.reduce((n,x)=>n+x.remaining,0)} visits remaining · ${rows.length} entities with a visit frequency</p>`+table(['Entity','Area','Representative','Preferred time','Planned','Logged','Remaining'],rows.map(x=>[x.name,x.area,c.reps?.find(r=>r.id===x.repId)?.name||'—',x.bestTime||'—',x.planned,x.done,x.remaining])))}</div>`;
  }else{
   const giftRows=visibleGifts(readLocal(stockKey),c,month), linked=all.filter(v=>v.rep===active).slice().reverse().map(v=>({id:v.id,name:v.date+' · '+v.customerName}));
   const entities=[...(c.customers||[]),...(c.entities||[])].filter(x=>!c.rep||(x.repId||x.rep)===c.rep);
   root.innerHTML=`<div class="nf">${heading('My gift register','Track what you distributed and the internal cost. Recipients are not charged.')}${status}
   ${panel('Record a gift',`<form data-gift-form><div class="nf-grid">
   ${field('Existing recipient (optional)',`<select name="entityId">${options(entities,'Choose an entity')}</select>`)}
   ${field('Other recipient (optional)','<input name="recipient" maxlength="120" dir="auto">')}
   ${field('Link one of my visits (optional)',`<select name="visitId">${options(linked,'No linked visit')}</select>`)}
   ${field('Gift name','<input required name="name" maxlength="120" dir="auto">')}
   ${field('Date',`<input required name="date" type="date" value="${today()}" max="${today()}">`)}
   ${field('Quantity','<input required type="number" name="qty" min="1" max="9999" step="1">')}
   ${field('Internal unit cost · JOD','<input required type="number" name="cost" min="0" max="9999999" step="0.001">')}
   </div>${submit('Record gift')}</form>`)}
   ${panel('Monthly statement',field('Month',`<input data-field-month type="month" value="${month}">`)+`<p class="nf-muted">${giftRows.reduce((n,x)=>n+x.qty,0)} gifts distributed · Internal total: <strong>${jod(giftRows.reduce((n,x)=>n+x.qty*x.cost,0))}</strong></p>`+table(['Date','Recipient','Gift','Qty','Unit cost','Internal cost','Linked visit'],giftRows.map(x=>[x.date,x.recipient,x.name,x.qty,jod(x.cost),jod(x.qty*x.cost),x.visitId?'Yes':'—'])))}</div>`;
  }
 }
 root.onchange=e=>{if(e.target.hasAttribute('data-field-month')&&monthOK(e.target.value)){month=e.target.value;render();}if(e.target.hasAttribute('data-field-area')){area=e.target.value;render();}};
 root.onsubmit=async e=>{if(!e.target.matches('[data-gift-form]'))return;e.preventDefault();const submitter=e.submitter;if(submitter?.disabled)return;if(submitter)submitter.disabled=true;try{const g=makeGift(Object.fromEntries(new FormData(e.target)),context(),visits());if(cloudLive()){const id=cloudId();await putShared(stockKey,{...g,repId:g.owner,ownerUid:id.uid});}else writeLocal(stockKey,[...readLocal(stockKey),g]);month=g.date.slice(0,7);msg='Gift recorded.';err=false;render();}catch(x){const n=root.querySelector('.nf-feedback');n.textContent=x.message;n.setAttribute('role','alert');}finally{if(submitter)submitter.disabled=false;}};
 loadForPage(root,kind==='plan'?['nex-wellness.field-visits.v1']:[stockKey,'nex-wellness.field-visits.v1'],render);
}
