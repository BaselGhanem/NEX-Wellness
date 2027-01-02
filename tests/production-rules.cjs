// Run ONLY against a local Firestore emulator, never a live Firebase project.
// FIRESTORE_EMULATOR_HOST=127.0.0.1:8085 NODE_PATH=/tmp/nex-firebase-deps/node_modules node --test tests/production-rules.cjs
const {test,before,after}=require('node:test');
const {readFileSync}=require('node:fs');
const {initializeTestEnvironment,assertSucceeds,assertFails}=require('@firebase/rules-unit-testing');
const {doc,collection,setDoc,getDoc,getDocs,query,where,writeBatch,updateDoc}=require('firebase/firestore');
const assert=require('node:assert/strict');
const address=process.env.FIRESTORE_EMULATOR_HOST;
if(!/^127\.0\.0\.1:\d+$/.test(address||''))throw Error('Set FIRESTORE_EMULATOR_HOST to a localhost 127.0.0.1 port. Production tests are prohibited.');
const [host,port]=address.split(':');
const ids={owner:'owner-uid',rep:'rep-1-uid',rep2:'rep-2-uid',sup:'supervisor-uid',other:'outsider'};
const ownerMail='baselghanem21@gmail.com';
const emails={owner:ownerMail,rep:'rep-one@example.invalid',rep2:'rep-two@example.invalid',sup:'supervisor@example.invalid',other:'outsider@example.invalid'};
const claims=email=>({email,email_verified:true,firebase:{sign_in_provider:'google.com'}});
let env,owner,rep,rep2,sup,outsider,guest,unverified;
const ref=(db,c,id)=>doc(db,c,id);
const user=(email,role,repId,uid)=>({email,person:'Fixture',role,repId,active:true,...(uid?{uid}:{})});
const at='2026-12-25T00:00:00.000Z';
const history=(role,from,to,action)=>({role,from,to,action,at});
const order=(id='fixture-order')=>({id,repId:'NE-01',createdBy:ids.rep,customerId:'ph1',lines:[{productId:'p1',qty:2,bonus:1,priceFils:1250}],payment:'cash',chequeDate:'',note:'',status:'draft',version:1,updatedAt:at,history:[history('mr',null,'draft','Created')]});
const advance=(r,by,to,action)=>({...r,status:to,version:r.version+1,updatedAt:at,history:[...r.history,history(by,r.status,to,action)]});
before(async()=>{
 env=await initializeTestEnvironment({projectId:'demo-nex-rules-only',firestore:{host,port:+port,rules:readFileSync(new URL('../firestore.rules','file://'+__filename),'utf8')}});
 const open=k=>env.authenticatedContext(ids[k],claims(emails[k])).firestore();
 [owner,rep,rep2,sup,outsider]=['owner','rep','rep2','sup','other'].map(open);
 guest=env.unauthenticatedContext().firestore();
 unverified=env.authenticatedContext('not-verified',{...claims(ownerMail),email_verified:false}).firestore();
 await env.withSecurityRulesDisabled(async context=>{
  const d=context.firestore();
  await Promise.all([
   setDoc(ref(d,'users',emails.rep),user(emails.rep,'mr','NE-01',ids.rep)),
   setDoc(ref(d,'users',emails.rep2),user(emails.rep2,'rep2','NE-02',ids.rep2)),
   setDoc(ref(d,'users',emails.sup),user(emails.sup,'supervisor','',ids.sup)),
   setDoc(ref(d,'repSlots','NE-01'),{email:emails.rep,repId:'NE-01'}),
   setDoc(ref(d,'repSlots','NE-02'),{email:emails.rep2,repId:'NE-02'}),
   setDoc(ref(d,'products','p1'),{id:'p1',price:1.25,publicPrice:6.99,active:true}),
   setDoc(ref(d,'entities','ph1'),{id:'ph1',repId:'NE-01',type:'pharmacy',active:true}),
   setDoc(ref(d,'entities','ph2'),{id:'ph2',repId:'NE-02',type:'pharmacy',active:true}),
   setDoc(ref(d,'inventoryPrivate','p1'),{productId:'p1',batches:[]}),
   setDoc(ref(d,'payroll','r1'),{employeeUid:ids.rep,status:'final',month:'2026-12'}),
   setDoc(ref(d,'payroll','r2'),{employeeUid:ids.rep,status:'draft',month:'2027-01'}),
   setDoc(ref(d,'payroll','other'),{employeeUid:ids.rep2,status:'final',month:'2026-12'})
  ]);
 });
});
after(async()=>{await env?.cleanup()});
test('anonymous, unverified and non-whitelisted accounts fail closed',async()=>{
 for(const d of [guest,outsider,unverified]){
  await assertFails(getDoc(ref(d,'entities','ph1')));
  await assertFails(getDocs(collection(d,'products')));
  await assertFails(setDoc(ref(d,'entities','illegal'),{repId:'NE-01'}));
 }
});
test('rep sees own territory only, and cannot write other territory or list all',async()=>{
 await assertSucceeds(getDoc(ref(rep,'entities','ph1')));
 await assertFails(getDoc(ref(rep,'entities','ph2')));
 await assertFails(getDocs(collection(rep,'entities')));
 await assertSucceeds(getDocs(query(collection(rep,'entities'),where('repId','==','NE-01'))));
 await assertFails(setDoc(ref(rep,'entities','forged'),{repId:'NE-02',type:'pharmacy'}));
 await assertFails(updateDoc(ref(rep,'entities','ph1'),{repId:'NE-02'}));
 await assertFails(getDoc(ref(rep,'inventoryPrivate','p1')));
 await assertFails(getDocs(collection(rep,'inventory')));
});
test('GM creates user and slot atomically; claimant binds UID only once',async()=>{
 const e='new-rep@example.invalid', uid='new-rep-uid';
 await assertFails(setDoc(ref(owner,'users',e),user(e,'rep3','NE-03')));
 const b=writeBatch(owner);
 b.set(ref(owner,'users',e),user(e,'rep3','NE-03'));
 b.set(ref(owner,'repSlots','NE-03'),{email:e,repId:'NE-03'});
 await assertSucceeds(b.commit());
 const claimant=env.authenticatedContext(uid,claims(e)).firestore();
 await assertFails(updateDoc(ref(claimant,'users',e),{uid:'different'}));
 await assertFails(updateDoc(ref(claimant,'users',e),{uid,role:'country'}));
 await assertSucceeds(updateDoc(ref(claimant,'users',e),{uid}));
 await assertFails(updateDoc(ref(claimant,'users',e),{uid:'different'}));
 const duplicate='forged@example.invalid',dup=writeBatch(owner);
 dup.set(ref(owner,'users',duplicate),user(duplicate,'rep3','NE-03'));
 dup.set(ref(owner,'repSlots','NE-03'),{email:duplicate,repId:'NE-03'});
 await assertFails(dup.commit());
 const wrongUid=env.authenticatedContext('another-uid',claims(e)).firestore();
 await assertFails(getDocs(collection(wrongUid,'products')));
});
test('payroll only own finalized records; drafts and other employees restricted',async()=>{
 await assertSucceeds(getDoc(ref(rep,'payroll','r1')));
 await assertFails(getDoc(ref(rep,'payroll','r2')));
 await assertFails(getDoc(ref(rep,'payroll','other')));
 await assertFails(getDocs(query(collection(rep,'payroll'),where('employeeUid','==',ids.rep))));
 const q=await assertSucceeds(getDocs(query(collection(rep,'payroll'),where('employeeUid','==',ids.rep),where('status','==','final'))));
 assert.equal(q.size,1);
 await assertFails(getDocs(collection(sup,'payroll')));
 await assertSucceeds(getDocs(collection(owner,'payroll')));
 await assertFails(updateDoc(ref(rep,'payroll','r1'),{baseFils:99999}));
});
test('draft validates price, assignment, initial history and submitting cannot change price',async()=>{
 const r=order();
 await assertSucceeds(setDoc(ref(rep,'orders',r.id),r));
 await assertFails(setDoc(ref(rep,'orders','bad-price'),{...order('bad-price'),lines:[{...r.lines[0],priceFils:1}]}));
 await assertFails(setDoc(ref(rep,'orders','bad-account'),{...order('bad-account'),customerId:'ph2'}));
 await assertFails(setDoc(ref(rep2,'orders','bad-actor'),order('bad-actor')));
 await assertFails(setDoc(ref(rep,'orders','bad-history'),{...order('bad-history'),history:[history('country',null,'draft','Created')]}));
 await assertFails(updateDoc(ref(rep,'orders',r.id),{...advance(r,'mr','supervisor','Submitted'),lines:[{...r.lines[0],priceFils:1}]}));
 await assertFails(updateDoc(ref(rep,'orders',r.id),{...advance(r,'mr','supervisor','Submitted'),history:[history('mr',null,'draft','Created'),history('country','draft','supervisor','Submitted')]}));
 const submitted=advance(r,'mr','supervisor','Submitted');
 await assertSucceeds(setDoc(ref(rep,'orders',r.id),submitted));
 await assertFails(getDoc(ref(rep2,'orders',r.id)));
 await assertFails(setDoc(ref(rep,'orders',r.id),advance(submitted,'mr','commercial','Approved')));
 const stage=advance(submitted,'supervisor','commercial','Approved');
 await assertFails(setDoc(ref(sup,'orders',r.id),{...stage,lines:[{...r.lines[0],priceFils:1}]}));
 await assertSucceeds(setDoc(ref(sup,'orders',r.id),stage));
 await assertFails(setDoc(ref(sup,'orders',r.id),advance(stage,'supervisor','approved','Approved')));
 // Rules enforce actor and state. App transaction enforces reservation invariants for trusted GM.
 const approved=advance(stage,'country','approved','Approved');
 await assertSucceeds(setDoc(ref(owner,'orders',r.id),approved));
 await assertFails(setDoc(ref(rep,'inventory','p1'),{productId:'p1',onHand:10,reserved:0,available:10}));
 await assertSucceeds(setDoc(ref(owner,'inventory','p1'),{productId:'p1',onHand:10,reserved:1,available:9}));
 await assertFails(getDoc(ref(rep,'inventory','p1')));
 await assertFails(setDoc(ref(owner,'inventory','p1'),{productId:'p1',onHand:10,reserved:1,available:10}));
});
test('five-line order and valid draft edits respect current products, sample issue is GM only',async()=>{
 await env.withSecurityRulesDisabled(async context=>{
  const d=context.firestore();await Promise.all([2,3,4,5].map(n=>setDoc(ref(d,'products','p'+n),{id:'p'+n,price:n+0.123,active:true})));
 });
 const r={...order('five-lines'),lines:[{productId:'p1',qty:1,bonus:0,priceFils:1250},...[2,3,4,5].map(n=>({productId:'p'+n,qty:1,bonus:0,priceFils:n*1000+123}))]};
 await assertSucceeds(setDoc(ref(rep,'orders',r.id),r));
 const edit={...advance(r,'mr','draft','Updated'),lines:r.lines.map(x=>({...x,qty:x.qty+1}))};
 await assertSucceeds(setDoc(ref(rep,'orders',r.id),edit));
 const dated={...r,id:'five-lines-dated',orderDate:'2026-12-31',backdateReason:'Late entry'};
 await assertSucceeds(setDoc(ref(rep,'orders',dated.id),dated));
 await assertSucceeds(setDoc(ref(rep,'orders',dated.id),{...advance(dated,'mr','draft','Updated'),lines:dated.lines.map(x=>({...x,qty:x.qty+1}))}));
 for(const [db,actor,uid] of [[sup,'supervisor',ids.sup],[owner,'country',ids.owner]]){
  const managed={...dated,id:'five-lines-'+actor,createdBy:uid,history:[history(actor,null,'draft','Created')]};
  await assertSucceeds(setDoc(ref(db,'orders',managed.id),managed));
  await assertSucceeds(setDoc(ref(db,'orders',managed.id),{...advance(managed,actor,'draft','Updated'),lines:managed.lines.map(x=>({...x,qty:x.qty+1}))}));
 }
 const bad={...edit,id:'six-lines',version:1,history:[history('mr',null,'draft','Created')],lines:[...edit.lines,{productId:'p1',qty:2,bonus:0,priceFils:1250}]};
 await assertFails(setDoc(ref(rep,'orders','six-lines'),bad));
 const v={id:'v-sample',repId:'NE-01',ownerUid:ids.rep,deliveredSample:{productId:'p1',qty:2},sampleStockStatus:'pending'};
 await assertSucceeds(setDoc(ref(rep,'visits',v.id),v));
 await assertFails(updateDoc(ref(rep,'visits',v.id),{sampleStockStatus:'issued',sampleStockIssuedBy:ids.rep,sampleStockIssuedAt:at}));
 await assertFails(setDoc(ref(rep,'visits','v-fake'),{...v,id:'v-fake',sampleStockStatus:'issued'}));
 await assertSucceeds(updateDoc(ref(owner,'visits',v.id),{sampleStockStatus:'issued',sampleStockIssuedBy:ids.owner,sampleStockIssuedAt:at}));
 await assertFails(updateDoc(ref(owner,'visits',v.id),{sampleStockIssuedAt:'forged'}));
});
test('server rejects forged quantities, repeated SKUs, inactive products, false status events and invalid leave',async()=>{
 const mk=(id,lines)=>({...order(id),lines});
 const good=order().lines[0];
 for(const [id,line] of [['negative',{...good,qty:-1}],['fractional',{...good,qty:1.2}],['bonus',{...good,bonus:-2}],['extra',{...good,extra:'forged'}]])await assertFails(setDoc(ref(rep,'orders',id),mk(id,[line])));
 await assertFails(setDoc(ref(rep,'orders','duplicate'),mk('duplicate',[good,good])));
 await env.withSecurityRulesDisabled(async c=>setDoc(ref(c.firestore(),'products','retired'),{id:'retired',price:1.25,active:false}));
 await assertFails(setDoc(ref(rep,'orders','inactive'),mk('inactive',[{...good,productId:'retired'}])));
 const draft=order('status-event');await assertSucceeds(setDoc(ref(rep,'orders',draft.id),draft));const sent=advance(draft,'mr','supervisor','Submitted');await assertSucceeds(setDoc(ref(rep,'orders',draft.id),sent));
 await assertFails(setDoc(ref(sup,'orders',draft.id),advance(sent,'supervisor','commercial','Rejected')));
 await assertSucceeds(setDoc(ref(sup,'orders',draft.id),advance(sent,'supervisor','commercial','Approved')));
 const online={...order('online-guard'),repId:'ONLINE',customerId:'ONLINE',createdBy:ids.sup,status:'commercial',source:'website',recipient:'QA',reference:'QA-ref',lines:[{productId:'p1',qty:2,bonus:1,priceFils:6990}],history:[history('supervisor',null,'commercial','Created')]};
 await assertFails(setDoc(ref(sup,'orders',online.id),{...online,reference:''}));
 await assertFails(setDoc(ref(sup,'orders',online.id),{...online,unsafe:'forged'}));
 await assertSucceeds(setDoc(ref(sup,'orders',online.id),online));
 const leave={id:'leave-safe',employee:ids.rep,employeeUid:ids.rep,type:'Annual',from:'2026-12-25',to:'2026-12-26',days:2,reason:'QA',status:'pending',requestedAt:'2026-12-24'};
 await assertFails(setDoc(ref(rep,'leaves',leave.id),{...leave,days:-1}));
 await assertFails(setDoc(ref(rep,'leaves',leave.id),{...leave,to:'2026-12-24'}));
 await assertFails(setDoc(ref(rep,'leaves',leave.id),{...leave,employee:ids.rep2}));
 await assertSucceeds(setDoc(ref(rep,'leaves',leave.id),leave));
});
test('pending roster permits GM import without creating access; atomically bind exact person once',async()=>{
 const slot=ref(owner,'repSlots','NE-04'),directory={id:'NE-04',repId:'NE-04',name:'Pending Fixture'};
 await assertFails(setDoc(ref(rep,'repSlots','NE-04'),directory));await assertFails(setDoc(ref(sup,'repSlots','NE-04'),directory));await assertSucceeds(setDoc(slot,directory));
 await assertSucceeds(getDocs(collection(sup,'repSlots')));await assertFails(getDoc(ref(rep,'repSlots','NE-04')));
 await assertSucceeds(setDoc(ref(owner,'entities','pending-ph'),{id:'pending-ph',repId:'NE-04',type:'pharmacy',name:'Fixture'}));await assertFails(getDoc(ref(rep,'entities','pending-ph')));
 const e='pending@example.invalid',identity=env.authenticatedContext('pending-uid',claims(e)).firestore();
 await assertFails(getDoc(ref(identity,'entities','pending-ph')));await assertFails(setDoc(ref(owner,'users',e),user(e,'rep4','NE-04')));
 const wrong=writeBatch(owner);wrong.set(ref(owner,'users',e),user(e,'rep4','NE-04'));wrong.update(slot,{email:e});await assertFails(wrong.commit());
 const bind=writeBatch(owner);bind.set(ref(owner,'users',e),{...user(e,'rep4','NE-04'),person:'Pending Fixture'});bind.update(slot,{email:e});await assertSucceeds(bind.commit());
 await assertFails(getDoc(ref(identity,'entities','pending-ph')));await assertSucceeds(updateDoc(ref(identity,'users',e),{uid:'pending-uid'}));await assertSucceeds(getDoc(ref(identity,'entities','pending-ph')));
 await assertFails(updateDoc(slot,{email:'replacement@example.invalid'}));await assertFails(updateDoc(slot,{name:'Different Person'}));
});
test('master alias link retains both entities and cannot be made or reversed by reps',async()=>{
 const a=ref(owner,'entities','alias-primary'),b=ref(owner,'entities','alias-secondary');
 await assertSucceeds(setDoc(a,{id:'alias-primary',type:'pharmacy',repId:'NE-01',name:'Fixture'}));await assertSucceeds(setDoc(b,{id:'alias-secondary',type:'pharmacy',repId:'NE-01',name:'Fixture alt'}));
 await assertFails(updateDoc(ref(rep,'entities','alias-secondary'),{aliasOf:'alias-primary',active:false}));await assertFails(updateDoc(ref(sup,'entities','alias-secondary'),{aliasOf:'alias-primary',active:false}));
 await assertFails(updateDoc(b,{aliasOf:'ph2',active:false}));
 const batch=writeBatch(owner);batch.update(a,{aliasDetails:[{id:'alias-secondary',name:'Fixture alt'}]});batch.update(b,{aliasOf:'alias-primary',active:false});await assertSucceeds(batch.commit());
 await assertFails(updateDoc(ref(rep,'entities','alias-secondary'),{active:true}));await assertFails(updateDoc(ref(rep,'entities','alias-primary'),{aliasDetails:[]}));
 await assertSucceeds(getDoc(b));await assertSucceeds(getDoc(a));
});
test('historical source archive is immutable and owner only, with strict envelope',async()=>{
 const id='NX-ARCH-0123456789abcdef0123', row={id,kind:'trade-order',sourceFile:'fixture.xlsx',sourceSheet:'Orders',sourceRow:'9',payload:'{"units":"2"}'};
 await assertFails(setDoc(ref(rep,'migrationReview',id),row));
 await assertFails(setDoc(ref(sup,'migrationReview',id),row));
 await assertFails(setDoc(ref(outsider,'migrationReview',id),row));
 await assertFails(setDoc(ref(owner,'migrationReview',id),{...row,amount:2}));
 await assertFails(setDoc(ref(owner,'migrationReview',id),{...row,kind:'sales'}));
 await assertSucceeds(setDoc(ref(owner,'migrationReview',id),row));
 await assertSucceeds(getDocs(collection(owner,'migrationReview')));
 await assertFails(getDoc(ref(rep,'migrationReview',id)));
 await assertFails(getDocs(collection(sup,'migrationReview')));
 await assertFails(getDoc(ref(guest,'migrationReview',id)));
 await assertFails(updateDoc(ref(owner,'migrationReview',id),{payload:'changed'}));
 const {deleteDoc}=require('firebase/firestore');
 await assertFails(deleteDoc(ref(owner,'migrationReview',id)));
});
test('expanded rep access, deactivate/restore/delete, owner and GM guards',async()=>{
 const newEmail='new-field@example.invalid',newUID='new-field-uid',territory='NE-R-0123456789ABCDEF';
 const mgrEmail='new-gm@example.invalid',mgrUID='new-gm-uid';
 const newUser=env.authenticatedContext(newUID,claims(newEmail)).firestore();
 const otherGM=env.authenticatedContext(mgrUID,claims(mgrEmail)).firestore();
 const u={...user(newEmail,'mr',territory),deleted:false};
 await assertFails(setDoc(ref(owner,'users',newEmail),u));
 const b=writeBatch(owner);b.set(ref(owner,'users',newEmail),u);b.set(ref(owner,'repSlots',territory),{email:newEmail,repId:territory});await assertSucceeds(b.commit());
 await assertSucceeds(updateDoc(ref(newUser,'users',newEmail),{uid:newUID}));
 await assertSucceeds(getDoc(ref(newUser,'products','p1')));
 await assertFails(getDoc(ref(newUser,'entities','ph1')));
 await assertFails(updateDoc(ref(newUser,'users',newEmail),{role:'country'}));
 await assertSucceeds(setDoc(ref(owner,'users',mgrEmail),{...user(mgrEmail,'country',''),deleted:false}));
 await assertSucceeds(updateDoc(ref(otherGM,'users',mgrEmail),{uid:mgrUID}));
 await assertFails(setDoc(ref(otherGM,'users','gm-forged@example.invalid'),user('gm-forged@example.invalid','country','')));
 await assertFails(updateDoc(ref(otherGM,'users',mgrEmail),{active:false}));
 await assertFails(setDoc(ref(owner,'users',ownerMail),user(ownerMail,'country','')));
 await assertFails(updateDoc(ref(sup,'users',newEmail),{active:false}));
 await assertFails(updateDoc(ref(owner,'users',newEmail),{role:'country',repId:''}));
 await assertSucceeds(updateDoc(ref(owner,'users',newEmail),{active:false}));
 await assertFails(getDoc(ref(newUser,'products','p1')));
 await assertSucceeds(updateDoc(ref(owner,'users',newEmail),{active:true}));
 await assertSucceeds(getDoc(ref(newUser,'products','p1')));
 await assertFails(updateDoc(ref(owner,'users',newEmail),{deleted:true}));
 await assertSucceeds(updateDoc(ref(owner,'users',newEmail),{deleted:true,active:false}));
 await assertFails(getDoc(ref(newUser,'products','p1')));
 assert.equal((await getDoc(ref(owner,'users',newEmail))).data().uid,newUID);
 assert.equal((await getDoc(ref(owner,'repSlots',territory))).data().email,newEmail);
 await assertFails(updateDoc(ref(owner,'users',newEmail),{active:true}));
 await assertSucceeds(updateDoc(ref(owner,'users',newEmail),{deleted:false,active:false}));
 await assertFails(getDoc(ref(newUser,'products','p1')));
 await assertSucceeds(updateDoc(ref(owner,'users',newEmail),{active:true}));
 await assertSucceeds(getDoc(ref(newUser,'products','p1')));
});
