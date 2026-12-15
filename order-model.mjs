export const stages=[
 ['draft','Draft','Sales Representative'],
 ['supervisor','Commercial Supervisor review','Commercial Supervisor'],
 ['commercial','GM review','GM'],
 ['finance','Finance review','Finance Controller'],
 ['posted','Posted to sales','Sales dashboard']
];
export const label=status=>status==='rejected'?'Rejected':stages.find(x=>x[0]===status)?.[1]||status;
export const person=role=>stages.find(x=>x[0]===role)?.[2]||(role==='desk'?'Legacy posting desk':role);
export const orderTotal=o=>o.lines.reduce((sum,l)=>sum+l.qty*l.priceFils,0);
export const DEMO_DATE='2026-12-15';
const MAX=250;
const stageIndex=status=>stages.findIndex(x=>x[0]===status);
function fail(msg){throw new Error(msg)}
export function validateDraft(d,data){
 const customer=data.customers.find(c=>c.id===d.customerId);
 if(!customer)fail('Choose a sample pharmacy from the list.');
 if(!Array.isArray(d.lines)||!d.lines.length||d.lines.length>data.products.length)fail('Enter a quantity for at least one product.');
 const used=new Set();
 const lines=d.lines.map(({productId,qty})=>{
  const p=data.products.find(item=>item.id===productId);
  if(!p||used.has(productId)||!Number.isInteger(qty)||qty<1||qty>999)fail('Use one line per product and whole quantities from 1 to 999.');
  used.add(productId);return {productId,qty,priceFils:Math.round(p.price*1000)};
 });
 return {customerId:customer.id,repId:customer.repId,lines,note:String(d.note||'').trim().slice(0,240)};
}
export function applyOrder(state,cmd,data,timestamp=new Date().toISOString()){
 let orders=state.orders.slice(), next=state.next;
 let event=(action,role,from,to,note='')=>({action,role,from,to,note,at:timestamp});
 if(cmd.type==='create'){
  if(cmd.actor!=='draft')fail('Sign in as a Sales Representative to create an order.');
  if(orders.length>=MAX)fail('This browser has reached the demo order limit.');
  const order={...validateDraft(cmd,data),id:'NW-'+next++,status:'draft',version:1,updatedAt:timestamp,history:[event('Created','draft',null,'draft')]};
  return {state:{orders:[order,...orders],next},order};
 }
 const i=orders.findIndex(o=>o.id===cmd.id), old=orders[i];
 if(!old)fail('Order not found.');
 if(cmd.version!==old.version)fail('This order changed in another tab. Reopen it before trying again.');
 if(cmd.actor!==old.status||stageIndex(old.status)<0||old.status==='posted')fail('This action is not available in the selected role or stage.');
 const note=String(cmd.reason||'').trim().slice(0,240);
 const ix=stageIndex(old.status);
 let status=old.status, fields={}, action;
 switch(cmd.type){
  case 'edit':
   if(ix!==0)fail('Only draft orders can be edited.');
   fields=validateDraft(cmd,data);action='Draft updated';break;
  case 'submit':
   if(ix!==0)fail('Only a draft can be submitted.');
   status='supervisor';action='Submitted';break;
  case 'approve':
   if(ix<1||ix>2)fail('This approval is not available at the current stage.');
   status=stages[ix+1][0];action='Approved';break;
  case 'return':
   if(ix<1||!note)fail('Add a reason before sending back an order.');
   status=stages[ix-1][0];action='Sent back';break;
  case 'reject':
   if(ix<1||ix>3||!note)fail('Add a reason before rejecting an order.');
   status='rejected';action='Rejected';break;
  case 'post':
   if(old.status!=='finance')fail('Only Finance can approve and post a cleared order.');
   status='posted';action='Finance approved and posted';fields={postedDate:DEMO_DATE};break;
  default:fail('Unknown order action.');
 }
 const order={...old,...fields,status,version:old.version+1,updatedAt:timestamp,history:[...old.history,event(action,cmd.actor,old.status,status,note)]};
 orders[i]=order;return {state:{orders,next},order};
}
export function orderRows(state){
 return state.orders.filter(o=>o.status==='posted').flatMap(o=>o.lines.map(l=>({
  orderRef:o.id,date:o.postedDate,year:Number(o.postedDate.slice(0,4)),customerId:o.customerId,productId:l.productId,repId:o.repId,
  units:l.qty,bonus:0,value:l.qty*l.priceFils/1000
 })));
}
export function exampleOrders(data){
 let state={orders:[],next:1001};
 const specs=[
  [5,'supervisor','Gardens pharmacy expansion. Trial order for the brightening shelf.'],
  [23,'commercial','Weekend bundle, three SKUs for the front display.'],
  [55,'finance','Replenishment for an active Amman pharmacy.'],
  [77,'finance','Supervisor and GM cleared this for Finance review.'],
  [127,'draft','Winter skin routine starter assortment.'],
  [308,'rejected','Pending fictional credit review.'],
  [386,'supervisor','Aqaba replenishment after the mock weekend campaign.'],
  [442,'draft','A trial pack for a pharmacy outside Amman.'],
  [199,'finance','Quarter-end routine restock, ask finance to verify terms.'],
  [257,'commercial','Commercial review for a new display.'],
  [342,'finance','Starter mix cleared by the GM.'],
  [409,'supervisor','Stock-up ahead of the festive retail window.']
 ];
 for(let j=0;j<specs.length;j++){
  const [customer,stage,note]=specs[j],at=DEMO_DATE+'T08:'+String(j*4).padStart(2,'0')+':00.000Z';
  let r=applyOrder(state,{type:'create',actor:'draft',customerId:data.customers[customer].id,lines:[{productId:data.products[j%5].id,qty:8+(j*7)%39},{productId:data.products[(j+2)%5].id,qty:4+(j*11)%18}],note},data,at);
  const advance=(type,reason)=>r=applyOrder(r.state,{type,actor:r.order.status,id:r.order.id,version:r.order.version,reason},data,at);
  while(r.order.status!==stage){
    if(r.order.status==='draft')advance('submit');
    else if(stage==='rejected'){advance('reject','Sample: credit terms not cleared.');break}
    else advance('approve');
  }
  state=r.state;
 }
 return state;
}

// Demo authorization. The session selects a persona; the command cannot
// change the persona. Real access control must be enforced by a backend.
export const stageForRole=Object.freeze({mr:'draft',rep2:'draft',rep3:'draft',rep4:'draft',supervisor:'supervisor',country:'commercial',finance:'finance'});
// Keep old local orders. Existing posted rows are not reposted; orders queued
// in the retired desk go to Finance, with the original audit trail intact.
export function normalizeOrderState(state,data){
 const owners=new Map(data.customers.map(c=>[c.id,c.repId]));
 return {...state,orders:state.orders.map(o=>({...o,repId:owners.get(o.customerId)||o.repId,status:o.status==='desk'?'finance':o.status}))};
}
export function orderVisible(role,o,data){
 if(stageForRole[role]==='draft')return data.customers.find(c=>c.id===o.customerId)?.repId===data.roles.find(r=>r.id===role)?.repId;
 if(role==='supervisor')return o.status!=='draft'&&data.reps.find(r=>r.id===o.repId)?.supervisor===data.roles.find(r=>r.id==='supervisor')?.supervisor;
 if(role==='country')return o.status!=='draft';
 if(role==='finance')return ['finance','posted'].includes(o.status)||(o.status==='rejected'&&o.history.at(-1)?.role==='finance');
 return false;
}
export function availableBuyers(role,data){
 if(stageForRole[role]!=='draft')return [];
 const repId=data.roles.find(r=>r.id===role)?.repId;
 return data.customers.filter(c=>c.repId===repId);
}
export function applyOrderAs(state,cmd,role,data,at){
 const stage=stageForRole[role];
 if(!stage)fail('This role does not have access to trade orders.');
 if(cmd.type==='create'||cmd.type==='edit'){
  if(stage!=='draft'||!availableBuyers(role,data).some(c=>c.id===cmd.customerId))fail('This account is not assigned to the signed-in representative.');
 }
 if(cmd.type!=='create'){
  const own=state.orders.find(o=>o.id===cmd.id);
  if(!own||!orderVisible(role,own,data))fail('This order is outside the signed-in role’s view.');
 }
 return applyOrder(state,{...cmd,actor:stage},data,at);
}
