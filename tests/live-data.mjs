import test from 'node:test';
import assert from 'node:assert/strict';
import {loadLiveDataset,parseImport,commitImport} from '../nex-live-data.mjs';
import {createAnalytics} from '../analytics.mjs';
const owner={role:'country',person:'Owner',email:'owner@invalid.test'};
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
 await assert.rejects(()=>commitImport(stub(me),plan),/GM/);
 const c=stub();c.sets.products.push({...plan.records[0],price:7});
 assert.equal(await commitImport(c,plan),0);assert.equal(c.sets.products.at(-1).price,7);
});
