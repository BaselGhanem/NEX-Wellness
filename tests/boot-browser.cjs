const {test}=require('node:test');
const {chromium}=require('playwright');
const {createServer}=require('node:http');
const {readFileSync}=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'), types={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.webp':'image/webp','.png':'image/png','.webmanifest':'application/manifest+json'};
test('entry scene retains the selected name, waits long enough, and respects reduced motion',async()=>{
 const server=createServer((req,res)=>{
  try{const f=path.resolve(root,'.'+new URL(req.url,'http://localhost').pathname.replace(/^\/$/,'/index.html'));if(!f.startsWith(root+'/'))throw Error('outside');const data=readFileSync(f);res.writeHead(200,{'Content-Type':types[path.extname(f)]||'application/octet-stream'});res.end(data)}catch{res.writeHead(404);res.end()}
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_BIN||undefined,args:['--no-sandbox','--disable-dev-shm-usage']}).catch(e=>{server.close();throw e});
 const url='http://127.0.0.1:'+server.address().port+'/';
 try{
  const p=await browser.newPage({viewport:{width:1280,height:800}});
  const errors=[];p.on('pageerror',e=>errors.push(e.message));
  const enter=async()=>{await p.goto(url);await p.locator('#open-roles').click();await p.locator('[data-role=country]').click();await p.locator('#nx-demo-password').fill('123456');await p.locator('#enter').click()};
  const boot=p.locator('#boot'), shell=p.locator('#shell');
  await enter();
  await boot.waitFor({state:'visible'});
  assert.equal(await p.locator('#boot-name').textContent(),'Welcome, Batool Alkhawaldeh');
  await shell.waitFor({state:'visible'});assert.equal(await shell.evaluate(el=>el.inert),true);
  if(process.env.NEX_SHOTS)await p.screenshot({path:process.env.NEX_SHOTS+'/boot-wide.png',animations:'disabled'});
  await p.waitForTimeout(1550);assert.equal(await boot.isVisible(),true);assert.equal(await shell.evaluate(el=>el.inert),true);
  await boot.waitFor({state:'hidden'});assert.equal(await shell.evaluate(el=>el.inert),false);
  await p.reload();await boot.waitFor({state:'visible'});assert.match(await p.locator('#boot-name').textContent(),/^Welcome back/);
  await boot.waitFor({state:'hidden'});
  await p.locator('#log-out').click();await p.setViewportSize({width:360,height:640});await enter();await boot.waitFor({state:'visible'});
  assert.equal(await boot.evaluate(el=>el.scrollHeight>el.clientHeight||el.scrollWidth>el.clientWidth),false);
  if(process.env.NEX_SHOTS)await p.screenshot({path:process.env.NEX_SHOTS+'/boot-mobile.png',animations:'disabled'});
  await boot.waitFor({state:'hidden'});
  await p.locator('#log-out').click();await p.emulateMedia({reducedMotion:'reduce'});await enter();
  await boot.waitFor({state:'hidden',timeout:2600});assert.equal(await shell.evaluate(el=>el.inert),false);
  assert.deepEqual(errors,[]);
 }finally{await browser.close();server.close()}
});
