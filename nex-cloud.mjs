import {creditCollectionCommand} from './nex-collections-model.mjs?v=2027010207';
import {canWriteScreen,OWNER,supervisorScreens,normalizedPermissions,canReadCollection,canWriteCollection,repRoles,repEntityEditing,canManageRepEntityEditing} from './nex-access.mjs?v=2027010207';
export const isLive=()=>new URLSearchParams(location.search).get('demo')!=='1'&&(new URLSearchParams(location.search).get('live')==='1'||!['localhost','127.0.0.1','::1'].includes(location.hostname));
const roles=['mr','rep2','rep3','rep4','supervisor','country'];
const scopedRep=new Set(['entities','sales','targets','forecasts','visits','fieldPlans','gifts','orders','pharmacyCollections','pharmacyReceipts']);
const scopedHR=new Set(['leaves','payroll','leaveBalances']);
let auth, db, sdk, user, profile, preview=null, monitor, authMonitor, startup, generation=0;
const emailOf=u=>(u?.email||'').trim().toLowerCase();
// Only Firebase's auth session is persisted. No business records or passwords
// are stored by NEX. The preference is non-sensitive and local to this device.
const REMEMBER_KEY='nex-remember-google-session-v1';
export function rememberPreference(){try{return globalThis.localStorage?.getItem(REMEMBER_KEY)==='1';}catch{return false;}}
function saveRememberPreference(enabled){try{if(enabled)globalThis.localStorage?.setItem(REMEMBER_KEY,'1');else globalThis.localStorage?.removeItem(REMEMBER_KEY);}catch{/* Browser storage unavailable. */}}
const validateId=x=>typeof x==='string'&&x.length>0&&x.length<200&&!x.includes('/');
const valid=(u,d)=>u?.emailVerified&&d?.active===true&&d.deleted!==true&&d.email===emailOf(u)&&roles.includes(d.role)&&typeof d.person==='string'&&(d.role==='country'||d.role==='supervisor'||typeof d.repId==='string'&&d.repId.length>0);
export async function initialize(){
 if(!isLive())return false;
 if(startup)return startup;
 startup=(async()=>{
  const cfg=(await import('./nex-firebase-config.mjs')).firebaseConfig;
  if(cfg.projectId!=='nex-wellness-48243'||!cfg.apiKey)throw Error('Live Firebase is not configured.');
  const base='https://www.gstatic.com/firebasejs/11.10.0/';
  const [app,a,f]=await Promise.all([import(base+'firebase-app.js'),import(base+'firebase-auth.js'),import(base+'firebase-firestore.js')]);
  const x=app.initializeApp(cfg);
  // Resume only the persistence mode explicitly chosen at sign-in.
  const modes=rememberPreference()?[a.browserLocalPersistence,a.browserSessionPersistence,a.inMemoryPersistence]:[a.browserSessionPersistence,a.inMemoryPersistence];
  auth=a.initializeAuth(x,{persistence:modes,popupRedirectResolver:a.browserPopupRedirectResolver});
  db=f.initializeFirestore(x,{localCache:f.memoryLocalCache()});sdk={...a,...f};
  await auth.authStateReady();
  return true;
 })().catch(e=>{startup=null;throw e});
 return startup;
}
export function identity(){const p=preview||profile;return p?Object.freeze({...p,permissions:p.permissions?Object.freeze({...p.permissions}):undefined}):null;}
export const actualOwner=()=>profile?.email===OWNER&&profile.role==='country';
export const previewing=()=>!!preview;
// Owner’s real Google identity never changes. Preview is in memory, and writes
// are blocked by the same cloud methods used by all modules.
export async function beginPreview(email){
 must();if(!actualOwner()||preview||email===OWNER)throw Error('Owner preview access required.');
 const s=await sdk.getDocFromServer(ref('users',email)),d=s.exists()?s.data():null;
 if(!d||d.email!==email||!d.active||d.deleted||!roles.includes(d.role))throw Error('Choose an active account.');
 preview={email:d.email,uid:d.uid||'',role:d.role,rep:d.repId||'',repId:d.repId||'',person:d.person,employeeUid:d.employeeUid||d.uid||'',permissions:d.role==='supervisor'?normalizedPermissions(d.permissions):undefined,...(repRoles.has(d.role)?{entityEditEnabled:repEntityEditing(d)}:{}),preview:true};
 return identity();
}
export function endPreview(){if(!actualOwner())throw Error('Owner preview access required.');preview=null;return identity();}
export const readAllowed=c=>canReadCollection(identity(),c);
function writable(c,record){if(preview)throw Error('Owner preview is read-only. Exit preview to change records.');if(!canWriteCollection(identity(),c,record))throw Error('Not authorized to edit this screen.');}

async function resolveIdentity(u){
 if(!u||!u.emailVerified)throw Error('Your Google email has not been verified.');
 const token=await sdk.getIdTokenResult(u,true);
 if(token.signInProvider!=='google.com'||token.claims.email_verified!==true||String(token.claims.email||'').toLowerCase()!==emailOf(u))throw Error('Verified Google sign-in is required.');
 const email=emailOf(u);
 let d;
 if(email===OWNER)d={active:true,email,person:u.displayName||'Owner',role:'country',repId:''};
 else {const s=await sdk.getDocFromServer(sdk.doc(db,'users',email));d=s.exists()?s.data():null;}
 if(!valid(u,d))throw Error('This account is not authorized. Ask the administrator for access.');
 if(email!==OWNER){
  if(d.uid&&d.uid!==u.uid)throw Error('This verified email is already bound to a different account.');
  if(!d.uid){await sdk.updateDoc(sdk.doc(db,'users',email),{uid:u.uid});d={...d,uid:u.uid};}
 }
 return {email,uid:u.uid,role:d.role,rep:d.repId||'',repId:d.repId||'',person:d.person,employeeUid:d.employeeUid||d.uid||u.uid,permissions:d.role==='supervisor'?normalizedPermissions(d.permissions):undefined,...(repRoles.has(d.role)?{entityEditEnabled:repEntityEditing(d)}:{})};
}
function stopMonitors(){monitor?.();monitor=null;authMonitor?.();authMonitor=null;}
async function activate(u,onRevoked){
 const g=++generation;stopMonitors();profile=null;preview=null;user=null;
 const p=await resolveIdentity(u);
 if(g!==generation||auth.currentUser?.uid!==u.uid)throw Error('The sign-in session changed. Please sign in again.');
 user=u;profile=p;
 let revoking=false;
 const revoke=async()=>{if(revoking||generation!==g)return;revoking=true;try{await signOut();}finally{onRevoked();}};
 authMonitor=sdk.onIdTokenChanged(auth,current=>{if(!current||current.uid!==p.uid||!current.emailVerified||emailOf(current)!==p.email)void revoke();},()=>void revoke());
 if(p.email!==OWNER)monitor=sdk.onSnapshot(sdk.doc(db,'users',p.email),s=>{
  if(s.metadata.fromCache)return;
  const d=s.data();if(!valid(u,d)||d.uid!==u.uid||d.role!==p.role||d.repId!==p.repId)void revoke();else if(p.role==='supervisor'&&JSON.stringify(normalizedPermissions(d.permissions))!==JSON.stringify(profile.permissions)){profile={...profile,permissions:normalizedPermissions(d.permissions)};onRevoked();}
  else if(repRoles.has(p.role)&&repEntityEditing(d)!==profile.entityEditEnabled){profile={...profile,entityEditEnabled:repEntityEditing(d)};onRevoked();}
 },()=>void revoke());
 return p;
}
export async function resume(onRevoked=()=>location.reload()){
 if(!await initialize())return null;
 const current=auth.currentUser;if(!current)return null;
 try{return await activate(current,onRevoked);}catch(e){await signOut();throw e;}
}
export async function signIn(onRevoked=()=>location.reload(),{remember=false}={}){
 if(!await initialize())throw Error('Sign in is available only in NEX Live.');
 const enabled=remember===true;
 // Set persistence before any Google popup; otherwise the default session
 // would be retained and closing the browser would require another login.
 try{await sdk.setPersistence(auth,enabled?sdk.browserLocalPersistence:sdk.browserSessionPersistence);}
 catch(e){if(enabled)throw Error('This browser cannot remember your session. Uncheck Remember me and sign in again.');throw e;}
 saveRememberPreference(enabled);
 const provider=new sdk.GoogleAuthProvider();provider.setCustomParameters({prompt:'select_account'});
 const credential=await sdk.signInWithPopup(auth,provider);
 try{return await activate(credential.user,onRevoked);}catch(e){await signOut();throw e;}
}
export async function signOut(){++generation;stopMonitors();profile=null;preview=null;user=null;if(auth)await sdk.signOut(auth);}
function must(){if(!profile||auth?.currentUser?.uid!==profile.uid)throw Error('Sign in to NEX Live first.');}
function ref(c,id){must();if(!validateId(c)||!validateId(id))throw Error('Invalid collection or record ID');return sdk.doc(db,c,id)}
function queryFor(c,opts={}){
 must();if(!validateId(c))throw Error('Invalid collection name');
 const me=identity();
 let field=opts.ownerField,value=opts.ownerValue;
 if(scopedHR.has(c)&&me.role!=='country'){field='employeeUid';value=me.employeeUid||me.uid;}
 else if(scopedRep.has(c)&&!['country','supervisor'].includes(me.role)){field='repId';value=me.repId;}
 const col=sdk.collection(db,c);
 const constraints=value===undefined?[]:[sdk.where(field||'repId','==',value)]; if(c==='payroll'&&me.role!=='country')constraints.push(sdk.where('status','==','final')); return constraints.length?sdk.query(col,...constraints):col;
}
function visibleRecord(c,d,id){
 if(!preview)return true; const me=identity();
 if(c==='notifications')return false;
 if(c==='repSlots'&&repRoles.has(me.role))return d.repId===me.repId; // never read/mark another person's notification state
 if(scopedHR.has(c)&&me.role!=='country')return !!(me.employeeUid||me.uid)&&d.employeeUid===(me.employeeUid||me.uid)&&(c!=='payroll'||d.status==='final');
 if(scopedRep.has(c)&&!['country','supervisor'].includes(me.role))return d.repId===me.repId;
 return true;
}
function scopedEmpty(c){const me=identity();return !readAllowed(c)||preview&&((c==='notifications')||(scopedHR.has(c)&&me.role!=='country'&&!(me.employeeUid||me.uid)));}
const mapped=s=>({...s.data(),id:s.id});
export async function list(c,opts){if(scopedEmpty(c))return [];const snap=await sdk.getDocsFromServer(queryFor(c,opts));return snap.docs.map(mapped).filter(d=>visibleRecord(c,d,d.id));}
const backupCollections=new Set(['users','repSlots','entities','products','sales','targets','forecasts','visits','fieldPlans','gifts','leaves','payroll','orders','orderCounters','inventory','leaveBalances','orderPrivate','invoiceRefs','onlineRefs','inventoryPrivate','inventoryLedger','financeLedger','financeAccounts','financeDocuments','financeDocumentFiles','audit','migrationReview']);
export async function backupList(c){must();if(!actualOwner()||preview||!backupCollections.has(c))throw Error('Owner backup access required.');const snap=await sdk.getDocsFromServer(queryFor(c));return snap.docs.map(s=>({id:s.id,data:s.data()}));}
export async function get(c,id){if(scopedEmpty(c))return null;const s=await sdk.getDocFromServer(ref(c,id));return s.exists()&&visibleRecord(c,s.data(),id)?mapped(s):null;}
const clean=o=>JSON.parse(JSON.stringify(o));
export async function create(c,id,record){return transaction(async tx=>{if(await tx.get(c,id))throw Error('Record already exists; no overwrite.');tx.put(c,id,record);return {...clean(record),id};});}
export async function put(c,id,record){writable(c,record);const r=clean(record);await sdk.setDoc(ref(c,id),r);return {...r,id};}
export function watch(c,callback,opts={}){if(scopedEmpty(c)){return ()=>{};}return sdk.onSnapshot(queryFor(c,opts),s=>{if(!s.metadata.fromCache)callback(s.docs.map(mapped).filter(d=>visibleRecord(c,d,d.id)));},err=>opts.onError?.(err));}
export async function transaction(fn){must();if(preview)throw Error('Owner preview is read-only.');return sdk.runTransaction(db,async t=>fn({get:async(c,id)=>{const s=await t.get(ref(c,id));return s.exists()?mapped(s):null;},put:(c,id,data)=>{writable(c,data);t.set(ref(c,id),clean(data));},create:(c,id,data)=>{writable(c,data);t.set(ref(c,id),clean(data));}}));}
// Dedicated credit-collection transaction reads only the safe commercial
// projection. Private account transforms are validated against an immutable
// ledger event and matching projection by Firestore; no private reads.
export async function collectCredit(cmd){
 must();if(preview||!canWriteScreen(identity(),'finance')||!validateId(cmd.orderId))throw Error('Collection access denied.');
 const actor=identity(),eventId=cmd.eventId,at=new Date().toISOString();
 return sdk.runTransaction(db,async t=>{
  const snapshot=await t.get(ref('pharmacyCollections',cmd.orderId));
  if(!snapshot.exists())throw Error('Credit invoice is not verified.');
  const summary=mapped(snapshot),change=creditCollectionCommand(summary,cmd,actor,at,eventId);
  const e=change.event,delta=change.pending?{chequePendingFils:sdk.increment(e.amountFils),cheques:sdk.arrayUnion(e.afterCheque),receiptKeys:sdk.arrayUnion(e.receiptKey),creditChequeCount:sdk.increment(1)}:
   {paidFils:sdk.increment(e.amountFils),receiptKeys:sdk.arrayUnion(e.receiptKey)};
  t.update(ref('financeAccounts',cmd.orderId),{...delta,updatedAt:at,lastFinanceEventId:eventId});
  t.set(ref('financeLedger',eventId),e);t.set(ref('pharmacyCollections',cmd.orderId),change.projection);
  if(change.receipt)t.set(ref('pharmacyReceipts',eventId),change.receipt);
  return {remainingFils:change.projection.invoicedFils-change.projection.collectedFils,pending:change.pending};
 });
}
// Dedicated one-field capability: do not give a supervisor user-admin write access.
export async function setRepEntityEditing(email,enabled){
 must();if(preview||!canManageRepEntityEditing(identity())||typeof enabled!=='boolean'||!validateId(email))throw Error('Not authorized to manage client-directory edit access.');
 const s=await sdk.getDocFromServer(ref('users',email)),d=s.exists()?s.data():null;
 if(!d||d.email!==email||!repRoles.has(d.role)||!d.active||d.deleted||!d.repId)throw Error('Choose an active representative.');
 const slot=await sdk.getDocFromServer(ref('repSlots',d.repId));
 if(!slot.exists()||slot.data().email!==email)throw Error('Representative territory is not bound to this account.');
 await sdk.updateDoc(ref('users',email),{entityEditEnabled:enabled});
}
export async function setRepCoverage(repId,expected,areas){
 must();if(preview||!canManageRepEntityEditing(identity())||!validateId(repId)||typeof areas!=='string'||areas.length>6000)throw Error('Not authorized to edit assigned areas.');
 const slotRef=ref('repSlots',repId);
 return sdk.runTransaction(db,async t=>{const s=await t.get(slotRef),d=s.exists()?s.data():null;
  if(!d?.email||(d.coverageAreas||'')!==expected)throw Error('Assignment changed; refresh first.');
  t.update(slotRef,{coverageAreas:areas});
 });
}
export const cloud={isLive,initialize,resume,signIn,signOut,rememberPreference,identity,list,backupList,get,put,create,watch,transaction,actualOwner,previewing,beginPreview,endPreview,readAllowed,setRepEntityEditing,setRepCoverage,collectCredit};
if(typeof globalThis!=='undefined')globalThis.NexCloud=cloud;
// Account removal is a logical deletion: revoke access immediately but retain the
// immutable email, UID and territory binding for historic documents and audit.
const repFor={mr:'NE-01',rep2:'NE-02',rep3:'NE-03',rep4:'NE-04'};
const roleNames={mr:'Sales Representative',rep2:'Sales Representative',rep3:'Sales Representative',rep4:'Sales Representative',supervisor:'Commercial Supervisor',country:'GM'};
const isRepresentative=r=>Object.hasOwn(repFor,r);
const ownerOnly=()=>actualOwner()&&!preview;
const canManageAccount=d=>!d?.replacedBy&&d?.email!==OWNER&&d?.email!==identity()?.email&&(d?.role!=='country'||ownerOnly());
const rolePermissions={
 mr:['Assigned territory only','Own orders: draft and submit','Own field visits, gifts and forecasts','Own approved HR records'],
 supervisor:['Commercial team and pharmacies','Review representative orders','Online orders and team targets','Own HR records; no payroll or finance decisions'],
 country:['Full commercial operations','Final approvals, stock and finance','People, payroll and user access','Owner only: add/edit GM, preparation, archive and backup']
};
const permissionsFor=role=>rolePermissions[isRepresentative(role)?'mr':role]||[];
const makeRepId=()=> 'NE-R-'+crypto.randomUUID().replace(/-/g,'').slice(0,16).toUpperCase();
export async function saveUserAccess(record,{createOnly=false}={}) {
 must();
 if(identity()?.role!=='country'||!canManageAccount(record)||!roles.includes(record.role)||!/^[^\s@/]+@[^\s@/]+\.[^\s@/]+$/.test(record.email)||!record.person?.trim()||record.person.length>120)throw Error('Invalid or protected account.');
 const {email,repId}=record;
 return transaction(async tx=>{
  const old=await tx.get('users',email);
  if(createOnly&&old)throw Error('This email already exists. Use Edit or Restore.');
  if(!createOnly&&!old)throw Error('Account no longer exists.');
  if(old&&!canManageAccount(old))throw Error('Protected account.');
  if(old?.repId&&(old.repId!==repId||old.role!==record.role))throw Error('Historical representative ownership cannot be reassigned automatically.');
  const slot=repId?await tx.get('repSlots',repId):null;
  if(slot?.email&&slot.email!==email)throw Error('This territory is already assigned. Choose a new territory.');
  if(slot&&!slot.email){if(!record.active||slot.name!==record.person)throw Error('Use the exact name of the reserved representative.');const {id,...data}=slot;tx.put('repSlots',repId,{...data,id:repId,email});}
  if(repId&&!slot){if(!record.active)throw Error('Activate before assigning a new territory.');tx.put('repSlots',repId,{email,repId});}
  const safe={email,person:record.person,role:record.role,repId,active:record.active===true,deleted:record.deleted===true,...(old?.uid?{uid:old.uid}:{}),...(old?.replacesEmail?{replacesEmail:old.replacesEmail}:{}),...(old?.employeeUid?{employeeUid:old.employeeUid}:{}),...(record.role==='supervisor'?{permissions:normalizedPermissions(record.permissions??old?.permissions)}:{}),...(repRoles.has(record.role)&&typeof old?.entityEditEnabled==='boolean'?{entityEditEnabled:old.entityEditEnabled}:{})};
  if(safe.deleted)safe.active=false;
  tx.put('users',email,safe);
 });
}
// Transfer only the authentication email, preserving the stable representative
// slot and employee key. The previous account is permanently retired; it is
// retained with its original UID for audit. New Google UID binds on first login.
export async function changeRepresentativeEmail(oldEmail,newEmail){
 must();if(!ownerOnly())throw Error('Only the workspace owner can change a representative email.');
 const normalized=String(newEmail??'').trim().toLowerCase();
 if(!/^[a-z0-9._%+-]+@[a-z0-9.-]+[.][a-z]{2,}$/.test(normalized)||normalized.length>199||normalized===OWNER||normalized===oldEmail)throw Error('Enter a different, valid Google email.');
 return transaction(async tx=>{
  const old=await tx.get('users',oldEmail);
  const next=await tx.get('users',normalized);
  if(!old||!isRepresentative(old.role)||!old.active||old.deleted||old.replacedBy||old.email!==oldEmail||!old.repId)throw Error('Choose an active representative.');
  if(next)throw Error('The new email already exists. No changes were made.');
  const slot=await tx.get('repSlots',old.repId);
  if(!slot||slot.email!==oldEmail||slot.repId!==old.repId)throw Error('Representative territory mismatch; no changes were made.');
  const {id:_oldId,...previous}=old,{id:_slotId,...slotData}=slot;
  // Existing pending-bound slots have an explicit stored id/name. mapped()
  // includes a synthetic id for other slots, so preserve id only with name.
  if(slot.name)slotData.id=slot.repId;
  const employeeUid=old.employeeUid||old.uid;
  const replacement={email:normalized,person:old.person,role:old.role,repId:old.repId,active:true,deleted:false,replacesEmail:oldEmail,
   ...(employeeUid?{employeeUid}:{}),...(Object.hasOwn(old,'entityEditEnabled')?{entityEditEnabled:old.entityEditEnabled}:{})};
  tx.put('users',oldEmail,{...previous,active:false,deleted:true,replacedBy:normalized});
  tx.create('users',normalized,replacement);
  tx.put('repSlots',old.repId,{...slotData,email:normalized});
  return {email:normalized,repId:old.repId,person:old.person};
 });
}
export function mountUserAdmin(root,{onChanged=()=>{},onPreview=()=>{}}={}){
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 if(identity()?.role!=='country'){root.textContent='Not authorized.';return;}
 let editor=null,showDeleted=false,busy=false,pendingMessage='';
 const style='<style>.nua{max-width:1280px;margin:0 auto}.nua h2{margin:0}.nua-head{display:flex;justify-content:space-between;gap:18px;align-items:center;flex-wrap:wrap}.nua-head small,.nua-muted{color:#76615e}.nua-grid{display:grid;grid-template-columns:minmax(0,2fr) minmax(280px,1fr);gap:18px;margin-top:20px}.nua-panel{border:1px solid #e8d8d0;border-radius:18px;background:#fffaf6;padding:20px;min-width:0}.nua-stats{display:flex;gap:10px;flex-wrap:wrap;margin:16px 0}.nua-stat{border:1px solid #e8d8d0;background:#fffaf6;border-radius:12px;padding:10px 16px;min-width:95px}.nua-stat b{display:block;font-size:24px}.nua-row{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;padding:14px 0;border-bottom:1px solid #eee0d9}.nua-row:last-child{border-bottom:0}.nua-row strong{display:block}.nua-row small{overflow-wrap:anywhere;color:#76615e}.nua-buttons{display:flex;flex-wrap:wrap;gap:6px}.nua-pill{display:inline-block;border:1px solid #e3d7cf;padding:4px 9px;border-radius:30px;font-size:12px}.nua-active{color:#276f54;background:#e9f6ec}.nua-inactive{color:#846043;background:#f6ebdc}.nua-deleted{color:#a14343;background:#f9e5e4}.nua-danger{color:#aa3434!important}.nua-form{display:grid;gap:12px}.nua-perms{background:#f5eee9;padding:12px;border-radius:12px}.nua-perms ul{margin:6px 0;padding-left:18px}.nua-form h3{margin:0}.nua-form label{display:grid;gap:4px}.nua-note{font-size:12px;color:#76615e}.nua-search{margin-top:8px}@media(max-width:850px){.nua-grid{grid-template-columns:1fr}.nua-panel{padding:14px}}</style>';
 async function render(){
 try{
 const [raw,slots]=await Promise.all([list('users'),list('repSlots')]);const all=raw.filter(x=>x.email!==OWNER),active=all.filter(x=>x.active&&!x.deleted),inactive=all.filter(x=>!x.active&&!x.deleted),deleted=all.filter(x=>x.deleted===true);
 const reserved=slots.filter(s=>!s.email&&s.name),locked=editor?.repId&&isRepresentative(editor.role),editing=!!editor?.email;
 const migrate=ownerOnly()&&editing&&locked&&editor.active&&!editor.deleted&&!editor.replacedBy;
 const available=reserved.map(s=>'<option value="'+esc(s.repId)+'">'+esc(s.name)+' · '+esc(s.repId)+'</option>').join('');
 const roleOptions=(locked?[[editor.role,'Sales Representative (territory locked)']]:[['mr','Sales Representative'],['supervisor','Commercial Supervisor'],...(ownerOnly()?[['country','GM']]:[])]).map(([k,v])=>'<option value="'+k+'" '+(editor?.role===k?'selected':'')+'>'+esc(v)+'</option>').join('');
 root.innerHTML=style+'<section class="nx-crm nua"><div class="nua-head"><div><small>SECURITY / ACCESS DIRECTORY</small><h2>User management</h2><p class="nua-muted">Manage verified Google access and role permissions. Business history never leaves the system.</p></div><button class="button primary" id="nua-add">+ Add user</button></div><div class="nua-stats">'+[['Active',active.length+1],['Deactivated',inactive.length],['Pending email',reserved.length],['Deleted',deleted.length]].map(([k,v])=>'<div class="nua-stat"><b>'+v+'</b>'+k+'</div>').join('')+'</div><p role="status" id="nx-admin-feedback">'+esc(pendingMessage)+'</p><div class="nua-grid"><div class="nua-panel"><h3>Accounts</h3><label class="nua-search">Search<input id="nua-search" type="search" placeholder="Name or email"></label><label><input id="nua-archived" type="checkbox" '+(showDeleted?'checked':'')+'> Show deleted accounts</label><div class="nua-row"><div><strong>Workspace owner</strong><small>'+esc(OWNER)+'</small></div><span class="nua-pill nua-active">GM · Protected</span></div><div id="nua-list">'+all.filter(x=>showDeleted||!x.deleted).map(x=>'<div class="nua-row" data-search="'+esc((x.person+' '+x.email+' '+roleNames[x.role]).toLowerCase())+'"><div><strong>'+esc(x.person)+'</strong><small>'+esc(x.email)+' · '+esc(roleNames[x.role]||x.role)+(x.repId?' · '+esc(x.repId):'')+'</small></div><span class="nua-pill '+(x.deleted?'nua-deleted':x.active?'nua-active':'nua-inactive')+'">'+(x.replacedBy?'Email replaced':x.deleted?'Deleted':x.active?'Active':'Deactivated')+'</span>'+(canManageAccount(x)?'<div class="nua-buttons">'+(x.deleted?'<button class="button ghost" data-action="restore" data-user="'+esc(x.email)+'">Restore</button>':'<button class="button ghost" data-action="edit" data-user="'+esc(x.email)+'">Edit / Permissions</button><button class="button ghost" data-action="toggle" data-user="'+esc(x.email)+'">'+(x.active?'Deactivate':'Activate')+'</button><button class="button ghost nua-danger" data-action="delete" data-user="'+esc(x.email)+'">Delete</button>')+'</div>':'<small>Protected</small>')+(ownerOnly()&&x.active&&!x.deleted?'<button type="button" class="button ghost" data-preview-user="'+esc(x.email)+'">Preview access</button>':'')+'</div>').join('')+reserved.map(s=>'<div class="nua-row" data-search="'+esc(s.name.toLowerCase())+'"><div><strong>'+esc(s.name)+'</strong><small>'+esc(s.repId)+' · Pending email</small></div><button class="button ghost" data-bind="'+esc(s.repId)+'">Assign email</button></div>').join('')+'</div></div><div class="nua-panel"><form class="nua-form" id="nx-new-user"><h3>'+(editing?'Edit account':'Add account')+'</h3><label>Google email<input type="email" name="email" required '+(editing?'readonly':'')+' value="'+esc(editor?.email||'')+'"></label>'+ (migrate?'<fieldset class="nua-perms"><legend>Change sign-in email (owner only)</legend><label>New Google email<input type="email" name="newEmail" autocomplete="off" placeholder="New verified Google account"></label><p class="nua-note">Current email loses access immediately; territory, orders, sales and employee records stay with this representative.</p><button type="button" id="nua-change-email" class="button ghost">Change email</button></fieldset>':'')+'<label>Full name<input name="person" required maxlength="120" value="'+esc(editor?.person||'')+'"></label><label>Role<select name="role" '+(locked?'disabled':'')+'>'+roleOptions+'</select></label><label id="nua-slot-row">Representative territory<select name="slot" '+(locked?'disabled':'')+'><option value="new">New territory</option>'+available+(locked?'<option selected value="'+esc(editor.repId)+'">'+esc(editor.repId)+' (existing)</option>':'')+'</select></label><div class="nua-perms"><strong>Effective permissions</strong><ul id="nua-perms"></ul><small class="nua-note">Permissions are enforced by Firestore, not just navigation. Necessary shared data can also be read from an allowed related screen. Representative territory is kept with historical records.</small><div id="nua-per-screen"></div></div><button class="button primary">'+(editing?'Save changes':'Create user')+'</button><button class="button ghost" type="button" id="nua-clear">Clear</button></form><small class="nua-note">Delete revokes access and hides the user. Historical sales, orders, UID and territory remain intact. The owner cannot be deleted.</small></div></div></section>';
 const form=root.querySelector('form'),roleSelect=form.elements.role,slotSelect=form.elements.slot,person=form.elements.person;
 function sync(prefill){const r=roleSelect.value;const box=root.querySelector('#nua-per-screen');if(r==='supervisor'){const current=normalizedPermissions(editor?.permissions);box.innerHTML='<h4>Screen access</h4>'+Object.entries(supervisorScreens).map(([k,[label,max]])=>'<label>'+esc(label)+'<select name="perm-'+k+'">'+['hidden','view',...(max==='edit'?['edit']:[])].map(v=>'<option value="'+v+'" '+(current[k]===v?'selected':'')+'>'+({hidden:'Hidden',view:'View only',edit:'View and edit'}[v])+'</option>').join('')+'</select></label>').join('');}else box.innerHTML='';root.querySelector('#nua-slot-row').hidden=!isRepresentative(r);root.querySelector('#nua-perms').innerHTML=permissionsFor(r).map(x=>'<li>'+esc(x)+'</li>').join('');if(prefill&&!locked){const s=reserved.find(x=>x.repId===slotSelect.value);if(s)person.value=s.name;}}
 if(editor?.pendingSlot)slotSelect.value=editor.pendingSlot;
 sync(true);roleSelect.onchange=()=>sync(true);slotSelect.onchange=()=>sync(true);
 const fail=e=>{root.querySelector('#nx-admin-feedback').textContent=e.message;};
 async function commit(record,opts,msg){if(busy)return;busy=true;try{await saveUserAccess(record,opts);editor=null;pendingMessage=msg;await render();await onChanged();}catch(e){fail(e);}finally{busy=false;}}
 if(migrate)root.querySelector('#nua-change-email').onclick=async()=>{
  if(busy)return;
  const newEmail=form.elements.newEmail.value.trim().toLowerCase(),oldEmail=editor.email;
  if(!/^[a-z0-9._%+-]+@[a-z0-9.-]+[.][a-z]{2,}$/.test(newEmail)||newEmail===oldEmail||newEmail===OWNER){fail(Error('Enter a different, valid Google email.'));return;}
  if(!confirm('Change '+editor.person+' sign-in from '+oldEmail+' to '+newEmail+'? The old login will be permanently revoked. Territory and business history are retained.'))return;
  busy=true;try{await changeRepresentativeEmail(oldEmail,newEmail);editor=null;pendingMessage='Email changed. The previous login is revoked.';await render();await onChanged();}catch(err){fail(err)}finally{busy=false}
 };
 root.querySelector('#nua-add').onclick=root.querySelector('#nua-clear').onclick=()=>{editor=null;pendingMessage='';void render();};
 root.querySelector('#nua-archived').onchange=e=>{showDeleted=e.target.checked;void render();};
 root.querySelector('#nua-search').oninput=e=>{const q=e.target.value.toLowerCase().trim();root.querySelectorAll('[data-search]').forEach(el=>el.hidden=!el.dataset.search.includes(q));};
 form.onsubmit=async e=>{e.preventDefault();const email=form.elements.email.value.trim().toLowerCase(),role=locked?editor.role:roleSelect.value,slot=slotSelect.value,person=form.elements.person.value.trim();let repId='';let actualRole=role;
 if(isRepresentative(role)){repId=locked?editor.repId:slot==='new'?makeRepId():slot;actualRole=locked?editor.role:Object.entries(repFor).find(([,v])=>v===slot)?.[0]||'mr';}
 const existing=editor?.email?editor:null;
 const permissions=actualRole==='supervisor'?Object.fromEntries(Object.keys(supervisorScreens).map(k=>[k,form.elements['perm-'+k]?.value])):undefined;
 await commit({email,person,role:actualRole,repId,active:existing?existing.active:true,deleted:false,permissions},{createOnly:!existing},existing?'User updated.':'User added.');};
 root.querySelectorAll('[data-preview-user]').forEach(b=>b.onclick=async()=>{try{await onPreview(b.dataset.previewUser)}catch(err){fail(err)}});
 root.querySelectorAll('[data-bind]').forEach(b=>b.onclick=()=>{const s=reserved.find(x=>x.repId===b.dataset.bind);editor={person:s.name,role:'mr',pendingSlot:s.repId};pendingMessage='';void render();});
 root.querySelectorAll('[data-action]').forEach(b=>b.onclick=async()=>{const d=all.find(x=>x.email===b.dataset.user);if(!d||!canManageAccount(d))return;const action=b.dataset.action;if(action==='edit'){editor=d;pendingMessage='';void render();return;}
 if(action==='delete'&&!confirm('Delete '+d.person+'? Access will be revoked; historical records and territory are preserved.'))return;
 if(action==='restore'&&!confirm('Restore '+d.person+' as deactivated? You can activate access separately.'))return;
 await commit({...d,active:action==='toggle'?!d.active:false,deleted:action==='delete'}, {}, action==='delete'?'User deleted; history preserved.':action==='restore'?'User restored as deactivated.':d.active?'User deactivated.':'User activated.');});
 }catch(e){root.textContent='Unable to load account management: '+e.message;}
 }
 render();
}
