import {test} from 'node:test';
import assert from 'node:assert/strict';
import {liveTransition} from '../live-orders.mjs';
const at='2027-01-02T09:00:00Z',rep={uid:'rep',rep:'NE-01',role:'mr'},sup={uid:'sup',rep:'',role:'supervisor'},gm={uid:'gm',role:'country'},other={uid:'other',rep:'NE-02',role:'rep2'};
const data={products:[{id:'sku',price:10,active:true}],customers:[{id:'ph',repId:'NE-01',type:'pharmacy',active:true},{id:'other',repId:'NE-02',type:'clinic',active:true}]};
const cmd={type:'create',customerId:'ph',lines:[{productId:'sku',qty:2}],payment:'cash',orderDate:'2026-12-31',backdateReason:'Late entry'};
const run=(old,cmd,who)=>liveTransition(old,{...cmd,version:old?.version},who,data,at,'test');
const step=(o,type,who,extra={})=>run(o,{type,...extra},who);
test('rep and both managers can record older orders with correct ownership and the actual recorded audit time',()=>{
 for(const who of [rep,sup,gm]){
  const o=run(null,cmd,who);assert.equal(o.repId,'NE-01');assert.equal(o.createdBy,who.uid);assert.equal(o.orderDate,'2026-12-31');assert.equal(o.history[0].at,at);assert.equal(o.status,'draft');
  assert.equal(step(o,'submit',who).status,'supervisor');
  assert.throws(()=>step(o,'submit',other),/territory/);
  if(who===gm)assert.throws(()=>step(o,'edit',sup),/not editable/);
 }
 assert.throws(()=>run(null,{...cmd,customerId:'other'},rep),/assigned/);
 assert.throws(()=>run(null,cmd,{...sup,permissions:{orders:'view'}}),/cannot create/);
 assert.throws(()=>run(null,{...cmd,orderDate:'2027-01-03'},rep),/valid order date/);
 assert.throws(()=>run(null,{...cmd,orderDate:'2026-02-30'},rep),/valid order date/);
 assert.throws(()=>run(null,{...cmd,backdateReason:''},rep),/reason/);
 assert.equal(run(null,{...cmd,orderDate:undefined,backdateReason:''},rep).orderDate,'2027-01-02');
});
test('past order does not post sales until GM confirms the actual invoice; earlier date requires reason',()=>{
 let o=run(null,cmd,rep);o=step(o,'submit',rep);o=step(o,'approve',sup);o=step(o,'approve',gm);o=step(o,'deliver',gm);
 assert.throws(()=>step(o,'post',sup,{invoiceRef:'I1',invoiceDate:'2026-12-31'}),/invoice/);
 assert.throws(()=>step(o,'post',gm,{invoiceRef:'I1',invoiceDate:'2026-12-30',reason:'late'}),/precede/);
 assert.throws(()=>step(o,'post',gm,{invoiceRef:'I1',invoiceDate:'2026-12-31'}),/reason/);
 assert.throws(()=>step(o,'post',gm,{invoiceRef:'I1',invoiceDate:'2027-01-03',reason:'late'}),/valid invoice/);
 const posted=step(o,'post',gm,{invoiceRef:'I1',invoiceDate:'2026-12-31',reason:'Actual issued invoice'});
 assert.equal(posted.postedDate,'2026-12-31');assert.equal(posted.history.at(-1).at,at);assert.equal(posted.history.at(-1).note,'Actual issued invoice');assert.equal(posted.orderDate,'2026-12-31');
});
