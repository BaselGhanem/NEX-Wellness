import {stages,label,person,orderTotal,DEMO_DATE,stageForRole,orderVisible,availableBuyers} from './order-model.mjs?v=3';
import {isRep} from './team.mjs?v=2';
import {catalog} from './brand.mjs?v=1';
const esc=v=>String(v??'').replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
const money=f=>new Intl.NumberFormat('en-JO',{style:'currency',currency:'JOD',minimumFractionDigits:3,maximumFractionDigits:3}).format(f/1000);
const normalize=v=>String(v??'').normalize('NFKC').toLowerCase().replace(/[\u0640\u064b-\u065f]/g,'').replace(/[أإآ]/g,'ا').trim();
const dateTime=ts=>new Intl.DateTimeFormat('en-JO',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZone:'Asia/Amman'}).format(new Date(ts));
const ar=v=>'<bdi lang="ar">'+esc(v)+'</bdi>';
const button=(name,text,cls='ghost',value='')=>'<button type="button" class="button '+cls+'" data-ow="'+name+'" data-value="'+esc(value)+'">'+esc(text)+'</button>';
export function buildOrderStudio({data,host,read,save,showSale}){
 const customers=new Map(data.customers.map(c=>[c.id,c])), products=new Map(data.products.map(p=>[p.id,p]));
 const reps=new Map(data.reps.map(r=>[r.id,r.name]));
 let state=null, sessionRole='mr', tab='all', selected='', mode='list', term='', problem='', info='', busy=false, form=null, loading=false, refreshToken=0;
 const visible=()=>state?.orders.filter(o=>orderVisible(sessionRole,o,data))||[];
 const current=()=>visible().find(o=>o.id===selected);
 const pill=status=>'<span class="nw-state nw-'+esc(status)+'">'+esc(label(status))+'</span>';
 function openOrder(id,rerender=true){selected=id;mode='detail';problem='';info='';if(rerender)draw()}
 function edit(order){
  form={id:order?.id,version:order?.version,customerId:order?.customerId||'',lookup:'',qty:Object.fromEntries((order?.lines||[]).map(l=>[l.productId,l.qty])),note:order?.note||''};
  mode='form';problem='';info='';draw();
  host.querySelector('#nw-customer-search')?.focus();
 }
 function header(){
  const rows=visible(), waiting=rows.filter(o=>['supervisor','commercial','finance'].includes(o.status)), posted=rows.filter(o=>o.status==='posted');
  return `<header class="nw-head"><div><div class="eyebrow">NEX WELLNESS / COMMERCIAL OPERATIONS</div><h1>Order studio<span>.</span></h1><p>Create a trade order, see who needs to approve it, and post cleared orders to sales.</p></div><div class="nw-seal"><span>ORDERS TO SALES</span><strong>One workflow.</strong><small>Approvals and sales posting</small></div></header>
  <section class="nw-metrics" aria-label="Order overview">
   <div><span>In approval</span><strong>${waiting.length}</strong><small>Across the review stages</small></div>
   <div><span>With Finance</span><strong>${waiting.filter(o=>o.status==='finance').length}</strong><small>Ready for final review</small></div>
   <div><span>Posted to sales</span><strong>${money(posted.reduce((sum,o)=>sum+orderTotal(o),0))}</strong><small>${posted.length} orders · this browser</small></div>
  </section>`;
 }
 const contextTitle={mr:'My orders',supervisor:'Team orders',country:'GM approval inbox',finance:'Finance approval inbox'};
 const stageCaption={mr:'Only pharmacies assigned to you.',supervisor:'Submitted orders from the four NEX representatives.',country:'Review orders cleared by the Commercial Supervisor.',finance:'Approve and post orders cleared by the GM.'};
 function listRows(){
  const k=normalize(term);
  const matches=visible().filter(o=>(tab==='all'||o.status===tab)&&(!k||normalize(o.id+' '+customers.get(o.customerId)?.name+' '+customers.get(o.customerId)?.area+' '+o.customerId).includes(k)));
  return matches.length?matches.map(o=>{
   const c=customers.get(o.customerId);
   return `<button class="nw-order-row" type="button" data-ow="open" data-value="${o.id}"><span class="nw-row-id">${o.id}<small>${esc(c.area)}</small></span><span class="nw-row-account">${ar(c.name)}<small>${esc(c.id)} · ${esc(reps.get(c.repId))}</small></span>${pill(o.status)}<strong>${money(orderTotal(o))}</strong><span aria-hidden="true" class="nw-row-arrow">↗</span></button>`;
  }).join(''):'<div class="nw-empty"><strong>No orders here yet.</strong><p>Try another stage or clear your search.</p></div>';
 }
 function list(){
  const buckets=[['all','All orders'],...stages.map(([id,name])=>[id,name]),['rejected','Rejected']];
  return `<section class="nw-paper"><div class="nw-section-head"><div><h2>${contextTitle[isRep(sessionRole)?'mr':sessionRole]}</h2><p>${stageCaption[isRep(sessionRole)?'mr':sessionRole]}</p></div>${isRep(sessionRole)?button('new','+ New order','primary'):''}</div>
  <div class="nw-inbox-controls"><label><span class="sr-only">Search orders</span><input id="nw-search" type="search" placeholder="Search account, area or order ID" value="${esc(term)}"></label><label><span class="sr-only">Filter by stage</span><select id="nw-stage">${buckets.map(([id,name])=>`<option value="${id}" ${id===tab?'selected':''}>${esc(name)} (${visible().filter(o=>id==='all'||o.status===id).length})</option>`).join('')}</select></label></div>
  <div id="nw-order-list">${listRows()}</div></section>`;
 }
 function timeline(o){
  const last=stages.findIndex(x=>x[0]===o.status);
  return `<ol class="nw-track" aria-label="Approval progress">${stages.map(([id,,title],i)=>`<li class="${i<last?'passed':i===last?'current':''}" ${i===last?'aria-current="step"':''}><span>${i<last?'✓':String(i+1).padStart(2,'0')}</span><b>${esc(id==='posted'?'In sales':title)}</b></li>`).join('')}</ol>`;
 }
 function detail(o){
  const c=customers.get(o.customerId), active=stageForRole[sessionRole]===o.status, approval=['supervisor','commercial','finance'].includes(o.status);
  const legal=['draft','supervisor','commercial','finance'].includes(o.status);
  const roleHint=!active&&legal?`<p>Next action belongs to <strong>${esc(person(o.status))}</strong>.</p>`:'';
  const actions=active&&approval?`<label for="nw-reason">Decision note</label><textarea id="nw-reason" rows="2" maxlength="240" placeholder="Required for send back or reject"></textarea><div class="nw-actions">${button('decide',o.status==='finance'?'Approve and post to sales':'Approve and move forward','primary',o.status==='finance'?'post':'approve')}${button('decide','Send back one stage','ghost','return')}${approval?button('decide','Reject order','ghost','reject'):''}</div>`:'';
  return `<section class="nw-paper nw-detail"><div class="nw-detail-top">${button('back','← Order inbox')} ${pill(o.status)}</div>
    <div class="nw-detail-title"><div><span class="eyebrow">${o.id} / TRADE ORDER</span><h2>${ar(c.name)}</h2><p>${esc(c.id)} · ${esc(c.area)}, ${esc(c.governorate)} · ${esc(reps.get(c.repId))}</p></div><div><span class="eyebrow">NET TRADE VALUE</span><strong>${money(orderTotal(o))}</strong></div></div>${timeline(o)}
    ${o.note?`<p class="nw-order-note">${esc(o.note)}</p>`:''}
    <div class="nw-line-scroll"><table><thead><tr><th>Product</th><th>Units</th><th>Trade price</th><th>Line total</th></tr></thead><tbody>${o.lines.map(l=>`<tr><td>${esc(products.get(l.productId).name)}</td><td>${l.qty}</td><td>${money(l.priceFils)}</td><td>${money(l.qty*l.priceFils)}</td></tr>`).join('')}</tbody></table></div>
    <div class="nw-decision"><h3>${o.status==='posted'?'Recorded in sales':o.status==='rejected'?'Order closed':'Next action'}</h3>
    ${roleHint}${active&&o.status==='draft'?'<div class="nw-actions">'+button('decide','Submit to Commercial Supervisor','primary','submit')+button('edit','Edit draft')+'</div>':''}${actions}
    ${o.status==='posted'?'<p>These lines are included exactly once in the sales dashboard on '+DEMO_DATE+'.</p>'+((isRep(sessionRole)||['supervisor','country'].includes(sessionRole))?button('sales','View this order in sales','primary'):''):''}
    ${o.status==='rejected'?'<p>No sales movement was recorded.</p>':''}</div>
    <details class="nw-history" open><summary>Audit trail <span>${o.history.length} events</span></summary><ol>${o.history.slice().reverse().map(a=>`<li><div><strong>${esc(a.action)}</strong><span>${esc(person(a.role))} · ${esc(label(a.to))}</span>${a.note?'<p>'+esc(a.note)+'</p>':''}</div><time datetime="${esc(a.at)}">${esc(dateTime(a.at))}</time></li>`).join('')}</ol></details></section>`;
 }
 function choices(){
  const key=normalize(form.lookup);
  const allowed=availableBuyers(sessionRole,data);
  let options=key?allowed.filter(c=>normalize(c.id+' '+c.name+' '+c.area+' '+c.governorate).includes(key)):allowed.slice(0,6);
  return options.length?options.slice(0,8).map(c=>`<button type="button" class="nw-account-choice" data-ow="choose" data-value="${c.id}"><strong>${ar(c.name)}</strong><small>${c.id} · ${esc(c.area)}</small></button>`).join(''):'<p>No matching sample accounts.</p>';
 }
 function totals(){
  return money(data.products.reduce((n,p)=>{const q=Number(form.qty[p.id]);return n+(Number.isInteger(q)&&q>0&&q<=999?q*Math.round(p.price*1000):0)},0));
 }
 function formView(){
  const c=customers.get(form.customerId);
  return `<section class="nw-paper nw-edit"><div class="nw-section-head"><div><h2>${form.id?'Edit draft':'Build a trade order'}</h2><p>Trade prices are sample values. No invoice or pharmacy notification is sent.</p></div>${button('cancel','Cancel')}</div>
   <label class="nw-field"><span>Pharmacy</span><input type="search" id="nw-customer-search" autocomplete="off" placeholder="Try Gardens or NX-0006" value="${esc(form.lookup)}"></label>
   ${c?`<p class="nw-chosen">Selected: ${ar(c.name)} · ${c.id} · ${esc(c.area)}</p>`:''}<div id="nw-account-options">${choices()}</div>
   <div class="nw-products">${data.products.map(p=>{const brand=catalog.find(x=>x.id===p.id);return `<label class="nw-product"><img alt="" src="${esc(brand.card)}"><span><strong>${esc(brand.short)}</strong><small>${money(Math.round(p.price*1000))} / unit</small></span><input type="number" min="0" max="999" step="1" inputmode="numeric" aria-label="${esc(brand.short)} units" data-nw-qty="${p.id}" value="${esc(form.qty[p.id]||'')}" placeholder="0"></label>`}).join('')}</div>
   <label class="nw-field"><span>Order note (optional)</span><textarea id="nw-order-note" rows="2" maxlength="240" placeholder="Example: replenishment for a winter skincare display">${esc(form.note)}</textarea></label>
   <div class="nw-form-foot"><div><span class="eyebrow">NET TRADE VALUE</span><strong id="nw-total" aria-live="polite">${totals()}</strong></div>${button('save','Save draft','primary')}</div>
  </section>`;
 }
 function draw(){
  host.innerHTML='<div class="nw-studio">'+header()+(!state?'<div class="nw-paper nw-empty">'+(problem?'Local order storage is unavailable. '+button('retry','Retry'):'Opening the local order sandbox…')+'</div>':
   '<p id="nw-feedback" class="nw-feedback" role="'+(problem?'alert':'status')+'" '+(!problem&&!info?'hidden':'')+'>'+esc(problem||info)+'</p>'+
   (mode==='form'?formView():mode==='detail'&&current()?detail(current()):list()))+'<p class="nw-local">Sample records · Changes are saved on this browser only.</p></div>';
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
    const lines=Object.entries(form.qty).filter(([,q])=>q!==''&&Number(q)!==0).map(([productId,q])=>({productId,qty:Number(q)}));
    cmd={...form,type:form.id?'edit':'create',lines};
   }else cmd={type:b.dataset.value,id:o.id,version:o.version,reason:host.querySelector('#nw-reason')?.value||''};
   const result=await save(cmd);
   ++refreshToken; state=result.state;openOrder(result.order.id,false);
   info=result.order.status==='posted'?'Order posted. Sales and movement totals are updated.':result.order.history.at(-1).action+' · '+label(result.order.status);
   if(host.querySelector('.nw-studio'))draw();
  }catch(error){
   const feedback=host.querySelector('#nw-feedback');problem=error.message||'Could not save the order.';
   if(feedback){feedback.textContent=problem;feedback.hidden=false;feedback.setAttribute('role','alert');feedback.scrollIntoView({block:'nearest'})}
  }finally{busy=false;b.disabled=false}
 }
 host.addEventListener('click',e=>{
  const b=e.target.closest('button[data-ow]');if(!b||busy)return;
  const action=b.dataset.ow,v=b.dataset.value;
  if(action==='retry'){problem='';draw();void load();return}
  if(action==='new'&&isRep(sessionRole)){edit();return}
  if(action==='open'&&visible().some(o=>o.id===v)){openOrder(v);return}
  if(action==='back'||action==='cancel'){mode=action==='cancel'&&form?.id?'detail':'list';problem='';info='';draw();return}
  if(action==='edit'&&isRep(sessionRole)&&current()?.status==='draft'){edit(current());return}
  if(action==='choose'){form.customerId=v;form.lookup='';draw();host.querySelector('.nw-chosen')?.scrollIntoView({block:'nearest'});return}
  if(action==='sales'&&current()?.status==='posted'&&(isRep(sessionRole)||['supervisor','country'].includes(sessionRole))){showSale(current());return}
  if(action==='save'||action==='decide')void submit(action,b);
 });
 host.addEventListener('input',e=>{
  const t=e.target;
  if(t.id==='nw-search'){term=t.value;host.querySelector('#nw-order-list').innerHTML=listRows()}
  if(t.id==='nw-customer-search'){form.lookup=t.value;host.querySelector('#nw-account-options').innerHTML=choices()}
  if(t.id==='nw-order-note')form.note=t.value;
  if(t.dataset.nwQty){form.qty[t.dataset.nwQty]=t.value;host.querySelector('#nw-total').textContent=totals()}
 });
 host.addEventListener('change',e=>{if(e.target.id==='nw-stage'){tab=e.target.value;host.querySelector('#nw-order-list').innerHTML=listRows()}});
 return {render(nextRole){if(sessionRole!==nextRole){sessionRole=nextRole;mode='list';selected='';term='';form=null;info='';problem='';tab='all'}draw();if(!state&&!loading){loading=true;void load().finally(()=>loading=false)}},
  focusOrder(id,asRole){
   if(sessionRole!==asRole||!visible().some(o=>o.id===id))return false;
   openOrder(id);
   const title=host.querySelector('.nw-detail-title h2');
   if(title){title.tabIndex=-1;title.focus({preventScroll:true});title.scrollIntoView({block:'nearest'})}
   return true;
  },
  prime(next){state=next}, remote(next){++refreshToken;state=next;if(host.querySelector('.nw-studio')&&mode==='list')draw()}};
}
