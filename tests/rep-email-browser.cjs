// Real NEX entry point, isolated synthetic SDK and local browser. No production network.
const assert=require('node:assert/strict'),{chromium}=require('playwright'),{createServer}=require('node:http'),{readFileSync}=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..');const pkg=require('@sparticuz/chromium'),engine=pkg.default||pkg;
const fixture=`
const old='previous@example.invalid',next='replacement@example.invalid',owner={email:'baselghanem21@gmail.com',uid:'owner',displayName:'Owner fixture',emailVerified:true};
const profiles={
 [old]:{email:old,uid:'rep-original',role:'mr',repId:'NE-01',person:'Representative fixture',active:true},
 'gm@example.invalid':{email:'gm@example.invalid',uid:'gm',role:'country',repId:'',person:'GM fixture',active:true}
};
const auth={currentUser:new URLSearchParams(location.search).get('actor')==='gm'?{...profiles['gm@example.invalid'],emailVerified:true}:owner,authStateReady:async()=>{}};
const db={users:profiles,repSlots:{'NE-01':{id:'NE-01',repId:'NE-01',name:'Representative fixture',email:old}},products:{p:{id:'p',name:'Fixture SKU',price:3,active:true}},entities:{a:{id:'a',name:'Assigned pharmacy',repId:'NE-01',type:'pharmacy',area:'Amman',active:true},b:{id:'b',name:'Other pharmacy',repId:'NE-02',type:'pharmacy',area:'Amman',active:true}},sales:{history:{id:'history',repId:'NE-01',date:'2026-12-28',productId:'p',customerId:'a',units:1,value:3}},targets:{},inventory:{},inventoryPrivate:{},inventoryLedger:{},orders:{},gifts:{},visits:{},leaves:{},payroll:{},leaveBalances:{},financeLedger:{},financeAccounts:{},orderPrivate:{}};
const snap=(c,id)=>({exists:()=>Object.hasOwn(db[c]||{},id),id,data:()=>db[c]?.[id],metadata:{fromCache:false}});
const writes=[];globalThis.fixtureState=()=>({data:structuredClone(db),writes:structuredClone(writes)});
export const initializeApp=()=>({}),initializeAuth=()=>auth, getIdTokenResult=async u=>({signInProvider:'google.com',claims:{email:u.email,email_verified:true}}),onIdTokenChanged=()=>()=>{},signOut=async()=>{},memoryLocalCache=()=>({}),initializeFirestore=()=>({}),doc=(_,c,id)=>({c,id}),collection=(_,c)=>({c}),where=(field,_,value)=>({field,value}),query=(r,...filters)=>({...r,filters}),getDocFromServer=async r=>snap(r.c,r.id),getDocsFromServer=async r=>({docs:Object.keys(db[r.c]||{}).filter(id=>(r.filters||[]).every(f=>db[r.c][id][f.field]===f.value)).map(id=>snap(r.c,id))}),onSnapshot=()=>()=>{},runTransaction=async(_,f)=>{const queue=[];const result=await f({get:async r=>snap(r.c,r.id),set:(r,data)=>queue.push({c:r.c,id:r.id,data})});for(const x of queue){if(!['users','repSlots'].includes(x.c))throw Error('Unexpected business write');db[x.c][x.id]=structuredClone(x.data)}writes.push(queue);return result;},setDoc=async()=>{throw Error('Unexpected direct write')},updateDoc=async()=>{throw Error('Unexpected direct write')};
`;
const mime={'.html':'text/html','.css':'text/css','.mjs':'text/javascript','.js':'text/javascript','.svg':'image/svg+xml','.webp':'image/webp','.woff2':'font/woff2','.webmanifest':'application/manifest+json'};
const server=createServer((req,res)=>{try{
 const target=new URL(req.url,'http://localhost').pathname;if(target==='/fixture-sdk.mjs'){res.writeHead(200,{'Content-Type':'text/javascript'});return res.end(fixture)}
 const file=path.resolve(root,'.'+(target==='/'?'/index.html':target));if(!file.startsWith(root+'/'))throw Error();let buf=readFileSync(file);
 if(target==='/nex-cloud.mjs')buf=buf.toString().replace("import(base+'firebase-app.js')","import('./fixture-sdk.mjs')").replace("import(base+'firebase-auth.js')","import('./fixture-sdk.mjs')").replace("import(base+'firebase-firestore.js')","import('./fixture-sdk.mjs')");
 res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream'});res.end(buf);
}catch{res.writeHead(404);res.end()}});
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const b=await chromium.launch({executablePath:await engine.executablePath(),headless:true,args:engine.args});
 const origin='http://127.0.0.1:'+server.address().port,old='previous@example.invalid',next='replacement@example.invalid';
 async function page(actor='owner'){
  const p=await b.newPage({viewport:{width:1440,height:920},reducedMotion:'reduce',serviceWorkers:'block'});
  await p.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());await p.goto(origin+'/?live=1&actor='+actor);
  await p.locator('#boot').waitFor({state:'hidden'});await p.locator('#shell[data-workspace=country]').waitFor();
  await p.locator('#sidebar-nav [data-page="users"]').click();await p.locator('[data-action="edit"][data-user="'+old+'"]').click();return p;
 }
 try{
  const p=await page(),errors=[];p.on('pageerror',e=>errors.push(e.message));const before=await p.evaluate(()=>fixtureState());
  await p.getByLabel('New Google email').fill('Replacement@Example.Invalid');
  p.once('dialog',async dialog=>{assert.match(dialog.message(),/previous@example.invalid to replacement@example.invalid/);await dialog.accept()});
  await p.getByRole('button',{name:'Change email',exact:true}).click();
  await p.getByText('Email changed. The previous login is revoked.').waitFor();
  const after=await p.evaluate(()=>fixtureState());assert.equal(after.writes.length,1);assert.equal(after.writes[0].length,3);
  assert.equal(after.data.users[old].active,false);assert.equal(after.data.users[old].replacedBy,next);assert.equal(after.data.users[next].repId,'NE-01');assert.equal(after.data.users[next].uid,undefined);assert.equal(after.data.users[next].employeeUid,'rep-original');assert.equal(after.data.repSlots['NE-01'].email,next);assert.deepEqual(after.data.sales,before.data.sales);
  await p.getByLabel('Show deleted accounts').check();await p.getByText('Email replaced',{exact:true}).waitFor();assert.equal(await p.locator('[data-action="restore"][data-user="'+old+'"]').count(),0);
  await p.locator('[data-preview-user="'+next+'"]').click();await p.locator('#nx-preview-strip').waitFor();await p.locator('#sidebar-nav [data-page="accounts"]').click();await p.getByText('Assigned pharmacy',{exact:false}).first().waitFor();assert.equal(await p.getByText('Other pharmacy',{exact:false}).count(),0);assert.deepEqual(errors,[]);
  await p.close();
  const q=await page('gm');assert.equal(await q.getByRole('button',{name:'Change email',exact:true}).count(),0);await q.close();
  console.log('PASS NEX entry point: owner-only email change, one 3-document transaction, preserved territory/history and preview, old access hidden/protected, ordinary GM excluded.');
 }finally{await b.close();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1;server.close()});
