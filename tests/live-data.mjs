import test from 'node:test';
import assert from 'node:assert/strict';
import {loadLiveDataset,parseImport,commitImport} from '../nex-live-data.mjs';
import {createAnalytics} from '../analytics.mjs';
const owner={role:'country',person:'Owner',email:'baselghanem21@gmail.com'};
const fixtures={users:[{role:'mr',repId:'NE-01',person:'Rep',email:'rep@invalid.test',active:true}],products:[{id:'p',name:'Product',category:'Cat',unit:'u',price:5}],entities:[{id:'c',name:'Client',repId:'NE-01',type:'pharmacy',area:'Amman',governorate:'Amman'}],sales:[],targets:[]};
const stub=(role=owner,sets=structuredClone(fixtures))=>({sets,identity:()=>role,list:async k=>sets[k],get:async(k,id)=>sets[k].find(r=>r.id===id),put:async(k,id,r)=>sets[k].push(r)});
test('empty dataset has current year, no synthetic sales, no crash',async()=>{
 const c=stub(owner,{users:[],products:[],entities:[],sales:[],targets:[]});const d=await loadLiveDataset(c);assert.equal(d.rows.length,0);assert.equal(d.customers.length,0);assert.equal(createAnalytics(d).query('country').kpis.net,0);
});
test('historical import rejects conflicts and live orders; repeated data skips',async()=>{
 const c=stub(),d=await loadLiveDataset(c);
 const record={id:'source-123',productId:'p',customerId:'c',repId:'NE-01',date:'2025-01-01',units:2,bonus:1,value:10};
 let p=parseImport(JSON.stringify([record,record]),'sales',d);assert.equal(p.records.length,1);assert.equal(p.skip,1);
 await commitImport(c,p);p=parseImport(JSON.stringify([record]),'sales',d,c.sets.sales);assert.equal(p.skip,1);assert.equal(p.errors.length,0);
 assert(parseImport(JSON.stringify([{...record,value:11}]),'sales',d,c.sets.sales).errors.length);
 assert(parseImport(JSON.stringify([{...record,orderRef:'NW-1'}]),'sales',d).errors.length);
 assert(parseImport(JSON.stringify([{...record,orderRef:'ZY-01'}]),'sales',d).errors.length);
 assert(parseImport(JSON.stringify([{...record,value:-10}]),'sales',d).errors.length);
 assert(parseImport(JSON.stringify([{...record,value:-10,units:-2,bonus:-1}]),'sales',d).records.length);
});
test('targets are JOD in import, fils stored; GM sales includes online once without inflating coverage',async()=>{
 const c=stub();const d=await loadLiveDataset(c);
 const p=parseImport(JSON.stringify([{repId:'NE-01',month:'2025-01',sales:250,visits:3}]),'targets',d);assert.equal(p.records[0].sales,250000);await commitImport(c,p);
 c.sets.sales.push({id:'a',productId:'p',customerId:'c',repId:'NE-01',date:'2025-01-01',units:2,bonus:1,value:10},{id:'b',productId:'p',customerId:'ONLINE',repId:'ONLINE',date:'2025-01-01',units:1,bonus:0,value:5,source:'website'});
 const a=createAnalytics(await loadLiveDataset(c)),r=a.query('country',{year:2025,period:'FULL'});assert.equal(r.kpis.net,15);assert.equal(r.kpis.target,250);assert.equal(r.kpis.eligible,1);assert.equal(a.query('country',{year:2025,period:'FULL',item:'p'}).kpis.target,0);
});
test('CSV BOM, Arabic fields, quotes, escaped double quote, newline, template and corrected master preservation',async()=>{
 const d=await loadLiveDataset(stub());
 const p=parseImport('\uFEFFid,name,category,unit,price\r\n01,"كريم, ""العناية""",عناية,مستحضرات,4.250\r\n','products',d);
 assert.equal(p.errors.length,0);assert.equal(p.records[0].name,'كريم, "العناية"');assert.equal(p.records[0].id,'01');assert.equal(p.records[0].price,4.25);
 const e='id,type,name,repId,governorate,area,contact,phone,address,bestTime,frequency,interval,segment\r\nC01,pharmacy,"صيدلية, النور",NE-01,Amman,Amman,محمد,0791234567,"الشارع\nالرئيسي",09:30,2,month,A';
 const plan=parseImport(e,'entities',d);assert.equal(plan.errors.length,0);assert.equal(plan.records[0].id,'C01');assert.equal(plan.records[0].phone,'0791234567');assert.equal(plan.records[0].repId,'NE-01');
 const old={...plan.records[0],repId:'NE-02',rep:'NE-02'};
 assert.equal(parseImport(e,'entities',d,[old]).preserved,1);
 assert.equal(parseImport(e,'entities',d,[old]).records.length,0);
 assert.equal(parseImport(e,'entities',{...d,reps:d.reps.map(r=>({...r,active:false}))}).errors.length,1);
 assert(parseImport('id,name,category,unit,price\n01,"broken,Cat,u,5','products',d).errors.length);
 assert(parseImport('id,name,category,price\n01,x,c,5','products',d).errors.length);
 assert(parseImport('id,name,name,category,unit,price\n01,x,y,c,u,5','products',d).errors.length);
 let dup=parseImport('id,name,category,unit,price\n01,x,c,u,5\n01,y,c,u,6','products',d);
 assert(dup.errors.length);
 const preserved=parseImport('id,name,category,unit,price\n01,x,c,u,5','products',d,[{id:'01',name:'x',category:'c',unit:'u',price:7}]);
 assert.equal(preserved.preserved,1);assert.equal(preserved.records.length,0);
 assert.equal(parseImport('id,name,category,unit,price\n','products',d).records.length,0);
});
test('GM-only bulk commit, no stale dry-run overwrite',async()=>{
 const me={role:'supervisor',email:'sup@invalid.test'};
 const plan={kind:'products',records:[{id:'new',name:'name',category:'cat',unit:'u',price:5,active:true}],errors:[]};
 await assert.rejects(()=>commitImport(stub(me),plan),/owner/);
 const c=stub();c.sets.products.push({...plan.records[0],price:7});
 assert.equal(await commitImport(c,plan),0);assert.equal(c.sets.products.at(-1).price,7);
});
test('GM retains disabled representative identity, not merely historical slot ID',async()=>{
 const c=stub({...owner,uid:'owner-uid'});
 c.sets.users.push({role:'rep2',repId:'NE-02',person:'Former rep',email:'former@invalid.test',active:false});
 c.sets.users.push({role:'country',person:'Other manager',email:'other@invalid.test',active:true,uid:'other'});
 c.sets.sales.push({id:'s',date:'2025-01-01',value:10,units:1,productId:'p',customerId:'c',repId:'NE-02'});
 const d=await loadLiveDataset(c);
 assert.equal(d.reps.find(x=>x.id==='NE-02').name,'Former rep');
 assert.equal(d.reps.find(x=>x.id==='NE-02').active,false);
 assert.equal(d.roles.find(x=>x.id==='country').person,'Owner');
 assert.equal(d.roles.filter(x=>x.id==='country').length,1);
 const plan=parseImport(JSON.stringify([{id:'source-former',productId:'p',customerId:'c',repId:'NE-02',date:'2025-01-02',units:1,value:5}]),'sales',d);
 assert.equal(plan.errors.length,0); assert.equal(plan.records.length,1);
 const target=parseImport(JSON.stringify([{repId:'NE-02',month:'2025-01',sales:100,visits:2}]),'targets',d);
 assert.equal(target.errors.length,1);
});
test('bulk import uses bounded atomic chunks and preserves existing source records',async()=>{
 const c=stub();let transactions=0;
 c.transaction=async f=>{transactions++;const queued=[];let writing=false;const count=await f({get:async(k,id)=>{assert.equal(writing,false);return c.get(k,id);},put:(k,id,r)=>{writing=true;queued.push([k,id,r]);}});for(const [k,id,r] of queued)await c.put(k,id,r);return count;};
 const rows=Array.from({length:85},(_,n)=>({id:'p'+n,name:'Product '+n,category:'cat',unit:'u',price:1}));
 c.sets.products.push({...rows[3],price:8});
 const plan={kind:'products',records:rows,errors:[]};
 assert.equal(await commitImport(c,plan),84);assert.equal(transactions,3);assert.equal(c.sets.products.find(x=>x.id==='p3').price,8);
 assert.equal(await commitImport(c,plan),0);assert.equal(transactions,6);
 const d=await loadLiveDataset(c);assert.equal(d.products.length,86);
});

test('master updates retain concurrent other fields and reject conflicting price changes',async()=>{
 const {updateMasterFields}=await import('../nex-live-data.mjs');
 const records=new Map([['products/p',{id:'p',price:5,name:'Corrected name',active:false}],['entities/c',{id:'c',repId:'NE-01',rep:'NE-01',phone:'0790000000'}]]);
 const c={identity:()=>owner,transaction:async fn=>fn({get:async(k,id)=>structuredClone(records.get(k+'/'+id)),put:(k,id,r)=>records.set(k+'/'+id,r)})};
 await updateMasterFields(c,'products','p',{price:5},{price:7});
 assert.deepEqual(records.get('products/p'),{id:'p',name:'Corrected name',active:false,price:7});
 await assert.rejects(()=>updateMasterFields(c,'products','p',{price:5},{price:8}),/Another user changed/);
 await updateMasterFields(c,'entities','c',{repId:'NE-01',rep:'NE-01'},{repId:'NE-02',rep:'NE-02'});
 assert.equal(records.get('entities/c').phone,'0790000000');
 await assert.rejects(()=>updateMasterFields({...c,identity:()=>({role:'mr'})},'products','p',{price:7},{price:8}),/Manager required/);
});
test('reserve representative prior to login and import customers without invented contact fields',async()=>{
 const c=stub(owner,{users:[],repSlots:[],products:[],entities:[],sales:[],targets:[]});const empty=await loadLiveDataset(c);
 const plan=parseImport('id,name\nNE-01,Fixture A\nNE-02,Fixture B','repSlots',empty);assert.equal(plan.errors.length,0);assert.equal(plan.records.length,2);
 await commitImport(c,plan);const d=await loadLiveDataset(c);assert.equal(d.reps.length,2);assert.equal(d.reps[0].pendingAccess,true);assert.equal(d.roles.length,1);
 const entity={id:'NX-FIXTURE',type:'pharmacy',name:'صيدلية تجريبية',repId:'NE-01',area:'منطقة فعلية',notes:'Source note',sourceSample:'Actual sample detail'};
 const imported=parseImport(JSON.stringify([entity]),'entities',d);assert.equal(imported.errors.length,0);assert.equal(imported.records[0].phone,'');assert.equal(imported.records[0].bestTime,'');assert.equal(imported.records[0].frequency,null);assert.equal(imported.records[0].segment,'');assert.equal(imported.records[0].notes,'Source note');assert.equal(imported.records[0].sourceSample,'Actual sample detail');await commitImport(c,imported);
 assert.equal(parseImport(JSON.stringify([{...entity,phone:'bogus'}]),'entities',d).errors.length,1);
 assert.equal(parseImport(JSON.stringify([{...entity,frequency:'bogus'}]),'entities',d).errors.length,1);
 assert.equal(parseImport('id,name\nNE-01,Wrong Name','repSlots',d,c.sets.repSlots).errors.length,1);
 c.sets.users.push({role:'mr',repId:'NE-01',person:'Fixture A',email:'fixture@invalid.test',active:true});c.sets.repSlots[0].email='fixture@invalid.test';const bound=await loadLiveDataset(c);assert.equal(bound.reps.filter(r=>r.id==='NE-01').length,1);assert.equal(bound.reps.find(r=>r.id==='NE-01').name,'Fixture A');
});
test('link duplicate pharmacy names without deleting source or affecting coverage',async()=>{
 const a={id:'a',name:'صيدلية النور',type:'pharmacy',repId:'NE-01',area:'Amman',notes:'First source'},b={id:'b',name:'النور',type:'pharmacy',repId:'NE-01',area:'Amman',notes:'Second source',phone:'0791234567'};
 const c=stub(owner,{users:fixtures.users,repSlots:[],products:[],entities:[a,b],sales:[],orders:[],visits:[],forecasts:[],gifts:[],targets:[]});
 c.transaction=async f=>{const writes=[];const out=await f({get:async(k,id)=>structuredClone(c.sets[k].find(r=>r.id===id)),put:(k,id,r)=>writes.push([k,id,r])});for(const [k,id,r] of writes)c.sets[k][c.sets[k].findIndex(x=>x.id===id)]=r;return out;};
 const d=await loadLiveDataset(c);const p=parseImport('id,canonicalId\nb,a','entityAliases',d);assert.equal(p.errors.length,0);assert.equal(p.records.length,1);
 c.sets.orders.push({customerId:'b'});await assert.rejects(()=>commitImport(c,p),/historical migration/);c.sets.orders=[];
 assert.equal(await commitImport(c,p),1);assert.equal(c.sets.entities.length,2);assert.equal(c.sets.entities[1].aliasOf,'a');assert.equal(c.sets.entities[1].active,false);assert.equal(c.sets.entities[1].notes,'Second source');assert.equal(c.sets.entities[0].aliasDetails[0].phone,'0791234567');
 const after=await loadLiveDataset(c);assert.equal(after.customers.length,1);assert.equal(after.allEntities.length,2);assert.equal(parseImport('id,canonicalId\nb,a','entityAliases',after).skip,1);assert.equal(await commitImport(c,p),0);
});

test('retired email does not duplicate representative and replacement retains employee key before sign-in',async()=>{
 const c=stub({...owner,uid:'owner-uid'});
 c.sets.users=[
  {role:'mr',repId:'NE-01',person:'Fixture',email:'old@invalid.test',uid:'original-uid',active:false,deleted:true,replacedBy:'new@invalid.test'},
  {role:'mr',repId:'NE-01',person:'Fixture',email:'new@invalid.test',employeeUid:'original-uid',active:true,deleted:false,replacesEmail:'old@invalid.test'}
 ];
 c.sets.repSlots=[{id:'NE-01',repId:'NE-01',email:'new@invalid.test'}];
 c.sets.sales=[{id:'s',date:'2026-12-28',value:10,units:1,productId:'p',customerId:'c',repId:'NE-01'}];
 const d=await loadLiveDataset(c);
 assert.equal(d.reps.filter(r=>r.id==='NE-01').length,1);assert.equal(d.reps.find(r=>r.id==='NE-01').active,true);
 assert.equal(d.peopleProfiles.filter(p=>p.employeeUid==='original-uid').length,1);assert.equal(d.peopleProfiles.find(p=>p.employeeUid==='original-uid').active,true);
 assert.equal(d.rows.length,1);assert.equal(createAnalytics(d).query('country',{year:2026,period:'FULL'}).kpis.net,10);
});
