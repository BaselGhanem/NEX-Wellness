const assert=require('node:assert/strict');
const {chromium}=require('playwright-core');
const packageChromium=require('@sparticuz/chromium');const engine=packageChromium.default||packageChromium;
const {createServer}=require('node:http');const {readFileSync}=require('node:fs');const path=require('node:path');const root=path.resolve(__dirname,'..');
const fixture=`let active=null;const mode=new URLSearchParams(location.search).get('fixture')||'country';const db={users:[{id:'a@example.invalid',email:'a@example.invalid',role:'mr',repId:'NE-01',person:'Fixture rep A',active:true},{id:'b@example.invalid',email:'b@example.invalid',role:'rep2',repId:'NE-02',person:'Fixture rep B',active:true}],products:[{id:'NX-SHF',name:'Snail & Hyaluron Foam',category:'Cleansers',unit:'commercial',price:14.99},{id:'NX-CFS',name:'Collagen Firming Serum',category:'Serums',unit:'commercial',price:27.99}],entities:[{id:'A1',name:'Fixture pharmacy A',type:'pharmacy',repId:'NE-01',area:'Amman',governorate:'Amman',active:true},{id:'A2',name:'Fixture pharmacy no sales',type:'pharmacy',repId:'NE-01',area:'Amman',governorate:'Amman',active:true},{id:'B1',name:'Fixture pharmacy B',type:'pharmacy',repId:'NE-02',area:'Irbid',governorate:'Irbid',active:true}],sales:[{id:'I1',date:'2026-12-01',customerId:'A1',productId:'NX-SHF',repId:'NE-01',units:10,bonus:2,value:100},{id:'I2',date:'2026-12-02',customerId:'A1',productId:'NX-SHF',repId:'NE-01',units:-1,bonus:0,value:-10},{id:'I3',date:'2026-12-02',customerId:'B1',productId:'NX-CFS',repId:'NE-02',units:5,bonus:1,value:200}],targets:[]};export const isLive=()=>true;export const cloud={isLive,rememberPreference:()=>false,initialize:async()=>true,resume:async()=>cloud.signIn(),signIn:async()=>active={uid:'qa-'+mode,email:mode==='mr'?'a@example.invalid':'qa@example.invalid',person:mode==='mr'?'Fixture rep A':'Fixture '+mode,role:mode,rep:mode==='mr'?'NE-01':'',repId:mode==='mr'?'NE-01':''},signOut:async()=>{active=null},identity:()=>active,actualOwner:()=>false,previewing:()=>false,readAllowed:()=>true,list:async k=>structuredClone(db[k]||[]),get:async()=>null,put:async()=>{throw Error('Fixture prohibits writes')},watch:()=>()=>{},transaction:async()=>{throw Error('Fixture prohibits writes')}};globalThis.NexCloud=cloud;export function mountUserAdmin(root){root.textContent='Synthetic fixture';}`;
(async()=>{
 const mime={'.html':'text/html','.css':'text/css','.mjs':'text/javascript','.js':'text/javascript','.svg':'image/svg+xml','.webp':'image/webp','.woff2':'font/woff2','.webmanifest':'application/manifest+json'};
 const server=createServer((req,res)=>{try{const route=new URL(req.url,'http://localhost').pathname;if(route==='/nex-cloud.mjs'){res.writeHead(200,{'Content-Type':'text/javascript'});return res.end(fixture)}const f=path.resolve(root,'.'+(route==='/'?'/index.html':route));if(!f.startsWith(root+'/'))throw Error();res.writeHead(200,{'Content-Type':mime[path.extname(f)]||'application/octet-stream'});res.end(readFileSync(f))}catch{if(!res.headersSent)res.writeHead(404);res.end()}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({executablePath:await engine.executablePath(),args:engine.args,headless:true});
 try{for(const role of ['country','supervisor','mr'])for(const width of [1440,820,390]){
 const p=await browser.newPage({viewport:{width,height:width===1440?900:1000},reducedMotion:'reduce',serviceWorkers:'block'}),errors=[];p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(15000);
 await p.goto('http://127.0.0.1:'+server.address().port+'/?live=1&fixture='+role);await p.locator('#shell[data-workspace='+role+']').waitFor();await p.locator('#boot').waitFor({state:'hidden'});await p.locator('.nx-executive-dashboard').waitFor();
 assert.equal(await p.locator('[data-page="opportunities"],[data-page="follow"]').count(),0);
 const go=async id=>{const nav=p.locator('[data-workspace-group="'+id+'"]:visible');if(!(await nav.count())){await p.locator('#nx-mobile-more').click();}await p.locator('[data-workspace-group="'+id+'"]:visible').first().click();};
 await go('accounts');await p.locator('#nx-workspace-tabs [data-page=customer]').click();
 const dir=p.locator('#directory-results');await dir.waitFor();
 const count=await dir.locator('[data-directory-choice]').count();
 assert.equal(count,role==='mr'?2:3,role+' '+width);
 assert((await dir.innerText()).includes('no sales'));
 if(role==='mr')assert(!(await dir.innerText()).includes('pharmacy B'));
 const i=p.locator('[data-directory-search]');await i.fill('no sales');assert.equal(await dir.locator('[data-directory-choice]').count(),1);await i.fill('');assert.equal(await dir.locator('[data-directory-choice]').count(),count);
 await dir.locator('[data-directory-choice="A2"]').click();assert((await p.locator('#view').innerText()).includes('Fixture pharmacy no sales'));
 const check=await p.evaluate(()=>({w:document.documentElement.scrollWidth,vw:innerWidth,tabs:document.querySelector('#nx-workspace-tabs').scrollWidth,tabW:document.querySelector('#nx-workspace-tabs').clientWidth}));assert(check.w<=check.vw+1&&check.tabs<=check.tabW+1,JSON.stringify(check));
 if(process.env.NEX_SHOTS)await p.screenshot({path:process.env.NEX_SHOTS+'/profile-'+role+'-'+width+'.png',fullPage:false});
 await go('orders');
 assert.equal(await p.locator('#nx-workspace-tabs [data-page=online]').count(),role==='mr'?0:1);
 assert.equal(await p.locator('#sidebar-nav [data-page=online],#nx-more-list [data-page=online]').count(),0);
 await go('catalog');assert.equal(await p.locator('#nx-workspace-tabs [data-page=settings]').count(),role==='mr'?0:1); // product management is not exposed to reps
 assert.deepEqual(errors,[],role+' '+width);await p.close();console.log('PASS',role,width,'group nav + visible no-sale pharmacies, scoped search, no overlap');
 }}finally{await browser.close();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
