// Integration-only test. Never runs against a real Firebase project.
// FIRESTORE_EMULATOR_HOST=127.0.0.1:8086 NODE_PATH=<deps> node --test tests/live-orders-emulator.cjs
const {test,before,after}=require('node:test');
const {initializeTestEnvironment}=require('@firebase/rules-unit-testing');
const {doc,collection,setDoc,getDocFromServer,getDocsFromServer,query,where,runTransaction}=require('firebase/firestore');
const {readFileSync}=require('node:fs');
const assert=require('node:assert/strict');
const address=process.env.FIRESTORE_EMULATOR_HOST;
if(!/^127\.0\.0\.1:\d+$/.test(address||''))throw Error('Local emulator is required.');
const [host,port]=address.split(':');
const projectId='demo-nex-order-only';
const participants={owner:{uid:'gm-uid',email:'baselghanem21@gmail.com',role:'country',rep:''},rep:{uid:'rep-uid',email:'rep@example.invalid',role:'mr',rep:'NE-01'},sup:{uid:'sup-uid',email:'sup@example.invalid',role:'supervisor',rep:''}};
const products=[{id:'p1',name:'QA Item',price:2.5,active:true}];
const customers=[{id:'ph1',type:'pharmacy',repId:'NE-01',active:true}];
const data={products,customers};let env,dbs={},actors={};
const mapped=s=>({...s.data(),id:s.id});
function adapter(db,actor){
 const ref=(c,id)=>doc(db,c,id);
 return {identity:()=>actor,
  list:async(c,o={})=>{const q=o.ownerValue?query(collection(db,c),where(o.ownerField,'==',o.ownerValue)):collection(db,c);return (await getDocsFromServer(q)).docs.map(mapped);},
  watch:()=>()=>{},
  transaction:cb=>runTransaction(db,tx=>cb({get:async(c,id)=>{const s=await tx.get(ref(c,id));return s.exists()?mapped(s):null;},put:(c,id,data)=>tx.set(ref(c,id),JSON.parse(JSON.stringify(data)))}))
 };
}
before(async()=>{
 const {createLiveOrderDB}=await import('../live-order-db.mjs');
 const path=process.env.NEX_RULES||'firestore.rules';
 env=await initializeTestEnvironment({projectId,firestore:{host,port:+port,rules:readFileSync(path,'utf8')}});
 await env.withSecurityRulesDisabled(async context=>{
  const d=context.firestore(),r=participants.rep,s=participants.sup;
  await Promise.all([setDoc(doc(d,'users',r.email),{email:r.email,uid:r.uid,person:'QA rep',role:r.role,repId:r.rep,active:true}),
   setDoc(doc(d,'users',s.email),{email:s.email,uid:s.uid,person:'QA supervisor',role:s.role,repId:'',active:true}),
   setDoc(doc(d,'repSlots','NE-01'),{email:r.email,repId:r.rep}),
   setDoc(doc(d,'products','p1'),products[0]),setDoc(doc(d,'entities','ph1'),customers[0])]);
 });
 for(const [name,who] of Object.entries(participants)){
  const d=env.authenticatedContext(who.uid,{email:who.email,email_verified:true,firebase:{sign_in_provider:'google.com'}}).firestore();
  dbs[name]=d;actors[name]=createLiveOrderDB(data,()=>{},adapter(d,who));
 }
});
after(async()=>{await env?.cleanup()});
test('actual secured Firestore transactions for stock, roles, orders, invoice, returns, collections and samples',async()=>{
 const {owner,rep,sup}=actors;
 await owner.stockCommand({type:'opening',productId:'p1',lot:'LOT-A',expiry:'2099-01-01',qty:10,costFils:1200});
 const create=async qty=>(await rep.mutate({type:'create',customerId:'ph1',lines:[{productId:'p1',qty,bonus:1}],payment:'cash'})).order;
 const step=async(db,o,type,more={})=>(await db.mutate({id:o.id,version:o.version,type,...more})).order;
 let [a,b]=await Promise.all([create(4),create(5)]);
 assert.deepEqual([a.id,b.id].sort(),['ZY-01','ZY-02']);
 const counter=(await getDocFromServer(doc(dbs.owner,'orderCounters','NE-01'))).data();
 assert.equal(counter.last,2);assert.equal(counter.orderId,'ZY-02');
 await assert.rejects(setDoc(doc(dbs.rep,'orderCounters','NE-01'),{...counter,last:3,orderId:'ZY-03'}));
 await assert.rejects(getDocFromServer(doc(dbs.rep,'orderCounters','NE-02')));
 await assert.rejects(setDoc(doc(dbs.rep,'orders','ZY-03'),{...a,id:'ZY-03'}));
 // No prior NW-based order is renamed by assigning a new sequence.

 a=await step(rep,a,'submit');b=await step(rep,b,'submit');
 await assert.rejects(step(rep,a,'approve'));
 a=await step(sup,a,'approve');b=await step(sup,b,'approve');
 const decisions=await Promise.allSettled([step(owner,a,'approve'),step(owner,b,'approve')]);
 assert.equal(decisions.filter(x=>x.status==='fulfilled').length,1);
 assert.equal(decisions.filter(x=>x.status==='rejected').length,1);
 const approved=decisions.find(x=>x.status==='fulfilled').value;
 const expectedUnits=approved.lines[0].qty+approved.lines[0].bonus;
 assert.equal((await owner.read()).stock.p1.reserved,expectedUnits);
 let o=await step(owner,approved,'deliver');
 assert.equal((await owner.read()).stock.p1.onHand,10-expectedUnits);
 o=await step(owner,o,'post',{invoiceRef:'INV-1'});
 assert.equal(o.status,'posted');assert.equal((await owner.read()).stock.p1.reserved,0);
 const privateDoc=(await getDocFromServer(doc(dbs.owner,'orderPrivate',o.id))).data();
 await assert.rejects(getDocFromServer(doc(dbs.rep,'orderPrivate',o.id)));
 const batchId=privateDoc.allocations[0].batchId;
 const billed=o.lines[0].qty*o.lines[0].priceFils;
 await owner.financeCommand({type:'collect',method:'cheque',orderId:o.id,reference:'CH-1',amountFils:billed,chequeDate:'2099-01-01'});
 await owner.financeCommand({type:'clear-cheque',orderId:o.id,reference:'CH-1',amountFils:billed});
 await assert.rejects(owner.financeCommand({type:'clear-cheque',orderId:o.id,reference:'CH-1',amountFils:billed}));
 o=await step(owner,o,'return-stock',{productId:'p1',batchId,qty:1,bonus:0,reason:'QA return',disposition:'resalable'});
 await owner.financeCommand({type:'refund',orderId:o.id,amountFils:2500,method:'cash'});
 const account=(await getDocFromServer(doc(dbs.owner,'financeAccounts',o.id))).data();
 assert.equal(account.returnedFils,2500);assert.equal(account.refundFils,2500);
 const visit={id:'V-SAMPLE',repId:'NE-01',ownerUid:participants.rep.uid,deliveredSample:{productId:'p1',qty:1,name:'QA'},sampleStockStatus:'pending'};
 await setDoc(doc(dbs.rep,'visits',visit.id),visit);
 await owner.stockCommand({type:'sample-issue',visitId:visit.id});
 await assert.rejects(owner.stockCommand({type:'sample-issue',visitId:visit.id}));
 const stored=(await getDocFromServer(doc(dbs.owner,'visits',visit.id))).data();
 assert.equal(stored.sampleStockStatus,'issued');assert.equal(stored.sampleStockIssuedBy,participants.owner.uid);
 const sales=(await getDocsFromServer(collection(dbs.owner,'sales'))).docs.map(mapped);
 assert.equal(sales.length,2);assert.equal(sales.reduce((n,r)=>n+r.value,0),(billed-2500)/1000);
 const finance=(await getDocsFromServer(collection(dbs.owner,'financeLedger'))).docs.map(mapped);
 assert.equal(finance.filter(x=>x.kind==='sample').length,1);
 assert.equal(finance.find(x=>x.kind==='sample').amountFils,1200);
 await owner.stockCommand({type:'receipt',productId:'p1',lot:'LOT-B',expiry:'2099-02-01',qty:20,costFils:1200});
 let pending=approved.id===a.id?b:a;
 pending=await step(owner,pending,'approve');pending=await step(owner,pending,'deliver');
 await assert.rejects(step(owner,pending,'post',{invoiceRef:'INV-1'}),/already exists/);
 pending=await step(owner,pending,'post',{invoiceRef:'INV-2'});
 assert.equal(pending.status,'posted');
});
test('five-SKU online order posts through reservation, dispatch and invoice with duplicate reference protected',async()=>{
 const {owner,sup}=actors;
 const multi=Array.from({length:5},(_,i)=>({id:'online'+i,name:'QA online item '+i,price:3.25,publicPrice:6.99,active:true}));
 // These products are fixture-only and written with actual GM role permissions.
 for(const p of multi){
  await setDoc(doc(dbs.owner,'products',p.id),p);
  products.push(p);
  await owner.stockCommand({type:'opening',productId:p.id,lot:'LOT-ONLINE',expiry:'2099-01-01',qty:10,costFils:1000});
 }
 const create={type:'online-create',source:'instagram',recipient:'QA',reference:'ref-five',payment:'cash',lines:multi.map(p=>({productId:p.id,qty:1,bonus:1}))};
 let o=(await sup.mutate(create)).order;
 assert.equal(o.status,'commercial');assert.ok(o.lines.every(l=>l.priceFils===6990));
 await assert.rejects(sup.mutate(create),/already exists/);
 for(const type of ['online-approve','online-deliver','online-post']){
  o=(await owner.mutate({type,id:o.id,version:o.version,invoiceRef:'INV-THREE'})).order;
 }
 assert.equal(o.status,'posted');
 const s=(await owner.read()).stock;
 for(const p of multi){assert.equal(s[p.id].onHand,8);assert.equal(s[p.id].reserved,0);}
 const onlineSales=(await getDocsFromServer(collection(dbs.owner,'sales'))).docs.map(mapped).filter(r=>r.orderRef===o.id);
 assert.equal(onlineSales.length,5);
 assert.ok(onlineSales.every(r=>r.repId==='ONLINE'&&r.source==='instagram'&&r.value===6.99));
});

test('gift rules reject forged issues and wrong territory; atomic GM product gift issue posts one true cost',async()=>{
 const {owner,rep,sup}=actors;
 const p=products[0],r=participants.rep;
 const stock0=(await owner.read()).stock.p1;
 const base={id:'G-TEST',owner:r.rep,repId:r.rep,ownerUid:r.uid,date:'2026-12-27',name:p.name,qty:2,recipient:'QA pharmacy',entityId:'ph1',visitId:'',giftKind:'product',productId:p.id,stockStatus:'pending'};
 const source=doc(dbs.rep,'gifts',base.id);
 await assert.rejects(setDoc(source,{...base,stockStatus:'issued'}));
 await assert.rejects(setDoc(source,{...base,cost:0}));
 await assert.rejects(setDoc(source,{...base,repId:'NE-02',owner:'NE-02'}));
 await assert.rejects(setDoc(source,{...base,productId:'missing'}));
 await setDoc(source,base);
 await assert.rejects(setDoc(source,{...base,stockStatus:'issued',stockIssuedBy:r.uid,stockIssuedAt:'now'}));
 await assert.rejects(setDoc(doc(dbs.owner,'gifts',base.id),{...base,stockStatus:'issued',stockIssuedBy:participants.owner.uid,stockIssuedAt:'now'}));
 await assert.rejects(rep.stockCommand({type:'gift-issue',giftId:base.id}));
 await assert.rejects(sup.stockCommand({type:'gift-issue',giftId:base.id}));
 const before=(await getDocsFromServer(collection(dbs.owner,'sales'))).size;
 const result=await Promise.allSettled([owner.stockCommand({type:'gift-issue',giftId:base.id}),owner.stockCommand({type:'gift-issue',giftId:base.id})]);
 assert.equal(result.filter(x=>x.status==='fulfilled').length,1);
 assert.equal(result.filter(x=>x.status==='rejected').length,1);
 assert.equal((await owner.read()).stock.p1.onHand,stock0.onHand-2);
 assert.equal((await owner.read()).stock.p1.reserved,stock0.reserved);
 assert.equal((await getDocsFromServer(collection(dbs.owner,'sales'))).size,before);
 const actual=(await getDocFromServer(doc(dbs.owner,'financeLedger','gift_'+base.id))).data();
 assert.equal(actual.kind,'gift');assert.equal(actual.amountFils,2400);
 const g=(await getDocFromServer(source)).data();assert.equal(g.stockStatus,'issued');assert.ok(!('cost' in g));
 await assert.rejects(getDocFromServer(doc(dbs.rep,'financeLedger','gift_'+base.id)));
 const ext={id:'G-EXT',owner:r.rep,repId:r.rep,ownerUid:r.uid,date:'2026-12-27',name:'Cake',qty:1,recipient:'Custom',entityId:'',visitId:'',giftKind:'external',cost:2000};
 await setDoc(doc(dbs.rep,'gifts',ext.id),ext);
 await assert.rejects(owner.stockCommand({type:'gift-issue',giftId:ext.id}));
 assert.equal((await owner.read()).stock.p1.onHand,stock0.onHand-2);
});

test('late trade orders, actual December invoice date, audit time and no duplicate posting',async()=>{
 const {owner,rep,sup}=actors;
 await owner.stockCommand({type:'receipt',productId:'p1',lot:'BACKDATE-LOT',expiry:'2099-12-31',qty:12,costFils:1000});
 const step=async(db,o,type,more={})=>(await db.mutate({id:o.id,version:o.version,type,...more})).order;
 let o=(await sup.mutate({type:'create',customerId:'ph1',repId:'NE-01',orderDate:'2026-12-31',backdateReason:'Actual December order',lines:[{productId:'p1',qty:2}],payment:'cash'})).order;
 assert.equal(o.createdBy,participants.sup.uid);assert.equal(o.orderDate,'2026-12-31');
 o=await step(sup,o,'submit');o=await step(sup,o,'approve');o=await step(owner,o,'approve');o=await step(owner,o,'deliver');
 await assert.rejects(step(owner,o,'post',{invoiceRef:'LATEINV-1',invoiceDate:'2026-12-31'}),/reason/);
 o=await step(owner,o,'post',{invoiceRef:'LATEINV-1',invoiceDate:'2026-12-31',reason:'Actual December issued invoice'});
 assert.equal(o.postedDate,'2026-12-31');const sale=(await getDocFromServer(doc(dbs.owner,'sales',o.id+'_p1'))).data();
 assert.equal(sale.date,'2026-12-31');assert.equal(sale.year,2026);assert.equal(sale.repId,'NE-01');assert.equal(sale.units,2);
 assert.notEqual(o.history.at(-1).at.slice(0,10),'2026-12-31');
 await assert.rejects(step(owner,o,'post',{invoiceRef:'LATEINV-2',invoiceDate:'2026-12-31',reason:'Duplicate'}));
});

test('five-line new trade sequence, manager creates on behalf without sharing another rep counter',async()=>{
 const {owner,rep,sup}=actors;
 const multi=products.slice(0,5);
 const cmd={type:'create',customerId:'ph1',repId:'NE-01',orderDate:new Date(Date.now()+3*60*60*1000).toISOString().slice(0,10),lines:multi.map(p=>({productId:p.id,qty:1,bonus:0})),payment:'cash'};
 const prior=(await getDocFromServer(doc(dbs.owner,'orderCounters','NE-01'))).data().last;
 const expected=n=>'ZY-'+String(prior+n).padStart(2,'0');
 console.log('five-line owner');const o=(await owner.mutate(cmd)).order;
 assert.equal(o.id,expected(1));
 console.log('five-line supervisor');const a=(await sup.mutate(cmd)).order;
 assert.equal(a.id,expected(2));
 console.log('five-line rep');const b=(await rep.mutate(cmd)).order;
 assert.equal(b.id,expected(3));
 assert.equal((await getDocFromServer(doc(dbs.rep,'orderCounters','NE-01'))).data().last,prior+3);
});
