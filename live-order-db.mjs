import {isTradeBuyer} from './order-model.mjs?v=2027010207';
import {pharmacyInvoiceSummary,pharmacyReceipt} from './nex-pharmacy-collections.mjs?v=2027010207';
import {classifyInvoice,financeDay,settlementKind,evidenceId,evidenceRecords,verifyEvidence,voucherMovements} from './nex-finance.mjs?v=2027010207';
import {canReadCollection,canWriteScreen} from './nex-access.mjs?v=2027010207';
import {liveTransition,applyReservation,zeroStock,summaryStock,stockChange,invoiceAccount,accountMovement,processReturn,ammanDate,issueSample} from './live-orders.mjs?v=2027010207';
const id=()=>crypto.randomUUID();
const fail=m=>{throw Error(m)};
const gm=who=>{if(who?.role!=='country')fail('GM authorization required.');};
const cents=v=>Number(v);
// Prefixes are tied to the stable production representative slots, not their
// mutable email. Future slots use the first letter of given and family name.
const orderPrefixes=Object.freeze({'NE-01':'ZY','NE-02':'YA','NE-03':'WA'});
export function nextTradeReference(repId,repName,counter){
 const words=String(repName||'').trim().split(/\s+/);
 const prefix=counter?.prefix||orderPrefixes[repId]||((words[0]?.[0]||'')+(words[1]?.[0]||'')).toUpperCase();
 if(!/^[A-Z]{2}$/.test(prefix)||counter&&(counter.repId!==repId||!Number.isSafeInteger(counter.last)||counter.last<1))fail('Representative order prefix is not configured correctly.');
 const last=(counter?.last||0)+1;
 if(!Number.isSafeInteger(last))fail('Order sequence limit reached.');
 return {repId,prefix,last,orderId:prefix+'-'+String(last).padStart(2,'0')};
}

const safeId=async x=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(String(x).normalize('NFKC')))),b=>b.toString(16).padStart(2,'0')).join('');
export function createLiveOrderDB(data,onRemote,cloud=globalThis.NexCloud){
 const who=()=>cloud.identity();
 let unsubscribers=[];
 async function read(){
  const actor=who();if(!actor)fail('Sign in first.');
  const [orders,stock]=await Promise.all([cloud.list('orders',actor.rep?{ownerField:'repId',ownerValue:actor.rep}:{}),canReadCollection(actor,'inventory')?cloud.list('inventory',{}):Promise.resolve([])]);
  const [pharmacyCollections,pharmacyReceipts]=await Promise.all(['pharmacyCollections','pharmacyReceipts'].map(c=>canReadCollection(actor,c)?cloud.list(c,actor.rep?{ownerField:'repId',ownerValue:actor.rep}:{}).catch(()=>null):Promise.resolve(null)));
  return {live:true,orders,stock:Object.fromEntries(stock.map(x=>[x.productId,x])),pharmacyCollections,pharmacyReceipts};
 }
 function start(){
  const actor=who();
  for(const fn of unsubscribers)if(typeof fn==='function')fn();
  unsubscribers=[];if(!actor)return;
  unsubscribers=['orders','inventory','pharmacyCollections','pharmacyReceipts'].filter(c=>canReadCollection(actor,c)).map(c=>cloud.watch(c,onRemote,['orders','pharmacyCollections','pharmacyReceipts'].includes(c)&&actor.rep?{ownerField:'repId',ownerValue:actor.rep}:{}));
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
  const actor=who();if(cmd.type==='credit-collect')return cloud.collectCredit(cmd);if(!['country','supervisor'].includes(actor?.role)||!canWriteScreen(actor,'finance'))fail('Finance edit authorization required.');if(cloud.previewing?.())fail('Owner preview is read-only.');const at=new Date().toISOString(),eventId=id();
  if(cmd.type==='sync-pharmacy-collections'){
   // Explicit, idempotent projection repair from the authoritative ledger.
   // No financial movements, stock or original records are written.
   const accounts=await cloud.list('financeAccounts',{}),orders=await cloud.list('orders',{}),ledger=await cloud.list('financeLedger',{});
   const byOrder=new Map(orders.map(o=>[o.id,o]));let summaries=0,movements=0,skipped=0;
   for(const a of accounts){
    const candidate=byOrder.get(a.orderId);if(!candidate||candidate.source||candidate.status!=='posted')continue;
    const eligible=await cloud.transaction(async tx=>{
     const order=await tx.get('orders',a.orderId),account=await tx.get('financeAccounts',a.orderId);
     const entity=order?.customerId?await tx.get('entities',order.customerId):null;
     const prior=await tx.get('pharmacyCollections',a.orderId);
     const record=pharmacyInvoiceSummary(order,account,entity);if(!record)return false;
     if(!prior||Object.entries(record).some(([k,v])=>prior[k]!==v)){tx.put('pharmacyCollections',record.id,record);return 'created';}
     return 'unchanged';
    });
    if(!eligible){skipped++;continue;}if(eligible==='created')summaries++;
    for(const e of ledger.filter(r=>r.orderId===a.orderId&&r.id&&['collect','clear-cheque','refund'].includes(r.kind))){
     const saved=await cloud.transaction(async tx=>{
      const order=await tx.get('orders',a.orderId),account=await tx.get('financeAccounts',a.orderId);
      const entity=order?.customerId?await tx.get('entities',order.customerId):null;
      const event=await tx.get('financeLedger',e.id),prior=await tx.get('pharmacyReceipts',e.id);
      const record=pharmacyReceipt(order,account,entity,event,e.id);
      if(!record||prior)return false;tx.put('pharmacyReceipts',record.id,record);return true;
     });if(saved)movements++;
    }
   }
   return {summaries,movements,skipped};
  }
  if(cmd.type==='attach'){
   const documentId=await evidenceId(cmd.orderId,cmd.kind,cmd.movementId||'',cmd.file?.sha256||'');
   const record=evidenceRecords({...cmd,movementId:cmd.movementId||''},at,actor.uid,documentId);
   await verifyEvidence(record.file,record.meta);
   return cloud.transaction(async tx=>{
    const account=await tx.get('financeAccounts',cmd.orderId);if(!account)fail('Invoice not found.');
    if(cmd.kind==='voucher'){const movement=await tx.get('financeLedger',cmd.movementId);if(!movement||movement.orderId!==cmd.orderId||!voucherMovements.has(movement.kind))fail('Select a recorded movement for this same invoice.');}
    if(await tx.get('financeDocuments',documentId)||await tx.get('financeDocumentFiles',documentId))fail('This file is already attached to this invoice or movement.');
    tx.put('financeDocuments',documentId,record.meta);tx.put('financeDocumentFiles',documentId,record.file);
   });
  }
  if(cmd.type==='classify')return cloud.transaction(async tx=>{
   const account=await tx.get('financeAccounts',cmd.orderId);if(!account)fail('Invoice not found.');
   const next=classifyInvoice(account,cmd,at,actor.uid);
   const order=await tx.get('orders',cmd.orderId),entity=order&&!order.source&&order.customerId?await tx.get('entities',order.customerId):null;
   const summary=pharmacyInvoiceSummary(order,next,entity);if(summary)tx.put('pharmacyCollections',summary.id,summary);
   tx.put('financeAccounts',cmd.orderId,{...next,lastFinanceEventId:eventId});tx.put('financeLedger',eventId,{kind:'classification',at,actorUid:actor.uid,orderId:cmd.orderId,amountFils:0,reference:next.settlementReference,previous:settlementKind(account),settlementType:next.settlementType,dueDate:next.dueDate,note:'Settlement classification only; no payment posted'});
  });
  const effectiveDate=cmd.effectiveDate||financeDay(at);
  if(!/^\d{4}-\d{2}-\d{2}$/.test(effectiveDate)||!Number.isFinite(Date.parse(effectiveDate))||new Date(effectiveDate+'T00:00:00Z').toISOString().slice(0,10)!==effectiveDate||effectiveDate>financeDay(at))fail('Enter a valid effective date no later than today.');
  if(cmd.type==='expense'){
   if(!Number.isSafeInteger(Number(cmd.amountFils))||Number(cmd.amountFils)<=0||!String(cmd.note||'').trim())fail('Enter a positive amount in fils and expense description.');
   await cloud.transaction(async tx=>{tx.put('financeLedger',eventId,{kind:'expense',at,actorUid:actor.uid,amountFils:Number(cmd.amountFils),note:String(cmd.note).slice(0,240)});});
  }else{
   const reference=String(cmd.reference||'').trim().slice(0,120),key=reference.normalize('NFKC').toLowerCase();
   // Legacy payments may predate receiptKeys on the account. Consult their
   // immutable movement ledger, then the account transaction prevents races.
   if(cmd.type==='collect'&&key&&cloud.list){
    const prior=await cloud.list('financeLedger',{ownerField:'orderId',ownerValue:cmd.orderId});
    if(prior.some(r=>r.orderId===cmd.orderId&&r.kind==='collect'&&String(r.reference||'').trim().normalize('NFKC').toLowerCase()===key))fail('This receipt reference was already recorded for this invoice.');
   }
   await cloud.transaction(async tx=>{
   const account=await tx.get('financeAccounts',cmd.orderId);if(!account)fail('Invoice not found.');
   if(cmd.method==='courier'&&(cmd.type!=='collect'||!['cod','direct'].includes(settlementKind(account))||!reference))fail('Courier remittance is only available for classified Direct Payment invoices and requires a settlement reference.');
   if(['collect','refund'].includes(cmd.type)&&cmd.effectiveDate&&!reference)fail('Enter a receipt, payment voucher or transaction reference.');
   const order=await tx.get('orders',cmd.orderId),entity=order&&!order.source&&order.customerId?await tx.get('entities',order.customerId):null;
   const next=accountMovement(account,{...cmd,reference},at);
   const method=['clear-cheque','bounce-cheque'].includes(cmd.type)?'cheque':cmd.method||'';
   const beforeCheque=(account.cheques||[]).find(c=>c.key===key)||null,afterCheque=(next.cheques||[]).find(c=>c.key===key)||null;
   const event={kind:cmd.type,at,effectiveDate,actorUid:actor.uid,orderId:cmd.orderId,amountFils:Number(cmd.amountFils),method,note:String(cmd.note||'').slice(0,240),reference,receiptKey:key,chequeDate:cmd.chequeDate||'',beforeCheque,afterCheque};
   const summary=pharmacyInvoiceSummary(order,next,entity),receipt=pharmacyReceipt(order,next,entity,event,eventId);
   tx.put('financeAccounts',cmd.orderId,{...next,lastFinanceEventId:eventId});tx.put('financeLedger',eventId,event);
   if(summary)tx.put('pharmacyCollections',summary.id,summary);if(receipt)tx.put('pharmacyReceipts',receipt.id,receipt);
   });
  }
 }
 async function mutate(cmd){
  const actor=who();if(!actor)fail('Sign in first.');
  const at=new Date().toISOString(),create=['create','online-create'].includes(cmd.type),generatedId=create?'NW-'+id():cmd.id,eventId=id();
  let observedSequence=null,observedRep=null;
  const attempt=()=>cloud.transaction(async tx=>{
   let orderId=generatedId;
   const old=create?null:await tx.get('orders',orderId);
   let next=liveTransition(old,cmd,actor,data,at,orderId),sequence=null;
   if(cmd.type==='create'&&!next.source){
    const counter=await tx.get('orderCounters',next.repId);
    observedSequence=counter?.last||0;observedRep=next.repId;
    sequence=nextTradeReference(next.repId,data.reps?.find(r=>r.id===next.repId)?.name||actor.person,counter);
    orderId=sequence.orderId;
    next={...next,id:orderId};
   }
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
     // Online prices were validated against public prices on entry; keep the
     // buyer's accepted quote even if the product master changes before approval.
     if(!p||p.active===false||(!next.source&&(!Number.isFinite(Number(p.price))||Math.round(Number(p.price)*1000)!==l.priceFils)))fail(next.source?'Online product is no longer active: '+l.productId:'Current approved trade price does not match '+l.productId+'. Return the order for review before approving.');
    }
    if(!next.source){const c=await tx.get('entities',next.customerId);if(!isTradeBuyer(c)||c.repId!==next.repId)fail('Current customer assignment changed. Review before approval.');}
    if(!['cash','cheque'].includes(next.payment)||next.payment==='cheque'&&(!/^\d{4}-\d{2}-\d{2}$/.test(next.chequeDate||'')||!Number.isFinite(Date.parse(next.chequeDate))||new Date(next.chequeDate+'T00:00:00Z').toISOString().slice(0,10)!==next.chequeDate))fail('Invalid payment terms.');
   }
   const stockTransition=old&&(next.status==='approved'&&old.status==='commercial'||old.status==='approved'&&['delivered','rejected'].includes(next.status));
   const returnStock=cmd.type==='return-stock',post=next.status==='posted'&&old?.status==='delivered';
   const productIds=stockTransition?next.lines.map(l=>l.productId):returnStock?[cmd.productId]:[];
   const stocks={};
   for(const productId of productIds)stocks[productId]=await tx.get('inventoryPrivate',productId)??zeroStock(productId);
   const source=post||returnStock?await tx.get('orderPrivate',orderId):null;
   const account=returnStock?await tx.get('financeAccounts',orderId):null;
   const collectionEntity=(post||returnStock)&&!next.source&&next.customerId?await tx.get('entities',next.customerId):null;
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
    gm(actor);const x=invoiceAccount(next,source.allocations,at);const summary=pharmacyInvoiceSummary(next,x,collectionEntity);if(summary)tx.put('pharmacyCollections',summary.id,summary);tx.put('financeAccounts',orderId,x);tx.put('invoiceRefs',invoiceKey,{orderId,invoiceRef:next.invoiceRef,at});
    tx.put('financeLedger',eventId,{kind:'invoice',at,effectiveDate:next.postedDate,actorUid:actor.uid,orderId,amountFils:x.receivableFils,costFils:x.cogsFils});
    for(const l of next.lines)tx.put('sales',orderId+'_'+l.productId,{id:orderId+'_'+l.productId,date:next.postedDate,year:Number(next.postedDate.slice(0,4)),customerId:next.customerId,repId:next.repId,productId:l.productId,units:l.qty,bonus:l.bonus||0,value:l.qty*l.priceFils/1000,orderRef:orderId,...(next.source?{source:next.source}:{})});
   }
   if(returnStock){
    gm(actor);const r=processReturn(next,source,account,stocks,cmd,at),e=r.entry;
    tx.put('inventoryPrivate',cmd.productId,r.stock);tx.put('inventory',cmd.productId,summaryStock(r.stock,at));
    tx.put('orderPrivate',orderId,r.source);tx.put('financeAccounts',orderId,r.account);const summary=pharmacyInvoiceSummary(next,r.account,collectionEntity);if(summary)tx.put('pharmacyCollections',summary.id,summary);
    tx.put('inventoryLedger',eventId,{productId:cmd.productId,kind:'returned',units:e.disposition==='resalable'?e.qty+e.bonus:0,at,ref:orderId,lot:e.batchId,actorUid:actor.uid});
    tx.put('financeLedger',eventId,{kind:'return',at,actorUid:actor.uid,orderId,amountFils:-e.creditFils,costFils:-e.costFils,note:e.reason});
    const date=ammanDate(at);
    tx.put('sales',orderId+'_return_'+eventId,{id:orderId+'_return_'+eventId,date,year:Number(date.slice(0,4)),customerId:next.customerId,repId:next.repId,productId:e.productId,units:-e.qty,bonus:-e.bonus,value:-e.creditFils/1000,orderRef:orderId,...(next.source?{source:next.source}:{})});
    next={...next,returned:[...(next.returned||[]),{productId:e.productId,qty:e.qty,bonus:e.bonus,at}]};
   }
   if(onlineRef)tx.put('onlineRefs',onlineRef,{orderId,source:next.source,reference:next.reference,at});
   if(sequence)tx.put('orderCounters',sequence.repId,sequence);
   tx.put('orders',orderId,next);return next;
  });
  let result;
  for(let retry=0;;retry++){
   try{result=await attempt();break;}catch(error){
    // Some concurrent commits can be rejected by the sequence rule before
    // the SDK retries. Retry only when we can prove the counter advanced.
    if(cmd.type!=='create'||retry>=4||error?.code!=='permission-denied'||observedRep===null)throw error;
    const current=await cloud.transaction(tx=>tx.get('orderCounters',observedRep)).catch(()=>null);
    if(!current||current.last<=observedSequence)throw error;
   }
  }
  return {order:result,state:await read()};
 }
 start();
 return {read,mutate,stockCommand,financeCommand,resetScope:start,close:()=>unsubscribers.forEach(fn=>typeof fn==='function'&&fn())};
}
