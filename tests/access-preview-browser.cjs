const assert=require('node:assert/strict'),{chromium}=require('playwright-core'),{createServer}=require('node:http'),{readFileSync}=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..');const pkg=require('@sparticuz/chromium'),engine=pkg.default||pkg;
const fixture=`
const owner={email:'baselghanem21@gmail.com',uid:'owner',displayName:'Owner fixture',emailVerified:true};
const profiles={
 'rep@example.invalid':{email:'rep@example.invalid',uid:'rep',role:'mr',repId:'NE-01',person:'Representative fixture',active:true},
 'gm@example.invalid':{email:'gm@example.invalid',uid:'gm',role:'country',repId:'',person:'General manager fixture',active:true},
 'sup@example.invalid':{email:'sup@example.invalid',uid:'sup',role:'supervisor',repId:'',person:'Supervisor fixture',active:true,permissions:{orders:'hidden',settings:'hidden',stock:'view',targets:'view',gifts:'hidden'}}
};
const auth={currentUser:new URLSearchParams(location.search).get('actor')==='sup'?{...profiles['sup@example.invalid'],emailVerified:true}:owner,authStateReady:async()=>{}};
const db={users:profiles,repSlots:{'NE-01':{repId:'NE-01',email:'rep@example.invalid'},'NE-02':{repId:'NE-02',name:'Other fixture'}},products:{sku:{id:'sku',name:'Fixture SKU',price:3,active:true}},entities:{a:{id:'a',name:'Assigned pharmacy',repId:'NE-01',type:'pharmacy',area:'Amman',active:true},b:{id:'b',name:'Other territory pharmacy',repId:'NE-02',type:'pharmacy',area:'Amman',active:true}},sales:{},targets:{},inventory:{},inventoryPrivate:{},inventoryLedger:{},orders:{},gifts:{},visits:{},leaves:{},payroll:{},leaveBalances:{},financeLedger:{},financeAccounts:{},orderPrivate:{}};
const snap=(c,id)=>({exists:()=>Object.hasOwn(db[c]||{},id),id,data:()=>db[c]?.[id],metadata:{fromCache:false}});
export const initializeApp=()=>({}),initializeAuth=()=>auth, getIdTokenResult=async u=>({signInProvider:'google.com',claims:{email:u.email,email_verified:true}}),onIdTokenChanged=()=>()=>{},signOut=async()=>{},memoryLocalCache=()=>({}),initializeFirestore=()=>({}),doc=(_,c,id)=>({c,id}),collection=(_,c)=>({c}),where=(field,_,value)=>({field,value}),query=(r,...filters)=>({...r,filters}),getDocFromServer=async r=>snap(r.c,r.id),getDocsFromServer=async r=>({docs:Object.keys(db[r.c]||{}).filter(id=>(r.filters||[]).every(f=>db[r.c][id][f.field]===f.value)).map(id=>snap(r.c,id))}),onSnapshot=()=>()=>{},runTransaction=async()=>{throw Error('Fixture prohibits writes')},setDoc=async()=>{throw Error('Fixture prohibits writes')},updateDoc=async()=>{throw Error('Fixture prohibits writes')};
`;
const mime={'.html':'text/html','.css':'text/css','.mjs':'text/javascript','.js':'text/javascript','.svg':'image/svg+xml','.webp':'image/webp','.woff2':'font/woff2','.webmanifest':'application/manifest+json'};
const server=createServer((req,res)=>{try{
const target=new URL(req.url,'http://localhost').pathname;if(target==='/fixture-sdk.mjs'){res.writeHead(200,{'Content-Type':'text/javascript'});return res.end(fixture)}
const file=path.resolve(root,'.'+(target==='/'?'/index.html':target));if(!file.startsWith(root+'/'))throw Error();let buf=readFileSync(file);
if(target==='/nex-cloud.mjs'){buf=buf.toString().replace("import(base+'firebase-app.js')","import('./fixture-sdk.mjs')").replace("import(base+'firebase-auth.js')","import('./fixture-sdk.mjs')").replace("import(base+'firebase-firestore.js')","import('./fixture-sdk.mjs')");}
res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream'});res.end(buf)}catch{res.writeHead(404);res.end()}});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const b=await chromium.launch({executablePath:await engine.executablePath(),headless:true,args:engine.args});
try{const url='http://127.0.0.1:'+server.address().port+'/?live=1';const p=await b.newPage({viewport:{width:390,height:844},reducedMotion:'reduce',serviceWorkers:'block'});const errors=[];p.on('pageerror',e=>errors.push(e.message));
await p.goto(url);await p.locator('#boot').waitFor({state:'hidden'});await p.locator('#shell[data-workspace=country]').waitFor();const nav=id=>p.locator('#mobile-nav [data-page="'+id+'"],#sidebar-nav [data-page="'+id+'"]').first();
const open=async id=>{await p.evaluate(id=>document.querySelector('#sidebar-nav [data-page="'+id+'"]').click(),id);};
await open('users');await p.locator('[data-preview-user="rep@example.invalid"]').waitFor({state:'visible'});await p.locator('[data-preview-user="rep@example.invalid"]').click();
await p.locator('#nx-preview-strip').waitFor();assert.match(await p.locator('#nx-preview-strip').innerText(),/Representative fixture/);assert.equal(await p.locator('#sidebar-nav [data-page="users"]').count(),0);
await open('accounts');await p.getByText('Assigned pharmacy',{exact:false}).first().waitFor();assert.equal(await p.getByText('Other territory pharmacy',{exact:false}).count(),0);
const blocked=await p.evaluate(async()=>{try{await NexCloud.put('entities','fake',{});return false}catch(e){return /preview is read-only/i.test(e.message)}});assert(blocked);
await open('orders');await p.getByRole('button',{name:'+ New order'}).waitFor();assert(await p.getByRole('button',{name:'+ New order'}).isDisabled());
await p.locator('#nx-preview-exit').click();await p.locator('#nx-preview-strip').waitFor({state:'hidden'});await p.locator('[data-preview-user="sup@example.invalid"]').click();
await p.locator('#nx-preview-strip').waitFor();assert.match(await p.locator('#nx-preview-strip').innerText(),/Supervisor fixture/);await p.getByText('Track performance, review orders and coach your team.',{exact:true}).waitFor();assert.equal(await p.locator('#sidebar-nav [data-page="orders"]').count(),0);
await open('stock');await p.getByText('Warehouse access · view only').waitFor();assert.equal(await p.getByText('Finance & returns').count(),0);
await p.locator('#nx-preview-exit').click();await p.locator('#nx-preview-strip').waitFor({state:'hidden'});await p.locator('[data-preview-user="gm@example.invalid"]').click();
await p.locator('#nx-preview-strip').waitFor();assert.match(await p.locator('#nx-preview-strip').innerText(),/General manager fixture/);
for(const id of ['import','migration','backup'])assert.equal(await p.locator('#sidebar-nav [data-page="'+id+'"]').count(),0);
assert.equal(await p.locator('#sidebar-nav [data-page="users"]').count(),1);
await p.locator('#nx-preview-exit').click();await p.locator('#nx-preview-strip').waitFor({state:'hidden'});await open('users');assert.equal(await p.locator('#nx-workspace-tabs [data-page="backup"]').count(),1);assert.deepEqual(errors,[]);
await p.close();const q=await b.newPage({viewport:{width:1440,height:920},reducedMotion:'reduce',serviceWorkers:'block'});await q.goto(url+'&actor=sup');await q.locator('#shell[data-workspace=supervisor]').waitFor();assert.equal(await q.locator('#sidebar-nav [data-page="orders"]').count(),0);assert.equal(await q.locator('#sidebar-nav [data-page="settings"]').count(),0);
await q.locator('#sidebar-nav [data-page="stock"]').click();await q.getByText('Warehouse access · view only').waitFor();assert.equal(await q.locator('[data-live-op="stock"]').count(),0);
await q.locator('#sidebar-nav [data-workspace-group=targets]').click();await q.locator('#nx-workspace-tabs [data-page=targets]').click();await q.locator('form[data-sales-form="target"]').waitFor({state:'hidden'});console.log('PASS real NEX entry point: owner preview rep/supervisor/GM, scoped account data, mutation blocked, owner-only tools, supervisor hidden/read-only surfaces on mobile/desktop');
}finally{await b.close();server.close();}})().catch(e=>{console.error(e);process.exitCode=1;server.close()});
