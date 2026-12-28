// Strictly local emulator, synthetic source evidence. Run after prospective rules
// are merged; NEX_RULES_FILE can point to a reviewed integrated development file.
const {test,after,before}=require('node:test'),assert=require('node:assert/strict');
const {initializeTestEnvironment,assertSucceeds,assertFails}=require('@firebase/rules-unit-testing');
const {doc,collection,getDoc,getDocs,setDoc,runTransaction}=require('firebase/firestore');
const {readFileSync}=require('node:fs');
const endpoint=process.env.FIRESTORE_EMULATOR_HOST;if(!/^127\.0\.0\.1:\d+$/.test(endpoint||''))throw Error('Local emulator required');
const [host,port]=endpoint.split(':');let env,owner,gm,rep;
const ownerProfile={email:'baselghanem21@gmail.com',role:'country',uid:'owner'};
const A='NX-ARCH-00000000000000000001',H='NX-HIST-0000000000000001',B='NX-ARCH-00000000000000000002',O='NX-ONLINE-HIST-0000000000000002',L='NX-ARCH-00000000000000000003';
const raw=[
 {id:A,kind:'trade-order',sourceFile:'Fixture.xlsx',sourceSheet:'Trade',sourceRow:'1',data:{id:H,date_candidate:'2025-11-01',date_method:'source text DD/MM/YYYY',date_source:'01/11/2025',product_id:'P',candidate_customerId:'C',customer_match_status:'clear normalized name',representative:'Fixture Rep',units:'2',bonus:'1',trade_price_source:'5',value_source:'10'}},
 {id:B,kind:'online-order',sourceFile:'Fixture.xlsx',sourceSheet:'Web',sourceRow:'2',data:{id:O,date_source:'02/11/2025',status_source:'Delivered',order_reference_source:'TEST-REF',products_value_before_discount:'5',source_subtotal:'5',shipping_source:'2',source_order_total:'7',discount_code:''}},
 {id:L,kind:'online-line',sourceFile:'Fixture.xlsx',sourceSheet:'Web',sourceRow:'3',data:{id:O+'-3',order_id:O,product_id:'P',units:'1',bonus_source:'0',unit_price:'5',gross_line_value:'5'}}
];
const dataset={asOf:'2025-12-01',products:[{id:'P'}],allEntities:[{id:'C',type:'pharmacy',repId:'NE-01'}],reps:[{id:'NE-01',name:'Fixture Rep'}],existingOnlineRefs:[]};
const manifest=JSON.stringify({version:1,confirmedInvoiced:true,archiveIds:[A,B,L],onlineShipping:{[O]:'recorded'}});
const actor=(uid,email)=>env.authenticatedContext(uid,{email,email_verified:true,firebase:{sign_in_provider:'google.com'}}).firestore();
before(async()=>{
 env=await initializeTestEnvironment({projectId:'demo-nex-historical-sales',firestore:{host,port:+port,rules:readFileSync(process.env.NEX_RULES_FILE||'firestore.rules','utf8')}});
 owner=actor('owner',ownerProfile.email);gm=actor('gm','gm@fixture.invalid');rep=actor('rep','rep@fixture.invalid');
 await env.withSecurityRulesDisabled(async c=>{const d=c.firestore();await Promise.all([
  setDoc(doc(d,'users','gm@fixture.invalid'),{email:'gm@fixture.invalid',uid:'gm',person:'GM',role:'country',repId:'',active:true}),
  setDoc(doc(d,'users','rep@fixture.invalid'),{email:'rep@fixture.invalid',uid:'rep',person:'Fixture Rep',role:'mr',repId:'NE-01',active:true}),
  setDoc(doc(d,'repSlots','NE-01'),{email:'rep@fixture.invalid',repId:'NE-01'}),
  setDoc(doc(d,'products','P'),{name:'Fixture product',price:5}),
  setDoc(doc(d,'entities','C'),{name:'Fixture pharmacy',type:'pharmacy',repId:'NE-01'})
 ]);});
});
after(async()=>await env?.cleanup());
test('owner archive-backed adoption, duplicate guard, restricted access and no operational ledger changes',async()=>{
 const {makeArchivePlan}=await import('../nex-migration-review.mjs');const {makeHistoricalSalesPlan,commitHistoricalSales}=await import('../nex-historical-sales.mjs');
 const arch=makeArchivePlan(JSON.stringify(raw)).records;
 for(const a of arch)await assertSucceeds(setDoc(doc(owner,'migrationReview',a.id),a));
 await assertFails(getDoc(doc(gm,'migrationReview',A)));await assertFails(getDoc(doc(rep,'migrationReview',A)));
 await assertFails(setDoc(doc(gm,'migrationReview','NX-ARCH-00000000000000000009'),{...arch[0],id:'NX-ARCH-00000000000000000009'}));
 const p=makeHistoricalSalesPlan(manifest,dataset,arch,[]);assert.deepEqual(p.errors,[]);
 await assertFails(setDoc(doc(gm,'sales',H),p.records[0]));
 const cloud={identity:()=>ownerProfile,transaction:fn=>runTransaction(owner,t=>fn({get:async(c,id)=>{const s=await t.get(doc(owner,c,id));return s.exists()?{id:s.id,...s.data()}:null},put:(c,id,r)=>t.set(doc(owner,c,id),r)}))};
 assert.equal(await commitHistoricalSales(cloud,p),2);assert.equal((await getDocs(collection(owner,'sales'))).size,2);
 const refs=(await getDocs(collection(owner,'onlineRefs'))).docs.map(s=>({...s.data(),id:s.id}));assert.equal(refs.length,2);
 const prior=(await getDocs(collection(owner,'sales'))).docs.map(s=>({...s.data(),id:s.id}));
 const again=makeHistoricalSalesPlan(manifest,{...dataset,existingOnlineRefs:refs},arch,prior);assert.equal(again.skip,2);assert.equal(await commitHistoricalSales(cloud,again),0);
 await assertFails(setDoc(doc(owner,'sales',H),{...p.records[0],value:999}));
 await assertSucceeds(getDoc(doc(rep,'sales',H)));await assertFails(getDoc(doc(rep,'sales',O+'-3')));
 for(const c of ['orders','inventory','inventoryPrivate','financeLedger','financeAccounts','invoiceRefs'])assert.equal((await getDocs(collection(owner,c))).size,0);
});
