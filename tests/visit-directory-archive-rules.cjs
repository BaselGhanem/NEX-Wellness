const {test,before,after}=require('node:test'),assert=require('node:assert/strict');
const {initializeTestEnvironment,assertSucceeds,assertFails}=require('@firebase/rules-unit-testing');
const {doc,setDoc,updateDoc,getDoc,deleteDoc}=require('firebase/firestore');
const {readFileSync}=require('node:fs');
const emulator=process.env.FIRESTORE_EMULATOR_HOST;
if(!/^127\.0\.0\.1:\d+$/.test(emulator||''))throw Error('Local emulator required');
const [host,port]=emulator.split(':');let env,dbs;
const actors={rep:{email:'rep@example.invalid',role:'mr',uid:'rep',repId:'NE-01'},other:{email:'other@example.invalid',role:'rep2',uid:'other',repId:'NE-02'},disabled:{email:'disabled@example.invalid',role:'rep3',uid:'disabled',repId:'NE-03',entityEditEnabled:false},sup:{email:'sup@example.invalid',role:'supervisor',uid:'sup',repId:'',permissions:{accounts:'view',visits:'view'}},gm:{email:'gm@example.invalid',role:'country',uid:'gm',repId:''}};
const at='2026-12-30T12:30:00.000Z';
const doctor=(id,repId,type='doctor')=>({id,repId,rep:repId,type,name:'Doctor fixture',active:true,sourceSample:'historical'});
const visit=(id,ownerUid,repId,rest={})=>({id,ownerUid,repId,rep:repId,customerId:'doctor-own',customerName:'Doctor fixture',date:'2026-12-30',type:'doctor',objective:'Routine follow-up',outcome:'Completed',notes:'Preserve historical notes',...rest});
const archive=(uid,visit=false)=>({...visit?{archived:true}:{active:false},archivedAt:at,archivedByUid:uid});
const d=(who,c,id)=>doc(dbs[who],c,id);
before(async()=>{
 env=await initializeTestEnvironment({projectId:'demo-nex-visit-archive',firestore:{host,port:+port,rules:readFileSync('firestore.rules','utf8')}});
 dbs=Object.fromEntries(Object.entries(actors).map(([k,a])=>[k,env.authenticatedContext(a.uid,{email:a.email,email_verified:true,firebase:{sign_in_provider:'google.com'}}).firestore()]));
 await env.withSecurityRulesDisabled(async context=>{
  const db=context.firestore();const writes=Object.values(actors).map(a=>setDoc(doc(db,'users',a.email),{...a,active:true,person:a.uid}));
  for(const a of Object.values(actors).filter(x=>x.repId))writes.push(setDoc(doc(db,'repSlots',a.repId),{repId:a.repId,email:a.email}));
  for(const [id,row] of Object.entries({
   'doctor-own':doctor('doctor-own','NE-01'),'doctor-other':doctor('doctor-other','NE-02'),
   'doctor-disabled':doctor('doctor-disabled','NE-03'),'doctor-forged':doctor('doctor-forged','NE-01'),
   'pharmacy-own':doctor('pharmacy-own','NE-01','pharmacy'),'doctor-manager':doctor('doctor-manager','NE-02'),
   'doctor-alias':{...doctor('doctor-alias','NE-01'),aliasOf:'doctor-own',active:false}
  }))writes.push(setDoc(doc(db,'entities',id),row));
  for(const [id,row] of Object.entries({
   'visit-own':visit('visit-own','rep','NE-01'),'visit-forged':visit('visit-forged','rep','NE-01'),
   'visit-other':visit('visit-other','other','NE-02'),'visit-old-uid':visit('visit-old-uid','prior-uid','NE-01'),
   'visit-sample':visit('visit-sample','rep','NE-01',{sampleStockStatus:'pending',deliveredSample:{productId:'sku',name:'Fixture SKU',qty:1}}),
   'visit-sup':visit('visit-sup','sup','CRM-SUPERVISOR')
  }))writes.push(setDoc(doc(db,'visits',id),row));
  await Promise.all(writes);
 });
});
after(async()=>await env?.cleanup());
test('doctor archive: metadata attributed, historical fields immutable; own territory/toggle only; no hard delete',async()=>{
 for(const [id,patch] of [
  ['doctor-other',archive('rep')],['doctor-alias',archive('rep')],['doctor-forged',archive('other')],['doctor-forged',{...archive('rep'),name:'Edited'}]
 ])await assertFails(updateDoc(d('rep','entities',id),patch));
 await assertFails(updateDoc(d('disabled','entities','doctor-disabled'),archive('disabled')));
 await assertFails(updateDoc(d('sup','entities','doctor-manager'),archive('sup')));
 await assertFails(deleteDoc(d('rep','entities','doctor-own')));
 await assertSucceeds(updateDoc(d('rep','entities','pharmacy-own'),archive('rep')));
 await assertSucceeds(updateDoc(d('rep','entities','doctor-own'),archive('rep')));
 const saved=(await getDoc(d('rep','entities','doctor-own'))).data();
 assert.equal(saved.active,false);assert.equal(saved.sourceSample,'historical');assert.equal(saved.archivedByUid,'rep');
 await assertFails(updateDoc(d('rep','entities','doctor-own'),{active:true}));
 await assertFails(updateDoc(d('rep','entities','doctor-own'),{archivedAt:'forged'}));
 await assertSucceeds(updateDoc(d('gm','entities','doctor-manager'),archive('gm')));
 await assertFails(updateDoc(d('rep','entities','doctor-own'),{active:true,restoredAt:at,restoredByUid:'rep'}));
 await assertFails(updateDoc(d('sup','entities','doctor-manager'),{active:true,restoredAt:at,restoredByUid:'sup'}));
 await assertSucceeds(updateDoc(d('gm','entities','doctor-manager'),{active:true,restoredAt:at,restoredByUid:'gm'}));
 await assertSucceeds(updateDoc(d('gm','entities','doctor-own'),{active:true,restoredAt:at,restoredByUid:'gm'}));
 await assertSucceeds(updateDoc(d('rep','entities','doctor-own'),{name:'Corrected doctor'}));

});
test('visit archive: actual owner, rep and write permissions; no sample or hard-delete; historical notes/outcome survive',async()=>{
 for(const [id,patch] of [
  ['visit-other',archive('rep',true)],['visit-old-uid',archive('rep',true)],
  ['visit-sample',archive('rep',true)],['visit-forged',archive('other',true)],
  ['visit-forged',{...archive('rep',true),notes:'changed'}]
 ])await assertFails(updateDoc(d('rep','visits',id),patch));
 await assertFails(updateDoc(d('sup','visits','visit-sup'),archive('sup',true)));
 await assertFails(deleteDoc(d('rep','visits','visit-own')));
 await assertFails(setDoc(d('rep','visits','fake-archive'),visit('fake-archive','rep','NE-01',archive('rep',true))));
 await assertSucceeds(setDoc(d('rep','visits','optional-objective'),visit('optional-objective','rep','NE-01',{objective:'',outcome:''})));
 await assertSucceeds(updateDoc(d('rep','visits','visit-own'),archive('rep',true)));
 const saved=(await getDoc(d('rep','visits','visit-own'))).data();
 assert.equal(saved.archived,true);assert.equal(saved.outcome,'Completed');assert.equal(saved.notes,'Preserve historical notes');
 await assertFails(updateDoc(d('rep','visits','visit-own'),{archived:false}));
 await assertFails(updateDoc(d('rep','visits','visit-own'),{notes:'rewritten'}));
});
test('weekly visit ranges validated and scoped in create/update, one range per day',async()=>{
 const windows=[{weekday:1,from:'10:00',to:'12:00'},{weekday:2,from:'14:00',to:'16:30'}];
 await assertSucceeds(updateDoc(d('rep','entities','doctor-own'),{visitAvailability:windows}));
 for(const bad of [
  [{weekday:7,from:'10:00',to:'12:00'}],
  [{weekday:1,from:'9:00',to:'12:00'}],
  [{weekday:1,from:'12:00',to:'10:00'}],
  [windows[0],{weekday:1,from:'11:00',to:'13:00'}],
  [windows[1],windows[0]],
  [{weekday:1,from:'10:00',to:'12:00',fake:true}],
  {weekday:1,from:'10:00',to:'12:00'}
 ])await assertFails(updateDoc(d('rep','entities','doctor-own'),{visitAvailability:bad}));
 await assertFails(updateDoc(d('rep','entities','doctor-other'),{visitAvailability:windows}));
 await assertFails(updateDoc(d('disabled','entities','doctor-disabled'),{visitAvailability:windows}));
 await assertFails(updateDoc(d('sup','entities','doctor-manager'),{visitAvailability:windows}));
 await assertFails(updateDoc(d('gm','entities','doctor-manager'),{visitAvailability:[{weekday:1,from:'12:00',to:'10:00'}]}));
 const max=Array.from({length:7},(_,weekday)=>({weekday,from:'09:00',to:'12:00'}));
 await assertFails(updateDoc(d('rep','entities','doctor-own'),{visitAvailability:[...max,{weekday:6,from:'14:00',to:'16:00'}]}));
 await assertSucceeds(updateDoc(d('gm','entities','doctor-manager'),{visitAvailability:max}));
 await assertSucceeds(updateDoc(d('rep','entities','doctor-own'),{visitAvailability:max,name:'Updated doctor'}));
 assert.deepEqual((await getDoc(d('rep','entities','doctor-own'))).data().visitAvailability,max);
 await assertSucceeds(updateDoc(d('rep','entities','doctor-own'),{visitAvailability:[]}));
 const createId='NX-ENTITY-87654321-1234-1234-1234-123456789abc';
 const create={id:createId,repId:'NE-01',rep:'NE-01',name:'New doctor fixture',type:'doctor',segment:'',area:'Khalda',governorate:'Amman',contact:'',phone:'',address:'',bestTime:'',frequency:null,interval:'',createdAt:at,visitAvailability:max};
 await assertSucceeds(setDoc(d('rep','entities',createId),create));
 const badId='NX-ENTITY-87654321-1234-1234-1234-123456789abd';
 await assertFails(setDoc(d('rep','entities',badId),{...create,id:badId,visitAvailability:[{weekday:9,from:'12:00',to:'14:00'}]}));
});
test('edit visit notes, objective and follow-up with existing owner field permissions',async()=>{
 const patch={notes:'Updated note',objective:'Order follow-up',followUp:'2027-01-04',editedAt:at,editedByUid:'rep'};
 await assertSucceeds(updateDoc(d('rep','visits','visit-sample'),patch));
 const saved=(await getDoc(d('rep','visits','visit-sample'))).data();
 assert.equal(saved.notes,'Updated note');assert.equal(saved.sampleStockStatus,'pending');assert.equal(saved.deliveredSample.qty,1);
 await assertFails(updateDoc(d('other','visits','visit-sample'),patch));
 await assertFails(updateDoc(d('sup','visits','visit-sup'),{...patch,editedByUid:'sup'}));
 await assertFails(updateDoc(d('rep','visits','visit-own'),patch));
 await assertFails(updateDoc(d('rep','visits','visit-sample'),{...patch,sampleStockStatus:'issued'}));
});
