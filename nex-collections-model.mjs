// Commercial credit collections. Money is in whole fils; no private balances
// are read or sent to representatives. Payment terms are not payment evidence.
export const creditToday=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Amman',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const validDate=d=>typeof d==='string'&&/^20\d{2}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d+'T00:00:00Z').toISOString().slice(0,10)===d;
const eligibleTypes=new Set(['pharmacy','clinic','doctor','center']);
export const dueAmount=s=>Math.max(0,s.invoicedFils-s.collectedFils);
export const uncommittedAmount=s=>Math.max(0,dueAmount(s)-s.pendingChequeFils);
export function creditRows(state,entities,actor){
 const manager=['country','supervisor'].includes(actor?.role);
 const customers=new Map((entities||[]).filter(c=>manager||eligibleTypes.has(c.type||'pharmacy')&&c.active!==false&&!c.aliasOf).map(c=>[c.id,c]));
 const orders=new Map((state?.orders||[]).filter(o=>o.status==='posted'&&!o.source).map(o=>[o.id,o]));
 return (state?.pharmacyCollections||[]).flatMap(s=>{
  const c=customers.get(s.customerId)||(manager?{id:s.customerId,name:s.customerId}:null),o=orders.get(s.orderId);
  if(s.settlementType!=='credit'||!c||!o||o.repId!==s.repId||o.customerId!==s.customerId||o.invoiceRef!==s.invoiceRef||!manager&&c.repId!==s.repId||
    actor?.repId&&actor.repId!==s.repId||![s.invoicedFils,s.collectedFils,s.pendingChequeFils].every(Number.isSafeInteger)||s.pendingChequeFils<0)return [];
  return [{...s,customer:c.name||c.id,area:c.area||'',date:o.postedDate||'',history:state.pharmacyReceipts?.filter(r=>r.orderId===s.orderId&&r.repId===s.repId&&r.customerId===s.customerId&&Number.isSafeInteger(r.amountFils)&&validDate(r.date))||[]}];
 });
}
export function creditCollectionCommand(summary,cmd,actor,at,eventId){
 if(!summary||summary.settlementType!=='credit'||!Number.isSafeInteger(summary.invoicedFils)||!Number.isSafeInteger(summary.collectedFils)||!Number.isSafeInteger(summary.pendingChequeFils)||summary.pendingChequeFils<0)throw Error('Choose a verified credit invoice.');
 if(actor.repId&&summary.repId!==actor.repId)throw Error('Invoice is outside your assigned territory.');
 const amountFils=Number(cmd.amountFils),method=cmd.method;
 if(!Number.isSafeInteger(amountFils)||amountFils<=0||amountFils>uncommittedAmount(summary))throw Error('Amount exceeds the remaining unpaid and uncommitted balance.');
 if(!['cash','bank','cheque'].includes(method))throw Error('Choose a payment method.');
 if(!/^cc_[0-9a-f-]{36}$/.test(eventId))throw Error('Invalid collection reference.');
 const localDay=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Amman',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(at));
 const effectiveDate=cmd.effectiveDate||localDay;
 if(!validDate(effectiveDate)||effectiveDate>localDay)throw Error('Choose an actual collection date no later than today.');
 const pending=method==='cheque',chequeDate=pending?String(cmd.chequeDate||''):'';
 if(pending&&!validDate(chequeDate))throw Error('Enter cheque due date.');
 const reference=pending?String(cmd.reference||'').trim():eventId;
 if(!reference||reference.length>120)throw Error('Enter a cheque reference.');
 const receiptKey=reference.normalize('NFKC').toLowerCase();
 const afterCheque=pending?{reference,key:receiptKey,dueDate:chequeDate,amountFils,status:'pending',receivedAt:at}:null;
 const event={kind:'collect',at,effectiveDate,actorUid:actor.uid,orderId:summary.orderId,amountFils,method,note:'',reference,receiptKey,chequeDate,beforeCheque:null,afterCheque};
 const projection={...summary,collectedFils:summary.collectedFils+(pending?0:amountFils),pendingChequeFils:summary.pendingChequeFils+(pending?amountFils:0)};
 const receipt=pending?null:{id:eventId,orderId:summary.orderId,repId:summary.repId,customerId:summary.customerId,method,date:effectiveDate,amountFils};
 return {event,projection,receipt,pending};
}
