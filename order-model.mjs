export const stages=[
 ['draft','Draft','Sales Representative'],
 ['supervisor','Commercial Supervisor review','Commercial Supervisor'],
 ['commercial','GM review','GM · Commercial & Finance'],
 ['posted','Posted to sales','Sales dashboard']
];
export const label=status=>status==='approved'?'Approved · reserved':status==='delivered'?'Delivered · awaiting invoice':status==='rejected'?'Rejected':stages.find(x=>x[0]===status)?.[1]||status;
export const person=role=>stages.find(x=>x[0]===role)?.[2]||(['desk','finance'].includes(role)?'Legacy finance review':role);
export const orderTotal=o=>o.lines.reduce((sum,l)=>sum+l.qty*l.priceFils,0);
// Trade prices are pre-tax. Calculate the fixed 16% display quote in integer
// fils; do not post tax, alter stored order values, or include free bonus units.
export const TRADE_TAX_RATE=16;
export function tradeTaxTotals(subtotalFils){
 const taxFils=Math.round(subtotalFils*TRADE_TAX_RATE/100);
 return {subtotalFils,taxFils,totalWithTaxFils:subtotalFils+taxFils};
}
export const DEMO_DATE='2026-12-15';
const MAX=250;
const stageIndex=status=>stages.findIndex(x=>x[0]===status);
function fail(msg){throw new Error(msg)}
const stockBase=[220,180,260,140,200,96,160,125];
export function stockRows(state,data,{excludeId}={}){
 if(state?.live)return data.products.map(p=>{const x=state.stock?.[p.id]||{};const order=state.orders.find(o=>o.id===excludeId&&o.status==='approved');const released=order?.lines.find(l=>l.productId===p.id);return {id:p.id,name:p.name,onHand:x.onHand||0,reserved:x.reserved||0,available:(x.available||0)+(released?released.qty+released.bonus:0),opening:0,issued:0};});
 const open=new Map(), sold=new Map();
 for(const o of state?.orders||[]){
  if(o.id===excludeId)continue;
  const target=o.status==='posted'?sold:['supervisor','commercial','finance','desk'].includes(o.status)?open:null;
  if(!target)continue;
  for(const l of o.lines||[])target.set(l.productId,(target.get(l.productId)||0)+(l.qty||0)+(l.bonus||0));
 }
 return data.products.map((p,i)=>{
  const reserved=open.get(p.id)||0, issued=sold.get(p.id)||0, opening=stockBase[i%stockBase.length];
  const onHand=Math.max(0,opening-issued);
  return {id:p.id,name:p.name,opening,onHand,reserved,issued,available:Math.max(0,onHand-reserved)};
 });
}
const isIsoDate=v=>{
 if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v))return false;
 const d=new Date(v+'T00:00:00Z');return Number.isFinite(+d)&&d.toISOString().slice(0,10)===v;
};
function paymentFields(d){
 const payment=d.payment||'cash';
 if(!['cash','cheque'].includes(payment))fail('Choose Cash or Cheque.');
 const chequeDate=payment==='cheque'?d.chequeDate:'';
 if(payment==='cheque'&&!isIsoDate(chequeDate))fail('Enter a valid cheque date.');
 const terms=d.settlementType;
 if(terms===undefined||terms==='')return {payment,chequeDate}; // compatibility with legacy drafts
 if(!['direct','credit'].includes(terms))fail('Choose Direct Payment or Credit.');
 const dueDate=terms==='credit'?String(d.dueDate||''):'';
 if(terms==='credit'&&!isIsoDate(dueDate))fail('Enter the actual credit due date.');
 return {payment,chequeDate,settlementType:terms,dueDate};
}
function checkStock(state,data,lines,excludeId){
 const stock=new Map(stockRows(state,data,{excludeId}).map(s=>[s.id,s]));
 for(const l of lines){
  const item=stock.get(l.productId);
  if(!item||l.qty+(l.bonus||0)>item.available)fail((item?.name||'This product')+' has '+(item?.available||0)+' units available. Paid and bonus units combined cannot exceed stock.');
 }
}
// Existing doctor records include the source's clinic accounts. Preserve their
// stable IDs and keep pharmacy-only analytics coverage and forecasts separate.
export const tradeBuyerTypes=new Set(['pharmacy','doctor','clinic','center']);
export const tradeBuyerLabel=c=>({pharmacy:'Pharmacy',doctor:'Clinic / Doctor',clinic:'Clinic',center:'Medical center'})[c?.type||'pharmacy']||'Account';
export function isTradeBuyer(c){return !!c&&c.id!=='ONLINE'&&c.repId!=='ONLINE'&&tradeBuyerTypes.has(c.type||'pharmacy')&&c.active!==false&&!c.aliasOf;}
export function orderAccountRows(data){
 const rows=new Map((data.customers||[]).map(c=>[c.id,c]));
 for(const c of data.entities||data.orderEntities||[])rows.set(c.id,c);
 return [...rows.values()];
}
export function validateDraft(d,data,{online=false,savedPrices=new Map()}={}){
 const customer=orderAccountRows(data).find(c=>c.id===d.customerId);
 if(!customer||(!online&&!isTradeBuyer(customer))||(online&&(customer.id!=='ONLINE'||customer.repId!=='ONLINE')))fail('Choose an active pharmacy or clinic from the list.');
 if(!Array.isArray(d.lines)||!d.lines.length||d.lines.length>data.products.length)fail('Enter a quantity for at least one product.');
 const used=new Set();
 const lines=d.lines.map(({productId,qty,bonus=0})=>{
  const p=data.products.find(item=>item.id===productId);
  if(!p||p.active===false||used.has(productId)||!Number.isInteger(qty)||qty<1||qty>999)fail('Use one line per product and whole quantities from 1 to 999.');
  if(!Number.isInteger(bonus)||bonus<0||bonus>999)fail('Use a whole bonus quantity from 0 to 999.');
  const priceFils=online?(savedPrices.get(productId)??publicPriceFils(p)):Math.round(p.price*1000);
  if(online&&(!Number.isSafeInteger(priceFils)||priceFils<1))fail('Public price not configured for '+productId+'. Update Product master before taking an online order.');
  used.add(productId);return {productId,qty,bonus,priceFils};
 });
 if(online){const positions=new Map([...savedPrices.keys()].map((sku,i)=>[sku,i]));lines.sort((a,b)=>(positions.get(a.productId)??999)-(positions.get(b.productId)??999)||(a.productId<b.productId?-1:a.productId>b.productId?1:0));}
 return {customerId:customer.id,repId:customer.repId,lines,...paymentFields(d),note:String(d.note||'').trim().slice(0,240)};
}
export function applyOrder(state,cmd,data,timestamp=new Date().toISOString()){
 let orders=state.orders.slice(), next=state.next;
 let event=(action,role,from,to,note='')=>({action,role,from,to,note,at:timestamp});
 if(cmd.type==='create'){
  if(cmd.actor!=='draft')fail('Sign in as a Sales Representative to create an order.');
  if(orders.length>=MAX)fail('The order list has reached its storage limit.');
  const fields=validateDraft(cmd,data);checkStock(state,data,fields.lines);
  const order={...fields,id:'NW-'+next++,status:'draft',version:1,updatedAt:timestamp,history:[event('Created','draft',null,'draft')]};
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
   fields=validateDraft(cmd,data);
   { const saved=new Map(old.lines.map(l=>[l.productId,l.priceFils])); fields.lines=fields.lines.map(l=>({...l,priceFils:saved.get(l.productId)??l.priceFils})); }
   checkStock(state,data,fields.lines,old.id);action='Draft updated';break;
  case 'submit':
   if(ix!==0)fail('Only a draft can be submitted.');
   checkStock(state,data,old.lines,old.id);status='supervisor';action='Submitted';break;
  case 'approve':
   if(ix<1||ix>2)fail('This approval is not available at the current stage.');
   status=stages[ix+1][0];
   if(status==='posted'){checkStock(state,data,old.lines,old.id);action='GM approved and posted';fields={postedDate:DEMO_DATE};}
   else action='Approved';
   break;
  case 'return':
   if(ix<1||!note)fail('Add a reason before sending back an order.');
   status=stages[ix-1][0];action='Sent back';break;
  case 'reject':
   if(ix<1||ix>2||!note)fail('Add a reason before rejecting an order.');
   status='rejected';action='Rejected';break;
  default:fail('Unknown order action.');
 }
 const order={...old,...fields,status,version:old.version+1,updatedAt:timestamp,history:[...old.history,event(action,cmd.actor,old.status,status,note)]};
 orders[i]=order;return {state:{orders,next},order};
}
export function orderRows(state){
 if(state?.live)return []; // Production sales records are authoritative in Firestore.
 return state.orders.filter(o=>o.status==='posted'&&!o.source).flatMap(o=>o.lines.map(l=>({
  orderRef:o.id,date:o.postedDate,year:Number(o.postedDate.slice(0,4)),customerId:o.customerId,productId:l.productId,repId:o.repId,
  units:l.qty,bonus:l.bonus||0,value:l.qty*l.priceFils/1000
 })));
}
export function exampleOrders(data){
 let state={orders:[],next:1001};
 const specs=[
  [5,'supervisor','Gardens pharmacy expansion. Trial order for the brightening shelf.'],
  [23,'commercial','Weekend bundle, three SKUs for the front display.'],
  [55,'commercial','Replenishment for an active Amman pharmacy.'],
  [77,'commercial','Supervisor cleared this for GM financial review.'],
  [127,'draft','Winter skin routine starter assortment.'],
  [308,'rejected','Pending credit review.'],
  [386,'supervisor','Aqaba replenishment after the weekend campaign.'],
  [442,'draft','A trial pack for a pharmacy outside Amman.'],
  [199,'commercial','Quarter-end routine restock, ask GM to verify terms.'],
  [257,'commercial','Commercial review for a new display.'],
  [342,'commercial','Starter mix waiting for GM approval.'],
  [409,'supervisor','Stock-up ahead of the festive retail window.']
 ];
 for(let j=0;j<specs.length;j++){
  const [customer,stage,note]=specs[j],at=DEMO_DATE+'T08:'+String(j*4).padStart(2,'0')+':00.000Z';
  let r=applyOrder(state,{type:'create',actor:'draft',customerId:data.customers[customer].id,lines:[{productId:data.products[j%5].id,qty:8+(j*7)%39,bonus:j%4},{productId:data.products[(j+2)%5].id,qty:4+(j*11)%18}],payment:j%3===1?'cheque':'cash',chequeDate:j%3===1?'2026-12-29':'',note},data,at);
  const advance=(type,reason)=>r=applyOrder(r.state,{type,actor:r.order.status,id:r.order.id,version:r.order.version,reason},data,at);
  while(r.order.status!==stage){
    if(r.order.status==='draft')advance('submit');
    else if(stage==='rejected'){advance('reject','Credit terms not cleared.');break}
    else advance('approve');
  }
  state=r.state;
 }
 return state;
}

// Demo authorization. The session selects a persona; the command cannot
// change the persona. Real access control must be enforced by a backend.
export const stageForRole=Object.freeze({mr:'draft',rep2:'draft',rep3:'draft',rep4:'draft',supervisor:'supervisor',country:'commercial'});
// Keep old local orders. Existing posted rows are not reposted; orders queued
// in the retired desk or finance queue go to the GM, with audit history intact.
export function normalizeOrderState(state,data){
 const owners=new Map(orderAccountRows(data).map(c=>[c.id,c.repId]));
 return {...state,orders:state.orders.map(o=>({...o,repId:['finance','desk'].includes(o.status)?(owners.get(o.customerId)||o.repId):(o.repId||owners.get(o.customerId)),status:['desk','finance'].includes(o.status)?'commercial':o.status, payment:o.payment||'cash',chequeDate:o.chequeDate||'',lines:o.lines.map(l=>({...l,bonus:l.bonus||0}))}))};
}
export function orderVisible(role,o,data){
 if(o.source)return false;
 if(stageForRole[role]==='draft')return o.repId===data.roles.find(r=>r.id===role)?.repId;
 if(role==='supervisor')return o.status!=='draft'&&data.reps.find(r=>r.id===o.repId)?.supervisor===data.roles.find(r=>r.id==='supervisor')?.supervisor;
 if(role==='country')return o.status!=='draft';
 return false;
}
export function availableBuyers(role,data){
 if(stageForRole[role]!=='draft')return [];
 const repId=data.roles.find(r=>r.id===role)?.repId;
 return orderAccountRows(data).filter(c=>c.repId===repId&&isTradeBuyer(c));
}
export const onlineSources={instagram:'Instagram',website:'Website'};
// Basel's approved 2027-01-02 public prices. Defaults cover the five stable
// production SKUs and their demo counterparts; manager edits override them.
// An unconfigured SKU must never silently use its trade price online.
const publicPrices=Object.freeze({'NX-CEZM':6.99,'NX-SHF':20.99,'NX-HMC':25.99,'NX-VCBS':33.99,'NX-CFS':37.99,eye:6.99,foam:20.99,cream:25.99,glow:33.99,firm:37.99});
export function publicPriceFor(product){
 const raw=product&&Object.hasOwn(product,'publicPrice')?product.publicPrice:publicPrices[product?.id];
 return typeof raw==='number'&&Number.isFinite(raw)&&raw>0&&Number.isSafeInteger(Math.round(raw*1000))?raw:null;
}
export const publicPriceFils=product=>{const price=publicPriceFor(product);return price===null?null:Math.round(price*1000);};
export function applyOnlineOrder(state,cmd,role,data,at=new Date().toISOString()){
 const {orders,next}=state, i=cmd.type==='online-create'?-1:orders.findIndex(o=>o.id===cmd.id&&o.source),old=orders[i];
 if(cmd.type==='online-create'||cmd.type==='online-edit'){
  if(role!=='supervisor')fail('Only the Commercial Supervisor can enter online orders.');
  if(cmd.type==='online-create'&&orders.length>=MAX)fail('The order list has reached its storage limit.');
  if(cmd.type==='online-edit'&&(!old||old.version!==cmd.version||old.status!=='commercial'))fail('This order is no longer editable.');
  const source=cmd.source, recipient=String(cmd.recipient||'').trim().slice(0,120),reference=String(cmd.reference||'').trim().slice(0,80);
  if(!Object.hasOwn(onlineSources,source)||recipient.length<2||!reference)fail('Enter the source, buyer name and order reference.');
  if(orders.some(o=>o.id!==old?.id&&o.source===source&&o.reference?.toLowerCase()===reference.toLowerCase()&&o.status!=='rejected'))fail('This source and reference are already registered.');
  const savedPrices=new Map((old?.lines||[]).map(l=>[l.productId,l.priceFils]));
  const fields=validateDraft({...cmd,customerId:'ONLINE'}, {...data,customers:[{id:'ONLINE',repId:'ONLINE'}]},{online:true,savedPrices});
  checkStock(state,data,fields.lines,old?.id);
  const order={...fields,id:old?.id||'NW-'+next,source,recipient,reference,status:'commercial',version:(old?.version||0)+1,updatedAt:at,history:[...(old?.history||[]),{action:old?'Online order updated':'Online order recorded',role:'supervisor',from:old?'commercial':null,to:'commercial',at}]};
  return {order,state:{orders:old?orders.map(o=>o.id===old.id?order:o):[order,...orders],next:old?next:next+1}};
 }
 if(role!=='country'||!old||old.version!==cmd.version||old.status!=='commercial')fail('This online order is not awaiting your decision.');
 if(!['online-approve','online-reject'].includes(cmd.type))fail('Choose a valid decision.');
 const status=cmd.type==='online-approve'?'posted':'rejected',reason=String(cmd.reason||'').trim().slice(0,240);
 if(status==='rejected'&&!reason)fail('Enter a rejection reason.');
 if(status==='posted')checkStock(state,data,old.lines,old.id);
 const date=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Amman',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(at));
 const order={...old,status,version:old.version+1,updatedAt:at,postedDate:status==='posted'?date:undefined,history:[...old.history,{action:status==='posted'?'Posted online sale':'Rejected online order',role:'country',from:'commercial',to:status,at,note:reason}]};
 return {order,state:{orders:orders.map(o=>o.id===old.id?order:o),next}};
}
export function applyOrderAs(state,cmd,role,data,at){
 if(typeof cmd.type==='string'&&cmd.type.startsWith('online-'))return applyOnlineOrder(state,cmd,role,data,at);
 const stage=stageForRole[role];
 if(!stage)fail('This role does not have access to trade orders.');
 if(cmd.type==='create'||cmd.type==='edit'){
  if(stage!=='draft'||!availableBuyers(role,data).some(c=>c.id===cmd.customerId))fail('This account is not assigned to the signed-in representative.');
 }
 if(cmd.type!=='create'){
  const own=state.orders.find(o=>o.id===cmd.id);
  if(!own||!orderVisible(role,own,data))fail('This order is outside the signed-in role’s view.');
  if(cmd.type==='submit'&&!availableBuyers(role,data).some(x=>x.id===own.customerId))fail('This pharmacy or clinic is no longer assigned to you.');
 }
 return applyOrder(state,{...cmd,actor:stage},data,at);
}
