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
 const load=async(actor,mobile=false,mode='')=>{
  const p=await b.newPage({viewport:mobile?{width:390,height:844}:{width:1440,height:920},reducedMotion:'reduce',serviceWorkers:'block',acceptDownloads:true});
  p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(10000);
  await p.goto('http://127.0.0.1:'+server.address().port+'/?live=1&actor='+actor+(mode?'&finance='+mode:''));
  await p.locator('#shell[data-workspace]').waitFor({state:'visible'});await p.locator('#boot').waitFor({state:'hidden'});
  await p.evaluate(()=>document.querySelector('#sidebar-nav [data-page=stock]')?.click());
  await p.getByRole('heading',{name:'Batch register'}).waitFor();
  return p;
 };
 try{
  let p=await load('gm',true);
  const enterFinance=async p=>{if(await p.locator('#sidebar-nav [data-page=finance]').count())await p.evaluate(()=>document.querySelector('#sidebar-nav [data-page=finance]').click());else await p.getByRole('button',{name:'Finance & returns'}).click();await p.getByRole('heading',{name:'COD and receivables'}).waitFor()};
  await enterFinance(p);
  await p.getByRole('heading',{name:'COD and receivables'}).waitFor();
  await p.getByText('INV-COD',{exact:true}).first().waitFor();
  let f=p.locator('form[data-live-op=classify]');
  await f.locator('[name=orderId]').selectOption('o');
  await f.locator('[name=settlementType]').selectOption('cod');
  await f.locator('[name=dueDate]').fill('2026-12-30');
  await f.locator('[name=settlementReference]').fill('QA-WAY-1');
  await f.getByRole('button',{name:'Save',exact:true}).click();
  await p.getByText('Saved to cloud.',{exact:true}).waitFor();
  assert.equal(await p.evaluate(()=>fixtureData.db.financeAccounts.o.paidFils),0);
  assert.equal(await p.evaluate(()=>fixtureData.db.financeAccounts.o.settlementType),'cod');
  f=p.locator('form[data-live-op=finance]');
  await f.locator('[name=orderId]').selectOption('o');
  await f.locator('[name=method]').selectOption('courier');
  await f.locator('[name=amount]').fill('3');
  await f.locator('[name=reference]').fill('QA-VOUCHER');
  await f.getByRole('button',{name:'Save',exact:true}).click();
  await p.getByText('QA-VOUCHER',{exact:true}).first().waitFor();
  assert.equal(await p.evaluate(()=>fixtureData.db.financeAccounts.o.paidFils),3000);
  const fdoc=p.locator('form[data-live-op=attach]');
  await fdoc.locator('[name=orderId]').selectOption('o');
  await fdoc.locator('[name=document]').setInputFiles({name:'QA.pdf',mimeType:'application/pdf',buffer:Buffer.from('%PDF-1.4\nQA\n')});
  await fdoc.getByRole('button',{name:'Save',exact:true}).click();
  await p.getByRole('button',{name:'Download',exact:true}).waitFor();
  assert.equal(await p.evaluate(()=>Object.keys(fixtureData.db.financeDocuments).length),1);
  const downloadPending=p.waitForEvent('download');await p.getByRole('button',{name:'Download',exact:true}).click();const download=await downloadPending;
  assert.equal(download.suggestedFilename(),'QA.pdf');assert.equal(readFileSync(await download.path()).toString(),'%PDF-1.4\nQA\n');
  await p.locator('[data-finance-filter]').selectOption('cod');
  const table=p.getByRole('heading',{name:'Invoice balances',exact:true}).locator('..');
  assert.equal(await table.getByText('INV-CREDIT',{exact:true}).count(),0);
  assert.equal(await table.getByText('INV-COD',{exact:true}).count(),1);
  assert.equal(await p.evaluate(()=>fixtureData.db.financeAccounts.p.paidFils),0);
  assert(await p.evaluate(()=>document.scrollingElement.scrollWidth<=innerWidth+1));
  await p.close();
  p=await load('sup');await enterFinance(p);assert.equal(await p.locator('form[data-live-op=finance]').count(),1);assert.equal(await p.locator('form[data-live-op=return]').count(),0);await p.close();
  p=await load('sup',false,'view');await enterFinance(p);assert.equal(await p.locator('form[data-live-op=finance]').count(),0);await p.getByRole('heading',{name:'Finance access · view only'}).waitFor();await p.close();
  p=await load('sup',false,'hidden');assert.equal(await p.locator('#sidebar-nav [data-page=finance]').count(),0);assert.equal(await p.getByRole('button',{name:'Finance & returns'}).count(),0);await p.close();
  assert.deepEqual(errors,[]);console.log('PASS: real NEX entry via mobile GM, explicit COD classification, courier collection once, private invoice attach/download integrity, filter, supervisor edit/view/hidden and no return approval. Synthetic SDK only; no production writes.');
 }finally{await b.close();server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;server.close()});
