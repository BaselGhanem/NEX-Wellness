// Integration test runs against strictly local, isolated Firestore emulator.
import {createHash} from 'node:crypto';
import test from 'node:test';import assert from 'node:assert/strict';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';import {tmpdir} from 'node:os';import {join} from 'node:path';
import {execFile} from 'node:child_process';import {promisify} from 'node:util';
import {COLLECTIONS,createBackup} from '../nex-backup.mjs';import {options,run,validateReferences} from '../tools/restore-backup.mjs';
const exec=promisify(execFile),fixture=Object.fromEntries(COLLECTIONS.map(c=>[c,[]]));
const add=(c,id,data)=>fixture[c].push({id,data});
add('products','P',{id:'P',price:2,name:'Synthetic item'});
add('users','rep@example.invalid',{email:'rep@example.invalid',person:'QA',uid:'uid-test',active:true,role:'mr',repId:'NE-01'});
add('repSlots','NE-01',{email:'rep@example.invalid',repId:'NE-01'});
add('entities','E',{id:'E',repId:'NE-01',type:'pharmacy'});
add('orders','NW-1',{id:'NW-1',repId:'NE-01',customerId:'E',status:'posted',lines:[{productId:'P',qty:2,bonus:0,priceFils:2000}],invoiceRef:'INV-1'});
add('orderPrivate','NW-1',{orderId:'NW-1',allocations:[{productId:'P',qty:2,costFils:1200}],returns:[]});
add('financeAccounts','NW-1',{orderId:'NW-1',invoiceRef:'INV-1',receivableFils:4000,paidFils:0});
add('invoiceRefs',createHash('sha256').update('inv-1').digest('hex'),{orderId:'NW-1',invoiceRef:'INV-1'});
add('sales','NW-1_P',{id:'NW-1_P',productId:'P',customerId:'E',repId:'NE-01',orderRef:'NW-1',value:4,units:2});
add('inventoryPrivate','P',{productId:'P',reserved:0,batches:[{qty:8,expiry:'2099-01-01'}]});
add('inventory','P',{productId:'P',onHand:8,available:8,reserved:0});
add('inventoryLedger','M1',{productId:'P',kind:'delivered',units:-2,ref:'NW-1'});
add('financeLedger','F1',{kind:'invoice',orderId:'NW-1',amountFils:4000});
const b=await createBackup({identity:()=>({email:'baselghanem21@gmail.com',role:'country',uid:'owner'}),isLive:()=>true,backupList:async c=>structuredClone(fixture[c])});
test('check production and emulator destination safety',async()=>{const args=['--file','x','--project','nex-wellness-48243'];assert.throws(()=>options([...args,'--apply'],{}),/explicit/);assert.throws(()=>options(args,{FIRESTORE_EMULATOR_HOST:'127.0.0.1:8080'}),/demo/);assert.throws(()=>options(['--file','x','--project','wrong'],{}),/exactly/);assert.throws(()=>options(['--file','x','--project','demo-nex-recovery-test'],{FIRESTORE_EMULATOR_HOST:'example.com:8080'}),/local/);assert.equal(options(args,{}).apply,undefined);});
test('invalid reference, missing authorization records and divergent destination blocked',async()=>{const bad=structuredClone(b);bad.records.products=[];assert.throws(()=>validateReferences(bad),/Invalid reference/);let called=false;const adapter={list:async()=>[],createAll:async()=>{called=true}};assert.equal((await run({backup:b,adapter,apply:true,confirmHash:b.sha256})).status,'blocked-missing-authorization-metadata');assert.equal(called,false);});
test('actual emulator restore, rerun and existing conflict protection',async()=>{
 const emulator=process.env.FIRESTORE_EMULATOR_HOST;if(!/^127\.0\.0\.1:\d+$/.test(emulator||''))return assert.fail('Local Firestore emulator required.');
 const dir=await mkdtemp(join(tmpdir(),'nex-recovery-')),file=join(dir,'synthetic.json'),project='demo-nex-recovery-'+Date.now();
 const env={...process.env,FIRESTORE_EMULATOR_HOST:emulator};await writeFile(file,JSON.stringify(b));
 try{
  const invoke=async(extra=[])=>JSON.parse((await exec(process.execPath,['tools/restore-backup.mjs','--project',project,'--file',file,...extra],{env})).stdout);
  const flags=['--apply','--ack-paused',project,'--confirm-hash',b.sha256];
  const dry=await invoke();assert.equal(dry.status,'dry-run');assert.equal(dry.writes,0);
  const result=await invoke(flags);assert.equal(result.status,'verified-create-only');assert.equal(result.writes,13);
  assert.equal((await invoke(flags)).writes,0);
  const res=await fetch('http://'+emulator+'/v1/projects/'+project+'/databases/(default)/documents/users/rep%40example.invalid',{headers:{Authorization:'Bearer owner'}});assert.ok(res.ok);const user=await res.json();assert.equal(user.fields.uid.stringValue,'uid-test');assert.ok(!('id' in user.fields));
  const stock=await fetch('http://'+emulator+'/v1/projects/'+project+'/databases/(default)/documents/inventory/P',{headers:{Authorization:'Bearer owner'}});const raw=await stock.json();assert.ok(!('id'in raw.fields));assert.equal(raw.fields.onHand.integerValue,'8');
  const altered=await fetch('http://'+emulator+'/v1/projects/'+project+'/databases/(default)/documents/products/P?updateMask.fieldPaths=name',{method:'PATCH',headers:{Authorization:'Bearer owner','Content-Type':'application/json'},body:JSON.stringify({fields:{name:{stringValue:'changed'}}})});assert.ok(altered.ok);
  await assert.rejects(()=>invoke(flags),e=>JSON.parse(e.stdout).status==='blocked-conflicts-or-extras');
 }finally{await rm(dir,{recursive:true,force:true});}
});

test('backup accepts linked retired representative login and rejects broken replacement chain',()=>{
 const changed=structuredClone(b),u=changed.records.users[0];
 u.data={...u.data,active:false,deleted:true,replacedBy:'new@example.invalid'};
 changed.records.users.push({id:'new@example.invalid',data:{email:'new@example.invalid',person:'QA',role:'mr',repId:'NE-01',active:true,deleted:false,replacesEmail:u.id,employeeUid:'uid-test'}});
 changed.records.repSlots[0].data.email='new@example.invalid';
 assert.equal(validateReferences(changed),changed);
 const wrong=structuredClone(changed);wrong.records.users[1].data.employeeUid='different';
 assert.throws(()=>validateReferences(wrong),/replacement identity/);
 const bad=structuredClone(changed);bad.records.users[0].data.active=true;
 assert.throws(()=>validateReferences(bad),/retired account/);
});
