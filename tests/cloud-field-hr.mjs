import test from 'node:test';
import assert from 'node:assert/strict';
import { readLocal, writeLocal, loadShared, putShared } from '../nex-field.mjs';
import { saveVisit } from '../nex-crm.mjs';
import { makeLeaveBalance, leaveBalance } from '../nex-people.mjs';
test('live shared records never use client-local business storage; scope and failure guards',async()=>{
 const writes=[],reads=[];let who={uid:'U1',rep:'NE-01',role:'mr'};
 globalThis.NexCloud={isLive:()=>true,identity:()=>who,list:async(c,o)=>{reads.push([c,o]);return [{id:'old',repId:'NE-01'}]},put:async(c,id,r)=>{writes.push([c,id,r]);if(id==='bad')throw Error('denied')}};
 const forbidden={getItem(){throw Error('local read')},setItem(){throw Error('local write')}};
 try{
  const key='nex-wellness.gifts.v1';
  assert.deepEqual(readLocal(key,forbidden),[]);
  await loadShared(key);assert.deepEqual(reads[0],['gifts',{ownerField:'repId',ownerValue:'NE-01'}]);
  await putShared(key,{id:'new',repId:'NE-01'});assert.equal(readLocal(key,forbidden).length,2);
  await assert.rejects(()=>putShared(key,{id:'bad'}),/denied/);assert.equal(readLocal(key,forbidden).length,2);
  assert.throws(()=>writeLocal(key,[],forbidden),/individually/);
  who={uid:'U2',rep:'NE-02',role:'rep2'};assert.deepEqual(readLocal(key,forbidden),[]);
  await loadShared('nex-wellness.payroll.v1');assert.equal(reads.at(-1)[1].ownerValue,'U2');
  assert.throws(()=>saveVisit({type:'doctor',customerId:'visit-site-NE-02-doctor',date:'2026-01-01'},{role:'rep2',rep:'NE-02'},{buildOnly:true,id:()=> 'x'}),/destination/);
 }finally{delete globalThis.NexCloud;}
});
test('leave entitlement counts calendar dates in selected year and rejects insufficient allowance',()=>{
 const rows=[{employee:'u1',type:'Annual',status:'approved',from:'2025-12-31',to:'2026-01-02'}];
 const c={role:'country',profiles:[{id:'u1'}]};
 assert.equal(leaveBalance(rows,'u1','2026','Annual'),2);
 assert.throws(()=>makeLeaveBalance({employee:'u1',year:'2026',type:'Annual',entitledDays:'1'},c,rows),/less/);
 assert.equal(makeLeaveBalance({employee:'u1',year:'2026',type:'Annual',entitledDays:'12'},c,rows).entitledDays,12);
});
