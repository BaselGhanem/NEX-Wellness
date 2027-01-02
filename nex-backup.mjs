// NEX owner-only, read-only backups. Never writes to Firestore.
const OWNER='baselghanem21@gmail.com';
const PROJECT='nex-wellness-48243';
const FORMAT='nex-live-recovery-v6';
const V5='nex-live-recovery-v5';
const PREVIOUS='nex-live-recovery-v4';
const OLDER='nex-live-recovery-v3';
const LEGACY='nex-live-recovery-v2';
export const COLLECTIONS=Object.freeze(['users','repSlots','entities','products','sales','targets','forecasts','visits','fieldPlans','gifts','leaves','payroll','leaveBalances','orders','orderCounters','inventory','orderPrivate','invoiceRefs','onlineRefs','inventoryPrivate','inventoryLedger','financeLedger','financeAccounts','financeDocuments','financeDocumentFiles','audit','migrationReview']);
const LIMIT=16000000;
const fail=m=>{throw Error(m)};
function auth(cloud){
 const me=cloud.identity();
 if(!cloud.isLive()||me?.email!==OWNER||me.role!=='country'||!me.uid)fail('Only the authenticated NEX owner may use recovery.');
}
const isObject=x=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&Object.getPrototypeOf(x)===Object.prototype;
function schema(x,depth=0){
 if(depth>24)fail('Backup nesting exceeds limit.');
 if(x===null||typeof x==='boolean'||typeof x==='string')return;
 if(typeof x==='number'&&Number.isFinite(x))return;
 if(Array.isArray(x)){for(const item of x)schema(item,depth+1);return;}
 if(!isObject(x))fail('Invalid data object in backup.');
 for(const [k,v] of Object.entries(x)){
  if(['__proto__','prototype','constructor'].includes(k)||/^(password|passcode|accessToken|refreshToken|idToken|privateKey|apiSecret)$/i.test(k))fail('Unexpected sensitive or unsafe field.');
  schema(v,depth+1);
 }
}
function canon(x){
 if(Array.isArray(x))return '['+x.map(canon).join(',')+']';
 if(isObject(x))return '{'+Object.keys(x).sort().map(k=>JSON.stringify(k)+':'+canon(x[k])).join(',')+'}';
 return JSON.stringify(x);
}
async function digest(s){return Array.from(new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))),n=>n.toString(16).padStart(2,'0')).join('');}
function validRows(c,rows){
 if(!Array.isArray(rows))fail('Invalid collection: '+c);
 const ids=new Set();
 for(const row of rows){
  if(!isObject(row)||typeof row.id!=='string'||!row.id||row.id.includes('/')||row.id.length>200||ids.has(row.id))fail('Invalid or duplicate document ID: '+c);
  ids.add(row.id);if(Object.keys(row).sort().join(',')!=='data,id'||!isObject(row.data))fail('Invalid raw document envelope.');if(Object.hasOwn(row.data,'id')&&row.data.id!==row.id)fail('Document ID field mismatch: '+c);schema(row.data);
 }
 return rows.slice().sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0);
}
async function readAll(cloud){
 auth(cloud);
 const out={};
 for(const c of COLLECTIONS){auth(cloud);out[c]=validRows(c,await cloud.backupList(c));}
 auth(cloud);
 return out;
}
export async function createBackup(cloud,now=()=>new Date().toISOString()){
 auth(cloud);
 const startedAt=now(), records=await readAll(cloud);
 // Two independently read snapshots must agree. Still not a transactionally
 // consistent database snapshot; stop all business writes before exporting.
 const checkpoint=canon(records);
 if(new TextEncoder().encode(checkpoint).length>LIMIT)fail('Backup too large for browser recovery. Use controlled administrator recovery.');
 const second=await readAll(cloud);
 if(canon(second)!==checkpoint)fail('Data changed during export. Pause business writes and retry.');
 const counts=Object.fromEntries(COLLECTIONS.map(c=>[c,records[c].length]));
 const manifest={format:FORMAT,projectId:PROJECT,startedAt,createdAt:now(),collections:[...COLLECTIONS],counts,snapshot:'two-matching-live-reads-not-atomic',excluded:['Firebase Auth credential state','notifications (private per identity)','Firestore rules and deployment configuration']};
 return {manifest,records,sha256:await digest(canon({manifest,records}))};
}
export async function validateBackup(input){
 if(typeof input==='string'&&new TextEncoder().encode(input).length>LIMIT)fail('Backup exceeds browser limit.');
 let b;
 try{b=typeof input==='string'?JSON.parse(input):input;}catch{fail('Invalid JSON backup.');}
 if(!isObject(b)||!isObject(b.manifest)||!isObject(b.records)||typeof b.sha256!=='string'||!/^[a-f0-9]{64}$/.test(b.sha256))fail('Invalid backup envelope.');
 const m=b.manifest;
 if(![FORMAT,V5,PREVIOUS,OLDER,LEGACY].includes(m.format)||m.projectId!==PROJECT||!Number.isFinite(Date.parse(m.createdAt))||!Number.isFinite(Date.parse(m.startedAt))||Date.parse(m.createdAt)<Date.parse(m.startedAt)||m.snapshot!=='two-matching-live-reads-not-atomic')fail('Wrong project, timestamp or backup format.');
 const covered=COLLECTIONS.filter(c=>m.format===FORMAT||c!=='fieldPlans').filter(c=>[FORMAT,V5].includes(m.format)||c!=='orderCounters').filter(c=>[FORMAT,V5,PREVIOUS].includes(m.format)||!['financeDocuments','financeDocumentFiles'].includes(c)).filter(c=>m.format!==LEGACY||c!=='migrationReview');
 if(canon(m.collections)!==canon(covered)||canon(Object.keys(b.records).sort())!==canon([...covered].sort())||!isObject(m.counts)||canon(Object.keys(m.counts).sort())!==canon([...covered].sort()))fail('Backup has unexpected or missing collections.');
 for(const c of covered){validRows(c,b.records[c]);if(m.counts[c]!==b.records[c].length)fail('Count mismatch: '+c);}
 if(await digest(canon({manifest:m,records:b.records}))!==b.sha256)fail('Checksum mismatch: backup is corrupted or modified.');
 return b;
}
export async function recoveryDiff(cloud,input){
 auth(cloud);const b=await validateBackup(input),current=await readAll(cloud),summary=[];
 for(const c of b.manifest.collections){
  const old=new Map(b.records[c].map(r=>[r.id,canon(r)])),live=new Map(current[c].map(r=>[r.id,canon(r)]));
  let same=0,missing=0,changed=0,extra=0;
  for(const [id,val] of old){if(!live.has(id))missing++;else if(live.get(id)===val)same++;else changed++;}
  for(const id of live.keys())if(!old.has(id))extra++;
  summary.push({collection:c,same,missing,changed,extra});
 }
 return {createdAt:b.manifest.createdAt,notCovered:COLLECTIONS.filter(c=>!b.manifest.collections.includes(c)),summary,identical:summary.every(x=>!x.missing&&!x.changed&&!x.extra)};
}
export function mountBackup(root,{cloud=globalThis.NexCloud}={}){
 try{auth(cloud);}catch(e){root.textContent=e.message;return;}
 root.innerHTML='<section class="nf-card"><h2>Private backup and recovery check</h2><p>Owner only. Quiesce all business writes before export. Backups contain private business, payroll/identity metadata and finance evidence files: download to a protected location only; do not email or upload the file publicly. Two matching reads reduce, but do not eliminate, concurrent change risk. Large backups may consume the free Firestore read quota.</p><label><input type="checkbox" data-backup-confirm> I have stopped business writes and will keep this backup private.</label><button type="button" class="button primary" data-backup-export disabled>Download JSON backup</button><hr><label>Verify saved backup (read only)<input type="file" accept=".json,application/json" data-backup-file></label><button type="button" class="button ghost" data-backup-verify disabled>Check integrity and compare with current data</button><pre role="status" data-backup-status style="white-space:pre-wrap"></pre><p>No data is restored or overwritten from this screen. Divergence requires controlled recovery by the owner; see NEX recovery runbook.</p></section>';
 const q=s=>root.querySelector(s),status=q('[data-backup-status]'),exportBtn=q('[data-backup-export]'),verify=q('[data-backup-verify]'),file=q('[data-backup-file]'),confirm=q('[data-backup-confirm]');
 let busy=false;const buttons=()=>{exportBtn.disabled=busy||!confirm.checked;verify.disabled=busy||!file.files?.length;};
 confirm.onchange=file.onchange=buttons;
 exportBtn.onclick=async()=>{if(busy||!confirm.checked)return;busy=true;buttons();status.textContent='Reading and checking live data…';try{const b=await createBackup(cloud);await validateBackup(b);const json=JSON.stringify(b);if(new TextEncoder().encode(json).length>LIMIT)fail('Backup exceeds browser limit.');const url=URL.createObjectURL(new Blob([json],{type:'application/json'}));const link=document.createElement('a');link.href=url;link.download='NEX_PRIVATE_'+b.manifest.createdAt.replace(/[^0-9]/g,'').slice(0,14)+'.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),2000);status.textContent='Backup checked and download requested. Verify the file exists in your protected storage.';}catch(e){status.textContent=e.message;}finally{busy=false;buttons();}};
 verify.onclick=async()=>{if(busy||!file.files?.length)return;busy=true;buttons();status.textContent='Validating manifest and comparing current documents…';try{const f=file.files[0];if(f.size>LIMIT)fail('Backup too large.');const result=await recoveryDiff(cloud,await f.text());status.textContent='Integrity check passed (SHA-256). '+(result.identical?'Current saved records match.':'Differences found; no changes made.')+'\n'+(result.notCovered.length?'Legacy backup does not cover: '+result.notCovered.join(', ')+'\n':'')+result.summary.map(s=>s.collection+': '+s.same+' same, '+s.missing+' missing, '+s.changed+' changed, '+s.extra+' new live').join('\n');}catch(e){status.textContent=e.message;}finally{busy=false;buttons();}};
}
