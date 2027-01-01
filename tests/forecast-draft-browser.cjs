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
const db={users:profiles,repSlots:{'NE-01':{repId:'NE-01',email:'rep@example.invalid',coverageAreas:'Amman / Amman | Amman\\nAmman / Empty territory | Empty territory'},'NE-02':{repId:'NE-02',email:'rep2@example.invalid'}},products:{sku:{id:'sku',name:'Fixture SKU',price:3,active:true}},entities:{a:{id:'a',name:'Assigned pharmacy',repId:'NE-01',type:'pharmacy',area:'Amman',active:true,sourceSample:'Historical source'},c:{id:'c',name:'Assigned doctor',repId:'NE-01',type:'doctor',area:'Amman',active:true},b:{id:'b',name:'Other territory pharmacy',repId:'NE-02',type:'pharmacy',area:'Amman',active:true}},sales:{},targets:{},inventory:{sku:{productId:'sku',onHand:77,reserved:2,available:75}},inventoryPrivate:{},inventoryLedger:{},orders:{},gifts:{},visits:{},leaves:{},payroll:{},leaveBalances:{},financeLedger:{},financeAccounts:{},orderPrivate:{}};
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
 const engine=process.env.NEX_CHROMIUM?{args:['--no-sandbox','--disable-dev-shm-usage','--single-process','--no-zygote']}:require('@sparticuz/chromium');const enginePackage=engine.default||engine;
 const b=await chromium.launch({executablePath:process.env.NEX_CHROMIUM||await enginePackage.executablePath(),args:enginePackage.args,headless:true});
 const errors=[];
 try{
  const p=await b.newPage({viewport:{width:390,height:844},reducedMotion:'reduce',serviceWorkers:'block'});p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());
  await p.goto('http://127.0.0.1:'+server.address().port+'/?live=1&actor=rep');
  await p.locator('#shell[data-workspace]').waitFor({state:'visible'});await p.locator('#boot').waitFor({state:'hidden'});
  await p.evaluate(()=>document.querySelector('#sidebar-nav [data-page="forecast"]').click());
  let f=p.locator('[data-sales-form=forecast]');await f.waitFor();
  const month=await p.locator('[data-sales-month]').inputValue();
  await f.locator('[name=forecastArea]').selectOption(JSON.stringify(['Amman','Amman']));
  await f.locator('[name=customerId]').selectOption('a');await f.locator('[name=productId]').selectOption('sku');await f.locator('[name=qty]').fill('7');await f.getByRole('button',{name:'Save draft'}).click();
  await p.getByText('Forecast draft saved.',{exact:true}).waitFor();assert.equal(await p.evaluate(()=>Object.values(fixtureData.db.forecasts)[0].status),'draft');
  await p.locator('[data-forecast-edit]').click();await p.locator('[data-sales-form=forecast-edit] [name=qty]').fill('12');await p.getByRole('button',{name:'Save changes'}).click();
  await p.getByText('Forecast draft saved.',{exact:true}).waitFor();assert.equal(await p.evaluate(()=>Object.values(fixtureData.db.forecasts)[0].qty),12);
  await p.locator('[data-forecast-delete]').click();await p.getByText('Draft deleted.',{exact:true}).waitFor();assert.equal(await p.evaluate(()=>Object.values(fixtureData.db.forecasts)[0].status),'deleted');assert.equal(await p.locator('[data-forecast-edit]').count(),0);
  f=p.locator('[data-sales-form=forecast]');await f.locator('[name=forecastArea]').selectOption(JSON.stringify(['Amman','Amman']));await f.locator('[name=customerId]').selectOption('a');await f.locator('[name=productId]').selectOption('sku');await f.locator('[name=qty]').fill('15');await f.getByRole('button',{name:'Save draft'}).click();await p.getByText('Forecast draft saved.',{exact:true}).waitFor();
  await p.locator('[data-forecast-submit]').click();await p.getByText('Final forecast submitted. This month is locked.',{exact:true}).waitFor();assert.equal(await p.locator('[data-sales-form=forecast]').count(),0);assert.equal(await p.locator('[data-forecast-delete]').count(),0);assert.equal(await p.getByText('Final',{exact:true}).count(),1);
  assert.equal(await p.evaluate(()=>Object.values(fixtureData.db.forecasts).filter(x=>x.kind==='submission').length),1);
  assert.equal(await p.evaluate(()=>Object.values(fixtureData.db.forecasts).find(x=>x.kind==='line').qty),15);
  const next=month==='2027-02'?'2027-03':'2027-02';await p.locator('[data-sales-month]').fill(next);await p.locator('[data-sales-form=forecast]').waitFor();
  await p.locator('[data-sales-month]').fill(month);await p.getByText('Final submission locked',{exact:true}).waitFor();
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  assert.deepEqual(errors,[]);console.log('PASS forecast real entry: mobile draft save/update/delete/restore, final whole-month lock, independent next month, synthetic cloud only.');
 }finally{await b.close();server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
