const assert=require('node:assert/strict'),{chromium}=require('playwright-core'),{createServer}=require('node:http'),{readFileSync}=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..');
const fixture=`
const params=new URLSearchParams(location.search),actor=params.get('actor')||'rep';
const profiles={
 'rep@example.invalid':{email:'rep@example.invalid',uid:'rep',role:'mr',repId:'NE-01',person:'Representative One',active:true,...(params.get('disabled')==='1'?{entityEditEnabled:false}:{})},
 'rep2@example.invalid':{email:'rep2@example.invalid',uid:'rep2',role:'rep2',repId:'NE-02',person:'Representative Two',active:true},
 'gm@example.invalid':{email:'gm@example.invalid',uid:'gm',role:'country',repId:'',person:'Manager fixture',active:true},
 'sup@example.invalid':{email:'sup@example.invalid',uid:'sup',role:'supervisor',repId:'',person:'Supervisor fixture',active:true,permissions:params.has('mode')?{accounts:params.get('mode')}:{accounts:'edit'}}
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
  return p;
 };
 const open=async(p,id)=>{await p.evaluate(id=>document.querySelector('#sidebar-nav [data-page="'+id+'"]').click(),id);await p.getByRole('heading',{name:'Client directory',exact:true}).waitFor()};
 try{
  let p=await load('rep','',true);await open(p,'accounts');
  assert.equal(await p.getByText('Other territory pharmacy',{exact:false}).count(),0);
  assert.equal(await p.locator('[data-live="rep-toggle"]').count(),0);
  const add=p.locator('form[data-live="entity"]');assert.deepEqual(await add.locator('[name=entityType] option').evaluateAll(xs=>xs.map(x=>x.value)),['','pharmacy','doctor']);
  await add.locator('[name=entityType]').selectOption('doctor');await add.locator('[name=area]').selectOption('Amman / Amman');await add.locator('[name=name]').fill('New doctor fixture');
  assert.equal(await add.locator('[name=repId]').inputValue(),'NE-01');await add.getByRole('button',{name:'Add entity'}).click();
  await p.getByText('Saved to cloud',{exact:true}).waitFor();
  assert.equal(await p.evaluate(()=>fixtureData.writes[0].value.repId),'NE-01');assert.equal(await p.evaluate(()=>fixtureData.writes[0].value.type),'doctor');
  const ph=p.locator('article.nf-entry').filter({has:p.getByText('Assigned pharmacy · pharmacy',{exact:true})});
  await ph.getByText('Edit client details',{exact:true}).click();await ph.locator('[name=name]').fill('Renamed pharmacy');await ph.locator('[name=contact]').fill('Reception');await ph.getByRole('button',{name:'Save client details'}).click();
  await p.getByText('Renamed pharmacy · pharmacy',{exact:true}).waitFor();
  assert.equal(await p.evaluate(()=>fixtureData.db.entities.a.sourceSample),'Historical source');
  assert.equal(await p.evaluate(()=>fixtureData.db.entities.a.repId),'NE-01');
  const doctor=p.locator('article.nf-entry').filter({has:p.getByText('Assigned doctor · doctor',{exact:true})});
  await doctor.getByText('Edit client details',{exact:true}).click();await doctor.locator('[name=specialty]').fill('Dermatology');await doctor.getByRole('button',{name:'Save client details'}).click();await p.getByText('Dermatology',{exact:true}).waitFor();
  assert.equal(await p.evaluate(()=>fixtureData.writes.length),3);
  await p.evaluate(()=>document.querySelector('#sidebar-nav [data-page="orders"]').click());
  await p.getByRole('button',{name:'+ New order',exact:true}).click();
  await p.getByRole('button',{name:'+ Add new pharmacy',exact:true}).click();
  await p.locator('#nw-new-name').fill('Fresh pharmacy fixture');
  await p.locator('#nw-new-area').selectOption('Amman / Amman');
  await p.getByRole('button',{name:'Add pharmacy and continue'}).click();
  await p.getByText('New pharmacy added. Continue your order; no visit is required.').waitFor();
  assert((await p.locator('.nw-chosen').innerText()).includes('Fresh pharmacy fixture'));
  await p.getByRole('spinbutton',{name:'Fixture SKU paid units'}).fill('2');
  await p.getByRole('button',{name:'Save draft'}).click();await p.locator('.nw-detail').waitFor();
  assert.equal(await p.evaluate(()=>Object.keys(fixtureData.db.visits).length),0);
  assert.equal(await p.evaluate(()=>Object.values(fixtureData.db.orders)[0].status),'draft');
  assert.equal(await p.evaluate(()=>document.querySelector('.sidebar .brand img').getAttribute('src')),'./assets/nex/logo-horizontal.webp');
  assert.equal(await p.evaluate(()=>document.querySelector('.topbar .mobile-mark').getAttribute('src')),'./assets/nex/logo-horizontal.webp');
  await p.close();
  p=await load('rep','&disabled=1');await open(p,'accounts');
  await p.getByText('View only · Your supervisor has disabled adding and editing clients.',{exact:false}).waitFor();
  assert.equal(await p.locator('form[data-live="entity"]').count(),0);assert.equal(await p.locator('form[data-live="edit-entity"]').count(),0);
  await p.getByText('Assigned pharmacy · pharmacy',{exact:true}).waitFor();
  await p.locator('#sidebar-nav [data-page="orders"]').waitFor();
  await p.evaluate(()=>document.querySelector('#sidebar-nav [data-page="orders"]').click());
  await p.getByRole('button',{name:'+ New order',exact:true}).click();
  assert.equal(await p.getByRole('button',{name:'+ Add new pharmacy'}).count(),0);
  await p.close();
  p=await load('sup');await open(p,'accounts');
  assert.equal(await p.locator('#sidebar-nav [data-page="users"]').count(),0);
  await p.getByRole('heading',{name:'Representative territories'}).waitFor();
  const a=p.locator('article.nf-entry').filter({has:p.getByText('Assigned pharmacy · pharmacy',{exact:true})});
  await a.getByText('Edit territory / assignment').click();
  assert.equal(await a.locator('[name=repId]').inputValue(),'NE-01');
  await a.locator('[name=area]').fill('Corrected Amman');
  await a.locator('[name=governorate]').fill('Amman');
  await a.getByRole('button',{name:'Save territory'}).click();
  await p.getByText('Saved to cloud',{exact:true}).waitFor();
  assert.equal(await p.evaluate(()=>fixtureData.db.entities.a.area),'Corrected Amman');
  assert.equal(await p.evaluate(()=>fixtureData.db.entities.a.repId),'NE-01');
  const group=p.locator('[data-live="territory-transfer"]');
  await group.locator('[name=group]').selectOption({label:'Representative One · Amman / Corrected Amman (1)'});
  await group.locator('[name=repId]').selectOption('NE-02');
  p.once('dialog',d=>d.accept());await group.getByRole('button',{name:'Transfer area clients'}).click();
  await p.getByText('1 clients transferred.',{exact:true}).waitFor();
  assert.equal(await p.evaluate(()=>fixtureData.db.entities.a.repId),'NE-02');
  assert.equal(await p.evaluate(()=>fixtureData.db.entities.c.repId),'NE-01');
  const toggle=p.getByRole('switch',{name:'Allow Representative One to add and edit clients'});
  await toggle.waitFor();assert.equal(await toggle.getAttribute('aria-checked'),'true');
  await toggle.click();await p.getByText('Representative One: client-directory editing disabled.',{exact:true}).waitFor();
  assert.equal(await toggle.getAttribute('aria-checked'),'false');
  assert.equal(await p.getByRole('switch',{name:'Allow Representative Two to add and edit clients'}).getAttribute('aria-checked'),'true');
  assert.equal(await p.evaluate(()=>fixtureData.db.users['rep@example.invalid'].entityEditEnabled),false);
  await toggle.click();await p.getByText('Representative One: client-directory editing enabled.',{exact:true}).waitFor();
  assert.equal(await toggle.getAttribute('aria-checked'),'true');
  await p.close();
  p=await load('gm');await open(p,'accounts');
  await p.getByRole('heading',{name:'Representative territories'}).waitFor();
  assert.equal(await p.locator('[data-live="territory-transfer"]').count(),1);
  await p.close();
  p=await load('sup','&mode=view');await open(p,'accounts');
  await p.getByRole('heading',{name:'Representative directory editing'}).waitFor();
  assert.equal(await p.getByRole('switch').count(),0);assert.equal(await p.locator('[data-live=territory-transfer]').count(),0);assert.equal(await p.locator('[data-live=assign]').count(),0);assert.equal(await p.locator('form[data-live="entity"]').count(),0);
  const denied=await p.evaluate(async()=>{try{await NexCloud.setRepEntityEditing('rep@example.invalid',false);return false}catch(e){return /Not authorized/.test(e.message)}});assert(denied);
  await p.close();
  p=await load('sup','&mode=hidden');assert.equal(await p.locator('#sidebar-nav [data-page="accounts"]').count(),0);await p.close();
  assert.deepEqual(errors,[]);console.log('PASS real NEX entry: mobile rep own pharmacy and doctor edit/add; disabled view only; desktop supervisor isolated per-rep toggles, hidden/read-only constraints; all fake records, no production writes.');
 }finally{await b.close();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1;server.close()});
