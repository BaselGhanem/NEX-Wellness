import {test} from 'node:test';
import assert from 'node:assert/strict';
import {generateDataset} from '../data.mjs';
import {createAnalytics} from '../analytics.mjs';
import {applyOrder,orderRows,orderTotal,exampleOrders,DEMO_DATE} from '../order-model.mjs';
const data=generateDataset(), at='2026-12-15T08:00:00Z';
const draft={type:'create',actor:'draft',customerId:data.customers[0].id,lines:[{productId:'glow',qty:12},{productId:'eye',qty:7}]};
test('approvals, resubmission and exactly-once sale in existing analytics',()=>{
 const base=exampleOrders(data);
 assert.equal(base.orders.length,12); assert.equal(orderRows(base).length,0);
 let r=applyOrder(base,draft,data,at);
 const doIt=(type,actor=r.order.status,reason='')=>r=applyOrder(r.state,{type,id:r.order.id,version:r.order.version,actor,reason},data,at);
 const id=r.order.id;
 assert.throws(()=>doIt('post','desk'));
 assert.equal(doIt('submit').order.status,'supervisor');
 assert.throws(()=>doIt('approve','finance'));
 assert.throws(()=>doIt('return'));
 assert.equal(doIt('approve').order.status,'commercial');
 assert.equal(doIt('return','commercial','Clarify campaign').order.status,'supervisor');
 assert.equal(doIt('approve').order.status,'commercial');
 assert.equal(doIt('approve').order.status,'finance');
 assert.equal(orderRows(r.state).length,0);
 const finance=r;
 assert.equal(doIt('post').order.status,'posted');
 assert.equal(r.order.postedDate,DEMO_DATE);
 assert.throws(()=>doIt('post'));
 assert.throws(()=>applyOrder(r.state,{type:'post',actor:'finance',id,version:finance.order.version},data,at),/another tab/);
 const more=orderRows(r.state);
 assert.equal(more.length,2);
 assert.equal(Math.round(more.reduce((n,x)=>n+x.value,0)*1000),orderTotal(r.order));
 const f={year:2026,period:'YTD'};
 const old=query(data,'country',f),updated=query({...data,rows:[...data.rows,...more]},'country',f);
 assert.equal(updated.kpis.transactions-old.kpis.transactions,2);
 assert.equal(Math.round((updated.kpis.net-old.kpis.net)*1000),orderTotal(r.order));
 const filtered=query({...data,rows:[...data.rows,...more]},'country',{...f,orderRef:id});
 assert.equal(filtered.movementStats().count,2);
 assert.deepEqual([...filtered.movementRows()].map(l=>l.orderRef),[id,id]);
 assert.equal(query({...data,rows:[...data.rows,...more]},'mr',{...f,orderRef:id}).kpis.transactions,2);
});
const query=(data,role,params)=>createAnalytics(data).query(role,params);
test('invalid lines, tampered input and terminal rejection are handled',()=>{
 const state=exampleOrders(data);
 for(const lines of [[],[{productId:'glow',qty:0}],[{productId:'eye',qty:1.5}],[{productId:'fake',qty:2}],[{productId:'eye',qty:2},{productId:'eye',qty:1}]]){
   assert.throws(()=>applyOrder(state,{...draft,lines},data,at));
 }
 const r=applyOrder(state,{...draft,lines:[{productId:'cream',qty:2,priceFils:1}],repId:'forged'},data,at);
 assert.equal(r.order.repId,data.customers[0].repId);
 assert.equal(r.order.lines[0].priceFils,15100);
 const rejected=state.orders.find(o=>o.status==='rejected');
 assert.throws(()=>applyOrder(state,{type:'submit',id:rejected.id,version:rejected.version,actor:'draft'},data,at));
});

const {applyOrderAs,orderVisible,availableBuyers}=await import('../order-model.mjs');
test('session role, district and account ownership constrain visible orders and writes',()=>{
 const s=exampleOrders(data), first=s.orders.find(o=>o.id==='NW-1001'), distant=s.orders.find(o=>o.id==='NW-1012');
 assert.equal(availableBuyers('mr',data).length,160);
 assert.ok(orderVisible('mr',first,data));
 assert.ok(orderVisible('supervisor',first,data));
 assert.ok(!orderVisible('mr',distant,data));
 assert.ok(orderVisible('supervisor',distant,data));
 assert.ok(!orderVisible('serums',first,data));
 assert.ok(!orderVisible('finance',first,data));
 assert.ok(!orderVisible('desk',first,data));
 assert.throws(()=>applyOrderAs(s,{...draft,customerId:'NX-0161'},'mr',data,at),/not assigned/);
 assert.throws(()=>applyOrderAs(s,{type:'approve',actor:'supervisor',id:first.id,version:first.version},'mr',data,at));
 assert.throws(()=>applyOrderAs(s,{type:'approve',actor:'supervisor',id:distant.id,version:distant.version},'mr',data,at),/outside/);
 const approved=applyOrderAs(s,{type:'approve',actor:'desk',id:first.id,version:first.version},'supervisor',data,at).order;
 assert.equal(approved.status,'commercial');assert.equal(approved.history.at(-1).role,'supervisor');
});

const {normalizeOrderState}=await import('../order-model.mjs');
test('migration preserves audit and posts legacy desk orders exactly once under Finance',()=>{
 const base=exampleOrders(data), prev=base.orders.find(x=>x.status==='finance');
 const legacy={...base,orders:[...base.orders.filter(x=>x.id!==prev.id),{...prev,repId:'NE-15',status:'desk'}]};
 const s=normalizeOrderState(legacy,data), item=s.orders.find(x=>x.id===prev.id);
 assert.equal(item.status,'finance');
 assert.equal(item.repId,data.customers.find(x=>x.id===item.customerId).repId);
 assert.equal(item.history.length,prev.history.length);
 const done=applyOrderAs(s,{id:item.id,version:item.version,type:'post'},'finance',data,at);
 assert.equal(done.order.status,'posted');
 assert.equal(normalizeOrderState(done.state,data).orders.find(x=>x.id===item.id).status,'posted');
 assert.equal(orderRows(done.state).length,item.lines.length);
});
