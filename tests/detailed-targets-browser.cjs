const assert=require('node:assert/strict'),{chromium}=require('playwright-core'),{createServer}=require('node:http'),{readFileSync}=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..');
const fixture=`
const params=new URLSearchParams(location.search),actor=params.get('actor')||'rep';
const profiles={
 'rep@example.invalid':{email:'rep@example.invalid',uid:'rep',role:'mr',repId:'NE-01',person:'Representative One',active:true,...(params.get('disabled')==='1'?{entityEditEnabled:false}:{})},
 'rep2@example.invalid':{email:'rep2@example.invalid',uid:'rep2',role:'rep2',repId:'NE-02',person:'Representative Two',active:true},
 'gm@example.invalid':{email:'gm@example.invalid',uid:'gm',role:'country',repId:'',person:'Manager fixture',active:true},
 'sup@example.invalid':{email:'sup@example.invalid',uid:'sup',role:'supervisor',repId:'',person:'Supervisor fixture',active:true,permissions:params.has('mode')?{targets:params.get('mode')}:{targets:'edit'}}
};
const auth={currentUser:{...profiles[actor+'@example.invalid'],emailVerified:true},authStateReady:async()=>{}};
const db={users:profiles,repSlots:{'NE-01':{repId:'NE-01',email:'rep@example.invalid'},'NE-02':{repId:'NE-02',email:'rep2@example.invalid'}},products:{sku:{id:'sku',name:'Fixture SKU',price:3,active:true}},entities:{a:{id:'a',name:'Assigned pharmacy',repId:'NE-01',type:'pharmacy',area:'Amman',active:true,sourceSample:'Historical source'},c:{id:'c',name:'Assigned doctor',repId:'NE-01',type:'doctor',area:'Amman',active:true},b:{id:'b',name:'Other territory pharmacy',repId:'NE-02',type:'pharmacy',area:'Amman',active:true}},sales:{},targets:{},inventory:{},inventoryPrivate:{},inventoryLedger:{},orders:{},gifts:{},visits:{},leaves:{},payroll:{},leaveBalances:{},financeLedger:{},financeAccounts:{},orderPrivate:{}};
const writes=[];globalThis.fixtureData={db,writes};
const snap=(c,id)=>({exists:()=>Object.hasOwn(db[c]||{},id),id,data:()=>db[c]?.[id]?structuredClone(db[c][id]):undefined,metadata:{fromCache:false}});
const save=(r,value)=>{writes.push({c:r.c,id:r.id,value:structuredClone(value)});(db[r.c]||={})[r.id]=structuredClone(value)};
const update=(r,value)=>save(r,{...db[r.c][r.id],...value});
export const initializeApp=()=>({}),initializeAuth=()=>auth,getIdTokenResult=async u=>({signInProvider:'google.com',claims:{email:u.email,email_verified:true}}),onIdTokenChanged=()=>()=>{},signOut=async()=>{},memoryLocalCache=()=>({}),initializeFirestore=()=>({}),doc=(_,c,id)=>({c,id}),collection=(_,c)=>({c}),where=(field,_,value)=>({field,value}),query=(r,...filters)=>({...r,filters}),getDocFromServer=async r=>snap(r.c,r.id),getDocsFromServer=async r=>({docs:Object.keys(db[r.c]||{}).filter(id=>(r.filters||[]).every(f=>db[r.c][id][f.field]===f.value)).map(id=>snap(r.c,id))}),onSnapshot=()=>()=>{},runTransaction=async(_,fn)=>fn({get:async r=>snap(r.c,r.id),set:save}),setDoc:save,updateDoc:update;
`.replace('setDoc:save,updateDoc:update','setDoc=save,updateDoc=update');
const mime={'.html':'text/html','.css':'text/css','.mjs':'text/javascript','.js':'text/javascript','.svg':'image/svg+xml','.webp':'image/webp','.woff2':'font/woff2','.webmanifest':'application/manifest+json'};
const server=createServer((req,res)=>{try{
 const route=new URL(req.url,'http://localhost').pathname;if(route==='/fixture-sdk.mjs'){res.writeHead(200,{'Content-Type':'text/javascript'});return res.end(fixture)}
 const f=path.resolve(root,'.'+(route==='/'?'/index.html':route));if(!f.startsWith(root+'/'))throw Error();let buf=readFileSync(f);
 if(route==='/nex-cloud.mjs')buf=buf.toString().replace("import(base+'firebase-app.js')","import('./fixture-sdk.mjs')").replace("import(base+'firebase-auth.js')","import('./fixture-sdk.mjs')").replace("import(base+'firebase-firestore.js')","import('./fixture-sdk.mjs')");
 res.writeHead(200,{'Content-Type':mime[path.extname(f)]||'application/octet-stream'});res.end(buf);
}catch{res.writeHead(404);res.end()}});
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const engine=process.env.NEX_CHROMIUM?{args:['--no-sandbox','--disable-dev-shm-usage']}:require('@sparticuz/chromium');const enginePackage=engine.default||engine;
 const b=await chromium.launch({executablePath:process.env.NEX_CHROMIUM||await enginePackage.executablePath(),args:enginePackage.args,headless:true});

 const errors=[];
 const load=async(actor,extra='',mobile=false)=>{
  const p=await b.newPage({viewport:mobile?{width:390,height:844}:{width:1440,height:920},reducedMotion:'reduce',serviceWorkers:'block'});p.on('pageerror',e=>errors.push(e.message));
  await p.goto('http://127.0.0.1:'+server.address().port+'/?live=1&actor='+actor+extra);
  await p.locator('#shell[data-workspace]').waitFor({state:'visible'});await p.locator('#boot').waitFor({state:'hidden'});
  await p.evaluate(()=>document.querySelector('#sidebar-nav [data-page=targets]').click());await p.getByRole('heading',{name:'Targets and performance',exact:true}).waitFor();
  return p;
 };
 try{
  let p=await load('gm');
  const form=p.locator('[data-sales-form=detail]');
  await form.locator('[name=rep]').selectOption('NE-01');
  assert.equal(await form.locator('[name=areaKey] option').count(),2);
  await form.locator('[name=areaKey]').selectOption({label:'Amman'});
  await form.locator('[name=productId]').selectOption('sku');
  await form.locator('[name=targetUnits]').fill('20');
  await form.locator('[name=sales]').fill('60.125');
  await form.getByRole('button',{name:'Save SKU target'}).click();await p.getByText('SKU target saved.',{exact:true}).waitFor();
  const stored=await p.evaluate(()=>fixtureData.writes.at(-1));
  assert.equal(stored.c,'targets');assert.equal(stored.value.targetUnits,20);assert.equal(stored.value.sales,60125);assert.equal(stored.value.repId,'NE-01');
  await p.getByRole('button',{name:/Edit Representative One.*Amman.*Fixture SKU/}).click();
  assert.equal(await form.locator('[name=targetUnits]').inputValue(),'20');
  await form.locator('[name=targetUnits]').fill('25');await form.getByRole('button',{name:'Save SKU target'}).click();await p.getByText('SKU target saved.',{exact:true}).waitFor();
  assert.equal(await p.evaluate(()=>Object.keys(fixtureData.db.targets).length),1);assert.equal(await p.evaluate(()=>fixtureData.writes.at(-1).value.targetUnits),25);
  await p.close();
  p=await load('sup','&mode=view');assert.equal(await p.locator('[data-sales-form=detail]').count(),0);await p.close();
  p=await load('rep','',true);assert.equal(await p.locator('[data-sales-form=detail]').count(),0);
  assert(await p.evaluate(()=>document.scrollingElement.scrollWidth<=innerWidth+1));await p.close();
  assert.deepEqual(errors,[]);console.log('TARGETS LIVE ENTRY: exact record, edit upsert, supervisor view-only, representative mobile PASS');
 }finally{await b.close();server.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
