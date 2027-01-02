const {test}=require('node:test');
const assert=require('node:assert/strict');
const {chromium}=require('playwright-core');
const {createServer}=require('node:http');
const path=require('node:path');
const {readFileSync}=require('node:fs');
const root=path.resolve(__dirname,'..');
const fixture=`<!DOCTYPE html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/styles.css"><link rel="stylesheet" href="/notification-center.css"><button id="open-notifications" class="button"><span id="badge" hidden></span></button><dialog id="dialog" class="nx-notifications"><header class="nx-notifications-head"><div><h2>Notifications</h2><p class="nx-notifications-subtitle" id="summary"></p></div><div class="nx-notifications-controls"><button id="mark" class="nx-notifications-mark">Mark all read</button><button class="nx-notifications-close" aria-label="Close notifications">×</button></div></header><ul id="list" class="nx-notifications-list"></ul></dialog><script type="module">
import {createNotifications} from '/notifications.mjs';
window.writes=[];window.source=true;window.preview=false;window.visible=true;
let actor={uid:'new-auth',employeeUid:'stable-user',role:'mr',repId:'NE-01'},callback;
window.NexCloud={isLive:()=>true,previewing:()=>window.preview,identity:()=>actor,readAllowed:()=>true,
 watch(c,fn,opts){if(opts.ownerValue!==actor.employeeUid)throw Error('wrong notification owner');callback=fn;fn(JSON.parse(localStorage.getItem('fixture-ledger')||'[]'));return()=>{callback=null}},
 async put(c,id,data){if(window.preview)throw Error('preview write');window.writes.push({c,id,data});const records=JSON.parse(localStorage.getItem('fixture-ledger')||'[]');const next=records.filter(x=>x.id!==id);next.push({id,...data});localStorage.setItem('fixture-ledger',JSON.stringify(next));callback?.(next)}
};
const planned={id:'planned',key:'plan:planned:2027-01-02',title:'Planned visit',description:'Today’s field task',pharmacy:'صيدلية التجربة',dueDate:'2027-01-02',kind:'field-plan',section:'plan'};
const follow={id:'follow',key:'follow-up:follow:2027-01-01',title:'Follow-up',description:'Overdue task',pharmacy:'Clinic',dueDate:'2027-01-01',kind:'follow-up',section:'plan'};
const collection={id:'invoice',key:'collection:invoice:2027-01-02',title:'Collection due',description:'Credit collection',pharmacy:'Pharmacy',dueDate:'2027-01-02',kind:'collection',section:'finance',amount:'JOD 50.000'};
window.center=createNotifications({data:{},dialog:document.querySelector('#dialog'),trigger:document.querySelector('#open-notifications'),badge:document.querySelector('#badge'),summary:document.querySelector('#summary'),list:document.querySelector('#list'),markAll:document.querySelector('#mark'),now:()=> '2027-01-02',
 canShow(section){return section!=='finance'||window.visible},extraNotices:()=>window.source?[planned,follow,collection]:[follow,collection],openOrder(id,role,section){window.opened={id,role,section}}});
center.sync({orders:[]},'mr');
</script>`;
test('reminders are responsive, remain pending when read, persist independent completion history, and respect preview/screen access',async()=>{
 const server=createServer((req,res)=>{
  const pathname=new URL(req.url,'http://localhost').pathname;
  if(pathname==='/fixture'){res.setHeader('content-type','text/html; charset=utf-8');res.end(fixture);return;}
  try{const f=path.resolve(root,'.'+pathname);if(!f.startsWith(root+'/'))throw Error('outside');res.setHeader('content-type',pathname.endsWith('.css')?'text/css':'text/javascript');res.end(readFileSync(f));}catch{res.writeHead(404);res.end()}
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const enginePackage=require('@sparticuz/chromium'),engine=enginePackage.default||enginePackage;const browser=await chromium.launch({executablePath:process.env.CHROMIUM_BIN||await engine.executablePath(),args:engine.args,headless:true}).catch(e=>{server.close();throw e});
 const pg=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'});const errors=[];pg.on('pageerror',e=>errors.push(e.message));
 const bell=pg.locator('#open-notifications'),dialog=pg.locator('#dialog');
 try{
  await pg.goto('http://127.0.0.1:'+server.address().port+'/fixture');await pg.waitForFunction(()=>window.center);
  await bell.click();
  const fit=async()=>{const dim=await dialog.evaluate(el=>{const r=el.getBoundingClientRect();return {x:r.x,y:r.y,right:r.right,bottom:r.bottom,w:innerWidth,h:innerHeight,scroll:el.scrollWidth,client:el.clientWidth}});assert(dim.x>=0&&dim.y>=0&&dim.right<=dim.w&&dim.bottom<=dim.h&&dim.scroll<=dim.client+2,JSON.stringify(dim))};
  for(const size of [{width:1440,height:900},{width:820,height:1180},{width:390,height:844},{width:320,height:568}]){await pg.setViewportSize(size);await pg.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));await fit();assert.equal(await pg.getByRole('button',{name:'Mark as Done',exact:true}).count(),3);if(process.env.NEX_SHOTS)await pg.screenshot({path:path.join(process.env.NEX_SHOTS,'reminders-'+size.width+'.png')})}
  assert.match(await pg.locator('#list li').first().innerText(),/Overdue/);
  await pg.getByRole('button',{name:'Mark all read'}).click();
  await pg.waitForFunction(()=>document.querySelector('#summary').textContent.includes('0 unread'));
  assert.equal(await pg.locator('#badge').innerText(),'3');
  await pg.locator('[data-reminder-notice="planned"]').click();
  assert.deepEqual(await pg.evaluate(()=>window.opened),{id:'planned',role:'mr',section:'plan'});
  await bell.click();
  await pg.locator('li').filter({has:pg.locator('[data-reminder-notice="planned"]')}).getByRole('button',{name:'Mark as Done'}).click();
  await pg.waitForFunction(()=>document.querySelector('#badge').textContent==='2');
  assert.equal(await pg.locator('[data-reminder-notice="planned"]').count(),0);
  const records=await pg.evaluate(()=>window.writes);assert.equal(records.length,4);const done=records.find(x=>x.data.doneAt);assert.equal(done.data.employeeUid,'stable-user');assert.equal(done.data.key,'plan:planned:2027-01-02');assert.ok(records.some(x=>x.id!==done.id&&x.data.key===done.data.key&&x.data.readAt));
  await pg.evaluate(()=>{window.source=false;center.refresh()});await pg.getByRole('button',{name:'Completed 1'}).click();assert.match(await pg.locator('#list').innerText(),/صيدلية التجربة/);
  await pg.reload();await pg.waitForFunction(()=>window.center);await bell.click();await pg.getByRole('button',{name:'Completed 1'}).click();assert.equal(await pg.locator('[data-reminder-notice="planned"]').count(),1);
  await pg.getByRole('button',{name:'Active 2'}).click();
  await pg.evaluate(()=>{window.visible=false;center.refresh()});assert.equal(await pg.locator('[data-reminder-notice="invoice"]').count(),0);
  await pg.evaluate(()=>{window.preview=true;center.resetActor();center.sync({orders:[]},'mr')});await bell.click();assert(await pg.getByRole('button',{name:'Mark as Done',exact:true}).first().isDisabled());assert.deepEqual(errors,[]);
 }finally{await browser.close();server.close()}
});
