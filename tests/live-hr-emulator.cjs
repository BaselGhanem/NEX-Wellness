// Firestore emulator only. Demonstrates one approval wins when two managers race.
const {test,before,after}=require('node:test'),assert=require('node:assert/strict'),{readFileSync}=require('node:fs');
const {initializeTestEnvironment,assertFails}=require('@firebase/rules-unit-testing');
const {doc,collection,setDoc,getDoc,getDocs,query,where,runTransaction}=require('firebase/firestore');
const address=process.env.FIRESTORE_EMULATOR_HOST;
if(!/^127\.0\.0\.1:\d+$/.test(address||''))throw Error('Use local emulator only.');
const [host,port]=address.split(':');let env,owner,rep,gm,api;
const uid='rep-qa',email='rep-qa@example.invalid',other='manager-qa@example.invalid';
const claims=email=>({email,email_verified:true,firebase:{sign_in_provider:'google.com'}});
const ref=(db,col,id)=>doc(db,col,id);
const data=s=>s.exists()?{...s.data(),id:s.id}:null;
const cloud=(db,role='country')=>({identity:()=>({role}),list:async (c,o)=>{const s=await getDocs(query(collection(db,c),where(o.ownerField,'==',o.ownerValue)));return s.docs.map(data);},transaction:f=>runTransaction(db,t=>f({get:async(c,id)=>data(await t.get(ref(db,c,id))),put:(c,id,r)=>t.set(ref(db,c,id),r)}))});
before(async()=>{
 api=await import('../nex-people.mjs');
 env=await initializeTestEnvironment({projectId:'demo-nex-hr-concurrency',firestore:{host,port:+port,rules:readFileSync(new URL('../firestore.rules','file://'+__filename),'utf8')}});
 owner=env.authenticatedContext('owner-qa',claims('baselghanem21@gmail.com')).firestore();gm=env.authenticatedContext('gm-qa',claims(other)).firestore();rep=env.authenticatedContext(uid,claims(email)).firestore();
 await env.withSecurityRulesDisabled(async c=>{const db=c.firestore();await Promise.all([
  setDoc(ref(db,'users',email),{email,person:'QA',role:'mr',repId:'NE-01',active:true,uid}),
  setDoc(ref(db,'repSlots','NE-01'),{email,repId:'NE-01'}),
  setDoc(ref(db,'users',other),{email:other,person:'GM2',role:'country',repId:'',active:true,uid:'gm-qa'}),
  ...['a','b','c'].map((id,i)=>setDoc(ref(db,'leaves',id),{id,employee:uid,employeeUid:uid,type:'Annual',from:'2026-12-'+[21,24,21][i],to:'2026-12-'+[22,25,21][i],days:[2,2,1][i],reason:'fixture',status:'pending',requestedAt:'2026-12-20'}))
 ]);});
});
after(async()=>env?.cleanup());
test('two managers may not approve leave beyond allowance; overlapping approval and reduced allowance rejected',async()=>{
 const ctx={role:'country',profiles:[{id:uid}]},o=cloud(owner),g=cloud(gm);
 await api.saveLiveAllowance(o,{employee:uid,year:'2026',type:'Annual',entitledDays:'3'},ctx);
 await assertFails(setDoc(ref(rep,'leaveBalances',uid+'__approvalLock'),{employeeUid:uid,kind:'approvalLock',version:99}));
 const result=await Promise.allSettled([api.decideLiveLeave(o,{id:'a',decision:'approved'},ctx),api.decideLiveLeave(g,{id:'b',decision:'approved'},ctx)]);
 assert.equal(result.filter(x=>x.status==='fulfilled').length,1);
 const rows=await o.list('leaves',{ownerField:'employeeUid',ownerValue:uid});
 assert.equal(rows.filter(x=>x.status==='approved').length,1);assert.equal(api.leaveBalance(rows,uid,'2026','Annual'),2);
 if(rows.find(x=>x.id==='a').status==='approved')await assert.rejects(()=>api.decideLiveLeave(o,{id:'c',decision:'approved'},ctx),/overlaps/);
 await assert.rejects(()=>api.saveLiveAllowance(g,{employee:uid,year:'2026',type:'Annual',entitledDays:'1'},ctx),/less/);
 const lock=await getDoc(ref(owner,'leaveBalances',uid+'__approvalLock'));assert.equal(lock.data().version,2);
});

test('bounded 40-record owner-only import commits and reruns idempotently',async()=>{
 const {commitImport}=await import('../nex-live-data.mjs'),g=cloud(gm),o={...cloud(owner),identity:()=>({role:'country',email:'baselghanem21@gmail.com'})};
 const records=Array.from({length:41},(_,n)=>({id:'qa-'+n,name:'QA '+n,category:'test',unit:'unit',price:1,active:true}));
 const plan={kind:'products',records,errors:[]};
 await assert.rejects(()=>commitImport(g,plan),/owner/);
 assert.equal(await commitImport(o,plan),41);
 assert.equal(await commitImport(o,plan),0);
 assert.equal((await getDocs(collection(owner,'products'))).size,41);
});
