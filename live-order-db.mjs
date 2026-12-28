import {canWriteScreen} from './nex-access.mjs?v=1';
import {liveTransition,applyReservation,zeroStock,summaryStock,stockChange,invoiceAccount,accountMovement,processReturn,ammanDate,issueSample} from './live-orders.mjs?v=4';
const id=()=>crypto.randomUUID();
const fail=m=>{throw Error(m)};
const gm=who=>{if(who?.role!=='country')fail('GM authorization required.');};
const cents=v=>Number(v);
const safeId=async x=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(String(x).normalize('NFKC')))),b=>b.toString(16).padStart(2,'0')).join('');
export function createLiveOrderDB(data,onRemote,cloud=globalThis.NexCloud){
 const who=()=>cloud.identity();
 let unsubscribers=[];
 async function read(){
  const actor=who();if(!actor)fail('Sign in first.');
  const [orders,stock]=await Promise.all([cloud.list('orders',actor.rep?{ownerField:'repId',ownerValue:actor.rep}:{}),cloud.list('inventory',{})]);
  return {live:true,orders,stock:Object.fromEntries(stock.map(x=>[x.productId,x]))};
 }
 function start(){
  const actor=who();if(!actor)return;
  for(const fn of unsubscribers)if(typeof fn==='function')fn();
  unsubscribers=['orders','inventory'].map(c=>cloud.watch(c,onRemote,c==='orders'&&actor.rep?{ownerField:'repId',ownerValue:actor.rep}:{}));
 }
 async function stockCommand(cmd){
  const actor=who();if(['gift-issue','sample-issue'].includes(cmd.type))gm(actor);if(!canWriteScreen(actor,'stock')||!['country','supervisor'].includes(actor?.role))fail('Stock edit authorization required.');const at=new Date().toISOString();
  if(cmd.type==='gift-issue'){gm(actor);
   if(typeof cmd.giftId!=='string'||!cmd.giftId||cmd.giftId.includes('/'))fail('Select a pending product gift.');
   const giftLedgerId='gift_'+cmd.giftId;
   await cloud.transaction(async tx=>{
    const gift=await tx.get('gifts',cmd.giftId);
    if(!gift||gift.giftKind!=='product'||gift.stockStatus!=='pending')fail('This product gift is not pending issue.');
    if(await tx.get('inventoryLedger',giftLedgerId)||await tx.get('financeLedger',giftLedgerId))fail('Gift already issued. Refresh the register.');
    const {productId,qty}=gift,p=await tx.get('products',productId);
    if(!p||p.active===false||!Number.isSafeInteger(qty)||qty<1||qty>9999)fail('The gift product or quantity is invalid.');
    if(gift.visitId){const visit=await tx.get('visits',gift.visitId);if(!visit||visit.ownerUid!==gift.ownerUid||visit.repId!==gift.repId||visit.customerId!==gift.entityId)fail('The linked visit no longer matches this gift.');if(visit.deliveredSample?.productId===productId)fail('This product is already recorded as a sample on the linked visit.');}
    const stock=await tx.get('inventoryPrivate',productId)??zeroStock(productId),r=issueSample(stock,qty,at,'gift');
    tx.put('inventoryPrivate',productId,r.stock);tx.put('inventory',productId,summaryStock(r.stock,at));
    tx.put('inventoryLedger',giftLedgerId,{productId,kind:'gift',units:-qty,at,ref:cmd.giftId,actorUid:actor.uid,allocations:r.allocations,costFils:r.costFils});
    tx.put('financeLedger',giftLedgerId,{kind:'gift',at,actorUid:actor.uid,amountFils:r.costFils,giftId:cmd.giftId,note:'Product gift inventory issue'});
    tx.put('gifts',cmd.giftId,{...gift,stockStatus:'issued',stockIssuedAt:at,stockIssuedBy:actor.uid});
   });return read();
  }
  if(cmd.type==='sample-issue'){gm(actor);
   if(!cmd.visitId)fail('Select a pending sample request.');
   const sampleId='sample_'+await safeId(cmd.visitId);
   await cloud.transaction(async tx=>{
    const visit=await tx.get('visits',cmd.visitId);
    if(!visit||visit.sampleStockStatus!=='pending'||!visit.deliveredSample)fail('This sample is not pending issue.');
    if(await tx.get('inventoryLedger',sampleId))fail('Sample already issued.');
    const {productId,qty}=visit.deliveredSample,p=await tx.get('products',productId);
    if(!p||p.active===false||!Number.isSafeInteger(qty)||qty<1)fail('The sample product or quantity is invalid.');
    const stock=await tx.get('inventoryPrivate',productId)??zeroStock(productId),r=issueSample(stock,qty,at);
    tx.put('inventoryPrivate',productId,r.stock);tx.put('inventory',productId,summaryStock(r.stock,at));
    tx.put('inventoryLedger',sampleId,{productId,kind:'sample',units:-qty,at,ref:cmd.visitId,actorUid:actor.uid,allocations:r.allocations,costFils:r.costFils});
    tx.put('financeLedger',sampleId,{kind:'sample',at,actorUid:actor.uid,amountFils:r.costFils,visitId:cmd.visitId,note:'Sample inventory issue'});
    tx.put('visits',cmd.visitId,{...visit,sampleStockStatus:'issued',sampleStockIssuedAt:at,sampleStockIssuedBy:actor.uid});
   });return read();
  }
  if(!data.products.some(p=>p.id===cmd.productId&&p.active!==false))fail('Select an active product.');
  const effectiveDate=cmd.effectiveDate||ammanDate(at),note=String(cmd.reason||'').trim().slice(0,240)||({opening:'Opening inventory',receipt:'Receipt'}[cmd.type]||'');
  if(cmd.type==='count'&&!note)fail('Enter an adjustment reason.');
  const eventId='adj_'+await safeId(JSON.stringify([cmd.productId,cmd.type,String(cmd.lot||'').trim(),cmd.expiry,Number(cmd.qty),effectiveDate,note]));
  await cloud.transaction(async tx=>{
   if(await tx.get('inventoryLedger',eventId))fail('This stock movement is already recorded. Review the ledger.');
   const old=await tx.get('inventoryPrivate',cmd.productId)??zeroStock(cmd.productId);
   const r=stockChange(old,{...cmd,effectiveDate},at),summary=summaryStock(r.stock,at);
   const {id:ignored,...privateStock}=r.stock;tx.put('inventoryPrivate',cmd.productId,{...privateStock,lastAdjustmentId:eventId});tx.put('inventory',cmd.productId,summary);
   tx.put('inventoryLedger',eventId,{productId:cmd.productId,kind:cmd.type,units:r.delta,lot:r.lot,expiry:r.expiry,costFils:r.costFils,at,actorUid:actor.uid,note,effectiveDate,batchId:r.batchId,beforeQty:r.beforeQty,afterQty:r.afterQty});
  });return read();
 }
 async function financeCommand(cmd){
  const actor=who();gm(actor);const at=new Date().toISOString(),eventId=id();
  if(cmd.type==='expense'){
   if(!Number.isSafeInteger(Number(cmd.amountFils))||Number(cmd.amountFils)<=0||!String(cmd.note||'').trim())fail('Enter a positive amount in fils and expense description.');
   await cloud.transaction(async tx=>{tx.put('financeLedger',eventId,{kind:'expense',at,actorUid:actor.uid,amountFils:Number(cmd.amountFils),note:String(cmd.note).slice(0,240)});});
  }else await cloud.transaction(async tx=>{
   const account=await tx.get('financeAccounts',cmd.orderId);if(!account)fail('Invoice not found.');
   const next=accountMovement(account,cmd,at);
   tx.put('financeAccounts',cmd.orderId,next);tx.put('financeLedger',eventId,{kind:cmd.type,at,actorUid:actor.uid,orderId:cmd.orderId,amountFils:Number(cmd.amountFils),method:cmd.method||'',note:String(cmd.note||'').slice(0,240),reference:String(cmd.reference||''),chequeDate:cmd.chequeDate||''});
  });
 }
 async function mutate(cmd){
  const actor=who();if(!actor)fail('Sign in first.');
  const at=new Date().toISOString(),create=['create','online-create'].includes(cmd.type),orderId=create?'NW-'+id():cmd.id,eventId=id();
  const result=await cloud.transaction(async tx=>{
   const old=create?null:await tx.get('orders',orderId);
   let next=liveTransition(old,cmd,actor,data,at,orderId);
   const onlineRef=create&&next.source?await safeId(next.source+'|'+next.reference.toLowerCase()):null;
   if(onlineRef&&await tx.get('onlineRefs',onlineRef))fail('This online order reference already exists.');
   // References cannot be changed after entry; prevents duplicate orders through edits.
   if(old?.source&&(next.reference!==old.reference||next.source!==old.source))fail('Online reference cannot be edited after entry.');
   const approving=old?.status==='commercial'&&next.status==='approved';
   if(approving){
    gm(actor);
    if(!Array.isArray(next.lines)||!next.lines.length)fail('Order has no valid lines.');
    const seen=new Set();
    for(const l of next.lines){
     if(typeof l.productId!=='string'||seen.has(l.productId)||!Number.isInteger(l.qty)||l.qty<1||l.qty>999||!Number.isInteger(l.bonus)||l.bonus<0||l.bonus>999||!Number.isSafeInteger(l.priceFils)||l.priceFils<1)fail('Invalid or duplicate order line.');
     seen.add(l.productId);const p=await tx.get('products',l.productId);
     if(!p||!Number.isFinite(Number(p.price))||p.active===false||Math.round(Number(p.price)*1000)!==l.priceFils)fail('Current approved trade price does not match '+l.productId+'. Return the order for review before approving.');
    }
    if(!next.source){const c=await tx.get('entities',next.customerId);if(!c||c.type!=='pharmacy'||c.repId!==next.repId||c.active===false)fail('Current customer assignment changed. Review before approval.');}
    if(!['cash','cheque'].includes(next.payment)||next.payment==='cheque'&&(!/^\d{4}-\d{2}-\d{2}$/.test(next.chequeDate||'')||!Number.isFinite(Date.parse(next.chequeDate))||new Date(next.chequeDate+'T00:00:00Z').toISOString().slice(0,10)!==next.chequeDate))fail('Invalid payment terms.');
   }
   const stockTransition=old&&(next.status==='approved'&&old.status==='commercial'||old.status==='approved'&&['delivered','rejected'].includes(next.status));
   const returnStock=cmd.type==='return-stock',post=next.status==='posted'&&old?.status==='delivered';
   const productIds=stockTransition?next.lines.map(l=>l.productId):returnStock?[cmd.productId]:[];
   const stocks={};
   for(const productId of productIds)stocks[productId]=await tx.get('inventoryPrivate',productId)??zeroStock(productId);
   const source=post||returnStock?await tx.get('orderPrivate',orderId):null;
   const account=returnStock?await tx.get('financeAccounts',orderId):null;
   const invoiceKey=post?await safeId(next.invoiceRef.toLowerCase()):null;
   if(post&&await tx.get('invoiceRefs',invoiceKey))fail('Invoice reference already exists.');
   if((post||returnStock)&&!source)fail('Delivery batch allocation is missing.');
   if(returnStock&&!account)fail('Invoice account is missing.');
   if(stockTransition){
    gm(actor);
const r=applyReservation(old,next,stocks,at);
    for(const [productId,x] of Object.entries(r.stocks)){
      tx.put('inventoryPrivate',productId,x);tx.put('inventory',productId,summaryStock(x,at));
      tx.put('inventoryLedger',eventId+'_'+productId,{productId,kind:next.status,units:next.status==='delivered'?-next.lines.filter(l=>l.productId===productId).reduce((n,l)=>n+l.qty+l.bonus,0):0,at,ref:orderId,actorUid:actor.uid});
    }
    if(next.status==='delivered')tx.put('orderPrivate',orderId,{orderId,allocations:r.allocations,returns:[]});
   }
   if(post){
    gm(actor);const x=invoiceAccount(next,source.allocations,at);tx.put('financeAccounts',orderId,x);tx.put('invoiceRefs',invoiceKey,{orderId,invoiceRef:next.invoiceRef,at});
    tx.put('financeLedger',eventId,{kind:'invoice',at,actorUid:actor.uid,orderId,amountFils:x.receivableFils,costFils:x.cogsFils});
    for(const l of next.lines)tx.put('sales',orderId+'_'+l.productId,{id:orderId+'_'+l.productId,date:next.postedDate,year:Number(next.postedDate.slice(0,4)),customerId:next.customerId,repId:next.repId,productId:l.productId,units:l.qty,bonus:l.bonus||0,value:l.qty*l.priceFils/1000,orderRef:orderId,...(next.source?{source:next.source}:{})});
   }
   if(returnStock){
    gm(actor);const r=processReturn(next,source,account,stocks,cmd,at),e=r.entry;
    tx.put('inventoryPrivate',cmd.productId,r.stock);tx.put('inventory',cmd.productId,summaryStock(r.stock,at));
    tx.put('orderPrivate',orderId,r.source);tx.put('financeAccounts',orderId,r.account);
    tx.put('inventoryLedger',eventId,{productId:cmd.productId,kind:'returned',units:e.disposition==='resalable'?e.qty+e.bonus:0,at,ref:orderId,lot:e.batchId,actorUid:actor.uid});
    tx.put('financeLedger',eventId,{kind:'return',at,actorUid:actor.uid,orderId,amountFils:-e.creditFils,costFils:-e.costFils,note:e.reason});
    const date=ammanDate(at);
    tx.put('sales',orderId+'_return_'+eventId,{id:orderId+'_return_'+eventId,date,year:Number(date.slice(0,4)),customerId:next.customerId,repId:next.repId,productId:e.productId,units:-e.qty,bonus:-e.bonus,value:-e.creditFils/1000,orderRef:orderId,...(next.source?{source:next.source}:{})});
    next={...next,returned:[...(next.returned||[]),{productId:e.productId,qty:e.qty,bonus:e.bonus,at}]};
   }
   if(onlineRef)tx.put('onlineRefs',onlineRef,{orderId,source:next.source,reference:next.reference,at});
   tx.put('orders',orderId,next);return next;
  });
  return {order:result,state:await read()};
 }
 start();
 return {read,mutate,stockCommand,financeCommand,resetScope:start,close:()=>unsubscribers.forEach(fn=>typeof fn==='function'&&fn())};
}
