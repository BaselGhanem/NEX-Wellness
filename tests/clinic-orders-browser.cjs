const assert=require('node:assert/strict'),{chromium}=require('playwright-core'),{createServer}=require('node:http'),{readFileSync}=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..');
const fixture=`
const params=new URLSearchParams(location.search),actor=params.get('actor')||'rep';
const profiles={
 'rep@example.invalid':{email:'rep@example.invalid',uid:'rep',role:'mr',repId:'NE-01',person:'Representative One',active:true,...(params.get('disabled')==='1'?{entityEditEnabled:false}:{})},
 'rep2@example.invalid':{email:'rep2@example.invalid',uid:'rep2',role:'rep2',repId:'NE-02',person:'Representative Two',active:true},
 'gm@example.invalid':{email:'gm@example.invalid',uid:'gm',role:'country',repId:'',person:'Manager fixture',active:true},
 'sup@example.invalid':{email:'sup@example.invalid',uid:'sup',role:'supervisor',repId:'',person:'Supervisor fixture',active:true,permissions:params.has('ordersMode')?{orders:params.get('ordersMode')}:params.has('mode')?{accounts:params.get('mode')}:{accounts:'edit'}}
};
const auth={currentUser:{...profiles[actor+'@example.invalid'],emailVerified:true},authStateReady:async()=>{}};
const db={users:profiles,repSlots:{'NE-01':{repId:'NE-01',email:'rep@example.invalid',coverageAreas:'Amman / Amman | Amman\\nAmman / Empty territory | Empty territory'},'NE-02':{repId:'NE-02',email:'rep2@example.invalid'}},products:{sku:{id:'sku',name:'Fixture SKU',price:3,active:true}},entities:{a:{id:'a',name:'Assigned pharmacy',repId:'NE-01',type:'pharmacy',area:'Amman',active:true,sourceSample:'Historical source'},c:{id:'c',name:'Assigned doctor',repId:'NE-01',type:'doctor',area:'Amman',active:true},b:{id:'b',name:'Other territory pharmacy',repId:'NE-02',type:'pharmacy',area:'Amman',active:true},cl:{id:'cl',name:'Assigned clinic',repId:'NE-01',type:'clinic',area:'Amman',active:true},ce:{id:'ce',name:'Assigned medical center',repId:'NE-01',type:'center',area:'Amman',active:true},w:{id:'w',name:'Assigned warehouse',repId:'NE-01',type:'warehouse',area:'Amman',active:true},other:{id:'other',name:'Other territory clinic',repId:'NE-02',type:'clinic',area:'Amman',active:true},inactive:{id:'inactive',name:'Inactive clinic',repId:'NE-01',type:'clinic',area:'Amman',active:false}},sales:{},targets:{},inventory:{sku:{productId:'sku',onHand:77,reserved:2,available:75}},inventoryPrivate:{},inventoryLedger:{},orders:{},gifts:{},visits:{},leaves:{},payroll:{},leaveBalances:{},financeLedger:{},financeAccounts:{},orderPrivate:{}};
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
 const load=async(actor,extra='',mobile=false)=>{
  const p=await b.newPage({viewport:mobile?{width:390,height:844}:{width:1440,height:920},reducedMotion:'reduce',serviceWorkers:'block'});p.on('pageerror',e=>errors.push(e.message));
  await p.goto('http://127.0.0.1:'+server.address().port+'/?live=1&actor='+actor+extra);
  await p.locator('#shell[data-workspace]').waitFor({state:'visible'});await p.locator('#boot').waitFor({state:'hidden'});
  return p;
 };

 const openOrders=async(p)=>{await p.evaluate(()=>document.querySelector('#sidebar-nav [data-page="orders"]').click());await p.getByRole('button',{name:'+ New order',exact:true}).click()};
 try{
  if(process.env.NEX_DISABLED!=='1'){const mobile=process.env.NEX_MOBILE==='1';
   const p=await load('rep','',mobile);await openOrders(p);
   assert.equal(await p.locator('.nw-stock-caption,[data-available]').count(),0);
   assert.equal(await p.evaluate(()=>fixtureData.reads.includes('inventory')||fixtureData.watches.includes('inventory')),false);
   await p.locator('#nw-buyer-kind').selectOption('clinic');
   const options=await p.locator('#nw-account-options').innerText();
   assert(options.includes('Assigned clinic'));assert(options.includes('Assigned doctor'));assert(options.includes('Assigned medical center'));
   for(const forbidden of ['Assigned warehouse','Other territory clinic','Inactive clinic','Assigned pharmacy'])assert(!options.includes(forbidden));
   await p.locator('#nw-customer-search').fill('Assigned clinic');
   await p.locator('[data-ow=choose][data-value=cl]').click();
   await p.locator('#nw-buyer-kind').selectOption('pharmacy');
   assert.equal(await p.locator('.nw-chosen').count(),0);
   await p.locator('[data-ow=choose][data-value=a]').click();assert((await p.locator('.nw-chosen').innerText()).includes('Assigned pharmacy'));
   await p.locator('#nw-buyer-kind').selectOption('clinic');
   await p.locator('[data-ow=choose][data-value=c]').click();
   await p.getByRole('spinbutton',{name:'Fixture SKU paid units'}).fill('2');
   await p.getByRole('spinbutton',{name:'Fixture SKU bonus units'}).fill('9');
   assert.match(await p.locator('#nw-total').innerText(),/6\.000/);assert.match(await p.locator('#nw-tax').innerText(),/0\.960/);assert.match(await p.locator('#nw-total-tax').innerText(),/6\.960/);
   await p.getByRole('button',{name:'Save draft'}).click();await p.locator('.nw-detail').waitFor();
   assert(await p.getByRole('heading',{name:'Assigned doctor'}).isVisible());assert.match(await p.locator('.nw-tax-summary').innerText(),/6\.960/);
   await p.getByRole('button',{name:'Submit to Commercial Supervisor'}).click();await p.getByText('Submitted',{exact:true}).first().waitFor();
   assert.equal(await p.evaluate(()=>Object.values(fixtureData.db.orders)[0].customerId),'c');
   await p.getByRole('button',{name:'← Order inbox'}).click();await p.getByRole('button',{name:'+ New order',exact:true}).click();
   await p.getByRole('button',{name:'+ Add new clinic',exact:true}).click();
   await p.locator('#nw-new-name').fill('New clinic fixture');await p.locator('#nw-new-area').selectOption('Amman / Empty territory');
   await p.getByRole('button',{name:'Add clinic and continue'}).click();await p.getByText('New clinic added. Continue your order; no visit is required.').waitFor();
   assert((await p.locator('.nw-chosen').innerText()).includes('New clinic fixture'));
   await p.getByRole('spinbutton',{name:'Fixture SKU paid units'}).fill('3');await p.getByRole('button',{name:'Save draft'}).click();await p.locator('.nw-detail').waitFor();
   assert.equal(await p.evaluate(()=>Object.values(fixtureData.db.entities).filter(x=>x.name==='New clinic fixture'&&x.type==='clinic'&&x.repId==='NE-01'&&x.area==='Empty territory').length),1);
   assert.equal(await p.evaluate(()=>Object.values(fixtureData.db.orders).filter(x=>fixtureData.db.entities[x.customerId]?.name==='New clinic fixture').length),1);
   assert.equal(await p.evaluate(()=>Object.keys(fixtureData.db.visits).length),0);
   assert(await p.evaluate(()=>document.scrollingElement.scrollWidth<=innerWidth+1));
   await p.close();
  }else{const p=await load('rep','&disabled=1');await openOrders(p);
  assert.equal(await p.getByRole('button',{name:'+ Add new clinic',exact:true}).count(),0);
  await p.locator('#nw-buyer-kind').selectOption('clinic');assert(await p.locator('[data-ow=choose][data-value=cl]').isVisible());
  await p.close();}
  if(process.env.NEX_BACKDATE==='1'){
   for(const who of ['rep','sup','gm']){
    const p=await load(who,'',true);await openOrders(p);
    if(who!=='rep')await p.locator('#nw-order-rep').selectOption('NE-02');
    const buyer=who==='rep'?'a':'other';
    await p.locator('[data-ow=choose][data-value='+buyer+']').click();
    await p.locator('#nw-order-date').fill('2026-12-31');
    await p.locator('#nw-backdate-reason').fill('December entry');
    await p.getByRole('spinbutton',{name:'Fixture SKU paid units'}).fill('2');
    await p.getByRole('button',{name:'Save draft'}).click();await p.locator('.nw-detail').waitFor();
    assert.match(await p.locator('.nw-detail').innerText(),/2026-12-31/);
    const stored=await p.evaluate(()=>Object.values(fixtureData.db.orders)[0]);
    assert.equal(stored.orderDate,'2026-12-31');assert.equal(stored.repId,who==='rep'?'NE-01':'NE-02');assert.equal(stored.createdBy,who);
    await p.getByRole('button',{name:'Submit to Commercial Supervisor'}).click();await p.getByText('Submitted',{exact:true}).first().waitFor();
    assert.equal(await p.evaluate(()=>Object.values(fixtureData.db.orders)[0].status),'supervisor');
    assert.equal(await p.evaluate(()=>Object.keys(fixtureData.db.sales).length),0);assert(await p.evaluate(()=>document.scrollingElement.scrollWidth<=innerWidth+1));
    await p.close();
   }
   const p=await load('sup','&ordersMode=view',true);await p.evaluate(()=>document.querySelector('#sidebar-nav [data-page=orders]').click());await p.locator('.nw-studio').waitFor();
   assert.equal(await p.getByRole('button',{name:'+ New order',exact:true}).count(),0);await p.close();
  }
  assert.deepEqual(errors,[]);console.log('Clinic orders verified (mock only):',process.env.NEX_DISABLED==='1'?'disabled directory':process.env.NEX_MOBILE==='1'?'mobile':'desktop');
 }finally{await b.close();server.close()}
})().catch(e=>{server.close();console.error(e);process.exitCode=1});
