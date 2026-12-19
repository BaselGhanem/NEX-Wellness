import test from 'node:test';
import assert from 'node:assert/strict';
import {areaOptions,directoryRows,readFoundation,updateFoundation,visibleDirectory} from '../nex-foundation.mjs';
import {applyOrderAs,normalizeOrderState} from '../order-model.mjs';
import {saveVisit} from '../nex-crm.mjs';
const data={reps:[{id:'NE-01',name:'Zaid',supervisor:'NEX Commercial'},{id:'NE-02',name:'Aseel',supervisor:'NEX Commercial'}],roles:[{id:'mr',repId:'NE-01'},{id:'rep2',repId:'NE-02'},{id:'supervisor',supervisor:'NEX Commercial'},{id:'country'}],products:[{id:'sku',name:'Test SKU',price:3.410}],customers:[]};
const legacy=[{id:'legacy',name:'Test legacy',area:'Amman',repId:'NE-01'}];
const ZA={role:'mr',rep:'NE-01',person:'Zaid',...data,legacy}, AS={...ZA,role:'rep2',rep:'NE-02',person:'Aseel'}, SUP={...ZA,rep:null,role:'supervisor'}, GM={...ZA,rep:null,role:'country',profiles:[{id:'mr',person:'Zaid'}]};
const input={type:'add',entityType:'pharmacy',name:'صيدلية الاختبار',area:areaOptions[0].id,contact:'Sample Contact',phone:'0790000000',bestTime:'09:30',frequency:'2',interval:'month'};
const env={id:()=> 'test',at:'2026-12-19T10:00:00Z'};
const blank=()=>readFoundation({getItem:()=>null});
test('entities available immediately and assigned only to their representative',()=>{
 const b=blank();
 for(const entityType of ['pharmacy','doctor','warehouse','center']){
  const next=updateFoundation(b,{...input,entityType,repId:'NE-02'},ZA,env),r=next.entities[0];
  assert.equal(r.type,entityType);assert.equal(r.repId,'NE-01');assert.equal(r.frequency,2);assert.equal(r.bestTime,'09:30');assert.equal(r.status,undefined);
  assert.equal(visibleDirectory(directoryRows(next,legacy),ZA).length,2);
  assert.equal(visibleDirectory(directoryRows(next,legacy),AS).length,0);
  assert.equal(visibleDirectory(directoryRows(next,legacy),SUP).length,2);
  assert.throws(()=>updateFoundation(next,{...input,entityType},ZA,env),/already exists/);
 }
 assert.throws(()=>updateFoundation(b,{...input,area:'freehand'},ZA,env),/Complete/);
 assert.throws(()=>updateFoundation(b,input,SUP,env),/Only a representative/);
});
test('supervisor can reassign existing and new entities; doctors and warehouses can be visited',()=>{
 let next=updateFoundation(blank(),{...input,entityType:'doctor'},ZA,env);
 next=updateFoundation(next,{type:'add',...input,entityType:'warehouse',name:'مستودع الاختبار'},ZA,{...env,id:()=> 'warehouse'});
 assert.throws(()=>updateFoundation(next,{type:'assign',id:'NX-ENTITY-test',repId:'NE-02'},ZA,env),/Only a supervisor/);
 next=updateFoundation(next,{type:'assign',id:'NX-ENTITY-test',repId:'NE-02'},SUP,env);
 const entities=directoryRows(next,legacy);
 assert.equal(visibleDirectory(entities,AS)[0].id,'NX-ENTITY-test');
 const kv=new Map(), storage={getItem:k=>kv.get(k),setItem:(k,v)=>kv.set(k,v)};
 const visit={customerId:'NX-ENTITY-test',type:'doctor',date:'2026-12-18',objective:'Routine follow-up',outcome:'Completed'};
 const config={storage,now:new Date(env.at),id:env.id};
 assert.throws(()=>saveVisit(visit,{...ZA,entities},config),/valid destination/);
 assert.equal(saveVisit(visit,{...AS,entities},config).customerName,input.name);
 assert.equal(saveVisit({...visit,type:'warehouse',customerId:'NX-ENTITY-warehouse'},{...ZA,entities},config).type,'warehouse');
 assert.equal(directoryRows(updateFoundation(next,{type:'assign',id:'legacy',repId:'NE-02'},GM,env),legacy)[0].repId,'NE-02');
});
test('price snapshots, team approvals and profile permissions remain intact',()=>{
 let s=updateFoundation(blank(),input,ZA,env);
 const merged={...data,customers:directoryRows(s)};
 const cmd={type:'create',customerId:'NX-ENTITY-test',lines:[{productId:'sku',qty:2,bonus:1}],payment:'cash'};
 const a=applyOrderAs({orders:[],next:1},cmd,'mr',merged,env.at);
 const patch={type:'price',id:'sku',value:'4.125'};
 assert.throws(()=>updateFoundation(s,patch,ZA,env),/Only a supervisor/);
 s=updateFoundation(s,patch,SUP,env);assert.equal(s.prices.sku,4125);
 const repriced={...merged,products:[{...merged.products[0],price:s.prices.sku/1000}]};
 const b=applyOrderAs(a.state,cmd,'mr',repriced,env.at);
 assert.equal(a.order.lines[0].priceFils,3410);assert.equal(b.order.lines[0].priceFils,4125);
 const action=(x,type,role)=>applyOrderAs(x.state,{type,id:a.order.id,version:x.state.orders.find(o=>o.id===a.order.id).version},role,repriced,env.at);
 assert.throws(()=>action(b,'approve','country'));
 const sent=action(b,'submit','mr'),review=action(sent,'approve','supervisor'),posted=action(review,'approve','country');
 assert.equal(posted.order.status,'posted');assert.equal(posted.order.lines[0].priceFils,3410);
 assert.equal(normalizeOrderState(posted.state,repriced).orders.find(o=>o.id===a.order.id).lines[0].priceFils,3410);
 assert.throws(()=>updateFoundation(s,{type:'profile',id:'mr',name:'Zaid new'},SUP,env),/Only the GM/);
 assert.equal(updateFoundation(s,{type:'profile',id:'mr',name:'Zaid new'},GM,env).profiles.mr,'Zaid new');
});
