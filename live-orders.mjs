// Production order and warehouse transitions. No demo data or browser persistence.
import {canWriteScreen} from './nex-access.mjs?v=2027010209';
import {validateDraft,orderTotal,isTradeBuyer,orderAccountRows} from './order-model.mjs?v=2027010209';
export const productionStages=[['draft','Draft','Sales Representative'],['supervisor','Commercial Supervisor review','Commercial Supervisor'],['commercial','GM review','GM'],['approved','Approved · reserved','GM'],['delivered','Delivered · awaiting invoice','GM'],['posted','Invoiced','Sales dashboard']];
const bad=m=>{throw Error(m)};
const int=(x,min=0)=>Number.isSafeInteger(x)&&x>=min;
const clean=(x,n=120)=>String(x??'').trim().slice(0,n);
export const ammanDate=at=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Amman',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(at));
const day=x=>/^\d{4}-\d\d-\d\d$/.test(x||'')&&Number.isFinite(Date.parse(x))&&new Date(x+'T00:00:00Z').toISOString().slice(0,10)===x;
export const zeroStock=productId=>({productId,batches:[],reserved:0,updatedAt:''});
export function summaryStock(x,at){
 const onHand=x.batches.reduce((n,b)=>n+b.qty,0),sellable=x.batches.filter(b=>b.expiry>=ammanDate(at)).reduce((n,b)=>n+b.qty,0);
 return {productId:x.productId,onHand,reserved:x.reserved,available:Math.max(0,sellable-x.reserved)};
}
const units=l=>l.qty+(l.bonus||0);
export function stockChange(stock,cmd,at){
 const x=structuredClone(stock),lot=clean(cmd.lot),expiry=clean(cmd.expiry,10),qty=Number(cmd.qty),cost=Number(cmd.costFils);
 if(!lot||!day(expiry)||!int(qty,cmd.type==='count'?0:1)||!int(cost,0))bad('Valid lot, expiry, whole quantity and actual unit cost in fils are required.');
 const key=JSON.stringify([lot,expiry]),b=x.batches.find(a=>a.id===key);
 if(b&&cost!==b.costFils)bad('Existing batch cost must match. Use a distinct lot reference for a separate cost layer.');
 if(cmd.type==='opening'&&b)bad('Opening batch is already entered.');
 if(cmd.type==='count'&&!b)bad('Receive an existing lot before correcting its count.');
 if(cmd.type==='count'&&cmd.expectedQty!==undefined&&Number(cmd.expectedQty)!==b.qty)bad('This batch quantity changed on another device. Refresh before correcting its count.');
 const beforeQty=b?.qty||0,delta=cmd.type==='count'?qty-beforeQty:qty;
 if(!['opening','receipt','count'].includes(cmd.type))bad('Unknown warehouse movement.');
 if(cmd.type==='count'&&!clean(cmd.reason))bad('Enter a reason for stock count adjustment.');
 const effectiveDate=cmd.effectiveDate||ammanDate(at);if(!day(effectiveDate)||effectiveDate>ammanDate(at))bad('Enter a valid movement date, no later than today.');
 if(b)b.qty+=delta;else x.batches.push({id:key,lot,expiry,qty,costFils:cost});
 const sellable=x.batches.filter(b=>b.expiry>=ammanDate(at)).reduce((n,b)=>n+b.qty,0);
 if(sellable<x.reserved)bad('Count would leave approved reservations unfulfilled.');
 x.lotKeys=x.batches.map(a=>a.lot+'|'+a.expiry);x.updatedAt=at;
 return {stock:x,delta,lot,expiry,costFils:cost,batchId:key,beforeQty,afterQty:beforeQty+delta,effectiveDate};
}
export function liveTransition(old,cmd,who,data,at,id){
 const role=who.role,rep=who.rep,gm=role==='country',supervisor=role==='supervisor',isRep=!!rep;
 const online=cmd.type.startsWith('online-'),create=['create','online-create'].includes(cmd.type),edit=['edit','online-edit'].includes(cmd.type);
 const type=cmd.type.replace(/^online-/,'');
 const manager=gm||supervisor&&canWriteScreen(who,'orders');
 const canDraft=o=>isRep&&o.repId===rep||manager&&o.createdBy===who.uid;
 const today=ammanDate(at);
 const effective=(value,label)=>{if(!day(value)||value<'2000-01-01'||value>today)bad('Enter a valid '+label+', no later than today.');return value;};

 if(create||edit){
  if(online&&!(supervisor&&canWriteScreen(who,'online'))||!online&&!isRep&&!manager)bad('This role cannot create the order.');
  if(edit&&(!old||old.version!==cmd.version||old.status!==(online?'commercial':'draft')||(!online&&!canDraft(old))))bad('The order changed or is not editable.');
  if(online&&!['instagram','website'].includes(cmd.source))bad('Select the source.');
  const recipient=clean(cmd.recipient),reference=clean(cmd.reference,80);
  if(online&&(!recipient||!reference))bad('Enter a buyer and unique source reference.');
  if(!Array.isArray(cmd.lines)||cmd.lines.length>5)bad('Live orders support a maximum of five distinct products.');
  const d=online?{...data,customers:[{id:'ONLINE',repId:'ONLINE'}]}:data;
  const savedPrices=new Map(online?(old?.lines||[]).map(l=>[l.productId,l.priceFils]):[]);
  const fields=validateDraft({...cmd,customerId:online?'ONLINE':cmd.customerId},d,{online,savedPrices});
  if(!online&&(isRep&&fields.repId!==rep||manager&&(!fields.repId||cmd.repId&&fields.repId!==cmd.repId)||edit&&fields.repId!==old.repId))bad('This customer is not assigned to the selected representative.');
  const orderDate=online?undefined:effective(cmd.orderDate??old?.orderDate??today,'order date');
  const backdateReason=online?undefined:clean(cmd.backdateReason??old?.backdateReason,240);
  if(!online&&orderDate<today&&(orderDate!==old?.orderDate||old?.backdateReason)&&!backdateReason)bad('Enter a reason for the earlier order date.');
  if(fields.lines.some(l=>!int(l.priceFils,1)))bad('Set actual commercial prices before taking orders.');
  if(cmd.priceFils&&fields.lines.some(l=>cmd.priceFils[l.productId]!==l.priceFils))bad((online?'Public':'Trade')+' prices changed. Reopen the current quote before saving.');
  // Trade drafts quote current prices. Online records preserve accepted public price snapshots.
  const status=online?'commercial':'draft';
  return {...fields,id,status,repId:online?'ONLINE':fields.repId,...(!online?{orderDate,backdateReason}:{}),createdBy:old?.createdBy||who.uid,version:(old?.version||0)+1,updatedAt:at,...(online?{source:cmd.source,recipient,reference}:{}),history:[...(old?.history||[]),{action:edit?'Updated':'Created',role,from:old?.status??null,to:status,at}]};
 }
 if(!old||old.version!==cmd.version)bad('Order changed. Reopen and try again.');
 if(isRep&&old.repId!==rep)bad('This order is outside your territory.');
 let status=old.status,action='',extra={},reason=clean(cmd.reason,240);
 switch(type){
 case 'submit':if(!canDraft(old)||status!=='draft')bad('Only the assigned representative or manager who entered this draft can submit.');{const c=orderAccountRows(data).find(x=>x.id===old.customerId);if(!isTradeBuyer(c)||c.repId!==old.repId)bad('This pharmacy or clinic is no longer assigned to the representative.');}status='supervisor';break;
 case 'approve':if(supervisor&&manager&&status==='supervisor')status='commercial';else if(gm&&status==='commercial')status='approved';else bad('This approval is not permitted.');break;
 case 'return':if(!reason)bad('Enter a return reason.');if(supervisor&&manager&&status==='supervisor')status='draft';else if(gm&&status==='commercial'&&!old.source)status='supervisor';else bad('Cannot return this order.');break;
 case 'reject':if(!reason||!(supervisor&&manager&&status==='supervisor'||gm&&['commercial','approved'].includes(status)))bad('Only a reviewer can reject with a reason.');status='rejected';break;
 case 'deliver':if(!gm||status!=='approved')bad('Only GM can confirm delivery of approved orders.');status='delivered';extra.deliveredAt=at;break;
 case 'post':if(!gm||status!=='delivered'||!clean(cmd.invoiceRef,80))bad('Enter the issued invoice number for a delivered order.');status='posted';extra.postedDate=old.source?today:effective(cmd.invoiceDate??today,'invoice date');if(old.orderDate&&extra.postedDate<old.orderDate)bad('Invoice date cannot precede the order date.');if(extra.postedDate<today&&!reason)bad('Enter the reason for recording an earlier issued invoice.');extra.invoiceRef=clean(cmd.invoiceRef,80);break;
 case 'return-stock':if(!gm||status!=='posted')bad('Only GM can register a posted order return.');break;
 default:bad('Unknown operation.');
 }
 if(status==='approved')extra.approvedAt=at;
 action={'submit':'Submitted','approve':'Approved','return':'Returned to previous stage','reject':'Rejected','deliver':'Delivered','post':'Invoice recorded','return-stock':'Return recorded'}[type];
 return {...old,...extra,status,updatedAt:at,version:old.version+1,history:[...old.history,{action,role,from:old.status,to:status,at,note:reason}]};
}
export function applyReservation(old,next,stocks,at){
 const result=structuredClone(stocks),allocations=[];
 for(const l of next.lines){
  const x=result[l.productId]??zeroStock(l.productId),q=units(l);
  if(next.status==='approved'&&old.status==='commercial'){
   if(summaryStock(x,at).available<q)bad('Insufficient unexpired stock for '+l.productId);
   x.reserved+=q;
  }else if(next.status==='rejected'&&old.status==='approved'){
   if(x.reserved<q)bad('Reservation mismatch. Review warehouse before proceeding.');
   x.reserved-=q;
  }else if(next.status==='delivered'&&old.status==='approved'){
   if(x.reserved<q)bad('Reservation mismatch.');
   let left=q;
   for(const b of x.batches.filter(b=>b.expiry>=ammanDate(at)).sort((a,b)=>a.expiry.localeCompare(b.expiry)||a.id.localeCompare(b.id))){
    const take=Math.min(b.qty,left); if(take){b.qty-=take;left-=take;allocations.push({productId:l.productId,batchId:b.id,lot:b.lot,expiry:b.expiry,qty:take,costFils:b.costFils});}
   }
   if(left)bad('Not enough unexpired stock at delivery.');
   x.reserved-=q;
   if(x.batches.filter(b=>b.expiry>=ammanDate(at)).reduce((n,b)=>n+b.qty,0)<x.reserved)bad('Inventory cannot cover remaining reservations.');
  }
  x.updatedAt=at;result[l.productId]=x;
 }
 return {stocks:result,allocations};
}
// Samples and product gifts consume only unreserved, unexpired stock and are never sales.
export function issueSample(stock,qty,at,kind='sample'){
 const x=structuredClone(stock);
 if(!int(qty,1)||summaryStock(x,at).available<qty)bad('Insufficient unreserved, unexpired stock for this '+kind+'.');
 let left=qty;const allocations=[];
 for(const b of x.batches.filter(b=>b.expiry>=ammanDate(at)).sort((a,b)=>a.expiry.localeCompare(b.expiry)||a.id.localeCompare(b.id))){
  const take=Math.min(b.qty,left);
  if(take){b.qty-=take;left-=take;allocations.push({batchId:b.id,lot:b.lot,expiry:b.expiry,qty:take,costFils:b.costFils});}
 }
 if(left||x.batches.filter(b=>b.expiry>=ammanDate(at)).reduce((n,b)=>n+b.qty,0)<x.reserved)bad('This '+kind+' would consume approved reservations.');
 x.updatedAt=at;return {stock:x,allocations,costFils:allocations.reduce((n,a)=>n+a.qty*a.costFils,0)};
}
export function invoiceAccount(order,allocations,at){
 return {orderId:order.id,invoiceRef:order.invoiceRef,receivableFils:orderTotal(order),paidFils:0,returnedFils:0,refundFils:0,chequePendingFils:0,cheques:[],cogsFils:allocations.reduce((a,l)=>a+l.qty*l.costFils,0),returnedCostFils:0,updatedAt:at,...(['direct','credit'].includes(order.settlementType)?{settlementType:order.settlementType,dueDate:order.settlementType==='credit'?order.dueDate:''}: {})};
}
export function accountMovement(account,cmd,at){
 const x=structuredClone(account),amount=Number(cmd.amountFils);
 x.cheques=x.cheques||[];
 if(!int(amount,1))bad('Amount must be positive whole fils.');
 const balance=x.receivableFils-x.returnedFils-x.paidFils+x.refundFils;
 if(cmd.type==='collect'){
  if(amount>balance-x.chequePendingFils)bad('Collection exceeds unpaid, uncommitted amount.');
  if(cmd.method==='cheque'){
   const reference=clean(cmd.reference,120),key=reference.normalize('NFKC').toLowerCase();
   if(!day(cmd.chequeDate)||!reference)bad('Enter cheque date and reference.');
   if(x.cheques.some(r=>r.key===key)||(x.receiptKeys||[]).includes(key))bad('A payment with this reference is already recorded for this invoice.');
   x.cheques.push({reference,key,dueDate:cmd.chequeDate,amountFils:amount,status:'pending',receivedAt:at});
   x.chequePendingFils+=amount;
  }
  else if(['cash','bank','courier'].includes(cmd.method)){
   const key=clean(cmd.reference,120).normalize('NFKC').toLowerCase();
   if(cmd.method==='courier'&&(!['cod','direct'].includes(x.settlementType)||!key))bad('Courier remittance requires Direct Payment classification and a settlement reference.');
   if(key){x.receiptKeys=x.receiptKeys||[];if(x.receiptKeys.includes(key)||x.cheques.some(r=>r.key===key))bad('This receipt reference was already recorded for this invoice.');x.receiptKeys.push(key);}
   x.paidFils+=amount;
  }else bad('Select payment method.');
 }else if(cmd.type==='clear-cheque'||cmd.type==='bounce-cheque'){
  const key=clean(cmd.reference,120).normalize('NFKC').toLowerCase(),cheque=x.cheques.find(r=>r.key===key&&r.status==='pending');
  if(!cheque||amount!==cheque.amountFils||amount>x.chequePendingFils)bad('Enter an exact pending cheque reference and its recorded amount.');
  cheque.status=cmd.type==='clear-cheque'?'cleared':'bounced';cheque.decidedAt=at;
  x.chequePendingFils-=amount;if(cmd.type==='clear-cheque')x.paidFils+=amount;
 }else if(cmd.type==='refund'){
  if(amount>Math.max(0,-balance))bad('Refund exceeds customer credit.');
  x.refundFils+=amount;
 }else bad('Unknown movement.');
 x.updatedAt=at; return x;
}
export function processReturn(order,source,account,stocks,cmd,at){
 const productId=cmd.productId,line=order.lines.find(l=>l.productId===productId),qty=Number(cmd.qty),bonus=Number(cmd.bonus||0),batchId=cmd.batchId;
 if(!line||!int(qty)||!int(bonus)||qty+bonus<1||!clean(cmd.reason))bad('Choose original invoice product, paid/bonus quantities, and reason.');
 const prior=source.returns||[],paid=prior.filter(r=>r.productId===productId).reduce((n,r)=>n+r.qty,0),free=prior.filter(r=>r.productId===productId).reduce((n,r)=>n+r.bonus,0);
 if(paid+qty>line.qty||free+bonus>(line.bonus||0))bad('Return exceeds original invoice quantity.');
 const layer=source.allocations.find(a=>a.productId===productId&&a.batchId===batchId);
 if(!layer)bad('Select a batch actually issued on this order.');
 const already=prior.filter(r=>r.productId===productId&&r.batchId===batchId).reduce((n,r)=>n+r.qty+r.bonus,0);
 if(already+qty+bonus>layer.qty)bad('Return exceeds issued batch quantity.');
 const x=structuredClone(stocks[productId]),b=x.batches.find(a=>a.id===batchId);
 if(!b||b.costFils!==layer.costFils)bad('Original batch history is incomplete.');
 const restock=cmd.disposition==='resalable';
 if(!restock&&cmd.disposition!=='damaged')bad('Choose resalable or damaged disposition.');
 if(restock)b.qty+=qty+bonus;
 x.updatedAt=at;
 const credit=qty*line.priceFils,cost=restock?(qty+bonus)*layer.costFils:0;
 const entry={productId,batchId,qty,bonus,creditFils:credit,costFils:cost,at,reason:clean(cmd.reason,240),disposition:cmd.disposition};
 return {stock:x,entry,source:{...source,returns:[...prior,entry]},account:{...account,returnedFils:account.returnedFils+credit,returnedCostFils:account.returnedCostFils+cost,updatedAt:at}};
}
