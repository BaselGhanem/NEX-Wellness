export const foundationKey='nex-wellness.foundation.v1';
export const entityTypes={pharmacy:'Pharmacy',doctor:'Doctor',warehouse:'Warehouse',center:'Health center'};
const areas={
 Amman:['Amman','Jabal Amman','Shmeisani','Abdali','Gardens','Khalda','Sweifieh','Jubeiha','Tabarbour','Marj Al Hamam','Al Quwaysimah','Wadi Al Seer','Sahab'],
 Irbid:['Irbid','Al Husn','Aidoun','Ramtha','Bani Kenana','Koura'],Zarqa:['Zarqa','Russeifa','Hashemiyah','Azraq'],
 Balqa:['Salt','Fuheis','Mahis','Ain Al Basha','Deir Alla'],Mafraq:['Mafraq','Ruwaished','Umm Al Jimal'],
 Jerash:['Jerash','Souf','Sakib'],Ajloun:['Ajloun','Anjara','Kufranjah'],Madaba:['Madaba','Dhiban','Ma’in'],
 Karak:['Karak','Mazar','Ghor Al Safi'],Tafilah:['Tafilah','Busayra','Hasa'],'Ma’an':['Ma’an','Petra','Shobak'],Aqaba:['Aqaba','Quweira','Wadi Rum']
};
export const areaOptions=Object.entries(areas).flatMap(([governorate,list])=>list.map(area=>({id:governorate+' / '+area,governorate,area})));
// Private, manager-maintained coverage lists. Existing entity area keys remain unchanged.
export function parseCoverage(raw){
 if(typeof raw!=='string'||!raw.trim())return [];
 const rows=raw.split(/\r?\n/).map(x=>x.trim()).filter(Boolean).map(line=>{
  const [pair,label]=line.split(' | '),i=pair.indexOf(' / ');
  if(i<1||!pair.slice(i+3).trim())throw Error('Use Governorate / Area, one per line.');
  const governorate=pair.slice(0,i).trim(),area=pair.slice(i+3).trim();
  if(governorate.length>100||area.length>100||String(label||'').length>100)throw Error('Area name too long.');
  return {id:governorate+' / '+area,governorate,area,name:label?.trim()||area};
 });
 if(rows.length>100||new Set(rows.map(x=>x.id)).size!==rows.length)throw Error('Remove duplicate areas; maximum 100 per representative.');
 return rows;
}
export const assignedAreaOptions=(dataset,rep)=>dataset?.territoryAreas?.[rep]||areaOptions.map(a=>({...a,name:a.id}));
const none=()=>({entities:[],assignments:{},prices:{},profiles:{},inactive:{},audit:[]});
const text=(v,n)=>typeof v==='string'?v.trim().replace(/\s+/g,' ').slice(0,n):'';
const key=v=>text(v,160).normalize('NFKC').toLowerCase().replace(/[\u0640\u064b-\u065f\u0670]/g,'').replace(/[أإآٱ]/g,'ا').replace(/ى/g,'ي').replace(/[\p{P}\p{Z}]/gu,'');
const pharmacyKey=v=>key(v).replace(/ة/g,'ه').replace(/^(صيدليه|صيدليات|pharmacy|صيدله|صيدبيه)/,'');
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function readFoundation(storage=globalThis.localStorage){
 try { const x=JSON.parse(storage.getItem(foundationKey));return x&&Array.isArray(x.entities)&&Array.isArray(x.audit)?{...none(),...x}:none(); } catch { return none(); }
}
export const isManage=role=>role==='supervisor'||role==='country';
const fail=message=>{throw Error(message)};
const owner=x=>x.repId||x.rep;
export function directoryRows(state,legacy=[]){
 return [...legacy,...state.entities].map(x=>{const a=Object.hasOwn(state.assignments,x.id)?state.assignments[x.id]:owner(x);return {...x,type:x.type||'pharmacy',repId:a,rep:a};});
}
export function visibleDirectory(rows,ctx){
 return (isManage(ctx.role)?rows:ctx.rep?rows.filter(x=>owner(x)===ctx.rep):[]).slice().sort((a,b)=>a.name.localeCompare(b.name,'ar'));
}
export function updateFoundation(s,cmd,ctx,{id=()=>globalThis.crypto.randomUUID(),at=new Date().toISOString()}={}){
 const admin=isManage(ctx.role), rep=ctx.rep, next=structuredClone(s);
 const teams=ctx.reps??[], person=ctx.person||ctx.role;
 const audit=(type,target,from,to)=>next.audit.push({type,target,from,to,person,at});
 if(cmd.type==='add'){
  if(!rep||!teams.some(x=>x.id===rep))fail('Only a representative can add a new entity.');
  const k=cmd.entityType,area=(ctx.areaOptions||areaOptions).find(x=>x.id===cmd.area);
  const name=text(cmd.name,120),contact=text(cmd.contact,100),phone=text(cmd.phone,32),address=text(cmd.address,160),bestTime=text(cmd.bestTime,5),frequency=cmd.frequency===''||cmd.frequency===undefined||cmd.frequency===null?null:Number(cmd.frequency),interval=cmd.interval||'';
  if(!Object.hasOwn(entityTypes,k)||!area||name.length<3||(contact&&contact.length<2)||(phone&&(!/^\+?[0-9 ()-]{7,24}$/.test(phone)||phone.replace(/\D/g,'').length<7))||(bestTime&&!/^([01]\d|2[0-3]):[0-5]\d$/.test(bestTime)))fail('Complete the entity, area, contact, mobile and preferred time.');
  if(!((frequency===null&&!interval)||(Number.isInteger(frequency)&&frequency>=1&&frequency<=99&&['week','month'].includes(interval))))fail('Enter the visit frequency and its period.');
  const rows=directoryRows(s,ctx.legacy);
  if(rows.some(x=>x.type===k&&(k==='pharmacy'?pharmacyKey(x.name)===pharmacyKey(name):key(x.name)===key(name))&&key(x.area)===key(area.area)&&(!x.governorate||key(x.governorate)===key(area.governorate))))fail('An entity with the same type, name and area already exists.');
  const row={id:'NX-ENTITY-'+id(),type:k,name,contact,phone,address,bestTime,frequency,interval,area:area.area,governorate:area.governorate,repId:rep,rep,segment:'',createdAt:at};
  next.entities.push(row);audit('Entity added',row.id,null,rep);
 } else if(cmd.type==='assign'){
  if(!admin)fail('Only a supervisor or the GM can reassign entities.');
  const row=directoryRows(s,ctx.legacy).find(x=>x.id===cmd.id);
  if(!row||!teams.some(x=>x.id===cmd.repId))fail('Choose a valid entity and representative.');
  if(owner(row)===cmd.repId)return s;
  next.assignments[row.id]=cmd.repId;audit('Entity reassigned',row.id,owner(row),cmd.repId);
 } else if(cmd.type==='price'){
  if(!admin)fail('Only a supervisor or the GM can change product prices.');
  const p=(ctx.products??[]).find(x=>x.id===cmd.id), value=String(cmd.value??'').trim();
  if(!p||!/^\d{1,6}(?:\.\d{1,3})?$/.test(value)||Number(value)<=0)fail('Enter a positive price in JOD, up to three decimals.');
  const fils=Math.round(Number(value)*1000), old=next.prices[p.id]??Math.round(p.price*1000);
  if(old===fils)return s;
  next.prices[p.id]=fils;audit('Price changed',p.id,old,fils);
 } else if(cmd.type==='profile'){
  if(ctx.role!=='country')fail('Only the GM can rename a demo profile.');
  const p=(ctx.profiles??[]).find(x=>x.id===cmd.id),name=text(cmd.name,100);
  if(!p||name.length<3)fail('Choose a profile and enter a display name.');
  const old=next.profiles[p.id]||p.person;
  const inactive=p.id!=='country'&&cmd.access==='inactive';
  if(old!==name){next.profiles[p.id]=name;audit('Profile renamed',p.id,old,name);}
  if(p.id!=='country'&&['active','inactive'].includes(cmd.access)&&Boolean(next.inactive[p.id])!==inactive){next.inactive[p.id]=inactive;audit('Profile access changed',p.id,!inactive,inactive);}
  if(next.audit.length===s.audit.length)return s;
 } else fail('Unknown action.');
 return next;
}
export function persistFoundation(cmd,ctx,storage=globalThis.localStorage){
 const old=readFoundation(storage),next=updateFoundation(old,cmd,ctx);
 if(old!==next)storage.setItem(foundationKey,JSON.stringify(next));
 return next;
}
const opts=(rows,v)=>rows.map(([id,name])=>`<option value="${esc(id)}" ${id===v?'selected':''}>${esc(name)}</option>`).join('');
const btn=(label)=>`<button class="button primary" type="submit">${label}</button>`;
const field=(label,fragment)=>`<label class="field"><span>${label}</span>${fragment}</label>`;
export function mountFoundation(root,{context,onChanged,settings=false}){
 let selected='',query='',kind='',message='',error=false,active='prices';
 function filtered(c,s){
  return visibleDirectory(directoryRows(s,c.legacy),c).filter(x=>(!kind||x.type===kind)&&(!query||key([x.name,x.area,x.governorate].join(' ')).includes(key(query))));
 }
 const tiles=(rows,c)=>rows.slice(0,48).map(x=>`<button type="button" class="nf-entry" data-entity="${esc(x.id)}" aria-pressed="${x.id===selected}"><strong dir="auto">${esc(x.name)}</strong><small>${esc(entityTypes[x.type])} · <bdi>${esc(x.area)}</bdi></small><small>${esc(c.reps.find(r=>r.id===x.repId)?.name||'')}</small></button>`).join('');
 function render(){
  const c=context(), s=readFoundation(), rows=filtered(c,s), row=rows.find(x=>x.id===selected),admin=isManage(c.role);
  const feedback=`<p class="nf-feedback" role="${error?'alert':'status'}">${esc(message)}</p>`;
  if(settings){
   root.innerHTML=`<div class="nf"><header class="nf-head"><small>NEX WELLNESS · WORKSPACE</small><h1>Workspace settings</h1><p>Changes apply in this browser only.</p></header>${feedback}<nav class="nf-tabs" aria-label="Settings sections"><button class="button ghost" data-foundation-tab="prices" aria-pressed="${active==='prices'}">Product prices</button>${c.role==='country'?'<button class="button ghost" data-foundation-tab="profiles">User profiles</button>':''}</nav>
   ${active==='profiles'&&c.role==='country'?`<section class="nf-card"><h2>Demo profiles</h2><p>Display names only. This is not a real login or access control.</p>${c.profiles.map(p=>`<form class="nf-inline" data-action="profile"><input type="hidden" name="id" value="${esc(p.id)}">${field(esc(p.label),`<input required minlength="3" maxlength="100" name="name" value="${esc(p.person)}">`)}${p.id!=='country'?field('Availability',`<select name="access">${opts([['active','Active'],['inactive','Inactive']],s.inactive[p.id]?'inactive':'active')}</select>`):''}${btn('Save name')}</form>`).join('')}</section>`:`<section class="nf-card"><h2>Product prices</h2><p>One price per product. Saved orders keep their recorded price.</p>${c.products.map(p=>`<form class="nf-inline" data-action="price"><input type="hidden" name="id" value="${esc(p.id)}">${field(esc(p.name)+' · JOD',`<input required type="number" min="0.001" max="999999.999" step="0.001" name="value" inputmode="decimal" value="${esc(p.price)}"${admin?'':' readonly'}>`)}${admin?btn('Save price'):''}</form>`).join('')}</section>`}</div>`;
   return;
  }
  root.innerHTML=`<div class="nf"><header class="nf-head"><small>NEX WELLNESS · FIELD DIRECTORY</small><h1>Client directory</h1><p>${c.rep?'New entities are available immediately and assigned to you.':'Find entities and update their representative.'}</p></header>${feedback}
  ${c.rep?`<details class="nf-card nf-add" ${!query&&!kind&&!selected?'open':''}><summary>Add an entity</summary><form data-action="add"><div class="nf-grid">
    ${field('Entity type',`<select required name="entityType">${opts(Object.entries(entityTypes))}</select>`)}
    ${field('Entity name','<input required minlength="3" maxlength="120" name="name" dir="auto">')}
    ${field('Area','<select required name="area"><option value="">Choose an area</option>'+opts(areaOptions.map(x=>[x.id,x.id]))+'</select>')}
    ${field('Address (optional)','<input maxlength="160" name="address" dir="auto">')}
    ${field('Contact person','<input minlength="2" maxlength="100" name="contact" dir="auto">')}
    ${field('Mobile number','<input type="tel" name="phone" maxlength="32" autocomplete="off">')}
    ${field('Preferred visit time','<input type="time" name="bestTime">')}
    ${field('Visit frequency',`<div class="nf-frequency"><input type="number" min="1" max="99" name="frequency"><select name="interval" aria-label="Visit frequency period">${opts([['','Not specified'],['month','per month'],['week','per week']])}</select></div>`)}
    </div>${btn('Add entity')}</form></details>`:''}
  <div class="nf-layout"><section class="nf-card"><h2>Entities</h2><div class="nf-grid">${field('Search',`<input type="search" data-search-dir value="${esc(query)}" placeholder="Name or area">`)}${field('Type',`<select data-kind>${opts([['','All types'],...Object.entries(entityTypes)],kind)}</select>`)}</div><p class="nf-count">${rows.length} results${rows.length>48?' · search to narrow the list':''}</p><div class="nf-list">${tiles(rows,c)||'<p>No matching entities.</p>'}</div></section>
  <section class="nf-card nf-detail">${row?`<h2 dir="auto">${esc(row.name)}</h2><dl>${[['Type',entityTypes[row.type]],['Area',row.area],['Address',row.address],['Contact',row.contact],['Mobile',row.phone],['Preferred time',row.bestTime],['Visit frequency',row.frequency?row.frequency+' per '+row.interval:'']].filter(([,v])=>v).map(([k,v])=>`<dt>${k}</dt><dd dir="auto">${esc(v)}</dd>`).join('')}</dl>
    ${admin?`<form class="nf-inline" data-action="assign"><input type="hidden" name="id" value="${esc(row.id)}">${field('Assigned representative',`<select name="repId">${opts(c.reps.map(x=>[x.id,x.name]),row.repId)}</select>`)}${btn('Save assignment')}</form>`:''}`:'<h2>Entity details</h2><p>Select an entity to see its contact and visit details.</p>'}</section></div></div>`;
 }
 root.oninput=e=>{if(!e.target.matches('[data-search-dir]'))return;query=e.target.value;const c=context(),rows=filtered(c,readFoundation());root.querySelector('.nf-count').textContent=rows.length+' results';root.querySelector('.nf-list').innerHTML=tiles(rows,c)||'<p>No matching entities.</p>';};
 root.onchange=e=>{if(e.target.matches('[data-kind]')){kind=e.target.value;selected='';render();}};
 root.onclick=e=>{ const b=e.target.closest('[data-entity],[data-foundation-tab]');if(!b)return;if(b.dataset.entity)selected=b.dataset.entity;else active=b.dataset.foundationTab;message='';render(); };
 root.onsubmit=e=>{
  const form=e.target;if(!form.dataset.action)return;e.preventDefault();
  try{persistFoundation({...Object.fromEntries(new FormData(form)),type:form.dataset.action},context());error=false;message='Saved.';onChanged?.();render();}
  catch(err){error=true;message=err.message;const feedback=root.querySelector('.nf-feedback');feedback.textContent=message;feedback.setAttribute('role','alert');}
 };
 render();
}
