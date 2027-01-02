// Isolated client contract test: no SDK network or real account access.
import {readFile} from 'node:fs/promises';
import {test} from 'node:test';
import assert from 'node:assert/strict';
const raw=await readFile(new URL('../nex-cloud.mjs',import.meta.url),'utf8');
let serial=0;
async function fixture({email='rep@example.invalid',verified=true,uid='uid-1',bound='uid-1',role='mr',active=true,provider='google.com',signedIn=true,employeeUid,remembered=false,storageFails=false}={}){
 const u={email,emailVerified:verified,uid,displayName:'Test user'}, d={email,uid:bound,active,role,repId:'NE-01',person:'Test user',...(employeeUid?{employeeUid}:{})};
 const auth={currentUser:signedIn?u:null,authStateReady:async()=>{}};let authArgs,cache,unsubscribe=0,revoked=0,signedOut=0,snapshot,persistenceCalls=[];const prefs=new Map(remembered?[['nex-remember-google-session-v1','1']]:[]);globalThis.localStorage={getItem:k=>prefs.get(k)||null,setItem:(k,v)=>prefs.set(k,v),removeItem:k=>prefs.delete(k)};
 const f={memoryLocalCache:()=>({memory:true}),initializeFirestore:(x,o)=>{cache=o.localCache;return{};},doc:(db,c,id)=>({c,id}),collection:(db,c)=>({c}),getDocFromServer:async()=>({exists:()=>true,data:()=>d}),getDocsFromServer:async()=>({docs:[{id:'raw-id',data:()=>({x:1})}]}),updateDoc:async(_,patch)=>Object.assign(d,patch),onSnapshot:(_,cb)=>{snapshot=cb;return()=>unsubscribe++;}};
 const a={initializeAuth:(_,opts)=>{authArgs=opts;return auth;},browserLocalPersistence:'local',browserSessionPersistence:'session',inMemoryPersistence:'memory',setPersistence:async(_,mode)=>{persistenceCalls.push(mode);if(storageFails&&mode==='local')throw Error('Unavailable');},browserPopupRedirectResolver:'popup',getIdTokenResult:async()=>({signInProvider:provider,claims:{email,email_verified:verified}}),onIdTokenChanged:()=>()=>unsubscribe++,signOut:async()=>{signedOut++;auth.currentUser=null;},GoogleAuthProvider:class{setCustomParameters(){}},signInWithPopup:async()=>{auth.currentUser=u;return{user:u};}};
 globalThis.__nexMocks={app:{initializeApp:()=>({})},a,f,cfg:{firebaseConfig:{projectId:'nex-wellness-48243',apiKey:'test'}}};globalThis.location={search:'?live=1',hostname:'localhost',reload:()=>{}};
 const source=raw.replace(/\.\/nex-collections-model\.mjs\?v=\d+/,new URL('../nex-collections-model.mjs',import.meta.url).href).replace(/\.\/nex-access\.mjs\?v=\d+/,new URL('../nex-access.mjs',import.meta.url).href).replace("import('./nex-firebase-config.mjs')",'Promise.resolve(globalThis.__nexMocks.cfg)').replace("import(base+'firebase-app.js')",'Promise.resolve(globalThis.__nexMocks.app)').replace("import(base+'firebase-auth.js')",'Promise.resolve(globalThis.__nexMocks.a)').replace("import(base+'firebase-firestore.js')",'Promise.resolve(globalThis.__nexMocks.f)');
 const m=await import('data:text/javascript,'+encodeURIComponent(source+'\n// fixture '+serial++));
 return {m,auth,d,prefs,persistenceCalls,get authArgs(){return authArgs},get cache(){return cache},get signedOut(){return signedOut},get unsubscribe(){return unsubscribe},get revoked(){return revoked},onRevoked:()=>revoked++,update:(data,fromCache=false)=>snapshot({metadata:{fromCache},data:()=>data})};
}
test('resume verifies existing approved session; only tab token persists, no business cache',async()=>{const x=await fixture();let p=await x.m.resume(x.onRevoked);assert.equal(p.uid,'uid-1');assert.deepEqual(x.authArgs.persistence,['session','memory']);assert.deepEqual(x.cache,{memory:true});assert.equal(x.signedOut,0);assert.equal(x.m.identity().email,'rep@example.invalid');await x.m.signOut();assert.equal(x.m.identity(),null);assert.equal(x.signedOut,1);assert.equal(x.unsubscribe,2);});
test('empty or rejected stored session fails closed',async()=>{let x=await fixture({signedIn:false});assert.equal(await x.m.resume(),null);for(const options of [{active:false},{verified:false},{bound:'wrong'},{provider:'password'}]){x=await fixture(options);await assert.rejects(x.m.resume());assert.equal(x.m.identity(),null);assert.equal(x.signedOut,1);}});
test('resume and popup share revocation rules, cached events ignored',async()=>{let x=await fixture();await x.m.resume(x.onRevoked);x.update({...x.d,active:false},true);assert.ok(x.m.identity());x.update({...x.d,active:false});await new Promise(r=>setImmediate(r));assert.equal(x.revoked,1);assert.equal(x.m.identity(),null);x=await fixture({signedIn:false});await x.m.signIn(x.onRevoked);x.update({...x.d,uid:'wrong'});await new Promise(r=>setImmediate(r));assert.equal(x.revoked,1);assert.equal(x.m.identity(),null);});
test('owner exact raw backup only, restricted collections',async()=>{let x=await fixture();await x.m.resume();await assert.rejects(x.m.backupList('repSlots'));x=await fixture({email:'baselghanem21@gmail.com'});await x.m.resume();assert.deepEqual(await x.m.backupList('repSlots'),[{id:'raw-id',data:{x:1}}]);await assert.rejects(x.m.backupList('notifications'));});

test('representative directory changes refresh the effective identity without sign-out; cached events ignored',async()=>{
 const x=await fixture();await x.m.resume(x.onRevoked);
 assert.equal(x.m.identity().entityEditEnabled,true);
 x.update({...x.d,entityEditEnabled:false},true);assert.equal(x.m.identity().entityEditEnabled,true);
 x.update({...x.d,entityEditEnabled:false});assert.equal(x.m.identity().entityEditEnabled,false);assert.equal(x.revoked,1);
 x.update({...x.d,entityEditEnabled:true});assert.equal(x.m.identity().entityEditEnabled,true);assert.equal(x.revoked,2);assert.equal(x.signedOut,0);
});
test('replacement profile retains stable employee key; retired old login revokes existing live session',async()=>{
 let x=await fixture({uid:'new-uid',bound:'new-uid',employeeUid:'old-uid'});
 const me=await x.m.resume(x.onRevoked);assert.equal(me.uid,'new-uid');assert.equal(me.employeeUid,'old-uid');
 x=await fixture();await x.m.resume(x.onRevoked);
 x.update({...x.d,active:false,deleted:true,replacedBy:'new@example.invalid'});
 await new Promise(r=>setImmediate(r));assert.equal(x.signedOut,1);assert.equal(x.revoked,1);assert.equal(x.m.identity(),null);
});

test('Remember me explicitly selects local persistence, resumes after a new browser launch, opt-out selects session and logout clears identity',async()=>{
 let x=await fixture({signedIn:false});
 assert.equal(x.m.rememberPreference(),false);await x.m.signIn(x.onRevoked,{remember:true});
 assert.deepEqual(x.persistenceCalls,['local']);assert.equal(x.m.rememberPreference(),true);assert.equal(x.prefs.get('nex-remember-google-session-v1'),'1');
 assert.deepEqual(x.cache,{memory:true});
 x=await fixture({remembered:true,signedIn:true});await x.m.resume(x.onRevoked);
 assert.deepEqual(x.authArgs.persistence,['local','session','memory']);assert.equal(x.m.identity().uid,'uid-1');
 await x.m.signOut();assert.equal(x.m.identity(),null);assert.equal(x.auth.currentUser,null);
 x=await fixture({remembered:true,signedIn:false});await x.m.signIn(x.onRevoked,{remember:false});
 assert.deepEqual(x.persistenceCalls,['session']);assert.equal(x.m.rememberPreference(),false);
 x=await fixture({signedIn:false,storageFails:true});await assert.rejects(x.m.signIn(x.onRevoked,{remember:true}),/Uncheck Remember me/);assert.equal(x.auth.currentUser,null);
});
