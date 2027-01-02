const assert=require('node:assert/strict'),{chromium}=require('playwright-core'),{createServer}=require('node:http'),{readFileSync}=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..');
const fixture=`
const params=new URLSearchParams(location.search),actor=params.get('actor')||'rep';
const profiles={
 'rep@example.invalid':{email:'rep@example.invalid',uid:'rep',role:'mr',repId:'NE-01',person:'Representative One',active:true,...(params.get('disabled')==='1'?{entityEditEnabled:false}:{})},
 'rep2@example.invalid':{email:'rep2@example.invalid',uid:'rep2',role:'rep2',repId:'NE-02',person:'Representative Two',active:true},
 'gm@example.invalid':{email:'gm@example.invalid',uid:'gm',role:'country',repId:'',person:'Manager fixture',active:true},
 'sup@example.invalid':{email:'sup@example.invalid',uid:'sup',role:'supervisor',repId:'',person:'Supervisor fixture',active:true,permissions:{accounts:'edit',...(params.has('finance')?{finance:params.get('finance')}:{})}}
};
const auth={currentUser:{...profiles[actor+'@example.invalid'],emailVerified:true},authStateReady:async()=>{}};
const db={users:profiles,repSlots:{'NE-01':{repId:'NE-01',email:'rep@example.invalid'},'NE-02':{repId:'NE-02',email:'rep2@example.invalid'}},products:{sku:{id:'sku',name:'Fixture SKU',price:3,active:true}},entities:{a:{id:'a',name:'Assigned pharmacy',repId:'NE-01',type:'pharmacy',area:'Amman',active:true,sourceSample:'Historical source'},c:{id:'c',name:'Assigned doctor',repId:'NE-01',type:'doctor',area:'Amman',active:true},b:{id:'b',name:'Other territory pharmacy',repId:'NE-02',type:'pharmacy',area:'Amman',active:true}},sales:{},targets:{},inventory:{},inventoryPrivate:{},inventoryLedger:{},orders:{},gifts:{},visits:{},leaves:{},payroll:{},leaveBalances:{},financeLedger:{},financeAccounts:{},orderPrivate:{}};
const order=(id,invoiceRef,customerId)=>({id,invoiceRef,customerId,repId:'NE-01',status:'posted',postedDate:'2026-12-28',updatedAt:'2026-12-28T08:00:00Z',version:1,lines:[{productId:'sku',qty:3,bonus:0,priceFils:3000}],history:[],payment:'cash',chequeDate:'',createdBy:'rep'});
db.orders.o=order('o','INV-COD','a');db.orders.p={...order('p','INV-CREDIT-OTHER','b'),repId:'NE-02'};db.orders.r={...order('r','INV-CREDIT-OWN','a'),settlementType:'credit',dueDate:'2026-12-30'};
const account=(orderId,invoiceRef)=>({orderId,invoiceRef,receivableFils:9000,paidFils:0,returnedFils:0,refundFils:0,chequePendingFils:0,cheques:[],cogsFils:1000,returnedCostFils:0,updatedAt:'2026-12-28T08:00:00Z'});
db.financeAccounts.o=account('o','INV-COD');db.financeAccounts.p={...account('p','INV-CREDIT-OTHER'),settlementType:'credit',dueDate:'2026-12-30'};
db.financeAccounts.r={...account('r','INV-CREDIT-OWN'),settlementType:'credit',dueDate:'2026-12-30'};
db.pharmacyCollections={r:{id:'r',orderId:'r',repId:'NE-01',customerId:'a',invoiceRef:'INV-CREDIT-OWN',payment:'cash',settlementType:'credit',dueDate:'2026-12-30',invoicedFils:9000,collectedFils:0,pendingChequeFils:0},p:{id:'p',orderId:'p',repId:'NE-02',customerId:'b',invoiceRef:'INV-CREDIT-OTHER',payment:'cash',settlementType:'credit',dueDate:'2026-12-30',invoicedFils:9000,collectedFils:0,pendingChequeFils:0},o:{id:'o',orderId:'o',repId:'NE-01',customerId:'a',invoiceRef:'INV-COD',payment:'cash',settlementType:'direct',dueDate:'',invoicedFils:9000,collectedFils:0,pendingChequeFils:0}};db.pharmacyReceipts={};db.financeDocuments={};db.financeDocumentFiles={};
const writes=[];globalThis.fixtureData={db,writes};
const snap=(c,id)=>({exists:()=>Object.hasOwn(db[c]||{},id),id,data:()=>db[c]?.[id]?structuredClone(db[c][id]):undefined,metadata:{fromCache:false}});
const save=(r,value)=>{writes.push({c:r.c,id:r.id,value:structuredClone(value)});(db[r.c]||={})[r.id]=structuredClone(value)};
const update=(r,value)=>{const old=db[r.c][r.id];const fields=Object.fromEntries(Object.entries(value).map(([k,v])=>[k,v?.op==='increment'?(old[k]||0)+v.value:v?.op==='arrayUnion'?[...(old[k]||[]),v.value]:v]));save(r,{...old,...fields});};
export const increment=value=>({op:'increment',value}),arrayUnion=value=>({op:'arrayUnion',value});
export const initializeApp=()=>({}),initializeAuth=()=>auth,getIdTokenResult=async u=>({signInProvider:'google.com',claims:{email:u.email,email_verified:true}}),onIdTokenChanged=()=>()=>{},signOut=async()=>{},memoryLocalCache=()=>({}),initializeFirestore=()=>({}),doc=(_,c,id)=>({c,id}),collection=(_,c)=>({c}),where=(field,_,value)=>({field,value}),query=(r,...filters)=>({...r,filters}),getDocFromServer=async r=>snap(r.c,r.id),getDocsFromServer=async r=>({docs:Object.keys(db[r.c]||{}).filter(id=>(r.filters||[]).every(f=>db[r.c][id][f.field]===f.value)).map(id=>snap(r.c,id))}),onSnapshot=()=>()=>{},runTransaction=async(_,fn)=>fn({get:async r=>snap(r.c,r.id),set:save,update}),setDoc:save,updateDoc:update;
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
 const engine=require('@sparticuz/chromium'),enginePackage=engine.default||engine,b=await chromium.launch({executablePath:process.env.NEX_CHROMIUM||await enginePackage.executablePath(),args:enginePackage.args,headless:true});
 const errors=[];
 const load=async(actor,width=1440,mode='')=>{
  const p=await b.newPage({viewport:{width,height:920},reducedMotion:'reduce',serviceWorkers:'block',acceptDownloads:true});
  p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(10000);
  await p.goto('http://127.0.0.1:'+server.address().port+'/?live=1&actor='+actor+(mode?'&finance='+mode:''));
  await p.locator('#shell[data-workspace]').waitFor({state:'visible'});await p.locator('#boot').waitFor({state:'hidden'});
  return p;
 };
 const enterFinance=async p=>{await p.evaluate(()=>document.querySelector('#sidebar-nav [data-page=finance]')?.click()||document.querySelector('[data-page=finance]')?.click());await p.getByRole('heading',{name:'Outstanding customers'}).waitFor()};
 try{
  let p=await load('rep',390);await enterFinance(p);
  assert.equal(await p.locator('[data-collection-customer]').count(),1);assert.equal(await p.locator('[data-collection-advanced]').count(),0);
  await p.locator('[data-collection-customer=a]').click();
  assert.equal(await p.locator('[data-collection-invoice]').count(),1);
  assert.equal(await p.getByText('INV-COD',{exact:true}).count(),0);
  await p.locator('[data-collection-invoice=r]').click();
  const f=p.locator('[data-collection-form]');
  if(process.env.NEX_SHOTS)await p.screenshot({path:process.env.NEX_SHOTS+'/collections-rep-390.png'});await f.locator('[name=amount]').fill('3');
  await f.getByRole('button',{name:'Record collection'}).click();
  await p.getByText('Collection recorded. Remaining JOD 6.000',{exact:true}).waitFor();
  assert.equal(await p.evaluate(()=>fixtureData.db.financeAccounts.r.paidFils),3000);
  assert.equal(await p.evaluate(()=>fixtureData.db.pharmacyCollections.r.collectedFils),3000);
  assert.equal(await p.locator('.nxc-history-row').count(),1);
  assert(await p.evaluate(()=>document.scrollingElement.scrollWidth<=innerWidth+1));await p.close();
  p=await load('gm',820);await enterFinance(p);assert.equal(await p.locator('[data-collection-customer]').count(),2);if(process.env.NEX_SHOTS)await p.screenshot({path:process.env.NEX_SHOTS+'/collections-gm-820.png'});
  assert.equal(await p.locator('form[data-live-op=attach]').count(),0);await p.locator('.nxc-advanced summary').click();
  await p.getByRole('heading',{name:'Settlement and receivables'}).waitFor();assert.equal(await p.locator('form[data-live-op=attach]').count(),0);
  assert(await p.evaluate(()=>document.scrollingElement.scrollWidth<=innerWidth+1));await p.close();
  p=await load('sup',1440,'view');await enterFinance(p);await p.getByText('View only',{exact:true}).waitFor();assert.equal(await p.locator('form[data-collection-form]').count(),0);if(process.env.NEX_SHOTS)await p.screenshot({path:process.env.NEX_SHOTS+'/collections-sup-1440.png'});await p.close();
  p=await load('sup',1440,'hidden');assert.equal(await p.locator('#sidebar-nav [data-page=finance]').count(),0);await p.close();
  assert.deepEqual(errors,[]);console.log('PASS: mobile rep scoped credit receipt, tablet GM, laptop supervisor view/hidden, direct excluded, no attachment upload, responsive widths; synthetic fixture only.');
 }finally{await b.close();server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;server.close()});
