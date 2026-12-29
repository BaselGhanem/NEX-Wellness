// Local emulator only, synthetic users and stock.
const {test,before,after}=require('node:test'),assert=require('node:assert/strict');
const {initializeTestEnvironment,assertSucceeds,assertFails}=require('@firebase/rules-unit-testing');
const {doc,collection,setDoc,updateDoc,getDoc,getDocs,runTransaction,writeBatch}=require('firebase/firestore');
const {readFileSync}=require('node:fs');
const hostPort=process.env.FIRESTORE_EMULATOR_HOST;if(!/^127\.0\.0\.1:\d+$/.test(hostPort||''))throw Error('Local emulator required');
const [host,port]=hostPort.split(':');let env,owner,gm,sup,rep,dbs;
const actors={owner:{email:'baselghanem21@gmail.com',uid:'owner',role:'country'},gm:{email:'gm@example.invalid',uid:'gm',role:'country'},sup:{email:'sup@example.invalid',uid:'sup',role:'supervisor'},rep:{email:'rep@example.invalid',uid:'rep',role:'mr',rep:'NE-01'}};
const user=(r,permissions)=>({email:r.email,person:r.uid,uid:r.uid,repId:r.rep||'',role:r.role,active:true,...(permissions?{permissions}:{})});
const path=(x,c,id)=>doc(x,c,id);
const data={products:[{id:'sku',name:'Fixture',price:3,active:true}],customers:[]};
const dbFor=r=>env.authenticatedContext(r.uid,{email:r.email,email_verified:true,firebase:{sign_in_provider:'google.com'}}).firestore();
before(async()=>{
 env=await initializeTestEnvironment({projectId:'demo-nex-supervisor-permissions',firestore:{host,port:+port,rules:readFileSync('firestore.rules','utf8')}});
 dbs=Object.fromEntries(Object.entries(actors).map(([k,r])=>[k,dbFor(r)]));({owner,gm,sup,rep}=dbs);
 await env.withSecurityRulesDisabled(async ctx=>{
  const d=ctx.firestore(),writes=Object.values(actors).slice(1).map(a=>setDoc(path(d,'users',a.email),user(a)));
  writes.push(setDoc(path(d,'repSlots','NE-01'),{email:actors.rep.email,repId:'NE-01'}),setDoc(path(d,'products','sku'),data.products[0]),setDoc(path(d,'entities','entity'),{repId:'NE-01',type:'pharmacy',name:'Fixture'}),setDoc(path(d,'migrationReview','NX-ARCH-0123456789abcdef0123'),{kind:'trade-order'}),setDoc(path(d,'sales','sale'),{repId:'NE-01',value:2}),setDoc(path(d,'financeLedger','finance'),{kind:'expense'}));
  await Promise.all(writes);
 });
});
after(async()=>await env?.cleanup());
test('GM configures supervisor screens; owner tools and GM identity stay protected',async()=>{
 const s=path(gm,'users',actors.sup.email);
 await assertSucceeds(updateDoc(s,{permissions:{orders:'view',settings:'hidden',stock:'view',gifts:'hidden',visits:'hidden'}}));
 await assertFails(updateDoc(path(sup,'users',actors.sup.email),{permissions:{orders:'edit'}}));
 await assertFails(updateDoc(path(sup,'users',actors.gm.email),{active:false}));
 await assertFails(updateDoc(path(gm,'users',actors.gm.email),{permissions:{}}));
 await assertFails(updateDoc(s,{permissions:{invented:'edit'}}));
 for(const d of [gm,sup,rep])await assertFails(getDoc(path(d,'migrationReview','NX-ARCH-0123456789abcdef0123')));
 await assertSucceeds(getDoc(path(owner,'migrationReview','NX-ARCH-0123456789abcdef0123')));
 await assertFails(setDoc(path(gm,'sales','raw-import'),{repId:'NE-01',value:5}));
 await assertSucceeds(getDoc(path(sup,'products','sku'))); // product read still needed by orders/catalog
 await assertFails(updateDoc(path(sup,'products','sku'),{price:2}));
 await assertFails(getDocs(collection(sup,'gifts')));
 await assertSucceeds(getDocs(collection(sup,'financeLedger')));
 await assertSucceeds(updateDoc(s,{permissions:{orders:'view',settings:'hidden',stock:'view',gifts:'hidden',visits:'hidden',finance:'hidden'}}));
 await assertFails(getDocs(collection(sup,'financeLedger')));
 await assertSucceeds(getDocs(collection(sup,'inventoryPrivate')));
 await assertFails(setDoc(path(sup,'inventoryPrivate','sku'),{productId:'sku',reserved:0,batches:[]}));
 const off=Object.fromEntries(['dashboard','opportunities','follow','customer','catalog','orders','accounts','settings','stock','visits','plan','gifts','online','forecast','targets','people','finance'].map(k=>[k,'hidden']));
 await assertSucceeds(updateDoc(s,{permissions:off}));
 for(const c of ['users','repSlots','entities','products','sales','targets','orders','visits','gifts','inventoryPrivate','inventoryLedger','inventory','financeLedger','financeAccounts','financeDocuments','financeDocumentFiles'])await assertFails(getDocs(collection(sup,c)));
 await assertSucceeds(getDoc(path(sup,'users',actors.sup.email))); // can still observe self revocation
 await assertSucceeds(updateDoc(s,{permissions:{stock:'edit'}}));
});
function api(db,actor){
 const mapped=s=>({...s.data(),id:s.id});
 return {identity:()=>actor,list:async c=>(await getDocs(collection(db,c))).docs.map(mapped),watch:()=>()=>{},transaction:fn=>runTransaction(db,tx=>fn({get:async(c,id)=>{const s=await tx.get(path(db,c,id));return s.exists()?mapped(s):null},put:(c,id,data)=>tx.set(path(db,c,id),JSON.parse(JSON.stringify(data)))}))};
}
test('supervisor stock adjustments are atomic and audited; count correction, duplicate and revocation',async()=>{
 const {createLiveOrderDB}=await import('../live-order-db.mjs');
 const stock=createLiveOrderDB(data,()=>{},api(sup,actors.sup));
 const cmd={type:'opening',productId:'sku',lot:'B-1',expiry:'2099-01-01',qty:20,costFils:1234,effectiveDate:'2026-12-20',reason:'Opening count sheet A'};
 await stock.stockCommand(cmd);
 const balance=async()=> (await getDoc(path(owner,'inventory','sku'))).data();
 assert.equal((await balance()).onHand,20);await assert.rejects(stock.stockCommand(cmd),/already/);
 await stock.stockCommand({...cmd,type:'count',qty:13,effectiveDate:'2026-12-21',reason:'Count sheet B'});
 assert.equal((await balance()).onHand,13);
 const all=(await getDocs(collection(owner,'inventoryLedger'))).docs.map(x=>x.data());assert.equal(all.length,2);
 assert.equal(all.find(x=>x.kind==='count').units,-7);assert.equal(all.find(x=>x.kind==='count').beforeQty,20);assert.equal(all.find(x=>x.kind==='count').afterQty,13);
 await assertFails(updateDoc(path(sup,'inventory','sku'),{onHand:1000,available:1000}));
 await assertFails(setDoc(path(sup,'inventoryLedger','adj_'+'9'.repeat(64)),all[1]));
 await assertFails(setDoc(path(sup,'financeLedger','forgery'),{kind:'gift'}));
 await assertFails(setDoc(path(sup,'inventoryPrivate','sku'),{productId:'sku',reserved:0,batches:[]}));
 await assert.rejects(stock.stockCommand({...cmd,type:'count',qty:-1,reason:'Invalid'}));
 await assertSucceeds(updateDoc(path(gm,'users',actors.sup.email),{permissions:{stock:'view'}}));
 await assert.rejects(stock.stockCommand({...cmd,type:'count',qty:11,reason:'Revoked'}));
 assert.equal((await balance()).onHand,13);
 const managerStock=createLiveOrderDB(data,()=>{},api(gm,actors.gm));
 await managerStock.stockCommand({...cmd,type:'receipt',qty:3,reason:'Manager receipt'});
 assert.equal((await balance()).onHand,16);
});

test('warehouse validates a multi-lot portfolio without weakening reservation checks',async()=>{
 const {createLiveOrderDB}=await import('../live-order-db.mjs');
 await assertSucceeds(updateDoc(path(gm,'users',actors.sup.email),{permissions:{stock:'edit'}}));
 const stock=createLiveOrderDB(data,()=>{},api(sup,actors.sup));
 for(let i=2;i<=16;i++){await stock.stockCommand({type:'opening',productId:'sku',lot:'B-'+i,expiry:'2099-01-0'+(i%8+1),qty:2,costFils:1234,effectiveDate:'2026-12-20',reason:'Fixture batch '+i});}
 const doc=(await getDoc(path(owner,'inventoryPrivate','sku'))).data();
 assert.equal(doc.batches.length,16);
 await stock.stockCommand({type:'count',productId:'sku',lot:'B-1',expiry:'2099-01-01',qty:10,costFils:1234,reason:'Multi-lot count'});
 assert.equal((await getDoc(path(owner,'inventory','sku'))).data().onHand,40);
});
