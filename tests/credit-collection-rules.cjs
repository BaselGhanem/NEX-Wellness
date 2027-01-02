const {test,before,after}=require('node:test');
const {initializeTestEnvironment,assertSucceeds,assertFails}=require('@firebase/rules-unit-testing');
const {doc,setDoc,getDocFromServer,runTransaction,increment,arrayUnion}=require('firebase/firestore');
const {readFileSync}=require('node:fs');
const assert=require('node:assert/strict');
const addr=process.env.FIRESTORE_EMULATOR_HOST;if(!/^127\.0\.0\.1:\d+$/.test(addr||''))throw Error('Require local emulator.');
const [host,port]=addr.split(':');let env,db,other,manager,view,cmd,s;
const p={id:'p',type:'pharmacy',repId:'NE-01',active:true};
const order={id:'order1',repId:'NE-01',customerId:'p',payment:'cash',invoiceRef:'INV1',status:'posted',settlementType:'credit',dueDate:'2027-01-03'};
const account={orderId:'order1',invoiceRef:'INV1',receivableFils:9000,paidFils:0,returnedFils:0,refundFils:0,chequePendingFils:0,cheques:[],cogsFils:1000,returnedCostFils:0,settlementType:'credit',dueDate:'2027-01-03'};
const profiles=[{email:'rep@example.invalid',uid:'rep',role:'mr',repId:'NE-01'},{email:'other@example.invalid',uid:'oth',role:'rep2',repId:'NE-02'},{email:'sup@example.invalid',uid:'sup',role:'supervisor',repId:''},{email:'view@example.invalid',uid:'view',role:'supervisor',repId:'',permissions:{finance:'view'}}];
before(async()=>{
 env=await initializeTestEnvironment({projectId:'demo-nex-credit-collection',firestore:{host,port:+port,rules:readFileSync(process.env.NEX_RULES||'firestore.rules','utf8')}});
 const {pharmacyInvoiceSummary}=await import('../nex-pharmacy-collections.mjs');
 ({creditCollectionCommand:cmd}=await import('../nex-collections-model.mjs'));
 s=pharmacyInvoiceSummary(order,account,p);
 await env.withSecurityRulesDisabled(async ctx=>{
  const f=ctx.firestore();for(const u of profiles){await setDoc(doc(f,'users',u.email),{...u,active:true});if(u.repId)await setDoc(doc(f,'repSlots',u.repId),{email:u.email,repId:u.repId});}
  await setDoc(doc(f,'entities','p'),p);await setDoc(doc(f,'orders','order1'),order);await setDoc(doc(f,'financeAccounts','order1'),account);await setDoc(doc(f,'pharmacyCollections','order1'),s);
 });
 [db,other,manager,view]=profiles.map(u=>env.authenticatedContext(u.uid,{email:u.email,email_verified:true,firebase:{sign_in_provider:'google.com'}}).firestore());
});
after(async()=>env?.cleanup());
const eid=n=>'cc_12345678-1234-1234-1234-123456789ab'+n;
function post(db,actor,eventId,method,amount,alter=()=>{}){
 return runTransaction(db,async t=>{
  const a=await t.get(doc(db,'pharmacyCollections','order1'));const at=new Date().toISOString();
  const change=cmd(a.data(),{amountFils:amount,method,reference:'CHQ-1',chequeDate:'2027-01-05'},actor,at,eventId);
  const e=change.event,delta=change.pending?{chequePendingFils:increment(e.amountFils),cheques:arrayUnion(e.afterCheque),receiptKeys:arrayUnion(e.receiptKey),creditChequeCount:increment(1)}:{paidFils:increment(e.amountFils),receiptKeys:arrayUnion(e.receiptKey)};
  const patch={...delta,updatedAt:at,lastFinanceEventId:eventId};alter(change,patch);
  t.update(doc(db,'financeAccounts','order1'),patch);t.set(doc(db,'financeLedger',eventId),e);t.set(doc(db,'pharmacyCollections','order1'),change.projection);
  if(change.receipt)t.set(doc(db,'pharmacyReceipts',eventId),change.receipt);
 });
}
test('rep-owned cash and cheque collection atomically adjust private account without granting private reads',async()=>{
 await assertFails(getDocFromServer(doc(db,'financeAccounts','order1')));
 await assertSucceeds(post(db,profiles[0],eid(1),'cash',1000));
 await assertSucceeds(post(db,profiles[0],eid(2),'cheque',2000));
 const sum=(await getDocFromServer(doc(db,'pharmacyCollections','order1'))).data();
 assert.equal(sum.collectedFils,1000);assert.equal(sum.pendingChequeFils,2000);
 await assertFails(getDocFromServer(doc(db,'financeLedger',eid(1))));
 const privateAccount=(await getDocFromServer(doc(manager,'financeAccounts','order1'))).data();assert.equal(privateAccount.cogsFils,1000);assert.equal(privateAccount.paidFils,1000);assert.equal(privateAccount.chequePendingFils,2000);
});
test('rep cannot forge balance or ledger, overpay, replay, edit other territory, or permit private cost update',async()=>{
 await assertFails(post(db,profiles[0],eid(3),'cash',1000,(c,p)=>{p.cogsFils=0;}));
 await assertFails(post(db,profiles[0],eid(4),'cash',1000,c=>{c.projection.collectedFils=0;}));
 await assertFails(post(db,profiles[0],eid(1),'cash',1000));
 await assertFails(post(db,profiles[0],eid(8),'cheque',1000));
 await assert.rejects(post(db,profiles[0],eid(5),'cash',7000),/exceeds/);
 await assertFails(post(other,profiles[1],eid(6),'cash',1000));
 await assertFails(post(view,profiles[3],eid(7),'cash',1000));
});

test('manager retains credit collections after reassignment; former rep cannot write',async()=>{
 await env.withSecurityRulesDisabled(async ctx=>{await setDoc(doc(ctx.firestore(),'entities','p'),{...p,repId:'NE-02'});});
 await assertFails(post(db,profiles[0],eid(9),'cash',1000));
 await assertSucceeds(post(manager,profiles[2],eid(0),'cash',1000));
 const account=(await getDocFromServer(doc(manager,'financeAccounts','order1'))).data();assert.equal(account.paidFils,2000);
});

test('owner account may record credit receipts without user document',async()=>{
 const owner=env.authenticatedContext('owner',{email:'baselghanem21@gmail.com',email_verified:true,firebase:{sign_in_provider:'google.com'}}).firestore();
 await assertSucceeds(post(owner,{uid:'owner',role:'country'},'cc_12345678-1234-1234-1234-123456789abd','cash',1000));
});
