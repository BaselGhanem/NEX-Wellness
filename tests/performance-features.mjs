import test from 'node:test';
import assert from 'node:assert/strict';
import {recordForecast,recordTarget,repMetrics,forecastPharmacies,forecastRegistrationArea} from '../nex-performance.mjs';
import {applyOrderAs,orderRows,orderTotal,stockRows} from '../order-model.mjs';
const m='2026-12',data={customers:[{id:'ph',name:'Pharmacy',repId:'r1',area:'Amman',governorate:'Amman'}],reps:[{id:'r1',name:'Rep 1'},{id:'r2',name:'Rep 2'}],products:[{id:'p',name:'Product',price:4.11}],salesRows:[{repId:'r1',date:'2026-12-01',value:100},{repId:'r1',date:'2026-12-02',value:-15}]};
test('forecast is scoped and deduplicated; sales and visit targets are distinct',()=>{
 const rep={...data,role:'mr',rep:'r1'},gm={...data,role:'country'},row={month:m,forecastArea:JSON.stringify(['Amman','Amman']),customerId:'ph',productId:'p',qty:'6'};
 assert.throws(()=>recordForecast([],row,{...rep,rep:'r2'}));
 const f=recordForecast(recordForecast([],row,rep),{...row,qty:'8'},rep);
 assert.equal(f.length,1);
 assert.throws(()=>recordTarget([],{month:m,rep:'r1',sales:'200',visits:'10'},rep));
 const t=recordTarget([],{month:m,rep:'r1',sales:'200',visits:'10'},gm);
 const [x]=repMetrics(rep,[{rep:'r1',date:'2026-12-01'},{rep:'r1',date:'2026-12-02',sample:true}],f,t,m);
 assert.deepEqual([x.sales,x.visits,x.forecast,x.target.sales,x.target.visits],[85000,1,8,200000,10]);
});
test('online orders share inventory and can only post once under the GM',()=>{
 const s={next:1,orders:[]},c={type:'online-create',source:'instagram',recipient:'Fixture Buyer',reference:'I-01',lines:[{productId:'p',qty:2}],payment:'cash'},at='2026-12-19T09:00:00Z';
 assert.throws(()=>applyOrderAs(s,c,'mr',data,at));
 const z=applyOrderAs(s,c,'supervisor',data,at);
 assert.equal(z.order.status,'commercial');assert.equal(stockRows(z.state,data)[0].reserved,2);
 assert.throws(()=>applyOrderAs(z.state,c,'supervisor',data,at));
 const parallel=applyOrderAs(z.state,{...c,source:'website',id:z.order.id},'supervisor',data,at);
 assert.equal(parallel.state.orders.length,2);assert.notEqual(parallel.order.id,z.order.id);assert.equal(parallel.state.orders.find(o=>o.id===z.order.id).source,'instagram');
 const ok={type:'online-approve',id:z.order.id,version:z.order.version};
 assert.throws(()=>applyOrderAs(z.state,ok,'supervisor',data,at));
 const done=applyOrderAs(z.state,ok,'country',data,at);
 assert.equal(stockRows(done.state,data)[0].issued,2);assert.equal(stockRows(done.state,data)[0].reserved,0);
 assert.equal(orderTotal(done.order),8220);assert.equal(done.order.postedDate,'2026-12-19');assert.equal(orderRows(done.state).length,0);
 assert.throws(()=>applyOrderAs(done.state,ok,'country',data,at));
 const another=applyOrderAs(done.state,{...c,source:'website'},'supervisor',data,at);
 const denied=applyOrderAs(another.state,{type:'online-reject',id:another.order.id,version:1,reason:'test cancellation'},'country',data,at);
 assert.equal(stockRows(denied.state,data)[0].reserved,0);
});

test('forecast requires a matching assigned area and accepts a no-sale pharmacy',()=>{
 const area=JSON.stringify(['Amman','Empty territory']),c={...data,role:'mr',rep:'r1',territoryAreas:{r1:[{id:'Amman / Empty territory',area:'Empty territory',governorate:'Amman',name:'Empty territory'}]},customers:[...data.customers,{id:'prospect',name:'Prospect',repId:'r1',area:'Empty territory',governorate:'Amman'},{id:'sameName',name:'Prospect',repId:'r1',area:'Amman',governorate:'Amman'},{id:'foreign',name:'Foreign',repId:'r2',area:'Empty territory',governorate:'Amman'},{id:'alias',name:'Alias',repId:'r1',area:'Empty territory',governorate:'Amman',aliasOf:'prospect'},{id:'inactive',name:'Inactive',repId:'r1',area:'Empty territory',governorate:'Amman',active:false}]};
 const x={month:m,forecastArea:area,customerId:'prospect',productId:'p',qty:'5'};
 assert.deepEqual(forecastPharmacies(c,area).map(x=>x.id),['prospect']);
 assert.deepEqual(forecastPharmacies(c,JSON.stringify(['Amman','Amman'])).map(x=>x.id).sort(),['ph','sameName']);
 assert.equal(forecastRegistrationArea(c,area).id,'Amman / Empty territory');
 assert.equal(recordForecast([],x,c)[0].qty,5);
 assert.throws(()=>recordForecast([],{...x,forecastArea:''},c));
 assert.throws(()=>recordForecast([],{...x,customerId:'foreign'},c));
 assert.throws(()=>recordForecast([],{...x,customerId:'ph'},c));
});
