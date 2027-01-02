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
db.orders.o=order('o','INV-COD','a');db.orders.p=order('p','INV-CREDIT','b');
const account=(orderId,invoiceRef)=>({orderId,invoiceRef,receivableFils:9000,paidFils:0,returnedFils:0,refundFils:0,chequePendingFils:0,cheques:[],cogsFils:1000,returnedCostFils:0,updatedAt:'2026-12-28T08:00:00Z'});
db.financeAccounts.o=account('o','INV-COD');db.financeAccounts.p={...account('p','INV-CREDIT'),settlementType:'credit'};db.financeDocuments={};db.financeDocumentFiles={};
if(params.get('receipt-fixture')==='1'){
 const stamp=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Amman',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 db.orders.p.repId='NE-02';db.orders.p.payment='cheque';
 db.financeAccounts.o={...db.financeAccounts.o,paidFils:3000,chequePendingFils:1500,settlementType:'cod'};db.financeAccounts.p={...db.financeAccounts.p,paidFils:6000};
 db.pharmacyCollections={o:{id:'o',orderId:'o',repId:'NE-01',customerId:'a',invoiceRef:'INV-COD',payment:'cash',invoicedFils:9000,collectedFils:3000,pendingChequeFils:1500},p:{id:'p',orderId:'p',repId:'NE-02',customerId:'b',invoiceRef:'INV-CREDIT',payment:'cheque',invoicedFils:9000,collectedFils:6000,pendingChequeFils:0}};
 db.pharmacyReceipts={m:{id:'m',orderId:'o',repId:'NE-01',customerId:'a',method:'cash',date:stamp,amountFils:3000},n:{id:'n',orderId:'p',repId:'NE-02',customerId:'b',method:'cheque',date:stamp,amountFils:6000}};
}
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
 const engine=require('@sparticuz/chromium'),enginePackage=engine.default||engine,b=await chromium.launch({executablePath:process.env.NEX_CHROMIUM||await enginePackage.executablePath(),args:enginePackage.args,headless:true});
 const errors=[];
 try{
 for(const role of ['rep','gm','sup']){
   const mobile=role==='rep';
   const p=await b.newPage({viewport:mobile?{width:390,height:844}:{width:1440,height:920},reducedMotion:'reduce',serviceWorkers:'block'});
   p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(10000);
   await p.goto('http://127.0.0.1:'+server.address().port+'/?live=1&actor='+role+'&receipt-fixture=1');
   await p.locator('#shell[data-workspace]').waitFor({state:'visible'});await p.locator('#boot').waitFor({state:'hidden'});
   assert.equal(await p.locator('[data-kpi-key="Actual pharmacy collections"]').textContent(),role==='rep'?'JOD 3.000':'JOD 9.000');
   if(role==='rep'){
     const nav=p.locator('[data-page=customer]').first();
     await nav.evaluate(el=>el.click());
     await p.locator('[data-directory-search]').fill('Assigned pharmacy');
     await p.locator('[data-directory-choice="a"]').click();
     await p.getByRole('heading',{name:'Payments and collections'}).waitFor();
     const panel=p.getByRole('heading',{name:'Payments and collections'}).locator('../..').locator('..');
     const body=await panel.innerText();
     assert(body.includes('JOD 3.000')&&body.includes('Partly collected · cheque pending')&&body.includes('Cash'));
     assert(!body.includes('INV-CREDIT')&&!body.includes('Other territory'));
     assert(await p.evaluate(()=>document.scrollingElement.scrollWidth<=innerWidth+1));
   }
   await p.locator('#sidebar-nav [data-page=orders]').evaluate(el=>el.click());
   await p.locator('#nw-stage').selectOption('all');
   await p.locator('button[data-ow=open][data-value=o]').click();
   const details=p.locator('[data-nw-collection]');
   await details.getByText('Partly collected · cheque pending',{exact:true}).waitFor();
   assert((await details.innerText()).includes('JOD 3.000'));
   assert((await details.innerText()).includes('JOD 6.000'));
   assert((await details.innerText()).includes('JOD 1.500'));
   if(role!=='rep')await details.getByText('COD · Courier settlement',{exact:true}).waitFor();
   else assert((await details.innerText()).includes('Not available'));
   assert(!((await details.innerText()).includes('cogs')));
   assert(await p.evaluate(()=>document.scrollingElement.scrollWidth<=innerWidth+1));
   assert.equal(await p.evaluate(()=>fixtureData.writes.length),0);
 }
 assert.deepEqual(errors,[]);console.log('PASS: mobile rep, GM and supervisor real entry points, scoped payments and actual receipt KPI from synthetic isolated SDK; no writes.');
 }finally{await b.close();server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;server.close()});
