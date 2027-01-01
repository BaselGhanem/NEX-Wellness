// Administrator-only, create-only recovery, dry run by default.
// Firestore REST uses existing ADC; no credentials stored in this project.
import {readFile,stat} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {verifyEvidence} from '../nex-finance.mjs';
import {COLLECTIONS,validateBackup} from '../nex-backup.mjs';
const PROD='nex-wellness-48243', AUTH=new Set(['users','repSlots']);
const fail=m=>{throw Error(m)};
const obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const canonical=x=>Array.isArray(x)?'['+x.map(canonical).join(',')+']':obj(x)?'{'+Object.keys(x).sort().map(k=>JSON.stringify(k)+':'+canonical(x[k])).join(',')+'}':JSON.stringify(x);
const refId=x=>createHash('sha256').update(String(x).normalize('NFKC')).digest('hex');
const same=(a,b)=>canonical(a)===canonical(b);
export function validateReferences(b){
 const maps=Object.fromEntries(COLLECTIONS.map(c=>[c,new Map((b.records[c]||[]).map(x=>[x.id,x.data]))]));
 const ref=(c,id,label,optional=false)=>{if(optional&&(id===undefined||id===null||id===''))return;if(typeof id!=='string'||!maps[c].has(id))fail('Invalid reference: '+label+' -> '+c);};
 const product=(id,tag)=>ref('products',id,tag);
 const entity=(id,tag)=>ref('entities',id,tag);
 for(const [id,r] of maps.users){
  if(r.email!==id||typeof r.active!=='boolean'||!['country','supervisor','mr','rep2','rep3','rep4'].includes(r.role))fail('Invalid user identity metadata.');
  if(r.repId){
   ref('repSlots',r.repId,'user slot');let current=id,profile=r;const seen=new Set();
   while(profile.replacedBy){
    if(profile.active!==false||profile.deleted!==true||seen.has(current))fail('Invalid retired account.');
    seen.add(current);ref('users',profile.replacedBy,'replacement login');
    const next=maps.users.get(profile.replacedBy);
    if(next.replacesEmail!==current||next.repId!==r.repId||next.role!==r.role||
       (profile.employeeUid||profile.uid||'')!==(next.employeeUid||''))fail('Invalid replacement identity.');
    current=profile.replacedBy;profile=next;
   }
   if(maps.repSlots.get(r.repId).email!==current)fail('Representative slot mismatch.');
  }
  if(r.replacesEmail){ref('users',r.replacesEmail,'previous login');if(maps.users.get(r.replacesEmail).replacedBy!==id)fail('Invalid previous login.');}
  if(r.employeeUid&&!r.replacesEmail)fail('Invalid employee identity link.');
 }
 for(const [id,r] of maps.repSlots){if(r.repId!==id)fail('Invalid slot ID.');if(r.email)ref('users',r.email,'representative slot');else if(r.id!==id||typeof r.name!=='string'||!r.name.trim())fail('Invalid pending representative slot.');}
 for(const [id,r] of maps.entities)if(r.aliasOf){entity(r.aliasOf,'client alias');const c=maps.entities.get(r.aliasOf);if(r.aliasOf===id||c.aliasOf||c.repId!==r.repId||c.type!=='pharmacy'||r.type!=='pharmacy'||r.active!==false)fail('Invalid client alias link.');}
 for(const [id,r] of maps.orders){
  if(r.id!==id||!Array.isArray(r.lines)||!r.lines.length)fail('Invalid order data.');
  if(!r.source)entity(r.customerId,'order customer');
  for(const line of r.lines)product(line.productId,'order line');
  if(r.status==='posted'){
   ref('orderPrivate',id,'posted order');ref('financeAccounts',id,'invoice account');
   const key=refId(String(r.invoiceRef||'').toLowerCase());
   ref('invoiceRefs',key,'posted invoice');if(maps.invoiceRefs.get(key).orderId!==id)fail('Invoice/order mismatch.');
  }
  if(r.status==='delivered')ref('orderPrivate',id,'delivered order');
  if(r.source){const key=refId(r.source+'|'+String(r.reference||'').toLowerCase());ref('onlineRefs',key,'online order');if(maps.onlineRefs.get(key).orderId!==id)fail('Online/order mismatch.');}
 }
 for(const [id,r] of maps.orderCounters){ref('repSlots',id,'order sequence');ref('orders',r.orderId,'order sequence');if(r.repId!==id||!Number.isSafeInteger(r.last)||r.last<1||!/^([A-Z]{2})$/.test(r.prefix)||r.orderId!==r.prefix+'-'+String(r.last).padStart(2,'0')||maps.orders.get(r.orderId).repId!==id)fail('Invalid order sequence.');}
 for(const [id,r] of maps.invoiceRefs){ref('orders',r.orderId,'invoice reference');if(maps.orders.get(r.orderId).status!=='posted')fail('Invoice does not reference posted order.');if(id!==refId(String(r.invoiceRef||'').toLowerCase()))fail('Invalid invoice reference ID.');}
 for(const [id,r] of maps.onlineRefs){
  if(id!==refId(r.source+'|'+String(r.reference||'').toLowerCase()))fail('Invalid online reference ID.');
  if(r.historical===true){
   const a=maps.migrationReview.get(r.sourceHeaderArchiveId);let evidence;
   try{evidence=JSON.parse(a?.payload||'null')}catch{fail('Invalid historical online evidence.');}
   if(!a||a.kind!=='online-order'||evidence?.id!==r.orderId||evidence?.order_reference_source!==r.reference||!r.reference||r.reference.toLowerCase()==='instagram'||!['instagram','website'].includes(r.source))fail('Invalid historical online reference.');
   if(![...maps.sales.values()].some(x=>x.historical===true&&x.source==='historical-online'&&x.sourceHeaderArchiveId===a.id&&x.sourceOrderGroup===r.orderId))fail('Historical online reference has no adopted sales.');
  }else ref('orders',r.orderId,'online reference');
 }
 for(const c of ['orderPrivate','financeAccounts'])for(const [id,r] of maps[c]){ref('orders',id,c);if(r.orderId!==id)fail('Order metadata ID mismatch.');for(const a of r.allocations||[])product(a.productId,'batch allocation');}
 for(const c of ['inventory','inventoryPrivate'])for(const [id,r] of maps[c]){product(id,c);if(r.productId!==id)fail('Stock ID mismatch.');ref(c==='inventory'?'inventoryPrivate':'inventory',id,c);}
 for(const [id,r] of maps.inventoryPrivate){const pub=maps.inventory.get(id);if(!Array.isArray(r.batches)||!Number.isSafeInteger(r.reserved)||r.reserved<0||r.batches.some(x=>!Number.isSafeInteger(x.qty)||x.qty<0)||pub.onHand!==r.batches.reduce((n,x)=>n+x.qty,0)||pub.reserved!==r.reserved||pub.available>pub.onHand-pub.reserved||pub.available<0)fail('Stock summary mismatch.');}
 for(const r of maps.inventoryLedger.values()){product(r.productId,'inventory ledger');if(r.kind==='sample')ref('visits',r.ref,'sample issue');else if(r.kind==='gift')ref('gifts',r.ref,'gift issue');else if(r.ref)ref('orders',r.ref,'stock movement');}
 for(const [id,r] of maps.financeDocuments){ref('financeAccounts',r.orderId,'finance document');ref('financeDocumentFiles',id,'finance file');if(r.id!==id||!['invoice','voucher'].includes(r.kind)||r.kind==='invoice'&&r.movementId)fail('Invalid finance document.');if(r.kind==='voucher'){ref('financeLedger',r.movementId,'voucher movement');const m=maps.financeLedger.get(r.movementId);if(m.orderId!==r.orderId||!['collect','clear-cheque','bounce-cheque','refund'].includes(m.kind))fail('Voucher movement mismatch.');}}
 for(const [id,r] of maps.financeDocumentFiles){if(r.id!==id)fail('Finance payload ID mismatch.');ref('financeDocuments',id,'finance file metadata');}
 for(const r of maps.financeLedger.values()){ref('orders',r.orderId,'finance ledger',true);ref('visits',r.visitId,'sample finance',true);ref('gifts',r.giftId,'gift finance',true);}
 for(const r of maps.sales.values()){product(r.productId,'sale');if(r.customerId!=='ONLINE')entity(r.customerId,'sale');if(/^(?:NW-|[A-Z]{2}-[0-9]+$)/.test(String(r.orderRef||'')))ref('orders',r.orderRef,'posted sale');}
 for(const r of maps.forecasts.values()){if(r.productId)product(r.productId,'forecast');if(r.customerId&&r.customerId!=='ONLINE')entity(r.customerId,'forecast');}
 for(const r of maps.visits.values()){if(r.customerId)entity(r.customerId,'visit');if(r.deliveredSample?.productId)product(r.deliveredSample.productId,'visit sample');}
 for(const [id,r] of maps.gifts){
  ref('visits',r.visitId,'gift visit',true);if(r.entityId&&!r.visitId)entity(r.entityId,'gift entity');
  if(r.visitId&&maps.visits.get(r.visitId).customerId!==r.entityId)fail('Gift visit recipient mismatch.');
  if(r.giftKind!=='product')continue;
  product(r.productId,'gift product');
  const key='gift_'+id,l=maps.inventoryLedger.get(key),f=maps.financeLedger.get(key);
  if(r.stockStatus==='pending'){if(l||f)fail('Pending gift has an issue ledger.');}
  else if(r.stockStatus==='issued'){
   if(!l||!f||l.kind!=='gift'||l.ref!==id||l.productId!==r.productId||l.units!==-r.qty||f.kind!=='gift'||f.giftId!==id||!Number.isSafeInteger(l.costFils)||l.costFils<0||f.amountFils!==l.costFils)fail('Gift inventory or finance issue mismatch.');
  }else fail('Unknown product gift status.');
 }
 return b;
}
function val(x){
 if(x===null)return {nullValue:null};if(typeof x==='boolean')return {booleanValue:x};if(typeof x==='string')return {stringValue:x};
 if(typeof x==='number')return Number.isSafeInteger(x)?{integerValue:String(x)}:{doubleValue:x};
 if(Array.isArray(x))return {arrayValue:{values:x.map(val)}};
 return {mapValue:{fields:Object.fromEntries(Object.entries(x).map(([k,v])=>[k,val(v)]))}};
}
function unval(x){
 if('nullValue'in x)return null;if('booleanValue'in x)return x.booleanValue;if('stringValue'in x)return x.stringValue;
 if('integerValue'in x){const n=Number(x.integerValue);if(!Number.isSafeInteger(n))fail('Unsupported large integer in destination.');return n;}
 if('doubleValue'in x)return x.doubleValue;if('arrayValue'in x)return (x.arrayValue.values||[]).map(unval);
 if('mapValue'in x)return Object.fromEntries(Object.entries(x.mapValue.fields||{}).map(([k,v])=>[k,unval(v)]));
 fail('Unsupported destination document data type.');
}
function makeAdapter({project,emulator,token}){
 const root='projects/'+project+'/databases/(default)/documents',base=emulator?'http://'+emulator+'/v1/':'https://firestore.googleapis.com/v1/';
 const call=async(path,body)=>{const response=await fetch(base+path,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+token,...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});if(!response.ok)fail('Firestore operation rejected (HTTP '+response.status+'). No overwrite will be attempted.');return response.json();};
 async function list(c){
  let rows=[],next='';do{const res=await call(root+'/'+c+'?pageSize=300'+(next?'&pageToken='+encodeURIComponent(next):''));for(const d of res.documents||[])rows.push({id:d.name.split('/').at(-1),data:Object.fromEntries(Object.entries(d.fields||{}).map(([k,v])=>[k,unval(v)]))});next=res.nextPageToken||'';}while(next);return rows;
 }
 async function createAll(rows){
  const body={writes:rows.map(({collection,id,data})=>({update:{name:root+'/'+collection+'/'+id,fields:Object.fromEntries(Object.entries(data).map(([k,v])=>[k,val(v)]))},currentDocument:{exists:false}}))};
  if(rows.length>400||Buffer.byteLength(JSON.stringify(body))>8_000_000)fail('Recovery exceeds single safe transaction size. Use an approved isolated recovery plan; no writes made.');
  if(rows.length)await call(root+':commit',body);
 }
 return {list,createAll};
}
export function options(argv,env=process.env){
 const o={};for(let i=0;i<argv.length;i++){let a=argv[i];if(a==='--apply')o.apply=true;else if(['--file','--project','--confirm-hash','--ack-paused'].includes(a)){if(o[a.slice(2)]!==undefined||!argv[i+1]||argv[i+1].startsWith('--'))fail('Invalid arguments.');o[a.slice(2)]=argv[++i];}else fail('Unknown argument.');}
 if(!o.file||!o.project)fail('Required --file and --project.');
 const em=env.FIRESTORE_EMULATOR_HOST;if(em){if(!/^127\.0\.0\.1:[0-9]{2,5}$/.test(em)||!/^demo-nex-recovery-[a-z0-9-]+$/.test(o.project))fail('Emulator must be local and target project must be demo-nex-recovery-*');}
 else if(o.project!==PROD)fail('Production target must match the backup project exactly.');
 if(o.apply&&(o['ack-paused']!==o.project||!/^[a-f0-9]{64}$/.test(o['confirm-hash']||'')))fail('Apply requires explicit --ack-paused PROJECT and --confirm-hash SHA256.');
 return {...o,emulator:em};
}
export async function run({backup,adapter,apply=false,emulator=false,confirmHash}){
 const b=validateReferences(await validateBackup(backup));for(const doc of b.records.financeDocuments||[]){const file=b.records.financeDocumentFiles.find(f=>f.id===doc.id);await verifyEvidence(file?.data,doc.data);}if(apply&&b.manifest.collections.length!==COLLECTIONS.length)fail('Legacy backup does not contain the full archive and finance documents. Export a current full backup or use an approved isolated recovery plan.');if(apply&&confirmHash!==b.sha256)fail('Confirmation hash does not match backup.');
 let report=[],missing=[];
 for(const c of b.manifest.collections){const old=new Map(b.records[c].map(r=>[r.id,r.data])),current=new Map((await adapter.list(c)).map(r=>[r.id,r.data]));let sameCount=0,missingCount=0,conflicts=0,extras=0;
  for(const [id,data] of old){if(!current.has(id)){missingCount++;missing.push({collection:c,id,data});}else if(same(data,current.get(id)))sameCount++;else conflicts++;}
  for(const id of current.keys())if(!old.has(id))extras++;
  report.push({collection:c,same:sameCount,missing:missingCount,conflicts,extras});
 }
 if(report.some(r=>r.conflicts||r.extras))return {status:'blocked-conflicts-or-extras',report,writes:0,sha256:b.sha256};
 // Never re-create real account authorization metadata: verify existing docs independently.
 if(!emulator&&missing.some(r=>AUTH.has(r.collection)))return {status:'blocked-missing-authorization-metadata',report,writes:0,sha256:b.sha256};
 if(!apply)return {status:'dry-run',report,writes:0,sha256:b.sha256};
 if(missing.length>400)fail('Recovery exceeds 400 document safety limit; no writes made.');
 await adapter.createAll(missing);
 // Check again without writes. Never repair any new divergence automatically.
 const verified=await run({backup:b,adapter,emulator});
 if(!verified.report.every(r=>!r.missing&&!r.conflicts&&!r.extras))fail('Post-commit comparison diverged. Keep business writes paused and investigate; do not retry blindly.');
 return {status:'verified-create-only',report:verified.report,writes:missing.length,sha256:b.sha256};
}
async function main(){
 const o=options(process.argv.slice(2));const size=(await stat(o.file)).size;if(size>16e6)fail('Backup exceeds size limit.');
 const b=await validateBackup(await readFile(o.file,'utf8'));validateReferences(b);
 // Existing Google Cloud Application Default Credentials only. No service key generated.
 const token=o.emulator?'owner':execFileSync('gcloud',['auth','application-default','print-access-token'],{encoding:'utf8',stdio:['ignore','pipe','ignore']}).trim();
 if(!token)fail('No authorized administrator Application Default Credentials available.');
 const r=await run({backup:b,adapter:makeAdapter({project:o.project,emulator:o.emulator,token}),apply:o.apply,emulator:!!o.emulator,confirmHash:o['confirm-hash']});
 console.log(JSON.stringify(r,null,2));if(r.status.startsWith('blocked'))process.exitCode=2;
}
if(import.meta.url===pathToFileURL(process.argv[1]||'').href)main().catch(e=>{console.error(e.message);process.exitCode=1;});
