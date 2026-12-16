const KEY='nex.pharmacy.onboarding.v1';
const repRoles=new Set(['rep','mr','rep2','rep3','rep4']);
const roleType=id=>repRoles.has(id)?'rep':id==='country'||id==='gm'?'gm':id==='supervisor'?'supervisor':'';
const labels={supervisor:'Supervisor review',gm:'GM review',approved:'Approved',returned:'Changes requested',rejected:'Declined'};
const actorLabels={rep:'Representative',supervisor:'Commercial Supervisor',gm:'GM'};
const governorates=['Amman','Irbid','Zarqa','Balqa','Mafraq','Jerash','Ajloun','Madaba','Karak','Tafilah','Ma’an','Aqaba'];
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const clean=(s,max)=>String(s??'').trim().replace(/\s+/g,' ').slice(0,max);
const canonical=s=>String(s??'').split(/\s+\/\s+/)[0].normalize('NFKC').toLowerCase().replace(/[\u0640\u064b-\u065f\u0670]/g,'').replace(/[أإآٱ]/g,'ا').replace(/ى/g,'ي').replace(/[\p{P}\p{Z}]/gu,'');
const notes=s=>String(s??'').trim().slice(0,600);
function browserStore(){try{return globalThis.localStorage}catch{return null}}
export function readPharmacyRequests(storage=browserStore()){
 try{const rows=JSON.parse(storage?.getItem(KEY)||'[]');return Array.isArray(rows)?rows.filter(row=>row&&Array.isArray(row.history)&&labels[row.status]):[]}catch{return[]}
}
export function approvedPharmacies(storage=browserStore()){
 return readPharmacyRequests(storage).filter(row=>row.status==='approved').map(row=>({
   id:row.id,name:row.name,rep:row.rep,repId:row.rep,area:row.area,areaAr:row.area,governorate:row.governorate,segment:'B',address:row.address
 }));
}
export function pharmacyPendingCount(role,storage=browserStore()){
 const key=roleType(role);return ['supervisor','gm'].includes(key)?readPharmacyRequests(storage).filter(x=>x.status===key).length:0;
}
const error=msg=>{throw new Error(msg)};
const dateLabel=at=>{const d=new Date(at);return Number.isNaN(d.valueOf())?'':new Intl.DateTimeFormat('en-JO',{dateStyle:'medium',timeStyle:'short'}).format(d)};
const repKey=ctx=>typeof ctx.rep==='string'?ctx.rep:ctx.rep?.id;
export function changePharmacyRequest(rows,ctx,cmd,at=new Date().toISOString()){
 const who=roleType(ctx.role),rep=repKey(ctx);
 const event=(action,note='')=>({action,note,at,who,person:clean(ctx.person||ctx.rep?.name||actorLabels[who],100)});
 const old=rows.find(row=>row.id===cmd.id);
 if(cmd.action==='submit'){
  if(who!=='rep'||!rep)error('Sign in as a representative to submit a pharmacy.');
  if(cmd.id&&(!old||old.rep!==rep||old.status!=='returned'))error('Only a returned request can be revised by its representative.');
  const name=clean(cmd.name,96),area=clean(cmd.area,72),governorate=clean(cmd.governorate,32),address=clean(cmd.address,160);
  if(name.length<3||area.length<2||!governorates.includes(governorate))error('Enter a pharmacy name, an area and a governorate.');
  const duplicate=x=>canonical(x.name)===canonical(name)&&canonical(x.area)===canonical(area)&&(!x.governorate||canonical(x.governorate)===canonical(governorate));
  if((ctx.customers||[]).some(duplicate)||rows.some(row=>row.id!==cmd.id&&row.status!=='rejected'&&duplicate(row)))error('A pharmacy with this name and area already exists or is under review.');
  const id=old?.id??String(cmd.newId??'');
  if(!id||(!old&&rows.some(x=>x.id===id)))error('Could not allocate a request number. Try again.');
  const row={id,name,area,governorate,address,rep,repName:old?.repName||clean(ctx.person||ctx.rep?.name||rep,100),status:'supervisor',createdAt:old?.createdAt||at,updatedAt:at,history:[...(old?.history||[]),event(old?'Resubmitted':'Submitted',notes(cmd.note))]};
  return {rows:old?rows.map(x=>x.id===id?row:x):[row,...rows],row};
 }
 if(!old||!['supervisor','gm'].includes(who)||old.status!==who)error('This request is not awaiting your decision.');
 const allowed={approve:who==='supervisor'?'gm':'approved',return:'returned',reject:'rejected'};
 if(!Object.hasOwn(allowed,cmd.action))error('Choose a valid decision.');
 const note=notes(cmd.note);
 if(cmd.action!=='approve'&&!note)error('Add a note so the representative knows why.');
 const status=allowed[cmd.action], action=cmd.action==='approve'?(who==='gm'?'Approved and added to directory':'Approved for GM review'):cmd.action==='return'?'Returned for changes':'Declined';
 const row={...old,status,updatedAt:at,history:[...old.history,event(action,note)]};
 return {rows:rows.map(x=>x.id===old.id?row:x),row};
}
function allocate(rows){
 const used=new Set(rows.map(x=>x.id));
 let n=1;while(used.has('NX-NEW-'+String(n).padStart(4,'0')))n++;
 return 'NX-NEW-'+String(n).padStart(4,'0');
}
const stepLabels=['Representative','Commercial Supervisor','GM'];
function progress(status){
 const i=({supervisor:1,gm:2,approved:3,returned:0,rejected:-1})[status]??0;
 return '<ol class="nx-ph-steps" aria-label="Approval stages">'+stepLabels.map((step,j)=>`<li class="${j<i?'nx-ph-step-complete':j===i?'nx-ph-step-current':''}"><span aria-hidden="true">${j<i?'✓':j+1}</span>${step}</li>`).join('')+'</ol>';
}
export function mountNexPharmacies(root,{getContext,onApproved,onChanged,storage=browserStore()}={}){
 let selected='',editing='',filter='inbox',sessionRole='';
 function persist(result){
  if(!storage)error('This browser could not save the request.');
  storage.setItem(KEY,JSON.stringify(result.rows));
  if(result.row.status==='approved')onApproved?.(approvedPharmacies(storage).find(c=>c.id===result.row.id));
  onChanged?.(result.row);
 }
 function render(){
  const ctx=getContext?.()||{},who=roleType(ctx.role),rep=repKey(ctx);
  const roleKey=ctx.role+'|'+rep;
  if(roleKey!==sessionRole){sessionRole=roleKey;selected='';editing='';filter='inbox'}
  if(!who){root.innerHTML='<p class="nx-ph-empty">Pharmacy onboarding is not available for this role.</p>';return}
  const all=readPharmacyRequests(storage), scoped=(who==='rep'?all.filter(x=>x.rep===rep):all).slice().sort((a,b)=>String(b.updatedAt).localeCompare(String(a.updatedAt)));
  const inbox=scoped.filter(x=>who==='rep'?['supervisor','gm','returned'].includes(x.status):x.status===who);
  const list=filter==='inbox'?inbox:scoped;
  const current=list.find(x=>x.id===selected)||list[0], edit=scoped.find(x=>x.id===editing&&x.status==='returned');
  selected=current?.id||'';
  root.innerHTML=`<section class="nx-ph">
   <header class="nx-ph-hero"><div><p>COMMERCIAL OPERATIONS / PHARMACY ONBOARDING</p><h2>${who==='rep'?'New pharmacy':'Pharmacy approvals'}</h2><span>${who==='rep'?'Request a pharmacy for your territory and follow it to approval.':'Review new pharmacy requests and see the full decision history.'}</span></div>
    <div class="nx-ph-hero-index"><strong>${inbox.length}</strong><span>${who==='rep'?'OPEN REQUESTS':'AWAITING YOUR DECISION'}</span></div></header>
   ${who==='rep'?`<form class="nx-ph-panel nx-ph-form" data-nx-request>
    <div class="nx-ph-panel-head"><div><h3>${edit?'Revise pharmacy request':'Request a pharmacy'}</h3><p>Only approved pharmacies can be used in a new order.</p></div>${edit?'<button type="button" class="nx-ph-btn" data-nx-action="cancel">New request instead</button>':''}</div>
    <div class="nx-ph-fields">
      <label>Pharmacy name<input name="name" required minlength="3" maxlength="96" dir="auto" value="${esc(edit?.name)}" placeholder="صيدلية ..."></label>
      <label>Governorate<select name="governorate" required><option value="">Select a governorate</option>${governorates.map(g=>`<option ${g===edit?.governorate?'selected':''}>${g}</option>`).join('')}</select></label>
      <label>Area<input name="area" required minlength="2" maxlength="72" dir="auto" value="${esc(edit?.area)}" placeholder="e.g. Jabal Amman"></label>
      <label>Address <span>optional</span><input name="address" maxlength="160" dir="auto" value="${esc(edit?.address)}" placeholder="Street or landmark"></label>
      <label class="nx-ph-full">Note for review <span>optional</span><textarea name="note" maxlength="600" dir="auto" rows="2"></textarea></label>
    </div>
    <button class="nx-ph-btn nx-ph-primary" type="submit">${edit?'Resubmit to Supervisor':'Send to Commercial Supervisor'}</button></form>`:''}
   <div class="nx-ph-work">
    <section class="nx-ph-panel"><div class="nx-ph-panel-head"><div><h3>${who==='rep'?'My pharmacy requests':'Review inbox'}</h3></div><div class="nx-ph-switch"><button type="button" data-nx-action="inbox" aria-pressed="${filter==='inbox'}">${who==='rep'?'Open':'To review'}</button><button type="button" data-nx-action="all" aria-pressed="${filter==='all'}">All</button></div></div>
    <div class="nx-ph-list">${list.length?list.map(item=>`<button type="button" data-nx-id="${esc(item.id)}" aria-pressed="${item.id===selected}"><span><b dir="auto">${esc(item.name)}</b><small>${esc(item.area)} · ${esc(item.repName)}</small></span><span class="nx-ph-pill nx-ph-${item.status}">${labels[item.status]}</span></button>`).join(''):`<div class="nx-ph-empty">${who==='rep'?'No requests in this view yet.':'Nothing awaiting your decision.'}</div>`}</div></section>
    ${current?`<section class="nx-ph-panel nx-ph-detail"><div class="nx-ph-panel-head"><div><span class="nx-ph-code">${esc(current.id)}</span><h3 dir="auto">${esc(current.name)}</h3><p>${esc(current.area)}, ${esc(current.governorate)} · ${esc(current.repName)}</p></div><span class="nx-ph-pill nx-ph-${current.status}">${labels[current.status]}</span></div>
    ${current.address?`<p class="nx-ph-address" dir="auto">${esc(current.address)}</p>`:''}${progress(current.status)}
    ${who===current.status?`<form data-nx-decision><label>Decision note <span>required for return or decline</span><textarea name="note" rows="2" maxlength="600" dir="auto"></textarea></label>
      <div class="nx-ph-actions"><button class="nx-ph-btn nx-ph-primary" value="approve" type="submit">${who==='gm'?'Approve and add pharmacy':'Approve for GM review'}</button><button class="nx-ph-btn" value="return" type="submit">Request changes</button><button class="nx-ph-btn nx-ph-decline" value="reject" type="submit">Decline</button></div></form>`:''}
    ${who==='rep'&&current.status==='returned'?'<button type="button" class="nx-ph-btn nx-ph-primary" data-nx-action="edit">Revise and resubmit</button>':''}
    <details class="nx-ph-audit"><summary>Decision history (${current.history.length})</summary><ol>${current.history.slice().reverse().map(h=>`<li><b>${esc(h.action)}</b><small>${esc(h.person)} · ${esc(dateLabel(h.at))}</small>${h.note?`<p dir="auto">${esc(h.note)}</p>`:''}</li>`).join('')}</ol></details></section>`:''}
   </div><p class="nx-ph-feedback" role="status" hidden></p></section>`;
 }
 function show(msg,errorState=false){
  const node=root.querySelector('.nx-ph-feedback');if(!node)return;
  node.hidden=false;node.textContent=msg;node.classList.toggle('nx-ph-feedback-error',errorState);
  (root.querySelector('[data-nx-decision]')||root.querySelector('[data-nx-request]'))?.prepend(node);
 }
 root.addEventListener('click',event=>{
  const target=event.target.closest('button');if(!target||!root.contains(target))return;
  if(target.dataset.nxId){selected=target.dataset.nxId;render();return}
  switch(target.dataset.nxAction){
   case 'inbox':case 'all':filter=target.dataset.nxAction;selected='';render();break;
   case 'edit':editing=selected;render();root.querySelector('[name=name]')?.focus();break;
   case 'cancel':editing='';render();root.querySelector('[name=name]')?.focus();break;
  }
 });
 root.addEventListener('submit',event=>{
  const form=event.target;
  if(!form.matches('[data-nx-request],[data-nx-decision]'))return;
  event.preventDefault();
  const input=Object.fromEntries(new root.ownerDocument.defaultView.FormData(form));
  const rows=readPharmacyRequests(storage);
  const submission=form.matches('[data-nx-request]');
  const cmd=submission?{...input,action:'submit',id:editing,newId:allocate(rows)}:{...input,action:event.submitter?.value,id:selected};
  if(!cmd.action)return;
  let result;
  try{result=changePharmacyRequest(rows,getContext?.()||{},cmd);persist(result)}catch(ex){show(ex.message,true);return}
  editing='';selected=result.row.id;filter=submission?'inbox':'all';render();
  show(result.row.status==='approved'?'Pharmacy approved and available for orders.':submission?'Request sent to the Commercial Supervisor.':'Decision saved.');
 });
 render();return render;
}
