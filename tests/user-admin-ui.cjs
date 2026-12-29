// Isolated UI + transaction contract. No production or external network.
const {test}=require('node:test'),assert=require('node:assert/strict'),{readFileSync}=require('node:fs'),{JSDOM}=require('jsdom');
const source=readFileSync('nex-cloud.mjs','utf8').replace('./nex-access.mjs?v=2',require('node:url').pathToFileURL(require('node:path').resolve('nex-access.mjs')).href).replace("import('./nex-firebase-config.mjs')",'Promise.resolve(globalThis.__adminMock.cfg)').replace("import(base+'firebase-app.js')",'Promise.resolve(globalThis.__adminMock.app)').replace("import(base+'firebase-auth.js')",'Promise.resolve(globalThis.__adminMock.authSDK)').replace("import(base+'firebase-firestore.js')",'Promise.resolve(globalThis.__adminMock.fs)');
const tick=()=>new Promise(r=>setTimeout(r,0));
test('GM directory supports new reps, reserved slots, supervisor/GM and revoke/restore without touching history',async()=>{
 const dom=new JSDOM('<main id="root"></main>',{url:'https://example.invalid/?live=1'});
 globalThis.location=dom.window.location;globalThis.confirm=()=>true;
 const owner={email:'baselghanem21@gmail.com',emailVerified:true,uid:'owner-uid',displayName:'Owner'};
 const auth={currentUser:owner,authStateReady:async()=>{}};
 const data={users:{},repSlots:{'NE-01':{id:'NE-01',repId:'NE-01',name:'Known Rep'}},sales:{history:{repId:'NE-01',value:10}}};
 const snapshot=(c,id)=>({exists:()=>Object.hasOwn(data[c]||{},id),data:()=>data[c]?.[id],id});
 const fs={memoryLocalCache:()=>({}),initializeFirestore:()=>({}),doc:(_,c,id)=>({c,id}),collection:(_,c)=>({c}),getDocsFromServer:async({c})=>({docs:Object.keys(data[c]||{}).map(id=>snapshot(c,id))}),runTransaction:async(_,fn)=>{const writes=[];await fn({get:async({c,id})=>snapshot(c,id),set:({c,id},r)=>writes.push([c,id,r])});for(const [c,id,r] of writes)(data[c]??={})[id]=structuredClone(r);}};
 globalThis.__adminMock={cfg:{firebaseConfig:{projectId:'nex-wellness-48243',apiKey:'fake'}},app:{initializeApp:()=>({})},fs,authSDK:{initializeAuth:()=>auth,getIdTokenResult:async()=>({signInProvider:'google.com',claims:{email:owner.email,email_verified:true}}),onIdTokenChanged:()=>()=>{},signOut:async()=>{}}};
 const m=await import('data:text/javascript,'+encodeURIComponent(source));await m.resume();
 const root=dom.window.document.querySelector('#root');m.mountUserAdmin(root);await tick();
 const find=()=>root.querySelector('form');
 async function add(e,n,r,slot='new'){const form=find();form.elements.email.value=e;form.elements.person.value=n;form.elements.role.value=r;form.elements.role.dispatchEvent(new dom.window.Event('change'));if(r==='mr'){form.elements.slot.value=slot;form.elements.slot.dispatchEvent(new dom.window.Event('change'));}await form.onsubmit({preventDefault(){}});await tick();}
 await add('rep@example.invalid','Known Rep','mr','NE-01');assert.equal(data.repSlots['NE-01'].email,'rep@example.invalid');
 await add('extra@example.invalid','Extra Rep','mr');assert.match(data.users['extra@example.invalid'].repId,/^NE-R-[A-F0-9]{16}$/);
 await add('supervisor@example.invalid','Supervisor','supervisor');assert.equal(data.users['supervisor@example.invalid'].role,'supervisor');
 await add('gm@example.invalid','GM','country');assert.equal(data.users['gm@example.invalid'].role,'country');
 const getBtn=(action,email)=>root.querySelector('[data-action="'+action+'"][data-user="'+email+'"]');
 let e='rep@example.invalid';data.users[e].uid='rep-uid';
 await getBtn('toggle',e).onclick();await tick();assert.equal(data.users[e].active,false);
 await getBtn('toggle',e).onclick();await tick();assert.equal(data.users[e].active,true);
 await getBtn('delete',e).onclick();await tick();assert.equal(data.users[e].active,false);assert.equal(data.users[e].deleted,true);assert.equal(data.users[e].uid,'rep-uid');assert.equal(data.repSlots['NE-01'].email,e);assert.equal(data.sales.history.value,10);
 assert.equal(getBtn('restore',e),null);root.querySelector('#nua-archived').checked=true;root.querySelector('#nua-archived').onchange({target:{checked:true}});await tick();
 await getBtn('restore',e).onclick();await tick();assert.equal(data.users[e].deleted,false);assert.equal(data.users[e].active,false);
 assert.equal(getBtn('delete',owner.email),null);
 await getBtn('edit',e).onclick();await tick();assert.equal(find().elements.role.disabled,true);assert.match(root.querySelector('#nua-perms').textContent,/Assigned territory only/);
 await assert.rejects(m.saveUserAccess({email:owner.email,person:'Oops',role:'country',repId:'',active:false}),/protected/);
 await assert.rejects(m.saveUserAccess({email:e,person:'Changed',role:'country',repId:'',active:true}),/Historical/);
});
