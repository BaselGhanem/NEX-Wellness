// Local Firestore emulator only; all identities and commercial records are synthetic.
const {test}=require('node:test'), assert=require('node:assert/strict'), {readFileSync}=require('node:fs');
const {initializeTestEnvironment,assertSucceeds,assertFails}=require('@firebase/rules-unit-testing');
const {doc,collection,getDoc,getDocs,query,where,setDoc,updateDoc,writeBatch}=require('firebase/firestore');
const address=process.env.FIRESTORE_EMULATOR_HOST;
if(!/^127\.0\.0\.1:\d+$/.test(address||''))throw Error('Local Firestore emulator required.');
const [host,port]=address.split(':');
const ownerEmail='baselghanem21@gmail.com',oldEmail='previous@example.invalid',nextEmail='replacement@example.invalid';
const oldUid='previous-uid',nextUid='replacement-uid',slotId='NE-01';
const user=(email,role,repId,uid)=>({email,person:'Fixture Rep',role,repId,active:true,...(uid?{uid}:{})});
const previous={...user(oldEmail,'mr',slotId,oldUid),entityEditEnabled:false},retired={...previous,active:false,deleted:true,replacedBy:nextEmail};
const replacement={email:nextEmail,person:previous.person,role:previous.role,repId:slotId,active:true,deleted:false,replacesEmail:oldEmail,employeeUid:oldUid,entityEditEnabled:false};
const slot={id:slotId,repId:slotId,name:previous.person,email:oldEmail}, nextSlot={...slot,email:nextEmail};
const d=(db,c,id)=>doc(db,c,id);
const auth=(env,email,uid)=>env.authenticatedContext(uid,{email,email_verified:true,firebase:{sign_in_provider:'google.com'}}).firestore();
test('email replacement is owner-only and atomic; old revoked, new verified Google identity keeps territory, business and employee history',async()=>{
 const env=await initializeTestEnvironment({projectId:'demo-nex-rep-email',firestore:{host,port:+port,rules:readFileSync('firestore.rules','utf8')}});
 try{
  await env.withSecurityRulesDisabled(async c=>{const db=c.firestore();await Promise.all([
   setDoc(d(db,'users',oldEmail),previous),setDoc(d(db,'repSlots',slotId),slot),
   setDoc(d(db,'users','gm@example.invalid'),user('gm@example.invalid','country','','gm-uid')),
   setDoc(d(db,'users','sup@example.invalid'),user('sup@example.invalid','supervisor','','sup-uid')),
   setDoc(d(db,'entities','own'),{id:'own',repId:slotId,type:'pharmacy',name:'Owned',active:true}),
   setDoc(d(db,'entities','other'),{id:'other',repId:'NE-02',type:'pharmacy',name:'Other'}),
   setDoc(d(db,'products','p'),{id:'p',price:2,active:true}),
   setDoc(d(db,'orders','historic'),{id:'historic',repId:slotId,createdBy:oldUid,status:'posted'}),
   setDoc(d(db,'sales','historic'),{id:'historic',repId:slotId,value:20}),
   setDoc(d(db,'payroll','old-pay'),{employeeUid:oldUid,status:'final',month:'2026-12'}),
   setDoc(d(db,'payroll','other-pay'),{employeeUid:'other-uid',status:'final',month:'2026-12'}),
   setDoc(d(db,'leaveBalances','old-bal'),{employeeUid:oldUid,entitledDays:10}),
  ])});
  const owner=auth(env,ownerEmail,'owner-uid'),gm=auth(env,'gm@example.invalid','gm-uid'),sup=auth(env,'sup@example.invalid','sup-uid'),old=auth(env,oldEmail,oldUid),next=auth(env,nextEmail,nextUid);
  function change(db,{retire=retired,create=replacement,bind=nextSlot,parts=['old','new','slot']}={}){
   const b=writeBatch(db);if(parts.includes('old'))b.set(d(db,'users',oldEmail),retire);
   if(parts.includes('new'))b.set(d(db,'users',nextEmail),create);if(parts.includes('slot'))b.set(d(db,'repSlots',slotId),bind);return b.commit();
  }
  await assertSucceeds(getDoc(d(old,'entities','own')));
  await assertFails(getDoc(d(next,'entities','own')));
  for(const db of [gm,sup,old,next])await assertFails(change(db));
  for(const parts of [['old'],['new'],['slot'],['old','new'],['old','slot'],['new','slot']])await assertFails(change(owner,{parts}));
  await assertFails(change(owner,{retire:{...retired,active:true}}));
  await assertFails(change(owner,{retire:{...retired,uid:'forged'}}));
  await assertFails(change(owner,{create:{...replacement,person:'Someone else'}}));
  await assertFails(change(owner,{create:{...replacement,uid:nextUid}}));
  await assertFails(change(owner,{create:{...replacement,employeeUid:'other-uid'}}));
  const noHr={...replacement};delete noHr.employeeUid;await assertFails(change(owner,{create:noHr}));
  await assertFails(change(owner,{create:{...replacement,replacesEmail:'different@example.invalid'}}));
  await assertFails(change(owner,{create:{...replacement,role:'rep2',repId:'NE-02'}}));
  await assertFails(change(owner,{bind:{...nextSlot,name:'New owner'}}));
  // Explicit owner transaction changes all three docs and no business rows.
  await assertFails(change(owner,{create:{...replacement,entityEditEnabled:true}}));
  await assertSucceeds(change(owner));
  assert.deepEqual((await getDoc(d(owner,'users',oldEmail))).data(),retired);
  assert.deepEqual((await getDoc(d(owner,'repSlots',slotId))).data(),nextSlot);
  assert.deepEqual((await getDoc(d(owner,'users',nextEmail))).data(),replacement);
  for(const c of ['products','entities','orders','sales','payroll','leaveBalances']){
   const target={products:'p',entities:'own',orders:'historic',sales:'historic',payroll:'old-pay',leaveBalances:'old-bal'}[c];
   await assertFails(getDoc(d(old,c,target)));
  }
  await assertFails(updateDoc(d(old,'users',oldEmail),{active:true,deleted:false}));
  await assertFails(updateDoc(d(owner,'users',oldEmail),{active:true,deleted:false}));
  await assertFails(updateDoc(d(owner,'users',nextEmail),{employeeUid:'other-uid'}));
  await assertFails(updateDoc(d(gm,'users',nextEmail),{replacesEmail:'different@example.invalid'}));
  await assertFails(getDoc(d(next,'entities','own'))); // must claim with verified email
  await assertFails(updateDoc(d(next,'users',nextEmail),{uid:'wrong'}));
  await assertSucceeds(updateDoc(d(next,'users',nextEmail),{uid:nextUid}));
  await assertFails(updateDoc(d(next,'users',nextEmail),{uid:'other-uid'}));
  await assertSucceeds(getDoc(d(next,'entities','own')));
  await assertFails(updateDoc(d(next,'entities','own'),{contact:'Still disabled'}));
  await assertFails(updateDoc(d(sup,'users',oldEmail),{entityEditEnabled:true}));
  await assertSucceeds(updateDoc(d(sup,'users',nextEmail),{entityEditEnabled:true}));
  await assertSucceeds(updateDoc(d(next,'entities','own'),{contact:'New email, same territory'}));
  await assertFails(getDoc(d(next,'entities','other')));
  await assertSucceeds(getDoc(d(next,'orders','historic')));
  await assertSucceeds(getDoc(d(next,'sales','historic')));
  assert.equal((await getDoc(d(next,'orders','historic'))).data().createdBy,oldUid);
  assert.equal((await getDoc(d(next,'sales','historic'))).data().value,20);
  await assertSucceeds(getDoc(d(next,'payroll','old-pay')));
  await assertSucceeds(getDocs(query(collection(next,'payroll'),where('employeeUid','==',oldUid),where('status','==','final'))));
  await assertSucceeds(getDoc(d(next,'leaveBalances','old-bal')));
  await assertFails(getDoc(d(next,'payroll','other-pay')));
  await assertFails(getDoc(d(auth(env,nextEmail,'some-other-uid'),'entities','own')));
  const leave={id:'new-leave',employee:oldUid,employeeUid:oldUid,type:'Annual',from:'2027-01-01',to:'2027-01-01',days:1,reason:'Fixture',status:'pending',requestedAt:'2026-12-29'};
  await assertSucceeds(setDoc(d(next,'leaves',leave.id),leave));
  await assertFails(setDoc(d(next,'leaves','forged'),{...leave,id:'forged',employee:'other-uid',employeeUid:'other-uid'}));
  await assertSucceeds(updateDoc(d(gm,'users',nextEmail),{person:'Fixture Rep renamed'}));
  const updated=(await getDoc(d(owner,'users',nextEmail))).data();assert.equal(updated.entityEditEnabled,true);assert.equal(updated.employeeUid,oldUid);assert.equal(updated.replacesEmail,oldEmail);
  // The retired login cannot be rebound; no duplicate identity is created.
  await assertFails(change(owner));
  // A previous email that never signed in has no Auth UID, therefore it cannot
  // confer any unrelated employee identity. The verified successor claims its
  // own UID while keeping the existing representative's commercial history.
  const unused='unclaimed@example.invalid',successor='new-login@example.invalid',unusedSlot='NE-03',unusedProfile=user(unused,'rep3',unusedSlot),unusedNew={...unusedProfile,email:successor,deleted:false,replacesEmail:unused};
  await env.withSecurityRulesDisabled(async c=>{const db=c.firestore();await Promise.all([
   setDoc(d(db,'users',unused),unusedProfile),setDoc(d(db,'repSlots',unusedSlot),{email:unused,repId:unusedSlot}),
   setDoc(d(db,'sales','unclaimed-history'),{id:'unclaimed-history',repId:unusedSlot,value:30})
  ])});
  function unclaimedChange(email,extra={}){
   const b=writeBatch(owner);b.set(d(owner,'users',unused),{...unusedProfile,active:false,deleted:true,replacedBy:email});
   b.set(d(owner,'users',email),{...unusedNew,email,...extra});
   b.set(d(owner,'repSlots',unusedSlot),{email,repId:unusedSlot});return b.commit();
  }
  await assertFails(unclaimedChange('gm@example.invalid')); // never replace unrelated existing login
  await assertFails(unclaimedChange(successor,{employeeUid:oldUid})); // no inherited foreign HR key
  await assertSucceeds(unclaimedChange(successor));
  const oldUnclaimed=auth(env,unused,'would-be-old-uid'),newUnclaimed=auth(env,successor,'fresh-uid');
  await assertFails(updateDoc(d(oldUnclaimed,'users',unused),{uid:'would-be-old-uid'}));
  await assertSucceeds(updateDoc(d(newUnclaimed,'users',successor),{uid:'fresh-uid'}));
  assert.equal((await getDoc(d(newUnclaimed,'sales','unclaimed-history'))).data().value,30);
  assert.equal((await getDoc(d(owner,'users',successor))).data().employeeUid,undefined);
  await assertFails(getDoc(d(newUnclaimed,'payroll','old-pay')));
 }finally{await env.cleanup()}
});
