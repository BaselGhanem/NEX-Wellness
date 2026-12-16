const STORAGE_KEY='nex-wellness.field-visits.v1';
const REP_ROLES=new Set(['mr','rep2','rep3','rep4','rep']);
const TEAM_ROLES=new Set(['supervisor','country','gm','commercial-supervisor','commercial_supervisor']);
export const visitObjectives=['Routine follow-up','New product introduction','Stock or availability check','Order follow-up','Training or merchandising','Other'];
export const visitOutcomes=['Completed','Follow-up needed','Order opportunity','Contact unavailable'];
const e=value=>String(value??'').replace(/[&<>"']/g,t=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[t]));
const key=value=>String(value??'').normalize('NFKC').toLowerCase().replace(/[\u0640\u064b-\u065f\u0670]/g,'').replace(/[أإآٱ]/g,'ا').replace(/ى/g,'ي').trim();
const text=(value,limit)=>String(value??'').trim().slice(0,limit);
export function localVisitDate(date=new Date()){
 return [date.getFullYear(),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-');
}
function isDate(value){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;
 const t=new Date(value+'T12:00:00Z');
 return Number.isFinite(+t)&&t.toISOString().slice(0,10)===value;
}
function formatDate(value){
 if(!isDate(value))return '—';
 return new Intl.DateTimeFormat('en-JO',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(value+'T12:00:00Z'));
}
function repId(record){return String(record?.rep??record?.repId??'')}
function scope(ctx={}){
 const role=String(ctx.role??''), rep=String(ctx.rep??ctx.repId??'');
 return {team:TEAM_ROLES.has(role),canLog:REP_ROLES.has(role)&&!!rep,rep};
}
export function getVisits(storage=globalThis.localStorage){
 try{const value=JSON.parse(storage?.getItem(STORAGE_KEY)??'[]');return Array.isArray(value)?value.filter(v=>v&&typeof v==='object'&&typeof v.id==='string'&&typeof v.rep==='string'):[];}
 catch{return [];}
}
export function visibleVisits(visits,ctx,filter={}){
 const {team,canLog,rep}=scope(ctx);
 if(!team&&!canLog)return [];
 const q=key(filter.search);
 return visits.filter(v=>(team?(!filter.rep||v.rep===filter.rep):v.rep===rep)
  &&(!filter.outcome||v.outcome===filter.outcome)
  &&(!q||key([v.customerName,v.area,v.objective,v.notes].join(' ')).includes(q)))
 .sort((a,b)=>String(b.date).localeCompare(String(a.date))||String(b.createdAt).localeCompare(String(a.createdAt))||String(b.id).localeCompare(String(a.id)));
}
export function saveVisit(input,ctx,{storage=globalThis.localStorage,now=new Date(),id=()=>globalThis.crypto.randomUUID()}={}){
 const {rep,canLog}=scope(ctx);
 if(!canLog)throw new Error('Only sales representatives can log a visit.');
 const customer=(ctx.customers||[]).find(x=>String(x.id)===String(input.customerId)&&repId(x)===rep);
 if(!customer)throw new Error('Choose a pharmacy from your assigned accounts.');
 const date=String(input.date??''),followUp=String(input.followUp??'');
 if(!isDate(date)||date>localVisitDate(now))throw new Error('Enter a valid visit date no later than today.');
 if(followUp&&(!isDate(followUp)||followUp<date))throw new Error('The follow-up date must be on or after the visit date.');
 if(!visitObjectives.includes(input.objective)||!visitOutcomes.includes(input.outcome))throw new Error('Select a visit objective and outcome.');
 const visit={id:String(id()),customerId:String(customer.id),customerName:text(customer.name,240),area:text(customer.area,125),rep,date,
  objective:input.objective,outcome:input.outcome,notes:text(input.notes,500),followUp,createdAt:now.toISOString()};
 if(!storage?.setItem)throw new Error('This browser could not save the visit.');
 try{storage.setItem(STORAGE_KEY,JSON.stringify([...getVisits(storage),visit]));}
 catch{throw new Error('This browser could not save the visit. Your entries are still in the form.');}
 return visit;
}
const selectOptions=(values,placeholder)=>`<option value="">${e(placeholder)}</option>`+values.map(x=>`<option value="${e(typeof x==='string'?x:x.id)}">${e(typeof x==='string'?x:x.name)}</option>`).join('');
const calendar='<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M8 3v4m8-4v4M3 10h18m-13 5 2 2 4-4"/></svg>';
const plus='<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>';
function viewHtml(ctx){
 const {team,canLog,rep}=scope(ctx);
 if(!team&&!canLog)return `<section class="nx-crm-card"><h2>Field CRM</h2><p>This view is unavailable for this profile.</p></section>`;
 const clients=(ctx.customers||[]).filter(c=>repId(c)===rep).sort((a,b)=>String(a.name).localeCompare(b.name,'ar'));
 const representatives=(ctx.reps||[]);
 return `<section class="nx-crm" aria-label="Field CRM">
  <div class="nx-crm-hero">
   <div><span class="nx-crm-kicker">COMMERCIAL WORKSPACE / FIELD CRM</span><h1>Pharmacy <em>visits</em></h1><p>${team?'See visit outcomes and follow-ups across your commercial team.':'Log a visit and keep your next steps tied to the pharmacy.'}</p></div>
   <div class="nx-crm-hero-action">${canLog&&clients.length?`<button type="button" class="nx-crm-primary" data-nxcrm-toggle aria-expanded="false" aria-controls="nx-crm-entry">${plus} Log visit</button>`:calendar}</div>
  </div>
  <div class="nx-crm-metrics" data-nxcrm-metrics></div>
  ${canLog&&clients.length?`<section class="nx-crm-card" id="nx-crm-entry" hidden><div class="nx-crm-sectionhead"><div><span class="nx-crm-kicker">NEW ENTRY</span><h2>Log a pharmacy visit</h2></div><button type="button" class="nx-crm-quiet" data-nxcrm-cancel>Close</button></div>
    <form data-nxcrm-entry><div class="nx-crm-fields">
     <label class="nx-crm-span">Pharmacy <select name="customerId" required>${selectOptions(clients.map(x=>({id:x.id,name:x.name})),'Select an assigned pharmacy')}</select></label>
     <label>Visit date <input type="date" name="date" value="${localVisitDate()}" max="${localVisitDate()}" required></label>
     <label>Objective <select name="objective" required>${selectOptions(visitObjectives,'Select an objective')}</select></label>
     <label>Outcome <select name="outcome" required>${selectOptions(visitOutcomes,'Select an outcome')}</select></label>
     <label>Follow-up date <input type="date" name="followUp" min="${localVisitDate()}"></label>
     <label class="nx-crm-span">Notes <textarea name="notes" rows="3" maxlength="500" placeholder="What happened and what should happen next?"></textarea></label>
    </div><footer class="nx-crm-formfoot"><span>Only pharmacies assigned to you are available.</span><button class="nx-crm-primary" type="submit">Save visit</button></footer>
    <p class="nx-crm-message" data-nxcrm-message role="alert" hidden></p>
    </form></section>`:canLog?`<p class="nx-crm-card">There are no approved pharmacies assigned to this profile yet.</p>`:''}
  <section class="nx-crm-card nx-crm-log">
   <div class="nx-crm-sectionhead"><div><span class="nx-crm-kicker">FIELD ACTIVITY</span><h2>${team?'Team visit log':'My visit log'}</h2></div><span data-nxcrm-count class="nx-crm-count"></span></div>
   <form data-nxcrm-filter class="nx-crm-filters" role="search">
    <label>Search visits<input name="search" type="search" placeholder="Pharmacy name or notes"></label>
    ${team?`<label>Representative <select name="rep">${selectOptions(representatives,'All representatives')}</select></label>`:''}
    <label>Outcome <select name="outcome">${selectOptions(visitOutcomes,'All outcomes')}</select></label>
   </form>
   <div data-nxcrm-list></div>
  </section><span class="nx-crm-sr" data-nxcrm-announcement role="status"></span>
 </section>`;
}
function listHtml(rows,ctx,filtered){
 if(!rows.length)return `<div class="nx-crm-empty">${calendar}<strong>${filtered?'No visits match your filters.':'No visits logged yet.'}</strong><p>${filtered?'Clear a filter or try another pharmacy.':scope(ctx).team?'Visits appear here after a representative logs them.':'Select Log visit to create your first entry.'}</p></div>`;
 const names=new Map((ctx.reps||[]).map(r=>[String(r.id),r.name]));
 return `<ul class="nx-crm-visit-list">${rows.map(row=>`<li><article class="nx-crm-visit">
  <div><div class="nx-crm-visitmeta"><time datetime="${e(row.date)}">${e(formatDate(row.date))}</time><span>${e(row.area)}</span></div><h3><bdi>${e(row.customerName)}</bdi></h3>
   <p>${e(row.objective)}${scope(ctx).team?` · ${e(names.get(row.rep)??row.rep)}`:''}</p></div>
  <div class="nx-crm-outcome"><span data-result="${row.outcome==='Follow-up needed'?'follow-up':row.outcome==='Completed'?'completed':'other'}">${e(row.outcome)}</span>
   ${row.followUp?`<small>Follow-up: <time datetime="${e(row.followUp)}">${e(formatDate(row.followUp))}</time></small>`:''}</div>
  ${row.notes?`<p class="nx-crm-notes" dir="auto">${e(row.notes)}</p>`:''}</article></li>`).join('')}</ul>`;
}
export function mountNexCrm(root,{getContext,storage=globalThis.localStorage}){
 let filter={};
 function renderList(){
  const ctx=getContext(), raw=getVisits(storage), all=visibleVisits(raw,ctx), rows=visibleVisits(raw,ctx,filter);
  const now=localVisitDate();
  const thisMonth=all.filter(x=>typeof x.date==='string'&&x.date.slice(0,7)===now.slice(0,7)).length;
  const following=all.filter(x=>typeof x.followUp==='string'&&x.followUp>=now).length;
  root.querySelector('[data-nxcrm-metrics]').innerHTML=`<div><span>Total visits</span><strong>${all.length}</strong></div><div><span>This month</span><strong>${thisMonth}</strong></div><div><span>Upcoming follow-ups</span><strong>${following}</strong></div>`;
  root.querySelector('[data-nxcrm-count]').textContent=`${rows.length} ${rows.length===1?'visit':'visits'}`;
  root.querySelector('[data-nxcrm-list]').innerHTML=listHtml(rows,ctx,Object.values(filter).some(Boolean));
 }
 function render(){
  const ctx=getContext();
  root.innerHTML=viewHtml(ctx);
  const filterForm=root.querySelector('[data-nxcrm-filter]');
  if(!filterForm)return;
  for(const [name,value] of Object.entries(filter)){if(filterForm.elements[name])filterForm.elements[name].value=value;}
  const syncFilters=()=>{filter=Object.fromEntries(new FormData(filterForm));renderList();};
  filterForm.addEventListener('input',syncFilters);
  filterForm.addEventListener('submit',ev=>{ev.preventDefault();syncFilters();});
  const toggle=root.querySelector('[data-nxcrm-toggle]');
  const section=root.querySelector('#nx-crm-entry'), form=root.querySelector('[data-nxcrm-entry]');
  if(toggle&&form){
   function show(open){
    section.hidden=!open;toggle.setAttribute('aria-expanded',String(open));
    if(open){section.scrollIntoView({block:'nearest'});form.elements.customerId.focus({preventScroll:true});}else toggle.focus({preventScroll:true});
   }
   toggle.addEventListener('click',()=>show(section.hidden));
   root.querySelector('[data-nxcrm-cancel]').addEventListener('click',()=>show(false));
   form.elements.date.addEventListener('change',()=>{form.elements.followUp.min=form.elements.date.value;});
   form.addEventListener('submit',ev=>{
    ev.preventDefault();
    const status=root.querySelector('[data-nxcrm-message]');
    status.hidden=true;
    try{
     saveVisit(Object.fromEntries(new FormData(form)),getContext(),{storage});
     form.reset();form.elements.followUp.min=form.elements.date.value;
     filter={};filterForm.reset();renderList();show(false);
     root.querySelector('[data-nxcrm-announcement]').textContent='Visit saved.';
    }catch(error){status.hidden=false;status.textContent=error.message;}
   });
  }
  renderList();
 }
 render();return {render};
}
