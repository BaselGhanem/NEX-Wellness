import {orderVisible,orderTotal,stageForRole,orderAccountRows,tradeTaxTotals,TRADE_TAX_RATE} from './order-model.mjs?v=2027010208';

const price=new Intl.NumberFormat('en-JO',{style:'currency',currency:'JOD',minimumFractionDigits:3,maximumFractionDigits:3});
const descriptions={
 supervisor:['Team order to review','Review your representative’s order before it goes to the GM.'],
 commercial:['GM approval requested','The Commercial Supervisor cleared this order. Review payment and approve to post it to sales.']
};
export function orderNotifications(state,data,role){
 const stage=stageForRole[role];
 if(!stage)return [];
 const pharmacies=new Map(orderAccountRows(data).map(c=>[c.id,c.name]));
 const rows=[];
 for(const order of state?.orders??[]){
  if(!orderVisible(role,order,data))continue;
  const last=order.history?.at(-1);
  let words, action=false;
  if(state?.live&&role==='country'&&['approved','delivered'].includes(order.status)){words=order.status==='approved'?['Delivery pending','Confirm actual delivery to issue reserved inventory.']:['Invoice pending','Enter the issued invoice reference to post this delivery.'];action=true;}else if(state?.live&&role==='country'&&order.status==='commercial'){words=['GM approval requested','Review and reserve stock; posting occurs after delivery and invoicing.'];action=true;}else if(stage!=='draft'&&order.status===stage){
   words=['Sent back','Returned to previous stage'].includes(last?.action)
     ? ['Order sent back',last.note||'This order was sent back to your stage. Review and decide again.']
     : descriptions[stage];
   action=true;
  }else if(stage==='draft'&&order.status==='draft'&&['Sent back','Returned to previous stage'].includes(last?.action)){
   words=['Order needs changes',last.note||'Your order was returned. Update it, then submit it again.'];
   action=true;
  }else if(stage==='draft'&&order.status==='posted'){
   words=['Order posted to sales','The GM approved the order. Its lines are now included in sales.'];
  }else if(stage==='draft'&&order.status==='rejected'){
   words=['Order rejected',last?.note||'The order was rejected and was not counted as a sale.'];
  }
  if(!words)continue;
  rows.push({
   id:order.id,key:order.id+':'+order.version,
   title:words[0],description:words[1],pharmacy:pharmacies.get(order.customerId)||order.customerId||'Account',
   amount:price.format(orderTotal(order)/1000),amountWithTax:price.format(tradeTaxTotals(orderTotal(order)).totalWithTaxFils/1000),action,at:last?.at||order.updatedAt||''
  });
 }
 return rows.sort((a,b)=>Number(b.action)-Number(a.action)||(a.action?a.at.localeCompare(b.at):b.at.localeCompare(a.at))||a.id.localeCompare(b.id));
}

export const ammanDate=(date=new Date())=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Amman',year:'numeric',month:'2-digit',day:'2-digit'}).format(date);
const validDate=value=>typeof value==='string'&&/^20[0-9]{2}-[0-9]{2}-[0-9]{2}$/.test(value)&&Number.isFinite(Date.parse(value))&&new Date(value+'T00:00:00Z').toISOString().slice(0,10)===value;
const reminderKinds=new Set(['field-plan','follow-up','collection']);
export const isReminder=notice=>reminderKinds.has(notice?.kind);
export function collectionReminders(state,data,actor,asOf=ammanDate()){
 if(!actor||!validDate(asOf))return [];
 const entities=new Map((data.entities||data.customers||[]).map(c=>[c.id,c]));
 const rows=[];
 for(const s of state?.pharmacyCollections||[]){
  const c=entities.get(s.customerId);
  if(s.settlementType!=='credit'||!validDate(s.dueDate)||s.dueDate>asOf||!c||c.active===false||c.archived===true||c.aliasOf||!s.orderId||
   actor.repId&&(s.repId!==actor.repId||(c.repId||c.rep)!==actor.repId)||![s.invoicedFils,s.collectedFils].every(Number.isSafeInteger))continue;
  const outstanding=s.invoicedFils-s.collectedFils;
  if(outstanding<=0)continue;
  rows.push({id:s.orderId,key:'collection:'+s.orderId+':'+s.dueDate,title:'Collection due',description:'Review the outstanding credit invoice and record the actual amount received.',pharmacy:c.name||'Customer',amount:price.format(outstanding/1000),action:true,at:s.dueDate,section:'finance',kind:'collection',dueDate:s.dueDate});
 }
 return rows;
}
export function notificationItems(notices,read,completed,asOf=ammanDate()){
 const unique=[...new Map(notices.filter(x=>x?.key).map(x=>[x.key,x])).values()];
 const active=unique.filter(x=>!completed.has(x.key));
 const sort=(a,b)=>Number(Boolean(b.dueDate&&b.dueDate<asOf))-Number(Boolean(a.dueDate&&a.dueDate<asOf))||Number(isReminder(b))-Number(isReminder(a))||(isReminder(a)&&isReminder(b)?String(a.dueDate).localeCompare(String(b.dueDate)):0);
 const ordered=active.sort(sort);
 return {active:ordered,unread:ordered.filter(x=>!read.has(x.key)).length,count:ordered.filter(x=>isReminder(x)||!read.has(x.key)).length};
}
const KEY='nex-approval-notifications-read-v1';
const DONE_KEY='nex-notifications-done-v1';
const escape=v=>String(v??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
const getLedger=()=>{
 try{
   const records=JSON.parse(localStorage.getItem(KEY)||'{}');
   return records&&typeof records==='object'&&!Array.isArray(records)?records:{};
 }catch{return {}}
};
const readStore=key=>{try{const x=JSON.parse(localStorage.getItem(key)||'{}');return x&&typeof x==='object'&&!Array.isArray(x)?x:{}}catch{return {}}};
const writeStore=(key,value)=>{try{localStorage.setItem(key,JSON.stringify(value))}catch{/* demo storage unavailable */}};
const snapshot=n=>Object.fromEntries(['id','key','title','description','pharmacy','amount','at','section','kind','dueDate'].filter(k=>n[k]!=null).map(k=>[k,String(n[k]).slice(0,k==='description'?500:300)]));
const sectionLabel={ 'field-plan':'Planned visit','follow-up':'Follow-up','collection':'Collection' };
const humanDate=date=>validDate(date)?new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(date+'T12:00:00Z')):'';
export function createNotifications({data,dialog,trigger,badge,summary,list,markAll,openOrder,extraNotices=()=>[],canShow=()=>true,now=()=>ammanDate()}){
 const cloud=globalThis.NexCloud;const isLive=!!cloud?.isLive?.();
 let role='',items=[],ledger=isLive?{}:getLedger(),doneLedger=isLive?{}:readStore(DONE_KEY),liveRead=new Set(),liveDone=new Map(),stopWatch=null,initialized=false,view='active',generation=0,lastState=null;
 let failure='',saving=new Set();
 const readKeys=()=>isLive?new Set(liveRead):new Set(Array.isArray(ledger[role])?ledger[role]:[]);
 const doneRecords=()=>isLive?new Map(liveDone):new Map((Array.isArray(doneLedger[role])?doneLedger[role]:[]).map(x=>[x.key,x]));
 const disabled=()=>isLive&&cloud.previewing?.();
 const allowed=n=>canShow(n.section||'orders',role,n);
 function startReadSync(){
  if(!isLive||initialized||disabled())return;
  const me=cloud.identity();if(!me?.uid||cloud.readAllowed&&!cloud.readAllowed('notifications'))return;
  initialized=true;const gen=generation;
  const opts={ownerField:'employeeUid',ownerValue:me.employeeUid||me.uid,onError:()=>{if(gen===generation){failure='Unable to sync notification history';render()}}};
  stopWatch=cloud.watch('notifications',rows=>{if(gen!==generation)return;liveRead=new Set(rows.filter(x=>x.key&&x.readAt).map(x=>x.key));liveDone=new Map(rows.filter(x=>x.key&&x.doneAt&&isReminder(x.notice)).map(x=>[x.key,{...x.notice,key:x.key,doneAt:x.doneAt}]));failure='';render();document.dispatchEvent(new Event('nex-reminder-completed'));},opts);
 }
 async function saveRecord(item,completed){
  const me=cloud.identity(),gen=generation,owner=me?.employeeUid||me?.uid;
  if(!me?.uid||disabled())throw Error('Read-only workspace');
  const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(owner+'|'+(completed?'done|':'')+item.key));
  if(generation!==gen||cloud.identity()?.uid!==me.uid||disabled())return false;
  const id=Array.from(new Uint8Array(bytes),v=>v.toString(16).padStart(2,'0')).join('');
  const timestamp=new Date().toISOString();
  const record=completed?{employeeUid:owner,key:item.key,doneAt:timestamp,notice:snapshot(item)}:{employeeUid:owner,key:item.key,readAt:timestamp};
  await cloud.put('notifications',id,record);
  if(generation!==gen||cloud.identity()?.uid!==me.uid)return false;
  if(completed)liveDone.set(item.key,{...record.notice,doneAt:timestamp});else liveRead.add(item.key);
  return true;
 }
 async function mark(itemsToRead){
  if(disabled())return;
  const gen=generation;
  if(isLive){
   try{for(const item of itemsToRead.filter(i=>!liveRead.has(i.key)))if(!await saveRecord(item,false))return;failure='';render()}catch(e){if(gen===generation){failure='Read status not saved. Try again.';render()}}
   return;
  }
  const union=new Set([...readKeys(),...itemsToRead.map(item=>item.key)]);
  ledger[role]=[...union].slice(-500);writeStore(KEY,ledger);render();
 }
 async function complete(item){
  if(disabled()||!isReminder(item)||saving.has(item.key))return;
  const gen=generation;saving.add(item.key);render();
  try{
   if(isLive){if(!await saveRecord(item,true))return;}
   else {const map=doneRecords();map.set(item.key,{...snapshot(item),doneAt:new Date().toISOString()});doneLedger[role]=[...map.values()];writeStore(DONE_KEY,doneLedger);}
   failure='';document.dispatchEvent(new Event('nex-reminder-completed'));
  }catch(e){if(gen===generation)failure='Completion not saved. Try again.'}
  finally{if(gen===generation){saving.delete(item.key);render()}}
 }
 const tabs=document.createElement('div');tabs.className='nx-notifications-tabs';tabs.setAttribute('role','group');tabs.setAttribute('aria-label','Notification status');dialog.insertBefore(tabs,list);
 tabs.addEventListener('click',e=>{const btn=e.target.closest('[data-notice-tab]');if(btn){view=btn.dataset.noticeTab;render();tabs.querySelector('[data-notice-tab="'+view+'"]')?.focus({preventScroll:true})}});
 function render(){
  const read=readKeys(),done=doneRecords(),current=items.filter(allowed),date=now(),state=notificationItems(current,read,done,date);
  const history=[...done.values()].filter(allowed).sort((a,b)=>String(b.doneAt).localeCompare(String(a.doneAt)));
  const {active,unread,count}=state,shown=view==='completed'?history:active;
  badge.hidden=!count;badge.textContent=count>99?'99+':count||'';
  trigger.setAttribute('aria-label',count?'Notifications, '+count+' outstanding or unread':'Notifications');
  summary.textContent=failure|| (active.length?(active.length+' '+(active.length===1?'item':'items')+' · '+unread+' unread'):'All caught up');
  if(dialog.open&&document.activeElement===markAll&&!unread)dialog.querySelector('.nx-notifications-close').focus({preventScroll:true});
  markAll.disabled=!unread||disabled();
  if(!dialog.open)return;
  const focused=document.activeElement,key=focused?.dataset.noticeKey,focusDone=focused?.hasAttribute('data-notice-done');
  tabs.innerHTML='<button type="button" data-notice-tab="active" aria-pressed="'+(view==='active')+'">Active <span>'+active.length+'</span></button><button type="button" data-notice-tab="completed" aria-pressed="'+(view==='completed')+'">Completed <span>'+history.length+'</span></button>';
  list.innerHTML=shown.length?shown.map(n=>{
   const complete=view==='completed',reminder=isReminder(n),urgency=reminder&&n.dueDate?(n.dueDate<date?'Overdue':'Today'):'';
   const meta=[n.pharmacy,...(!reminder&&n.id?[n.id]:[]),n.amount?String(n.amount)+(n.amountWithTax?' excl. tax':''):'',n.amountWithTax?'Incl. '+TRADE_TAX_RATE+'%: '+n.amountWithTax:'',humanDate(n.dueDate)].filter(Boolean);
   const completedDate=complete&&n.doneAt?new Date(n.doneAt):null;
   const doneTime=completedDate&&Number.isFinite(completedDate.valueOf())?new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',timeZone:'Asia/Amman'}).format(completedDate):'';
   return `<li class="nx-notice-item"><button type="button" class="nx-notice-row" ${reminder?'data-reminder-notice':'data-order-notice'}="${escape(n.id)}" data-notice-key="${escape(n.key)}" data-unread="${!complete&&!read.has(n.key)}" ${complete?'disabled':''}>
     <span class="nx-notice-copy">${reminder?`<span class="nx-notice-labels"><span>${escape(sectionLabel[n.kind])}</span><span data-urgency="${complete?'complete':urgency.toLowerCase()}">${complete?'Completed':escape(urgency)}</span></span>`:''}
      <strong>${escape(n.title)}</strong><span class="nx-notice-summary">${meta.map((v,i)=>i===0?`<bdi dir="auto">${escape(v)}</bdi>`:`<span>${escape(v)}</span>`).join('')}</span>
      <span class="nx-notice-description">${escape(n.description)}</span>${!complete&&!read.has(n.key)?'<span class="sr-only">Unread</span>':''}
     </span>${complete?'':'<svg class="nx-notice-arrow" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>'}</button>
     ${reminder&&!complete?`<div class="nx-notice-actions"><button type="button" class="nx-notice-done" data-notice-done data-notice-key="${escape(n.key)}" ${saving.has(n.key)||disabled()?'disabled':''}><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="m5 12 4 4 10-10"/></svg>${saving.has(n.key)?'Saving…':'Mark as Done'}</button></div>`:complete?`<div class="nx-notice-actions nx-notice-done-time">Completed ${escape(doneTime)}</div>`:''}</li>`;
  }).join(''):(view==='completed'?'<li class="nx-notice-empty"><strong>No completed reminders yet</strong><p>Completed tasks stay here for future reference.</p></li>':'<li class="nx-notice-empty"><strong>No notifications right now</strong><p>Planned visits, follow-ups, collection reminders and order updates will appear here.</p></li>');
  if(key){const next=Array.from(list.querySelectorAll('[data-notice-key]')).find(el=>el.dataset.noticeKey===key&&el.hasAttribute('data-notice-done')===focusDone);if(next&&!next.disabled)next.focus({preventScroll:true});else tabs.querySelector('[data-notice-tab="'+view+'"]')?.focus({preventScroll:true});}
 }
 function refreshItems(){items=[...extraNotices(role),...orderNotifications(lastState,data,role)];render();}
 trigger.addEventListener('click',()=>{
  if(dialog.open){dialog.close();return}
  view='active';dialog.showModal();trigger.setAttribute('aria-expanded','true');refreshItems();
 });
 dialog.addEventListener('close',()=>trigger.setAttribute('aria-expanded','false'));
 dialog.addEventListener('click',e=>{if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close()}});
 dialog.querySelector('.nx-notifications-close').addEventListener('click',()=>dialog.close());
 markAll.addEventListener('click',()=>mark(notificationItems(items.filter(allowed),readKeys(),doneRecords(),now()).active));
 list.addEventListener('click',e=>{
  const done=e.target.closest('[data-notice-done]');if(done){const item=items.find(x=>x.key===done.dataset.noticeKey&&allowed(x));if(item)void complete(item);return;}
  const button=e.target.closest('[data-order-notice],[data-reminder-notice]');if(!button||button.disabled)return;
  const item=items.find(x=>x.key===button.dataset.noticeKey&&allowed(x));if(!item)return;
  void mark([item]);dialog.close();render();openOrder(item.id,role,item.section,item);
 });
 window.addEventListener('storage',e=>{if(!isLive&&(e.key===KEY||e.key===DONE_KEY||e.key===null)){ledger=getLedger();doneLedger=readStore(DONE_KEY);render()}});
 function resetActor(){generation++;stopWatch?.();stopWatch=null;initialized=false;liveRead.clear();liveDone.clear();saving.clear();items=[];lastState=null;failure='';view='active';if(dialog.open)dialog.close();render();}
 return {resetActor,sync(state,nextRole){if(role!==nextRole){resetActor();role=nextRole;}lastState=state;startReadSync();refreshItems()},refresh:refreshItems,completedKeys:()=>new Set([...doneRecords().values()].filter(allowed).map(n=>n.key)),close(){resetActor();}};
}
