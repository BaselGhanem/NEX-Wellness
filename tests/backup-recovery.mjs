import test from 'node:test';import assert from 'node:assert/strict';
import {COLLECTIONS,createBackup,validateBackup,recoveryDiff} from '../nex-backup.mjs';
const db=Object.fromEntries(COLLECTIONS.map(c=>[c,[]]));
db.products=[{id:'A',price:2,name:'Test'}];db.users=[{id:'worker@example.test',uid:'test-uid',role:'mr',email:'worker@example.test'}];
function cloud(role='country',email='baselghanem21@gmail.com'){return {isLive:()=>true,identity:()=>({uid:'owner-uid',role,email}),backupList:async c=>structuredClone(db[c].map(r=>({id:r.id,data:r}))),put:()=>{throw Error('Must not write');},transaction:()=>{throw Error('Must not write');}}}
test('owner export all approved collections, verify and compare without any writes',async()=>{const c=cloud(),b=await createBackup(c);assert.equal(b.manifest.counts.products,1);await validateBackup(JSON.stringify(b));const diff=await recoveryDiff(c,b);assert.equal(diff.identical,true);assert.equal(b.records.users[0].data.uid,'test-uid');assert.throws(()=>JSON.parse('{'));});
test('reject unknown users, demo, duplicate rows and corrupted checksum',async()=>{
 await assert.rejects(()=>createBackup(cloud('mr')),/Only/);
 await assert.rejects(()=>createBackup(cloud('country','other@example.test')),/Only/);
 const c=cloud(),b=await createBackup(c),changed=structuredClone(b);changed.records.products[0].data.price=5;await assert.rejects(()=>validateBackup(changed),/Checksum/);
 changed.records.products.push(changed.records.products[0]);await assert.rejects(()=>validateBackup(changed),/duplicate/);
});
test('read-only comparison finds missing, changed and extra documents',async()=>{const c=cloud(),b=await createBackup(c);try{db.products=[{id:'A',price:4},{id:'B',price:3}];db.users=[];const d=await recoveryDiff(c,b);assert.equal(d.identical,false);assert.deepEqual(d.summary.find(x=>x.collection==='products'),{collection:'products',same:0,missing:0,changed:1,extra:1});assert.equal(d.summary.find(x=>x.collection==='users').missing,1);}finally{db.products=b.records.products.map(r=>r.data);db.users=b.records.users.map(r=>r.data);}});
test('refuse changing snapshots, no partial backup',async()=>{let calls=0;const c={...cloud(),backupList:async k=>k==='products'?[{id:'A',data:{price:++calls}}]:[]};await assert.rejects(()=>createBackup(c),/Data changed/);});
test('legacy v2 backup can be verified but cannot claim archive coverage',async()=>{
 const {createHash}=await import('node:crypto');const c=cloud(),b=await createBackup(c);
 const canon=x=>Array.isArray(x)?'['+x.map(canon).join(',')+']':x&&typeof x==='object'?'{'+Object.keys(x).sort().map(k=>JSON.stringify(k)+':'+canon(x[k])).join(',')+'}':JSON.stringify(x);
 b.manifest.format='nex-live-recovery-v2';b.manifest.collections=b.manifest.collections.filter(x=>!['orderCounters','migrationReview','financeDocuments','financeDocumentFiles','fieldPlans'].includes(x));for(const key of ['orderCounters','migrationReview','financeDocuments','financeDocumentFiles','fieldPlans']){delete b.manifest.counts[key];delete b.records[key];}
 b.sha256=createHash('sha256').update(canon({manifest:b.manifest,records:b.records})).digest('hex');await validateBackup(b);
 const d=await recoveryDiff(c,b);assert.deepEqual(d.notCovered,['fieldPlans','orderCounters','financeDocuments','financeDocumentFiles','migrationReview']);
});
