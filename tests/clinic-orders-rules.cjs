// Local emulator only; fixture users/entities, no production project or data.
const {test,before,after}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {initializeTestEnvironment,assertSucceeds,assertFails}=require('@firebase/rules-unit-testing');
const {doc,setDoc,getDoc,updateDoc}=require('firebase/firestore');
const address=process.env.FIRESTORE_EMULATOR_HOST;
if(!/^127\.0\.0\.1:\d+$/.test(address||''))throw Error('Set FIRESTORE_EMULATOR_HOST to localhost only.');
const [host,port]=address.split(':');
let env,rep,rep2,sup,gm;
const actors={
 rep:{email:'clinic-rep@example.invalid',uid:'clinic-rep',role:'mr',repId:'NE-01'},
 rep2:{email:'clinic-rep2@example.invalid',uid:'clinic-rep2',role:'rep2',repId:'NE-02'},
 sup:{email:'clinic-sup@example.invalid',uid:'clinic-sup',role:'supervisor',repId:''},
 gm:{email:'clinic-gm@example.invalid',uid:'clinic-gm',role:'country',repId:''}
};
const at='2027-01-01T00:00:00Z';
const entity=(id,type,repId='NE-01',more={})=>({id,type,name:'Synthetic clinic account',repId,rep:repId,area:'Amman',governorate:'Amman',...more});
const actorDoc=(db,key)=>doc(db,'users',actors[key].email);
const order=(id,customerId)=>({id,customerId,repId:'NE-01',createdBy:actors.rep.uid,lines:[{productId:'sku',qty:3,bonus:2,priceFils:2999}],payment:'cash',chequeDate:'',note:'',status:'draft',version:1,updatedAt:at,history:[{action:'Created',role:'mr',from:null,to:'draft',at}]});
const advance=(o,role,to,action)=>({...o,status:to,version:o.version+1,history:[...o.history,{action,role,from:o.status,to,at}]});
const ref=(db,o)=>doc(db,'orders',o.id);
before(async()=>{
 env=await initializeTestEnvironment({projectId:'demo-nex-clinic-orders',firestore:{host,port:+port,rules:readFileSync('firestore.rules','utf8')}});
 const auth=a=>env.authenticatedContext(a.uid,{email:a.email,email_verified:true,firebase:{sign_in_provider:'google.com'}}).firestore();
 [rep,rep2,sup,gm]=Object.values(actors).map(auth);
 await env.withSecurityRulesDisabled(async ctx=>{const d=ctx.firestore();
  const fixtures=[entity('ph','pharmacy'),entity('doctor-clinic','doctor'),entity('clinic','clinic'),entity('center','center'),entity('other-clinic','clinic','NE-02'),entity('inactive','clinic','NE-01',{active:false}),entity('alias','clinic','NE-01',{aliasOf:'clinic'}),entity('warehouse','warehouse')];
  await Promise.all([...Object.entries(actors).map(([k,v])=>setDoc(actorDoc(d,k),{...v,person:k,active:true})),setDoc(doc(d,'repSlots','NE-01'),{repId:'NE-01',email:actors.rep.email}),setDoc(doc(d,'repSlots','NE-02'),{repId:'NE-02',email:actors.rep2.email}),setDoc(doc(d,'products','sku'),{id:'sku',price:2.999,active:true}),...fixtures.map(e=>setDoc(doc(d,'entities',e.id),e))]);
 });
});
after(async()=>await env?.cleanup());
test('rep creates and submits assigned pharmacy or clinic, but cannot forge scope/type',async()=>{
 for(const id of ['ph','doctor-clinic','clinic','center']){
  const draft=order('ORDER-'+id,id);
  await assertSucceeds(setDoc(ref(rep,draft),draft));
  await assertSucceeds(setDoc(ref(rep,draft),advance(draft,'mr','supervisor','Submitted')));
  await assertFails(getDoc(ref(rep2,draft)));
  await assertFails(setDoc(ref(rep,draft),advance(advance(draft,'mr','supervisor','Submitted'),'mr','commercial','Approved')));
 }
 for(const id of ['other-clinic','inactive','alias','warehouse','nonexistent','ONLINE']){
  const draft=order('FORBIDDEN-'+id,id);
  await assertFails(setDoc(ref(rep,draft),draft));
 }
 const draft=order('CL-APPROVAL','clinic');await assertSucceeds(setDoc(ref(rep,draft),draft));
 const submitted=advance(draft,'mr','supervisor','Submitted');await assertSucceeds(setDoc(ref(rep,draft),submitted));
 const commercial=advance(submitted,'supervisor','commercial','Approved');await assertSucceeds(setDoc(ref(sup,draft),commercial));
 await assertSucceeds(setDoc(ref(gm,draft),advance(commercial,'country','approved','Approved')));
});
test('new clinic registration follows existing directory toggle; no other territory or type',async()=>{
 const id='NX-ENTITY-aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee';
 const newClinic={...entity(id,'clinic'),contact:'',phone:'',address:'',bestTime:'',frequency:null,interval:'',segment:'',createdAt:at};
 await assertSucceeds(setDoc(doc(rep,'entities',id),newClinic));
 const draft=order('NEW-CLINIC-ORDER',id);await assertSucceeds(setDoc(ref(rep,draft),draft));
 await assertFails(setDoc(doc(rep2,'entities','NX-ENTITY-aaaaaaaa-bbbb-cccc-dddd-ffffffffffff'),{...newClinic,id:'NX-ENTITY-aaaaaaaa-bbbb-cccc-dddd-ffffffffffff'}));
 await assertSucceeds(updateDoc(actorDoc(gm,'rep'),{entityEditEnabled:false}));
 const second='NX-ENTITY-aaaaaaaa-bbbb-cccc-dddd-111111111111';
 await assertFails(setDoc(doc(rep,'entities',second),{...newClinic,id:second}));
 await assertSucceeds(setDoc(ref(rep,draft),advance(draft,'mr','supervisor','Submitted')));
});

test('earlier order dates and on-behalf draft creation respect territory, permissions and approval workflow',async()=>{
 const past='2026-12-31',future='2099-01-01';
 const d={...order('rep-backdated','ph'),orderDate:past,backdateReason:'Actual December order'};
 await assertSucceeds(setDoc(ref(rep,d),d));
 await assertFails(setDoc(ref(rep,{...d,id:'rep-future'}),{...d,id:'rep-future',orderDate:future}));
 await assertFails(setDoc(ref(rep,{...d,id:'rep-no-reason'}),{...d,id:'rep-no-reason',backdateReason:''}));
 await assertFails(setDoc(ref(rep,{...d,id:'rep-invalid-date'}),{...d,id:'rep-invalid-date',orderDate:'2026-02-30'}));
 const submitted=advance(d,'mr','supervisor','Submitted');await assertSucceeds(setDoc(ref(rep,d),submitted));
 await assertFails(setDoc(ref(sup,d),{...advance(submitted,'supervisor','commercial','Approved'),orderDate:'2026-12-29'}));
 await assertFails(setDoc(ref(rep,d),{...submitted,repId:'NE-02',version:3}));
 for(const [db,k] of [[sup,'sup'],[gm,'gm']]){
  const m={...order('manager-'+k,'other-clinic'),repId:'NE-02',createdBy:actors[k].uid,history:[{action:'Created',role:actors[k].role,from:null,to:'draft',at}],orderDate:past,backdateReason:'Actual order'};
  await assertSucceeds(setDoc(ref(db,m),m));
  await assertFails(setDoc(ref(rep,m),advance(m,'mr','supervisor','Submitted')));
  await assertSucceeds(setDoc(ref(db,m),advance(m,actors[k].role,'supervisor','Submitted')));
 }
 await assertSucceeds(updateDoc(actorDoc(gm,'sup'),{permissions:{orders:'view'}}));
 const denied={...order('sup-view-only','ph'),createdBy:actors.sup.uid,history:[{action:'Created',role:'supervisor',from:null,to:'draft',at}],orderDate:past,backdateReason:'late'};
 await assertFails(setDoc(ref(sup,denied),denied));
});
