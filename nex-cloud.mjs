export const isLive=()=>new URLSearchParams(location.search).get('demo')!=='1'&&(new URLSearchParams(location.search).get('live')==='1'||!['localhost','127.0.0.1','::1'].includes(location.hostname));
const OWNER='baselghanem21@gmail.com',roles=['mr','rep2','rep3','rep4','supervisor','country'];
const scopedRep=new Set(['entities','sales','targets','forecasts','visits','gifts','orders']);
const scopedHR=new Set(['leaves','payroll','leaveBalances']);
let auth, db, sdk, user, profile, monitor, authMonitor, startup, generation=0;
const emailOf=u=>(u?.email||'').trim().toLowerCase();
const validateId=x=>typeof x==='string'&&x.length>0&&x.length<200&&!x.includes('/');
const valid=(u,d)=>u?.emailVerified&&d?.active===true&&d.email===emailOf(u)&&roles.includes(d.role)&&typeof d.person==='string'&&(d.role==='country'||d.role==='supervisor'||typeof d.repId==='string'&&d.repId.length>0);
export async function initialize(){
 if(!isLive())return false;
 if(startup)return startup;
 startup=(async()=>{
  const cfg=(await import('./nex-firebase-config.mjs')).firebaseConfig;
  if(cfg.projectId!=='nex-wellness-48243'||!cfg.apiKey)throw Error('Live Firebase is not configured.');
  const base='https://www.gstatic.com/firebasejs/11.10.0/';
  const [app,a,f]=await Promise.all([import(base+'firebase-app.js'),import(base+'firebase-auth.js'),import(base+'firebase-firestore.js')]);
  const x=app.initializeApp(cfg);
  // Auth token may survive reloads of this tab. Business data remains memory-only.
  auth=a.initializeAuth(x,{persistence:[a.browserSessionPersistence,a.inMemoryPersistence],popupRedirectResolver:a.browserPopupRedirectResolver});
  db=f.initializeFirestore(x,{localCache:f.memoryLocalCache()});sdk={...a,...f};
  await auth.authStateReady();
  return true;
 })().catch(e=>{startup=null;throw e});
 return startup;
}
export function identity(){return profile?Object.freeze({...profile}):null}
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
 return {email,uid:u.uid,role:d.role,rep:d.repId||'',repId:d.repId||'',person:d.person};
}
function stopMonitors(){monitor?.();monitor=null;authMonitor?.();authMonitor=null;}
async function activate(u,onRevoked){
 const g=++generation;stopMonitors();profile=null;user=null;
 const p=await resolveIdentity(u);
 if(g!==generation||auth.currentUser?.uid!==u.uid)throw Error('The sign-in session changed. Please sign in again.');
 user=u;profile=p;
 let revoking=false;
 const revoke=async()=>{if(revoking||generation!==g)return;revoking=true;try{await signOut();}finally{onRevoked();}};
 authMonitor=sdk.onIdTokenChanged(auth,current=>{if(!current||current.uid!==p.uid||!current.emailVerified||emailOf(current)!==p.email)void revoke();},()=>void revoke());
 if(p.email!==OWNER)monitor=sdk.onSnapshot(sdk.doc(db,'users',p.email),s=>{
  if(s.metadata.fromCache)return;
  const d=s.data();if(!valid(u,d)||d.uid!==u.uid||d.role!==p.role||d.repId!==p.repId)void revoke();
 },()=>void revoke());
 return p;
}
export async function resume(onRevoked=()=>location.reload()){
 if(!await initialize())return null;
 const current=auth.currentUser;if(!current)return null;
 try{return await activate(current,onRevoked);}catch(e){await signOut();throw e;}
}
export async function signIn(onRevoked=()=>location.reload()){
 if(!await initialize())throw Error('Sign in is available only in NEX Live.');
 const provider=new sdk.GoogleAuthProvider();provider.setCustomParameters({prompt:'select_account'});
 const credential=await sdk.signInWithPopup(auth,provider);
 try{return await activate(credential.user,onRevoked);}catch(e){await signOut();throw e;}
}
export async function signOut(){++generation;stopMonitors();profile=null;user=null;if(auth)await sdk.signOut(auth);}
function must(){if(!profile||auth?.currentUser?.uid!==profile.uid)throw Error('Sign in to NEX Live first.');}
function ref(c,id){must();if(!validateId(c)||!validateId(id))throw Error('Invalid collection or record ID');return sdk.doc(db,c,id)}
function queryFor(c,opts={}){
 must();if(!validateId(c))throw Error('Invalid collection name');
 let field=opts.ownerField,value=opts.ownerValue;
 if(value===undefined){
  if(scopedHR.has(c)&&profile.role!=='country'){field='employeeUid';value=profile.uid;}
  else if(scopedRep.has(c)&&!['country','supervisor'].includes(profile.role)){field='repId';value=profile.repId;}
 }
 const col=sdk.collection(db,c);
 const constraints=value===undefined?[]:[sdk.where(field||'repId','==',value)]; if(c==='payroll'&&profile.role!=='country')constraints.push(sdk.where('status','==','final')); return constraints.length?sdk.query(col,...constraints):col;
}
const mapped=s=>({...s.data(),id:s.id});
export async function list(c,opts){const snap=await sdk.getDocsFromServer(queryFor(c,opts));return snap.docs.map(mapped);}
const backupCollections=new Set(['users','repSlots','entities','products','sales','targets','forecasts','visits','gifts','leaves','payroll','orders','inventory','leaveBalances','orderPrivate','invoiceRefs','onlineRefs','inventoryPrivate','inventoryLedger','financeLedger','financeAccounts','audit','migrationReview']);
export async function backupList(c){must();if(profile.email!==OWNER||profile.role!=='country'||!backupCollections.has(c))throw Error('Owner backup access required.');const snap=await sdk.getDocsFromServer(queryFor(c));return snap.docs.map(s=>({id:s.id,data:s.data()}));}
export async function get(c,id){const s=await sdk.getDocFromServer(ref(c,id));return s.exists()?mapped(s):null;}
const clean=o=>JSON.parse(JSON.stringify(o));
export async function create(c,id,record){return transaction(async tx=>{if(await tx.get(c,id))throw Error('Record already exists; no overwrite.');tx.put(c,id,record);return {...clean(record),id};});}
export async function put(c,id,record){const r=clean(record);await sdk.setDoc(ref(c,id),r);return {...r,id};}
export function watch(c,callback,opts={}){return sdk.onSnapshot(queryFor(c,opts),s=>{if(!s.metadata.fromCache)callback(s.docs.map(mapped));},err=>opts.onError?.(err));}
export async function transaction(fn){must();return sdk.runTransaction(db,async t=>fn({get:async(c,id)=>{const s=await t.get(ref(c,id));return s.exists()?mapped(s):null;},put:(c,id,data)=>t.set(ref(c,id),clean(data)),create:(c,id,data)=>t.set(ref(c,id),clean(data))}));}
export const cloud={isLive,initialize,resume,signIn,signOut,identity,list,backupList,get,put,create,watch,transaction};
if(typeof globalThis!=='undefined')globalThis.NexCloud=cloud;
async function saveUserAccess(record) {
 const {email,repId}=record;
 return transaction(async tx=>{
  const old=await tx.get('users',email);
  if(old?.repId&&old.repId!==repId)throw Error('A historical representative slot cannot be changed automatically.');
  const slot=repId?await tx.get('repSlots',repId):null;
  if(slot?.email&&slot.email!==email)throw Error('This territory slot is reserved for another employee. Use an explicit historical assignment migration.');
  if(slot&&!slot.email){if(!record.active||slot.name!==record.person)throw Error('Use the exact name of the reserved representative.');tx.put('repSlots',repId,{...slot,email});}
  if(repId&&!slot){if(!record.active)throw Error('Activate before assigning a new territory slot.');tx.put('repSlots',repId,{email,repId});}
  tx.put('users',email,{...record,...(old?.uid?{uid:old.uid}:{})});
 });
}
export function mountUserAdmin(root,{onChanged=()=>{}}={}){
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 if(identity()?.role!=='country'){root.textContent='Not authorized.';return;}
 const label={mr:'Representative 1',rep2:'Representative 2',rep3:'Representative 3',rep4:'Representative 4',supervisor:'Commercial Supervisor',country:'GM'};
 const repFor={mr:'NE-01',rep2:'NE-02',rep3:'NE-03',rep4:'NE-04'};
 async function render(){
 try{
 const [all,slots]=await Promise.all([list('users'),list('repSlots')]);
 root.innerHTML='<section class="nx-crm"><h2>Authorized Google accounts</h2><p>Users must sign in with the exact approved email. Do not enter passwords. Reserved representatives have no login until an approved email is bound.</p><ul>'+slots.filter(s=>!s.email).map(s=>'<li>'+esc(s.name)+' · '+esc(s.repId)+' · Pending email</li>').join('')+'</ul><form id="nx-new-user"><label>Google email<input type="email" name="email" required></label><label>Name<input name="person" required maxlength="120"></label><label>Role<select name="role">'+Object.entries(label).filter(([k])=>identity().email===OWNER||k!=='country').map(([k,v])=>'<option value="'+k+'">'+esc(v+(slots.find(s=>s.repId===repFor[k])?.name?' · '+slots.find(s=>s.repId===repFor[k]).name:''))+'</option>').join('')+'</select></label><button class="button primary">Save access</button></form><p role="status" id="nx-admin-feedback"></p><ul>'+all.filter(x=>x.email!==OWNER).map(x=>'<li><b>'+esc(x.person)+'</b> · '+esc(x.email)+' · '+esc(label[x.role]||x.role)+' · '+(x.active?'Active':'Disabled')+(x.email!==identity().email&&(x.role!=='country'||identity().email===OWNER)?' <button class="button ghost" data-user="'+esc(x.email)+'">'+(x.active?'Disable':'Enable')+'</button>':'')+'</li>').join('')+'</ul></section>';
 const form=root.querySelector('form');form.querySelector('select[name=role]').onchange=()=>{const pending=slots.find(s=>s.repId===repFor[form.elements.role.value]&&!s.email);if(pending)form.elements.person.value=pending.name;};form.querySelector('select[name=role]').onchange();form.onsubmit=async e=>{
  e.preventDefault();const f=new FormData(form),email=String(f.get('email')).trim().toLowerCase(),role=String(f.get('role')),person=String(f.get('person')).trim(),repId=repFor[role]||'';
  const feedback=root.querySelector('#nx-admin-feedback');
  try{if(email===OWNER||email===identity().email)throw Error('Owner/current user cannot be edited here.');if(!roles.includes(role)||!person||!email.includes('@'))throw Error('Invalid account');if(repId&&all.some(x=>x.email!==email&&x.repId===repId))throw Error('Representative slot already assigned.'); const existing=all.find(x=>x.email===email);await saveUserAccess({email,person,role,repId,active:true});await render();await onChanged();}catch(e){feedback.textContent=e.message;}
 };
 root.querySelectorAll('[data-user]').forEach(b=>b.onclick=async()=>{
  const d=all.find(x=>x.email===b.dataset.user);if(!d)return;
  try{await saveUserAccess({email:d.email,person:d.person,role:d.role,repId:d.repId,active:!d.active});await render();await onChanged();}catch(e){root.querySelector('#nx-admin-feedback').textContent=e.message;}
 });
 }catch(e){root.textContent='Unable to load account management: '+e.message;}
 }
 render();
}
