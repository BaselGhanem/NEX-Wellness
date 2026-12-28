import test from 'node:test';import assert from 'node:assert/strict';
import {makeArchivePlan,saveArchive,ARCHIVE} from '../nex-migration-review.mjs';
const row={id:'NX-ARCH-0123456789abcdef0123',kind:'trade-order',sourceFile:'fixture.xlsx',sourceSheet:'Orders',sourceRow:'2',data:{name:'صيدلية تجريبية',units:'2'}};
test('source archive preserves Arabic, no posting, duplicate prevention, conflicts, wrong roles',async()=>{
 const db=new Map(),cloud={isLive:()=>true,actualOwner:()=>true,identity:()=>({role:'country',uid:'fixture',email:'baselghanem21@gmail.com'}),transaction:async fn=>fn({get:async(c,id)=>{assert.equal(c,ARCHIVE);return db.get(id)},put:(c,id,r)=>{assert.equal(c,ARCHIVE);db.set(id,r)}})};
 const plan=makeArchivePlan(JSON.stringify([row]));assert.equal(plan.records.length,1);assert.equal(await saveArchive(cloud,plan),1);
 assert.equal(await saveArchive(cloud,plan),0);assert.equal(JSON.parse(db.get(row.id).payload).name,row.data.name);
 assert.equal(makeArchivePlan(JSON.stringify([row]),[...db.values()]).unchanged,1);
 assert.throws(()=>makeArchivePlan(JSON.stringify([row,row])),/Duplicate/);
 assert.throws(()=>makeArchivePlan(JSON.stringify([{...row,data:{name:'different'}}]),[...db.values()]),/differs/);
 assert.throws(()=>makeArchivePlan(JSON.stringify([{...row,data:{password:'secret'}}])),/sensitive/);
 await assert.rejects(()=>saveArchive({...cloud,identity:()=>({role:'mr',uid:'rep'})},plan),/owner/);
});
