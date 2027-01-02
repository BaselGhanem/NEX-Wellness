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
const db={users:profiles,repSlots:{'NE-01':{repId:'NE-01',email:'rep@example.invalid',coverageAreas:'Amman / Amman | Amman\\nAmman / Empty territory | Empty territory\\nAmman / صويفية | الصويفية'},'NE-02':{repId:'NE-02',email:'rep2@example.invalid'}},products:{sku:{id:'sku',name:'Fixture SKU',price:3,active:true}},entities:{a:{id:'a',name:'Assigned pharmacy',repId:'NE-01',type:'pharmacy',area:'Amman',active:true,sourceSample:'Historical source'},c:{id:'c',name:'Assigned doctor',repId:'NE-01',type:'doctor',area:'Amman',active:true},b:{id:'b',name:'Other territory pharmacy',repId:'NE-02',type:'pharmacy',area:'Sweifieh',governorate:'Amman',active:true},s:{id:'s',name:'Arabic pharmacy',repId:'NE-01',type:'pharmacy',area:'الصويفية',governorate:'عمان',active:true},c2:{id:'c2',name:'Arabic doctor',repId:'NE-01',type:'doctor',area:'Sweifieh',governorate:'Amman',active:true},clinic:{id:'clinic',name:'Arabic clinic',repId:'NE-01',type:'clinic',area:'Sweifieh',governorate:'Amman',active:true}},sales:{},targets:{},inventory:{sku:{productId:'sku',onHand:77,reserved:2,available:75}},inventoryPrivate:{},inventoryLedger:{},orders:{},gifts:{},visits:{},leaves:{},payroll:{},leaveBalances:{},financeLedger:{},financeAccounts:{},orderPrivate:{}};
const writes=[],reads=[],watches=[];globalThis.fixtureData={db,writes,reads,watches};
const snap=(c,id)=>({exists:()=>Object.hasOwn(db[c]||{},id),id,data:()=>db[c]?.[id]?structuredClone(db[c][id]):undefined,metadata:{fromCache:false}});
const save=(r,value)=>{writes.push({c:r.c,id:r.id,value:structuredClone(value)});(db[r.c]||={})[r.id]=structuredClone(value)};
const update=(r,value)=>save(r,{...db[r.c][r.id],...value});
export const initializeApp=()=>({}),initializeAuth=()=>auth,getIdTokenResult=async u=>({signInProvider:'google.com',claims:{email:u.email,email_verified:true}}),onIdTokenChanged=()=>()=>{},signOut=async()=>{},memoryLocalCache=()=>({}),initializeFirestore=()=>({}),doc=(_,c,id)=>({c,id}),collection=(_,c)=>({c}),where=(field,_,value)=>({field,value}),query=(r,...filters)=>({...r,filters}),getDocFromServer=async r=>snap(r.c,r.id),getDocsFromServer=async r=>(reads.push(r.c),{docs:Object.keys(db[r.c]||{}).filter(id=>(r.filters||[]).every(f=>db[r.c][id][f.field]===f.value)).map(id=>snap(r.c,id))}),onSnapshot=r=>(watches.push(r.c),()=>{}),runTransaction=async(_,fn)=>fn({get:async r=>snap(r.c,r.id),set:save}),setDoc:save,updateDoc:update;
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
  const p=await load('rep','',true);
  await p.evaluate(()=>document.querySelector('#sidebar-nav [data-workspace-group=visits]').click());await p.locator('#nx-workspace-tabs [data-page=visits]').click();
  await p.getByRole('button',{name:'Log visit'}).click();
  const form=p.locator('[data-nxcrm-entry]');
  assert.equal(await form.locator('[name=customerId]').isDisabled(),true);
  assert.equal(await form.locator('[name=outcome]').count(),0);assert.equal(await form.locator('[name=objective]').getAttribute('required'),null);
  await form.locator('label:has(select[name=visitArea]) .nx-autocomplete-input').fill('الصويفية');
  await p.locator('.nx-autocomplete-list:visible').getByRole('option',{name:'الصويفية',exact:true}).click();
  const names=await form.locator('[name=customerId] option').allTextContents();
  for(const name of ['Arabic pharmacy','Arabic doctor','Arabic clinic'])assert(names.includes(name),name);
  assert(!names.includes('Other territory pharmacy'));
  await form.locator('[name=type]').selectOption('pharmacy');await form.locator('[name=customerId]').selectOption('s');
  await form.locator('[name=notes]').fill('No objective visit');await form.getByRole('button',{name:'Save visit'}).click();
  await p.locator('[data-nxcrm-list]').getByText('Arabic pharmacy',{exact:true}).waitFor();
  assert.equal(await p.evaluate(()=>Object.values(fixtureData.db.visits)[0].objective),'');
  assert.equal(await p.evaluate(()=>Object.values(fixtureData.db.visits)[0].outcome),'');
  const original=await p.evaluate(()=>Object.values(fixtureData.db.visits)[0]);
  await p.getByRole('button',{name:'Edit visit',exact:true}).click();
  const edit=p.locator('[data-nxcrm-edit-form]');assert.equal(await edit.locator('[name=notes]').inputValue(),'No objective visit');
  await edit.locator('[name=notes]').fill('No objective visit — added notes');
  await edit.locator('[name=objective]').selectOption({label:'Order follow-up'});await edit.getByRole('button',{name:'Save changes'}).click();
  await p.locator('[data-nxcrm-list]').getByText('No objective visit — added notes',{exact:true}).waitFor();
  const modified=await p.evaluate(()=>Object.values(fixtureData.db.visits)[0]);
  assert.equal(modified.id,original.id);assert.equal(modified.ownerUid,original.ownerUid);assert.equal(modified.createdAt,original.createdAt);assert.equal(modified.customerId,original.customerId);
  assert.equal(modified.objective,'Order follow-up');assert.equal(modified.editedByUid,'rep');assert.equal(await p.evaluate(()=>Object.keys(fixtureData.db.visits).length),1);
  assert(await p.evaluate(()=>document.scrollingElement.scrollWidth<=innerWidth+1));
  await p.getByRole('button',{name:'Edit visit',exact:true}).click();await edit.locator('[name=notes]').fill('Cancelled edit');await p.getByRole('button',{name:'Cancel',exact:true}).click();
  assert.equal(await p.evaluate(()=>Object.values(fixtureData.db.visits)[0].notes),'No objective visit — added notes');
  p.once('dialog',d=>d.dismiss());await p.getByRole('button',{name:'Remove visit'}).click();
  assert.equal(await p.locator('[data-nxcrm-list] article').count(),1);
  p.once('dialog',d=>d.accept());await p.getByRole('button',{name:'Remove visit'}).click();
  await p.getByText('No visits logged yet.',{exact:true}).waitFor();
  assert.equal(await p.evaluate(()=>Object.values(fixtureData.db.visits)[0].archived),true);
  assert.equal(await p.evaluate(()=>Object.values(fixtureData.db.visits)[0].notes),'No objective visit — added notes');
  await p.getByText('Archived visit history',{exact:true}).click();
  await p.locator('[data-nxcrm-archive-records]').getByText('Arabic pharmacy',{exact:true}).waitFor();
  await open(p,'accounts');
  const add=p.locator('form[data-live=entity]');
  await add.locator('[name=entityType]').selectOption('doctor');
  await add.locator('[name=area]').selectOption('Amman / صويفية');
  await add.locator('[name=name]').fill('Doctor with hours');
  await add.getByRole('button',{name:'+ Add weekday / time'}).click();
  await add.locator('[name=visitAvailDay_0]').selectOption('1');await add.locator('[name=visitAvailFrom_0]').fill('10:00');await add.locator('[name=visitAvailTo_0]').fill('12:00');
  await add.getByRole('button',{name:'Add entity'}).click();
  await p.locator('.nx-client-title strong').and(p.getByText('Doctor with hours',{exact:true})).waitFor();
  assert.deepEqual(await p.evaluate(()=>Object.values(fixtureData.db.entities).find(x=>x.name==='Doctor with hours').visitAvailability),[{weekday:1,from:'10:00',to:'12:00'}]);
  const doc=p.locator('article.nf-entry').filter({has:p.locator('.nx-client-title strong').and(p.getByText('Arabic doctor',{exact:true}))});
  await doc.locator('.nx-client-summary').click();
  await doc.getByText('Edit client details',{exact:true}).click();
  await doc.getByRole('button',{name:'+ Add weekday / time'}).click();
  await doc.locator('[name=visitAvailDay_0]').selectOption('1');await doc.locator('[name=visitAvailFrom_0]').fill('13:00');await doc.locator('[name=visitAvailTo_0]').fill('16:00');
  await doc.getByRole('button',{name:'Save client details'}).click();
  await doc.getByText('Monday 13:00–16:00',{exact:true}).waitFor();
  assert.deepEqual(await p.evaluate(()=>fixtureData.db.entities.c2.visitAvailability),[{weekday:1,from:'13:00',to:'16:00'}]);
  p.once('dialog',d=>d.accept());await doc.getByRole('button',{name:'Remove doctor'}).click();
  await p.getByText('Client removed from active directory.',{exact:true}).waitFor();
  assert.equal(await p.locator('.nx-client-title strong').and(p.getByText('Arabic doctor',{exact:true})).count(),0);
  assert.equal(await p.evaluate(()=>fixtureData.db.entities.c2.active),false);
  assert.equal(await p.evaluate(()=>fixtureData.db.entities.c2.archivedByUid),'rep');
  await p.evaluate(()=>document.querySelector('#sidebar-nav [data-workspace-group=visits]').click());await p.locator('#nx-workspace-tabs [data-page=visits]').click();await p.getByRole('button',{name:'Log visit'}).click();
  await p.locator('[name=visitArea]').selectOption(JSON.stringify(['Amman','صويفية']));
  assert(!(await p.locator('[name=customerId] option').allTextContents()).includes('Arabic doctor'));
  assert(await p.evaluate(()=>document.scrollingElement.scrollWidth<=innerWidth+1));await p.close();
  const denied=await load('rep','&disabled=1');await open(denied,'accounts');assert.equal(await denied.getByRole('button',{name:'Remove doctor'}).count(),0);await denied.close();
  assert.deepEqual(errors,[]);
  console.log('PASS real live entry point with synthetic SDK: Arabic area aliases, pharmacy/doctor/clinic picker, optional objective and hidden outcome, own visit archive and cancellation, weekly preferred weekday/time creation and editing, doctor removal and disabled editing, mobile fit.');
 }finally{await b.close();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1;server.close()});
