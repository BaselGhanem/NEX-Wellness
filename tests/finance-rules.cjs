// Local emulator only. Never writes to a real Firebase database.
const {test,before,after}=require('node:test');
const {initializeTestEnvironment,assertSucceeds,assertFails}=require('@firebase/rules-unit-testing');
const {doc,collection,getDocFromServer,getDocsFromServer,setDoc,updateDoc,writeBatch,runTransaction,query,where}=require('firebase/firestore');
const {readFileSync}=require('node:fs');
const assert=require('node:assert/strict');
const addr=process.env.FIRESTORE_EMULATOR_HOST;
if(!/^127\.0\.0\.1:\d+$/.test(addr||''))throw Error('Require local emulator.');
const [host,port]=addr.split(':');let env,actors={},a;
const scopes={gm:{email:'qa-gm@example.invalid',uid:'gm',role:'country'},sup:{email:'qa-sup@example.invalid',uid:'sup',role:'supervisor'},view:{email:'qa-view@example.invalid',uid:'view',role:'supervisor',permissions:{finance:'view'}},hidden:{email:'qa-hidden@example.invalid',uid:'hidden',role:'supervisor',permissions:{finance:'hidden'}},rep:{email:'qa-rep@example.invalid',uid:'rep',role:'mr',repId:'NE-01'}};
before(async()=>{
 env=await initializeTestEnvironment({projectId:'demo-nex-finance-only',firestore:{host,port:+port,rules:readFileSync(process.env.NEX_RULES||'firestore.rules','utf8')}});
 await env.withSecurityRulesDisabled(async c=>{const db=c.firestore();for(const v of Object.values(scopes))await setDoc(doc(db,'users',v.email),{...v,active:true});await setDoc(doc(db,'repSlots','NE-01'),{email:scopes.rep.email,repId:'NE-01'});const account=id=>({orderId:id,invoiceRef:'INV-'+id,receivableFils:9000,paidFils:0,returnedFils:0,refundFils:0,chequePendingFils:0,cheques:[],cogsFils:0,returnedCostFils:0});await setDoc(doc(db,'financeAccounts','o'),account('o'));await setDoc(doc(db,'financeAccounts','p'),account('p'));await setDoc(doc(db,'financeLedger','v'),{kind:'collect',orderId:'o'});});
 for(const [k,v] of Object.entries(scopes))actors[k]=env.authenticatedContext(v.uid,{email:v.email,email_verified:true,firebase:{sign_in_provider:'google.com'}}).firestore();
 a=await import('../nex-finance.mjs');
});
after(async()=>env?.cleanup());
test('GM and authorized finance editor create paired private records, no overwrite, orphan or cross-invoice evidence',async()=>{
 const file=await a.encodeEvidence(new File(['%PDF-1.4\nQA evidence\n'],'QA.pdf'));
 const create=async(kind,orderId,movementId,uid='gm',altFile=file)=>{
  const id=await a.evidenceId(orderId,kind,movementId,altFile.sha256);
  return a.evidenceRecords({kind,orderId,movementId,file:altFile},new Date().toISOString(),uid,id);
 };
 const pair=(db,r)=>{const b=writeBatch(db);b.set(doc(db,'financeDocuments',r.meta.id),r.meta);b.set(doc(db,'financeDocumentFiles',r.file.id),r.file);return b.commit();};
 const inv=await create('invoice','o','');await assertFails(setDoc(doc(actors.gm,'financeDocuments',inv.meta.id),inv.meta));await assertFails(setDoc(doc(actors.gm,'financeDocumentFiles',inv.file.id),inv.file));
 await assertFails(pair(actors.view,{...inv,meta:{...inv.meta,actorUid:'view'}}));
 await assertFails(pair(actors.hidden,{...inv,meta:{...inv.meta,actorUid:'hidden'}}));
 await assertFails(pair(actors.rep,{...inv,meta:{...inv.meta,actorUid:'rep'}}));
 await assertSucceeds(pair(actors.gm,inv));await assertFails(pair(actors.gm,inv));
 const meta=await assertSucceeds(getDocFromServer(doc(actors.gm,'financeDocuments',inv.meta.id))),payload=await assertSucceeds(getDocFromServer(doc(actors.gm,'financeDocumentFiles',inv.file.id)));
 assert.equal(new TextDecoder().decode(await a.verifyEvidence(payload.data(),meta.data())),'%PDF-1.4\nQA evidence\n');
 for(const role of ['hidden','rep']){await assertFails(getDocsFromServer(collection(actors[role],'financeDocuments')));await assertFails(getDocFromServer(doc(actors[role],'financeDocumentFiles',inv.file.id)));}
 await assertFails(updateDoc(doc(actors.gm,'financeDocumentFiles',inv.file.id),{payload:'AAAAAAAAAAAA'}));
 await assertFails(pair(actors.gm,await create('voucher','p','v')));
 const voucher=await create('voucher','o','v','sup');await assertSucceeds(pair(actors.sup,voucher));
 await assertSucceeds(getDocFromServer(doc(actors.view,'financeDocumentFiles',voucher.file.id)));
 const unknown=await create('invoice','missing','');await assertFails(pair(actors.gm,unknown));
});

test('supervisor finance edit permits valid linked classification, collection, cheque and expense, denies raw balance tampering and view-only edits',async()=>{
 const {createLiveOrderDB}=await import('../live-order-db.mjs');
 const mk=(role)=>{const d=actors[role],actor=scopes[role],ref=(c,id)=>doc(d,c,id),mapped=s=>({...s.data(),id:s.id});return createLiveOrderDB({products:[],customers:[]},()=>{},{identity:()=>actor,watch:()=>()=>{},list:async(c,o={})=>(await getDocsFromServer(o.ownerValue?query(collection(d,c),where(o.ownerField,'==',o.ownerValue)):collection(d,c))).docs.map(mapped),transaction:fn=>runTransaction(d,t=>fn({get:async(c,id)=>{const s=await t.get(ref(c,id));return s.exists()?mapped(s):null;},put:(c,id,data)=>t.set(ref(c,id),data)}))})};
 const finance=mk('sup');
 await assertFails(updateDoc(doc(actors.sup,'financeAccounts','p'),{paidFils:8999}));
 await assertFails(setDoc(doc(actors.sup,'financeLedger','fake'),{kind:'collect',orderId:'p',amountFils:1000,actorUid:'sup'}));
 await assertSucceeds(finance.financeCommand({type:'classify',orderId:'p',settlementType:'cod',dueDate:'2027-01-15',settlementReference:'AWB-1'}));
 await assertSucceeds(finance.financeCommand({type:'collect',orderId:'p',method:'courier',amountFils:2000,reference:'R-1'}));
 await assertSucceeds(finance.financeCommand({type:'collect',orderId:'p',method:'cheque',amountFils:3000,reference:'C-1',chequeDate:'2027-01-15'}));
 await assertSucceeds(finance.financeCommand({type:'clear-cheque',orderId:'p',amountFils:3000,reference:'C-1'}));
 await assertSucceeds(finance.financeCommand({type:'expense',amountFils:1000,note:'QA expense'}));
 const account=(await getDocFromServer(doc(actors.sup,'financeAccounts','p'))).data();
 assert.equal(account.paidFils,5000);assert.equal(account.chequePendingFils,0);
 await assertSucceeds(getDocFromServer(doc(actors.view,'financeAccounts','p')));await assertFails(updateDoc(doc(actors.view,'financeAccounts','p'),{paidFils:0}));await assertFails(getDocFromServer(doc(actors.hidden,'financeAccounts','p')));
});
