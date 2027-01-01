const {test,before,after}=require('node:test'),assert=require('node:assert/strict');
const {initializeTestEnvironment,assertSucceeds,assertFails}=require('@firebase/rules-unit-testing');
const {doc,collection,setDoc,updateDoc,getDoc,getDocs,deleteDoc,query,where,writeBatch}=require('firebase/firestore');
const {readFileSync}=require('node:fs');
if(!/^127\.0\.0\.1:\d+$/.test(process.env.FIRESTORE_EMULATOR_HOST||''))throw Error('Local emulator required');
const [host,port]=process.env.FIRESTORE_EMULATOR_HOST.split(':');
let env,dbs;
const actors={gm:{uid:'gm',role:'country'},sup:{uid:'sup',role:'supervisor'},hidden:{uid:'hidden',role:'supervisor',permissions:{forecast:'hidden'}},rep:{uid:'rep',role:'mr',repId:'NE-01'},rep2:{uid:'rep2',role:'rep2',repId:'NE-02'}};
const month='2027-01',time='2027-01-01T12:00:00Z';
const key=(r,m,c,p)=>[r,m,c,p].join('__');
const line=(customer='own',product='sku',m=month,rep='NE-01',uid='rep')=>({id:key(rep,m,customer,product),kind:'line',rep,repId:rep,customerId:customer,customerName:'Fixture '+customer,productId:product,productName:'Fixture '+product,month:m,qty:7,status:'draft',version:1,createdAt:time,createdBy:uid,updatedAt:time,updatedBy:uid});
const marker=(anchor,rep='NE-01',m=month,uid='rep')=>({id:'submission__'+rep+'__'+m,kind:'submission',rep,repId:rep,month:m,status:'final',anchorId:anchor,submittedAt:time,submittedBy:uid});
const d=(who,id)=>doc(dbs[who],'forecasts',id);
before(async()=>{
 env=await initializeTestEnvironment({projectId:'demo-nex-forecast-draft',firestore:{host,port:+port,rules:readFileSync('firestore.rules','utf8')}});
 dbs=Object.fromEntries(Object.entries(actors).map(([k,a])=>[k,env.authenticatedContext(a.uid,{email:a.uid+'@example.invalid',email_verified:true,firebase:{sign_in_provider:'google.com'}}).firestore()]));
 await env.withSecurityRulesDisabled(async ctx=>{
  const db=ctx.firestore(),writes=[];
  for(const a of Object.values(actors)){const email=a.uid+'@example.invalid';writes.push(setDoc(doc(db,'users',email),{...a,repId:a.repId||'',person:a.uid,email,active:true}));if(a.repId)writes.push(setDoc(doc(db,'repSlots',a.repId),{email,repId:a.repId}));}
  for(const [id,repId,active,type] of [['own','NE-01',true,'pharmacy'],['own2','NE-01',true,'pharmacy'],['other','NE-02',true,'pharmacy'],['inactive','NE-01',false,'pharmacy'],['clinic','NE-01',true,'clinic']])writes.push(setDoc(doc(db,'entities',id),{id,repId,active,type,name:'Fixture '+id}));
  for(const [id,active] of [['sku',true],['sku2',true],['off',false]])writes.push(setDoc(doc(db,'products',id),{id,active,name:'Fixture '+id}));
  const legacy={rep:'NE-01',repId:'NE-01',month,customerId:'own2',productId:'sku2',qty:17};writes.push(setDoc(doc(db,'forecasts',key('NE-01',month,'own2','sku2')),legacy));
  await Promise.all(writes);
 });
});
after(async()=>await env?.cleanup());
test('draft scope, strict data validation, audit and immutable historical record',async()=>{
 const r=line(),ref=d('rep',r.id);
 for(const bad of [{qty:-1},{status:'final'},{repId:'NE-02'},{createdBy:'other'},{customerName:'wrong'},{status:'deleted'},{version:2},{extra:'unauthorized'}])await assertFails(setDoc(ref,{...r,...bad}));
 for(const bad of [line('other'),line('inactive'),line('clinic'),line('own','off')])await assertFails(setDoc(d('rep',bad.id),bad));
 await assertFails(setDoc(d('rep','other-id'),r));await assertFails(setDoc(d('rep2',r.id),r));
 await assertSucceeds(setDoc(ref,r));await assertFails(setDoc(ref,{...r,qty:9}));
 await assertSucceeds(updateDoc(ref,{qty:9,version:2}));await assertFails(updateDoc(ref,{qty:10,version:2}));await assertFails(updateDoc(ref,{repId:'NE-02',version:3}));
 await assertFails(deleteDoc(ref));await assertSucceeds(updateDoc(ref,{status:'deleted',deletedAt:time,deletedBy:'rep',version:3}));
 await assertSucceeds(updateDoc(ref,{status:'draft',qty:12,version:4}));
 assert.equal((await getDoc(ref)).data().deletedBy,'rep');assert.equal((await getDoc(ref)).data().qty,12);
 const historical=d('rep',key('NE-01',month,'own2','sku2'));await assertFails(updateDoc(historical,{qty:5}));await assertFails(deleteDoc(historical));
 await assertFails(getDoc(d('rep2',r.id)));await assertSucceeds(getDoc(d('gm',r.id)));await assertSucceeds(getDoc(d('sup',r.id)));await assertFails(getDoc(d('hidden',r.id)));
});
test('monthly final marker locks all modifications, new rows, delete, direct API and batch',async()=>{
 const r=line(),m=marker(r.id),mRef=d('rep',m.id);await assertFails(setDoc(mRef,{...m,anchorId:'other'}));await assertFails(setDoc(mRef,{...m,status:'draft'}));
 const extra=line('own2','sku'),batch=writeBatch(dbs.rep);batch.set(mRef,m);batch.set(d('rep',extra.id),extra);await assertFails(batch.commit());
 await assertSucceeds(setDoc(mRef,m));await assertFails(setDoc(d('rep',extra.id),extra));await assertFails(updateDoc(d('rep',r.id),{qty:15,version:5}));await assertFails(updateDoc(d('rep',r.id),{status:'deleted',deletedAt:time,deletedBy:'rep',version:5}));
 await assertFails(updateDoc(mRef,{submittedAt:'2027-01-02T12:00:00Z'}));await assertFails(deleteDoc(mRef));await assertFails(updateDoc(d('gm',r.id),{qty:5,version:5}));
 await assertSucceeds(getDocs(query(collection(dbs.rep,'forecasts'),where('repId','==','NE-01'))));await assertFails(getDoc(d('rep2',m.id)));
 const next=line('own','sku','2027-02');await assertSucceeds(setDoc(d('rep',next.id),next));
 const other=line('other','sku',month,'NE-02','rep2');await assertSucceeds(setDoc(d('rep2',other.id),other));
});
