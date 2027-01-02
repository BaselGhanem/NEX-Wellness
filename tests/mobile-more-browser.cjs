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
const testOrderId="NW-abcd1234-1111-4222-8333-00000000beef"; db.orders[testOrderId]={id:testOrderId,customerId:"a",repId:"NE-01",status:"rejected",orderDate:"2026-12-31",version:1,lines:[{productId:"sku",qty:15,bonus:0,priceFils:7300}],history:[],payment:"cash",createdBy:"rep"};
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
 const run=async(w,h,actor)=>{
  const p=await b.newPage({viewport:{width:w,height:h},reducedMotion:'reduce',serviceWorkers:'block'});p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(16000);
  await p.goto('http://127.0.0.1:'+server.address().port+'/?live=1&actor='+actor);
  await p.locator('#shell[data-workspace]').waitFor({state:'visible'});await p.locator('#boot').waitFor({state:'hidden'});
  await p.locator('#nx-mobile-more').click();const dlg=p.locator('#nx-more-dialog'),nav=p.locator('#nx-more-list');
  assert.equal(await dlg.evaluate(e=>e.open),true);
  const box=await dlg.evaluate(e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height,vw:innerWidth,vh:innerHeight}});
  assert(Math.abs(box.x-(box.vw-box.x-box.w))<2,'menu horizontally centered');assert(box.y>=0&&box.y+box.h<=h+1,'menu inside viewport');
  assert.equal(await nav.evaluate(e=>getComputedStyle(e).gridTemplateColumns.split(' ').length),2);
  assert(await nav.evaluate(e=>e.scrollWidth<=e.clientWidth+1));
  await p.screenshot({path:'/tmp/nex-more-'+actor+'-'+w+'.png',animations:'disabled'});
  const buttons=nav.locator('.nav-link'),ids=await buttons.evaluateAll(xs=>xs.map(e=>e.dataset.page));assert(ids.length>=2);
  if(actor==='rep'){assert(!ids.includes('users'));assert(!ids.includes('stock'));}
  await buttons.last().scrollIntoViewIfNeeded();
  assert(await dlg.locator('#nx-more-close').isVisible());
  const lastRect=await buttons.last().boundingBox(),navRect=await nav.boundingBox();assert(lastRect.y>=navRect.y-1&&lastRect.y+lastRect.height<=navRect.y+navRect.height+2);
  await dlg.locator('#nx-more-close').click();assert.equal(await dlg.evaluate(e=>e.open),false);
  await p.locator('#nx-mobile-more').click();assert.equal(await nav.evaluate(e=>e.scrollTop),0);
  await dlg.locator('#nx-more-close').click();await p.locator('#mobile-nav [data-workspace-group=visits]').click();assert.equal(await dlg.evaluate(e=>e.open),false);
  assert(await p.getByRole('heading',{name:'Monthly field plan'}).isVisible());
  await p.locator('#mobile-nav [data-page=orders]').click();
  await p.locator('#nw-stage').selectOption('all');const row=p.locator('.nw-order-row').first();await row.waitFor();
  assert.match(await row.locator('.nw-order-ref').innerText(),/NW-abcd1234…beef/);
  assert.match(await row.locator('.nw-row-value').innerText(),/109.500/);
  assert.match(await row.locator('.nw-row-value').innerText(),/127.020/);
  const cards=await row.evaluate(el=>{const a=el.querySelector('.nw-row-account'),v=el.querySelector('.nw-row-value'),id=el.querySelector('.nw-row-id'),s=el.querySelector('.nw-state'),r=n=>n.getBoundingClientRect();return {horizontal:r(a).right<=r(v).left,vertical:r(id).top>=Math.max(r(v).bottom,r(s).bottom)-1,fit:[el,a,v,id,s].every(x=>x.scrollWidth<=x.clientWidth+1)}});
  assert.deepEqual(cards,{horizontal:true,vertical:true,fit:true});
  await row.scrollIntoViewIfNeeded();await p.screenshot({path:'/tmp/nex-order-card-'+actor+'-'+w+'.png',animations:'disabled'});
  await p.locator('#nw-search').fill('NW-abcd1234-1111-4222-8333-00000000beef');assert.equal(await p.locator('.nw-order-row').count(),1);
  await row.click();assert.match(await p.locator('.nw-detail-title .eyebrow').first().innerText(),/NW-abcd1234-1111-4222-8333-00000000beef/i);
  assert.equal(await p.evaluate(()=>fixtureData.writes.length),0);
  await p.close();
 };
 try{await run(390,844,'gm');await run(320,568,'gm');await run(390,844,'rep');assert.deepEqual(errors,[]);console.log('PASS mobile More 320/390: centered bounded sheet, two columns, final option scrolls into view, sticky close, reset, navigation and role scoping; no live writes.')}finally{await b.close();server.close()}
})().catch(e=>{server.close();console.error(e);process.exitCode=1});
