// Firestore emulator only; no real Firebase project or credentials.
const {test,before,after}=require('node:test');
const {initializeTestEnvironment,assertSucceeds,assertFails}=require('@firebase/rules-unit-testing');
const {doc,collection,getDocFromServer,getDocsFromServer,setDoc,query,where,runTransaction,deleteDoc}=require('firebase/firestore');
const {readFileSync}=require('node:fs');
const assert=require('node:assert/strict');
const addr=process.env.FIRESTORE_EMULATOR_HOST;if(!/^127\.0\.0\.1:\d+$/.test(addr||''))throw Error('Require local emulator.');
const [host,port]=addr.split(':');let env,actors={},models,createLiveOrderDB;
const scopes={gm:{email:'gm@example.invalid',uid:'gm',role:'country'},sup:{email:'sup@example.invalid',uid:'sup',role:'supervisor'},hidden:{email:'hidden@example.invalid',uid:'hidden',role:'supervisor',permissions:{finance:'hidden'}},view:{email:'view@example.invalid',uid:'view',role:'supervisor',permissions:{finance:'view'}},rep:{email:'rep@example.invalid',uid:'rep',role:'mr',repId:'NE-01'},other:{email:'other@example.invalid',uid:'other',role:'rep2',repId:'NE-02'}};
const p={id:'p',type:'pharmacy',repId:'NE-01'},q={id:'q',type:'pharmacy',repId:'NE-02'},c={id:'c',type:'clinic',repId:'NE-01'};
const order=(id,entity)=>({id,repId:entity.repId,customerId:entity.id,payment:'cash',invoiceRef:'INV-'+id,status:'posted'});
const a=order('a',p),b=order('b',q),d=order('d',c);
const account=o=>({orderId:o.id,invoiceRef:o.invoiceRef,receivableFils:9000,paidFils:0,returnedFils:0,refundFils:0,chequePendingFils:0,cheques:[],cogsFils:1000,returnedCostFils:0});
before(async()=>{
 env=await initializeTestEnvironment({projectId:'demo-nex-pharmacy-collection',firestore:{host,port:+port,rules:readFileSync(process.env.NEX_RULES||'firestore.rules','utf8')}});
 models=await import('../nex-pharmacy-collections.mjs');({createLiveOrderDB}=await import('../live-order-db.mjs'));
 await env.withSecurityRulesDisabled(async ctx=>{const db=ctx.firestore();
  for(const user of Object.values(scopes)){await setDoc(doc(db,'users',user.email),{...user,active:true,repId:user.repId||''});if(user.repId)await setDoc(doc(db,'repSlots',user.repId),{email:user.email,repId:user.repId});}
  for(const e of [p,q,c])await setDoc(doc(db,'entities',e.id),e);
  for(const o of [a,b,d]){await setDoc(doc(db,'orders',o.id),o);await setDoc(doc(db,'financeAccounts',o.id),account(o));}
  await setDoc(doc(db,'financeLedger','legacy'),{kind:'collect',method:'cash',orderId:a.id,amountFils:1000,at:'2026-12-30T02:00:00.000Z'});
 });
 for(const [k,v] of Object.entries(scopes))actors[k]=env.authenticatedContext(v.uid,{email:v.email,email_verified:true,firebase:{sign_in_provider:'google.com'}}).firestore();
});
after(async()=>env?.cleanup());
test('only safe field projection, immutable matched ledger and same representative scope',async()=>{
 const sa=models.pharmacyInvoiceSummary(a,account(a),p),sb=models.pharmacyInvoiceSummary(b,account(b),q);
 await assertSucceeds(setDoc(doc(actors.gm,'pharmacyCollections',a.id),sa));await assertSucceeds(setDoc(doc(actors.sup,'pharmacyCollections',b.id),sb));
 await assertFails(setDoc(doc(actors.gm,'pharmacyCollections',a.id),{...sa,cogsFils:1000}));
 await assertFails(setDoc(doc(actors.gm,'pharmacyCollections',a.id),{...sa,collectedFils:1000}));
 await assertFails(setDoc(doc(actors.sup,'pharmacyCollections',a.id),{...sa,repId:'NE-02'}));
 await assertFails(setDoc(doc(actors.gm,'pharmacyCollections',d.id),{...sa,id:d.id,orderId:d.id,invoiceRef:d.invoiceRef,customerId:c.id}));
 await assertFails(setDoc(doc(actors.view,'pharmacyCollections',a.id),sa));await assertFails(setDoc(doc(actors.rep,'pharmacyCollections',a.id),sa));
 const legacy=models.pharmacyReceipt(a,account(a),p,{kind:'collect',method:'cash',orderId:a.id,amountFils:1000,at:'2026-12-30T02:00:00.000Z'},'legacy');
 await assertFails(setDoc(doc(actors.gm,'pharmacyReceipts','wrong'),{...legacy,id:'wrong'}));
 await assertFails(setDoc(doc(actors.gm,'pharmacyReceipts','legacy'),{...legacy,amountFils:999}));
 await assertFails(setDoc(doc(actors.gm,'pharmacyReceipts','legacy'),{...legacy,reference:'private'}));
 await assertSucceeds(setDoc(doc(actors.gm,'pharmacyReceipts','legacy'),legacy));await assertFails(setDoc(doc(actors.gm,'pharmacyReceipts','legacy'),legacy));
 for(const collectionName of ['pharmacyCollections','pharmacyReceipts']){
  const own=await assertSucceeds(getDocsFromServer(query(collection(actors.rep,collectionName),where('repId','==','NE-01'))));assert.equal(own.size,1);
  await assertFails(getDocsFromServer(collection(actors.rep,collectionName)));
  await assertFails(getDocsFromServer(query(collection(actors.rep,collectionName),where('repId','==','NE-02'))));
  await assertSucceeds(getDocsFromServer(collection(actors.gm,collectionName)));await assertSucceeds(getDocsFromServer(collection(actors.view,collectionName)));
  await assertFails(getDocsFromServer(collection(actors.hidden,collectionName)));
 }
 await assertFails(getDocFromServer(doc(actors.other,'pharmacyReceipts','legacy')));
 await assertFails(getDocFromServer(doc(actors.rep,'financeAccounts',a.id)));
 await assertFails(getDocFromServer(doc(actors.rep,'financeLedger','legacy')));
 await assertFails(deleteDoc(doc(actors.gm,'pharmacyCollections',a.id)));
});
test('authorized supervisor movement atomically writes validated projections; pending cheque does not count',async()=>{
 const db=actors.sup,ref=(c,id)=>doc(db,c,id),mapped=s=>({...s.data(),id:s.id});
 const cloud={identity:()=>scopes.sup,watch:()=>()=>{},list:async(c,o={})=>(await getDocsFromServer(o.ownerValue?query(collection(db,c),where(o.ownerField,'==',o.ownerValue)):collection(db,c))).docs.map(mapped),transaction:fn=>runTransaction(db,t=>fn({get:async(c,id)=>{const s=await t.get(ref(c,id));return s.exists()?mapped(s):null;},put:(c,id,data)=>t.set(ref(c,id),data)}))};
 const finance=createLiveOrderDB({products:[],customers:[]},()=>{},cloud);
 await assertSucceeds(finance.financeCommand({type:'collect',orderId:b.id,method:'cash',amountFils:2000,reference:'CASH-1',effectiveDate:'2026-12-30'}));
 await assertSucceeds(finance.financeCommand({type:'collect',orderId:b.id,method:'cheque',amountFils:3000,reference:'CHQ-1',chequeDate:'2027-02-01',effectiveDate:'2026-12-30'}));
 let sum=(await getDocFromServer(doc(db,'pharmacyCollections',b.id))).data();
 assert.equal(sum.collectedFils,2000);assert.equal(sum.pendingChequeFils,3000);
 let mov=await getDocsFromServer(query(collection(db,'pharmacyReceipts'),where('repId','==','NE-02')));assert.equal(mov.size,1);
 await assertSucceeds(finance.financeCommand({type:'clear-cheque',orderId:b.id,amountFils:3000,reference:'CHQ-1',effectiveDate:'2026-12-31'}));
 sum=(await getDocFromServer(doc(db,'pharmacyCollections',b.id))).data();assert.equal(sum.collectedFils,5000);assert.equal(sum.pendingChequeFils,0);
 mov=await getDocsFromServer(query(collection(db,'pharmacyReceipts'),where('repId','==','NE-02')));assert.equal(mov.size,2);
 assert.equal(mov.docs.reduce((n,s)=>n+s.data().amountFils,0),5000);
});
