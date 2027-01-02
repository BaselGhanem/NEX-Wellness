import {test} from 'node:test';import assert from 'node:assert/strict';
import {canChangeEntityType,changeEntityType} from '../nex-live-data.mjs';
const manager={uid:'sup',role:'supervisor',permissions:{accounts:'edit'}};
const row={id:'clinic-1',name:'Arabic Doctor',repId:'NE-01',rep:'NE-01',type:'clinic',active:true,visitAvailability:[{weekday:1,from:'10:00',to:'11:00'}],sourceSample:'legacy',notes:'original'};
const mock=({actor=manager,actual={...row},records={},preview=false,readAllowed=true}={})=>({identity:()=>actor,previewing:()=>preview,readAllowed:()=>readAllowed,list:async c=>records[c]||[],transaction:async fn=>fn({get:async()=>actual,put:(collection,id,value)=>{assert.equal(collection,'entities');assert.equal(id,row.id);Object.assign(actual,value)}}),actual});
test('authorized doctor/clinic correction preserves identity and all history metadata',async()=>{
 const cloud=mock();assert(canChangeEntityType(manager,row));await changeEntityType(cloud,row,'doctor');assert.deepEqual(cloud.actual,{...row,type:'doctor'});
});
test('type corrections deny reps, hidden supervisor, preview, archived or stale records and invalid values',async()=>{
 for(const actor of [{uid:'rep',role:'mr',repId:'NE-01'},{uid:'sup',role:'supervisor',permissions:{accounts:'view'}},{uid:'sup',role:'supervisor',permissions:{accounts:'hidden'}}])await assert.rejects(changeEntityType(mock({actor}),row,'doctor'),/Manager directory edit/);
 await assert.rejects(changeEntityType(mock({preview:true}),row,'doctor'),/Manager directory edit/);
 await assert.rejects(changeEntityType(mock(),row,'bogus'),/valid client type/);
 await assert.rejects(changeEntityType(mock({actual:{...row,type:'center'}}),row,'doctor'),/changed/);
 await assert.rejects(changeEntityType(mock({actual:{...row,active:false}}),row,'doctor'),/changed/);
});
test('crossing pharmacy/warehouse boundaries protects linked financial and forecast records, without fake history',async()=>{
 for(const c of ['orders','sales','forecasts'])await assert.rejects(changeEntityType(mock({records:{[c]:[{customerId:row.id}]}}),row,'pharmacy'),/linked orders/);
 await assert.rejects(changeEntityType(mock({readAllowed:false}),row,'pharmacy'),/linked history cannot be verified/);
 await assert.rejects(changeEntityType(mock(),row,'warehouse'),/Remove weekly visiting hours/);
 const cloud=mock();await changeEntityType(cloud,row,'pharmacy');assert.equal(cloud.actual.type,'pharmacy');
});
