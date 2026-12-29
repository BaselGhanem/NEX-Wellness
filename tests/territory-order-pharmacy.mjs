import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createOrderPharmacy,territoryGroups,transferTerritory,updateMasterFields} from '../nex-live-data.mjs';
import {liveTransition} from '../live-orders.mjs';
const rep={role:'mr',repId:'NE-01',rep:'NE-01',person:'Rep',uid:'r'};
const supervisor={role:'supervisor',permissions:{accounts:'edit'}};
const gm={role:'country'};
const reps=[{id:'NE-01',active:true},{id:'NE-02',active:true}];
const existing={id:'P1',type:'pharmacy',name:'Existing pharmacy',area:'Amman',governorate:'Amman',repId:'NE-01',rep:'NE-01',sourceStatus:'original'};
const doctor={...existing,id:'D1',type:'doctor',name:'Existing doctor'};
const other={...existing,id:'P2',rep:'NE-02',repId:'NE-02'};
const dataset={reps,entities:[existing,doctor,other],customers:[existing,other],products:[{id:'SKU',price:5,active:true}]};
const mock=actor=>{const rows=new Map(dataset.entities.map(x=>[x.id,{...x}]));const writes=[];
 return {rows,writes,identity:()=>actor,create:async(c,id,row)=>{assert.equal(c,'entities');assert(!rows.has(id));rows.set(id,row);writes.push([c,id,row])},transaction:async fn=>fn({get:async(c,id)=>rows.get(id),put:(c,id,row)=>{rows.set(id,row);writes.push([c,id,row]);}})};};
test('new pharmacy immediately usable for a live draft without any visit, no other collection touched',async()=>{
 const c=mock(rep),row=await createOrderPharmacy(c,{name:'New pharmacy',area:'Amman / Amman'},dataset,{id:()=> 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee'});
 assert.equal(row.repId,'NE-01');assert.equal(row.type,'pharmacy');assert.equal(row.frequency,null);assert.deepEqual(c.writes.map(x=>x[0]),['entities']);
 const draft=liveTransition(null,{type:'create',customerId:row.id,lines:[{productId:'SKU',qty:2,bonus:0}],payment:'cash'},rep,{...dataset,customers:[...dataset.customers,row]},'2026-12-29T15:00:00Z','ORDER-1');
 assert.equal(draft.customerId,row.id);assert.equal(draft.status,'draft');
 await assert.rejects(createOrderPharmacy(mock({...rep,entityEditEnabled:false}),{name:'Another new',area:'Amman / Amman'},dataset),/disabled/);
 await assert.rejects(createOrderPharmacy(c,{name:'Existing pharmacy',area:'Amman / Amman'},dataset),/already exists/);
});
test('territory transfer only moves matching active clients; no history writes; roles enforced',async()=>{
 let c=mock(supervisor);const g=territoryGroups(dataset.entities).find(x=>x.repId==='NE-01');assert.equal(g.rows.length,2);
 assert.equal(await transferTerritory(c,g,'NE-02',reps),2);
 assert.equal(c.rows.get('P1').repId,'NE-02');assert.equal(c.rows.get('D1').repId,'NE-02');assert.equal(c.rows.get('P2').id,'P2');assert.equal(c.rows.get('P1').sourceStatus,'original');assert(c.writes.every(x=>x[0]==='entities'));
 await assert.rejects(transferTerritory(mock({...supervisor,permissions:{accounts:'view'}}),g,'NE-02',reps),/Manager directory edit access/);
 await assert.rejects(transferTerritory(mock(rep),g,'NE-02',reps),/Manager directory edit access/);
 await assert.rejects(transferTerritory(c,g,'NE-02',reps),/assignment changed/);
});
test('GM and supervisor can correct assigned area without changing historical IDs',async()=>{
 for(const actor of [gm,supervisor]){const c=mock(actor);await updateMasterFields(c,'entities','P1',{area:'Amman',governorate:'Amman'},{area:'Sahab',governorate:'Amman'});assert.equal(c.rows.get('P1').area,'Sahab');assert.equal(c.rows.get('P1').sourceStatus,'original');assert.equal(c.rows.get('P1').repId,'NE-01');}
 await assert.rejects(updateMasterFields(mock({...supervisor,permissions:{accounts:'view'}}),'entities','P1',{area:'Amman'},{area:'Sahab'}),/edit access/);
});
