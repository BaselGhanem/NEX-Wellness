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
const key='fixture-firebase-auth',auth={currentUser:null,mode:'session',authStateReady:async()=>{}};
const mockUser=()=>({...profiles[actor+'@example.invalid'],emailVerified:true});
export const browserLocalPersistence='local',browserSessionPersistence='session',inMemoryPersistence='memory';
const storageFor=mode=>mode==='local'?localStorage:mode==='session'?sessionStorage:null;
export const setPersistence=async(a,mode)=>{a.mode=mode;localStorage.removeItem(key);sessionStorage.removeItem(key);};
export class GoogleAuthProvider{setCustomParameters(){}}
export const signInWithPopup=async(a)=>{a.currentUser=mockUser();storageFor(a.mode)?.setItem(key,actor);return {user:a.currentUser};};

const db={users:profiles,repSlots:{'NE-01':{repId:'NE-01',email:'rep@example.invalid',coverageAreas:'Amman / Amman | Amman\\nAmman / Empty territory | Empty territory'},'NE-02':{repId:'NE-02',email:'rep2@example.invalid'}},products:{sku:{id:'sku',name:'Fixture SKU',price:3,active:true}},entities:{a:{id:'a',name:'Assigned pharmacy',repId:'NE-01',type:'pharmacy',area:'Amman',active:true,sourceSample:'Historical source'},c:{id:'c',name:'Assigned doctor',repId:'NE-01',type:'doctor',area:'Amman',active:true},b:{id:'b',name:'Other territory pharmacy',repId:'NE-02',type:'pharmacy',area:'Amman',active:true},cl:{id:'cl',name:'Assigned clinic',repId:'NE-01',type:'clinic',area:'Amman',active:true},ce:{id:'ce',name:'Assigned medical center',repId:'NE-01',type:'center',area:'Amman',active:true},w:{id:'w',name:'Assigned warehouse',repId:'NE-01',type:'warehouse',area:'Amman',active:true},other:{id:'other',name:'Other territory clinic',repId:'NE-02',type:'clinic',area:'Amman',active:true},inactive:{id:'inactive',name:'Inactive clinic',repId:'NE-01',type:'clinic',area:'Amman',active:false}},sales:{},targets:{},inventory:{sku:{productId:'sku',onHand:77,reserved:2,available:75}},inventoryPrivate:{},inventoryLedger:{},orders:{},gifts:{},visits:{},leaves:{},payroll:{},leaveBalances:{},financeLedger:{},financeAccounts:{},orderPrivate:{}};
const writes=[],reads=[],watches=[];globalThis.fixtureData={db,writes,reads,watches};
const snap=(c,id)=>({exists:()=>Object.hasOwn(db[c]||{},id),id,data:()=>db[c]?.[id]?structuredClone(db[c][id]):undefined,metadata:{fromCache:false}});
const save=(r,value)=>{writes.push({c:r.c,id:r.id,value:structuredClone(value)});(db[r.c]||={})[r.id]=structuredClone(value)};
const update=(r,value)=>save(r,{...db[r.c][r.id],...value});
export const initializeApp=()=>({}),initializeAuth=(_,{persistence})=>{const chosen=persistence.find(m=>storageFor(m)?.getItem(key)===actor);auth.mode=chosen||persistence[0];auth.currentUser=chosen?mockUser():null;return auth;},getIdTokenResult=async u=>({signInProvider:'google.com',claims:{email:u.email,email_verified:true}}),onIdTokenChanged=()=>()=>{},signOut=async(a)=>{localStorage.removeItem(key);sessionStorage.removeItem(key);a.currentUser=null;},memoryLocalCache=()=>({}),initializeFirestore=()=>({}),doc=(_,c,id)=>({c,id}),collection=(_,c)=>({c}),where=(field,_,value)=>({field,value}),query=(r,...filters)=>({...r,filters}),getDocFromServer=async r=>snap(r.c,r.id),getDocsFromServer=async r=>(reads.push(r.c),{docs:Object.keys(db[r.c]||{}).filter(id=>(r.filters||[]).every(f=>db[r.c][id][f.field]===f.value)).map(id=>snap(r.c,id))}),onSnapshot=r=>(watches.push(r.c),()=>{}),runTransaction=async(_,fn)=>fn({get:async r=>snap(r.c,r.id),set:save}),setDoc:save,updateDoc:update;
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
 const url='http://127.0.0.1:'+server.address().port+'/?live=1&actor=rep';
 const watch=p=>{p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(20000);return p};
 const gotoGate=async p=>{await p.goto(url);await p.locator('#remember-me').waitFor({state:'visible'});await p.getByRole('button',{name:'Sign in with Google'}).waitFor();};
 const signedIn=async p=>{await p.locator('#shell[data-workspace=mr]').waitFor({state:'visible'});await p.locator('#boot').waitFor({state:'hidden'});};
 const clickSign=async p=>{await p.getByRole('button',{name:'Sign in with Google'}).click();await signedIn(p)};
 try{
  const context=await b.newContext({viewport:{width:390,height:844},reducedMotion:'reduce',serviceWorkers:'block'});
  let p=watch(await context.newPage());await gotoGate(p);
  assert.equal(await p.locator('#remember-me').isChecked(),false);
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  await p.screenshot({path:'/tmp/nex-remember-mobile.png',animations:'disabled'});
  await p.locator('#remember-me').check();await clickSign(p);
  assert.equal(await p.evaluate(()=>localStorage.getItem('fixture-firebase-auth')),'rep');
  assert.equal(await p.evaluate(()=>sessionStorage.getItem('fixture-firebase-auth')),null);
  const saved=await context.storageState();await p.close();await context.close();
  const restarted=await b.newContext({storageState:saved,viewport:{width:390,height:844},reducedMotion:'reduce',serviceWorkers:'block'});
  p=watch(await restarted.newPage());await p.goto(url);await signedIn(p);
  await p.getByRole('button',{name:'Log Out',exact:true}).click();await p.waitForURL(u=>!u.search);await gotoGate(p);
  assert.equal(await p.evaluate(()=>localStorage.getItem('fixture-firebase-auth')),null);
  await p.locator('#remember-me').uncheck();await clickSign(p);
  assert.equal(await p.evaluate(()=>localStorage.getItem('fixture-firebase-auth')),null);
  assert.equal(await p.evaluate(()=>sessionStorage.getItem('fixture-firebase-auth')),'rep');
  await p.reload();await signedIn(p);await p.close();
  p=watch(await restarted.newPage());await gotoGate(p);
  assert.equal(await p.locator('#remember-me').isChecked(),false);
  await p.close();await restarted.close();
  assert.deepEqual(errors,[]);console.log('PASS actual NEX gate + auth SDK boundary: opt-in local session resumes after new browser context, unchecked tab survives reload only, logout clears auth, no production writes.');
 }finally{await b.close();server.close()}
})().catch(e=>{server.close();console.error(e);process.exitCode=1});
