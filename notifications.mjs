import {orderVisible,orderTotal,stageForRole,orderAccountRows,tradeTaxTotals,TRADE_TAX_RATE} from './order-model.mjs?v=2027010204';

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

const KEY='nex-approval-notifications-read-v1';
const escape=v=>String(v??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
const getLedger=()=>{
 try{
   const records=JSON.parse(localStorage.getItem(KEY)||'{}');
   return records&&typeof records==='object'&&!Array.isArray(records)?records:{};
 }catch{return {}}
};
export function createNotifications({data,dialog,trigger,badge,summary,list,markAll,openOrder,extraNotices=()=>[]}){
 const cloud=globalThis.NexCloud;const isLive=!!cloud?.isLive?.();
 let role='',items=[],ledger=isLive?{}:getLedger(),liveRead=new Set(),stopWatch=null,initialized=false;
 const readKeys=()=>isLive?new Set(liveRead):new Set(Array.isArray(ledger[role])?ledger[role]:[]);
 function startReadSync(){if(!isLive||initialized||cloud.previewing?.())return;initialized=true;const me=cloud.identity();if(!me?.uid)return;const opts={ownerField:'employeeUid',ownerValue:me.uid,onError:()=>{summary.textContent='Unable to sync notification read status';}};stopWatch=cloud.watch('notifications',rows=>{liveRead=new Set(rows.map(x=>x.key).filter(Boolean));render()},opts);}
 async function mark(itemsToRead){
   if(isLive){if(cloud.previewing?.())return;const me=cloud.identity();if(!me?.uid)return;try{for(const item of itemsToRead.filter(i=>!liveRead.has(i.key))){const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(me.uid+'|'+item.key));const id=Array.from(new Uint8Array(bytes),v=>v.toString(16).padStart(2,'0')).join('');await cloud.put('notifications',id,{employeeUid:me.uid,key:item.key,readAt:new Date().toISOString()});liveRead.add(item.key);}render();}catch(e){summary.textContent='Read status not saved: '+e.message;}return;}
   const union=new Set([...readKeys(),...itemsToRead.map(item=>item.key)]);
   ledger[role]=[...union].slice(-500);
   if(!isLive)try{localStorage.setItem(KEY,JSON.stringify(ledger))}catch{}
 }
 function render(){
  const read=readKeys(),fresh=items.filter(x=>!read.has(x.key)).length;
  badge.hidden=!fresh;
  badge.textContent=fresh>99?'99+':fresh||'';
  trigger.setAttribute('aria-label',fresh?'Notifications, '+fresh+' unread':'Notifications');
  summary.textContent=items.length?(items.length+' '+(items.length===1?'item':'items')+' · '+fresh+' unread'):'All caught up';
  if(dialog.open&&document.activeElement===markAll&&!fresh)dialog.querySelector('.nx-notifications-close').focus({preventScroll:true});
  markAll.disabled=!fresh;
  if(!dialog.open)return;
  const key=document.activeElement?.dataset.noticeKey;
  list.innerHTML=items.length?items.map(n=>`<li><button type="button" class="nx-notice-row" data-order-notice="${escape(n.id)}" data-notice-key="${escape(n.key)}" data-unread="${!read.has(n.key)}">
   <span class="nx-notice-copy"><strong>${escape(n.title)}</strong>
    <span class="nx-notice-summary"><bdi lang="ar">${escape(n.pharmacy)}</bdi><span>${escape(n.id)}</span><span>${escape(n.amount)}${n.amountWithTax?" excl. tax":""}</span>${n.amountWithTax?`<span>Incl. ${TRADE_TAX_RATE}%: ${escape(n.amountWithTax)}</span>`:""}</span>
    <span class="nx-notice-description">${escape(n.description)}</span>
    ${read.has(n.key)?'':'<span class="sr-only">Unread</span>'}
   </span><svg class="nx-notice-arrow" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg></button></li>`).join(''):
   '<li class="nx-notice-empty"><strong>No notifications right now</strong><p>Orders and pharmacy requests that need your attention will appear here.</p></li>';
  if(key)Array.from(list.querySelectorAll('[data-notice-key]')).find(el=>el.dataset.noticeKey===key)?.focus({preventScroll:true});
 }
 trigger.addEventListener('click',()=>{
  if(dialog.open){dialog.close();return}
  dialog.showModal();trigger.setAttribute('aria-expanded','true');render();
 });
 dialog.addEventListener('close',()=>trigger.setAttribute('aria-expanded','false'));
 dialog.addEventListener('click',e=>{if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close()}});
 dialog.querySelector('.nx-notifications-close').addEventListener('click',()=>dialog.close());
 markAll.addEventListener('click',()=>{mark(items);render()});
 list.addEventListener('click',e=>{
  const button=e.target.closest('[data-order-notice]');if(!button)return;
  const item=items.find(x=>x.key===button.dataset.noticeKey);if(!item)return;
  mark([item]);dialog.close();render();openOrder(item.id,role,item.section);
 });
 window.addEventListener('storage',e=>{if(!isLive&&(e.key===KEY||e.key===null)){ledger=getLedger();render()}});
 return {resetActor(){stopWatch?.();stopWatch=null;initialized=false;liveRead.clear();items=[];if(dialog.open)dialog.close();},sync(state,nextRole){if(role!==nextRole&&dialog.open)dialog.close();role=nextRole;items=[...extraNotices(role),...orderNotifications(state,data,role)];startReadSync();render()},close(){stopWatch?.();}};
}
