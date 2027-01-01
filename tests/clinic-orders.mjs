import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createOrderPharmacy} from '../nex-live-data.mjs';
import {availableBuyers,validateDraft,orderAccountRows,orderTotal,tradeTaxTotals} from '../order-model.mjs';
import {liveTransition} from '../live-orders.mjs';
import {createLiveOrderDB} from '../live-order-db.mjs';
import {internalOrderSummary} from '../live-operations.mjs';
import {orderNotifications} from '../notifications.mjs';
const rep={role:'mr',rep:'NE-01',repId:'NE-01',uid:'rep-fixture'},supervisor={role:'supervisor',uid:'supervisor-fixture'},owner={role:'country',uid:'owner-fixture'};
const make=(id,type,repId='NE-01',extra={})=>({id,type,repId,rep:repId,name:id,area:'Amman',governorate:'Amman',active:true,...extra});
const entities=[make('Pharmacy','pharmacy'),make('Legacy clinic','doctor'),make('Clinic','clinic'),make('Center','center'),make('Other clinic','doctor','NE-02'),make('Warehouse','warehouse'),make('Disabled','clinic','NE-01',{active:false}),make('Alias','clinic','NE-01',{aliasOf:'Clinic'})];
const dataset={live:true,customers:[entities[0]],entities,repId:'NE-01',reps:[{id:'NE-01',supervisor:'Team',active:true},{id:'NE-02',supervisor:'Team',active:true}],roles:[{id:'mr',repId:'NE-01'},{id:'rep2',repId:'NE-02'},{id:'supervisor',supervisor:'Team'}],products:[{id:'SKU',name:'Fixture SKU',price:2.5,active:true}]};
const cmd=customerId=>({type:'create',customerId,lines:[{productId:'SKU',qty:2,bonus:1}],payment:'cash'});
const at='2027-01-01T00:00:00Z';
test('trade selectors include assigned pharmacy, doctor / clinic and center only; do not alter pharmacy analytics',()=>{
 assert.deepEqual(availableBuyers('mr',dataset).map(c=>c.id),['Pharmacy','Legacy clinic','Clinic','Center']);
 assert.deepEqual(availableBuyers('rep2',dataset).map(c=>c.id),['Other clinic']);
 assert.deepEqual(dataset.customers.map(c=>c.id),['Pharmacy']);
 assert(orderAccountRows(dataset).some(x=>x.id==='Clinic'));
 for(const id of ['Pharmacy','Legacy clinic','Clinic','Center']){
  const order=liveTransition(null,cmd(id),rep,dataset,at,'O-'+id);
  assert.equal(order.customerId,id);assert.equal(order.repId,'NE-01');
  assert.equal(order.status,'draft');assert.equal(orderNotifications({orders:[{...order,status:'posted'}]},dataset,'mr')[0].pharmacy,id);
 }
 for(const id of ['Other clinic','Warehouse','Disabled','Alias','Missing','ONLINE'])
  assert.throws(()=>liveTransition(null,cmd(id),rep,dataset,at,'O-bad'),/active pharmacy or clinic|not assigned/);
 const clinicDraft=liveTransition(null,cmd('Clinic'),rep,dataset,at,'O-clinic');
 assert.throws(()=>liveTransition(clinicDraft,{type:'submit',version:1},rep,{...dataset,entities:entities.map(x=>x.id==='Clinic'?{...x,repId:'NE-02'}:x)},at,'O-clinic'),/no longer assigned/);
});
test('inline creation preserves scope, toggle and existing clinic identity, no visit generated',async()=>{
 const writes=[],cloud={identity:()=>rep,previewing:()=>false,create:async(c,id,row)=>writes.push({c,id,row})};
 const data={...dataset,territoryAreas:{'NE-01':[{id:'Amman / Amman',area:'Amman',governorate:'Amman'}]}};
 const row=await createOrderPharmacy(cloud,{entityType:'clinic',name:'New clinic',area:'Amman / Amman'},data,{id:()=> 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee'});
 assert.equal(row.type,'clinic');assert.equal(row.repId,'NE-01');assert.equal(row.area,'Amman');
 assert.deepEqual(writes.map(x=>x.c),['entities']);
 assert.equal(liveTransition(null,cmd(row.id),rep,{...data,entities:[...entities,row]},at,'O-new').customerId,row.id);
 await assert.rejects(createOrderPharmacy(cloud,{entityType:'clinic',name:'Another clinic',area:'Irbid / Irbid'},data),/Complete the entity/);
 await assert.rejects(createOrderPharmacy({...cloud,identity:()=>({...rep,entityEditEnabled:false})},{entityType:'clinic',name:'New clinic',area:'Amman / Amman'},data),/disabled/);
 await assert.rejects(createOrderPharmacy(cloud,{entityType:'warehouse',name:'New warehouse',area:'Amman / Amman'},data),/Choose Pharmacy or Clinic/);
});
test('clinic order follows real reservation/delivery/invoice flow and current assignment guard (mock DB)',async()=>{
 let actor=owner;
 const store=new Map([...entities.map(x=>['entities/'+x.id,structuredClone(x)]),['products/SKU',dataset.products[0]]]);
 const cloud={identity:()=>actor,watch:()=>()=>{},list:async(c,opts={})=>[...store].filter(([k,v])=>k.startsWith(c+'/')&&(!opts.ownerField||v[opts.ownerField]===opts.ownerValue)).map(([,v])=>structuredClone(v)),transaction:async fn=>{let writes=[];const result=await fn({get:async(c,i)=>structuredClone(store.get(c+'/'+i)||null),put:(c,i,v)=>writes.push([c+'/'+i,structuredClone(v)])});writes.forEach(([k,v])=>store.set(k,v));return result}};
 const db=createLiveOrderDB(dataset,()=>{},cloud);
 await db.stockCommand({type:'opening',productId:'SKU',lot:'L1',qty:10,costFils:1000,expiry:'2099-01-01'});
 actor=rep;let o=(await db.mutate(cmd('Clinic'))).order;
 const step=async(type,extra={})=>o=(await db.mutate({type,id:o.id,version:o.version,...extra})).order;
 await step('submit');assert.deepEqual((await db.read()).stock,{});
 actor=supervisor;await step('approve');assert.equal(o.status,'commercial');
 actor=owner;store.get('entities/Clinic').repId='NE-02';await assert.rejects(step('approve'),/assignment changed/);store.get('entities/Clinic').repId='NE-01';
 await step('approve');assert.equal(o.status,'approved');await step('deliver');await step('post',{invoiceRef:'CL-INV'});
 assert.equal(o.status,'posted');const sale=store.get('sales/'+o.id+'_SKU');assert.equal(sale.customerId,'Clinic');assert.equal(sale.value,5);assert.equal(sale.bonus,1);assert.equal(store.get('financeAccounts/'+o.id).paidFils,0);
});

test('16% trade tax uses total paid value rounded to whole fils, no bonus charge or historical mutation',()=>{
 const order={id:'CL-1',status:'approved',customerId:'Clinic',lines:[{productId:'SKU',qty:2,bonus:5,priceFils:4999}]};
 assert.equal(orderTotal(order),9998);
 assert.deepEqual(tradeTaxTotals(orderTotal(order)),{subtotalFils:9998,taxFils:1600,totalWithTaxFils:11598});
 assert.deepEqual(tradeTaxTotals(0),{subtotalFils:0,taxFils:0,totalWithTaxFils:0});
 const html=internalOrderSummary(order,dataset);
 assert.match(html,/Original order total before tax/);assert.match(html,/JOD 9.998/);assert.match(html,/Tax \(16%\)/);assert.match(html,/JOD 1.600/);assert.match(html,/JOD 11.598/);assert.match(html,/recorded invoice and payment amounts are unchanged/);
 assert.doesNotMatch(internalOrderSummary({...order,source:'instagram',recipient:'Test buyer'},dataset),/Calculated total incl. tax/);
});
