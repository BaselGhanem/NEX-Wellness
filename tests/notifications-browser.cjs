const {test}=require('node:test');
const {chromium}=require('playwright');
const {createServer}=require('node:http');
const {readFileSync,mkdirSync}=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
const mime={'.html':'text/html','.css':'text/css','.mjs':'text/javascript','.js':'text/javascript','.webp':'image/webp','.png':'image/png','.svg':'image/svg+xml','.webmanifest':'application/manifest+json'};
test('notification centre is role-specific, keyboard dismissible and read state persists on phone and laptop',async()=>{
 const server=createServer((req,res)=>{
  try{const file=path.resolve(root,'.'+new URL(req.url,'http://localhost').pathname.replace(/^\/$/,'/index.html'));if(!file.startsWith(root+'/'))throw Error('outside');const data=readFileSync(file);res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream'});res.end(data)}catch{res.writeHead(404);res.end()}
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_BIN||undefined,args:['--no-sandbox','--disable-gpu','--disable-software-rasterizer']}).catch(e=>{server.close();throw e});
 const p=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'});
 const errors=[];p.on('pageerror',e=>errors.push(e.message));
 const shot=async name=>{if(process.env.NEX_SHOTS){mkdirSync(process.env.NEX_SHOTS,{recursive:true});await p.screenshot({path:path.join(process.env.NEX_SHOTS,name)})}};
 const bell=p.locator('#open-notifications'), rows=p.locator('[data-order-notice]'), panel=p.locator('#nx-notifications'), badge=p.locator('#nx-notification-badge');
 async function login(role){
  if(await p.locator('#shell').isVisible()){await p.getByRole('button',{name:'Log Out',exact:true}).click();await p.locator('#gate').waitFor()}
  await p.locator('#open-roles').click();
  if(['mr','rep2','rep3','rep4'].includes(role)){await p.locator('#nx-rep-picker').click();await p.locator('[data-rep-choice='+role+']').click();}else await p.locator('[data-role='+role+']').click(); await p.locator('#nx-demo-password').fill('123456');await p.locator('#enter').click();
  await p.locator('#shell[data-workspace='+role+']').waitFor();
  await p.locator('#boot').waitFor({state:'hidden'});
  if(await p.locator('#nx-release-notes').isVisible())await p.keyboard.press('Escape');
 }
 try{
  await p.goto('http://127.0.0.1:'+server.address().port+'/');
  await login('country');assert.equal(await badge.innerText(),'6');
  await bell.click();assert.equal(await rows.count(),6);
  assert.match(await p.locator('#nx-notification-summary').innerText(),/6 unread/);
  assert.match(await panel.innerText(),/GM approval requested/);
  await shot('notifications-desktop.png');
  await p.locator('[data-order-notice=NW-1010]').click();
  assert(!(await panel.isVisible()));
  assert.match(await p.locator('.nw-detail-title .eyebrow').first().innerText(),/NW-1010/);
  assert.equal(await badge.innerText(),'5');
  await bell.click();await p.locator('#nx-notifications-mark').click();
  assert(!(await badge.isVisible()));
  assert.equal(await rows.count(),6);
  await p.keyboard.press('Escape');assert(!(await panel.isVisible()));
  await p.reload();
  await p.locator('#boot').waitFor({state:'hidden'});
  await bell.click();assert.match(await p.locator('#nx-notification-summary').innerText(),/0 unread/);
  await p.locator('.nx-notifications-close').click();
  await login('supervisor');assert.equal(await badge.innerText(),'3');
  await p.setViewportSize({width:390,height:844});await bell.click();
  assert.equal(await rows.count(),3);
  await shot('notifications-mobile.png');
  assert(await panel.evaluate(el=>el.getBoundingClientRect().left>=0&&el.getBoundingClientRect().right<=innerWidth));
  await p.setViewportSize({width:320,height:568});
  assert(await panel.evaluate(el=>el.getBoundingClientRect().left>=0&&el.getBoundingClientRect().right<=innerWidth));
  await p.locator('.nx-notifications-close').click();
  await login('mr');await bell.click();
  assert.match(await panel.innerText(),/No notifications right now/);
  assert.deepEqual(errors,[]);
 }finally{await browser.close();server.close()}
});
