const {test}=require('node:test');
const {chromium}=require('playwright');
const {createServer}=require('node:http');
const {readFileSync}=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'), types={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.webp':'image/webp','.png':'image/png','.webmanifest':'application/manifest+json'};
test('install PWA discoverable before sign-in, device-specific instructions, mobile menu and native prompt',async()=>{
 const server=createServer((req,res)=>{try{const f=path.resolve(root,'.'+new URL(req.url,'http://localhost').pathname.replace(/^\/$/,'/index.html'));if(!f.startsWith(root+'/'))throw Error('outside');const data=readFileSync(f);res.writeHead(200,{'Content-Type':types[path.extname(f)]||'application/octet-stream'});res.end(data)}catch{res.writeHead(404);res.end()}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_BIN||'/usr/bin/chromium',args:['--no-sandbox','--disable-dev-shm-usage']}).catch(e=>{server.close();throw e});
 const url='http://127.0.0.1:'+server.address().port+'/';
 try{
  const desktop=await browser.newPage({viewport:{width:1280,height:720},reducedMotion:'reduce'});await desktop.goto(url);await desktop.locator('#install-gate').waitFor();
  await desktop.locator('#install-gate').click();await desktop.locator('#install-dialog[open]').waitFor();assert.match(await desktop.locator('#install-instructions').textContent(),/Chrome or Edge/);await desktop.locator('#install-dialog [data-install-close]').last().click();
  const android=await browser.newPage({viewport:{width:320,height:568},userAgent:'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/130 Mobile Safari/537.36',reducedMotion:'reduce'});await android.goto(url);await android.locator('#install-gate').waitFor();
  for(const [width,height] of [[320,568],[390,844],[430,932]]){await android.setViewportSize({width,height});const b=await android.locator('#install-gate').boundingBox();assert.ok(b.y+b.height<=height+1,`hidden at ${width}x${height}`);assert.ok(b.x>=0&&b.x+b.width<=width+1);}
  await android.locator('#install-gate').click();assert.match(await android.locator('#install-instructions').textContent(),/three-dot menu/);assert.match(await android.locator('#install-instructions-ar').textContent(),/الثلاث نقاط/);await android.locator('#install-dialog [data-install-close]').last().click();
  await android.locator('#open-roles').click();await android.locator('[data-role=country]').click();await android.locator('#nx-demo-password').fill('123456');await android.locator('#enter').click();await android.locator('#boot').waitFor({state:'hidden'});await android.locator('#shell').waitFor({state:'visible'});await android.locator('#nx-release-notes[open] [data-release-close]').last().click();await android.locator('#nx-mobile-more').click();await android.locator('#install-more').click();assert.equal(await android.locator('#nx-more-dialog').evaluate(el=>el.open),false);assert.equal(await android.locator('#install-dialog').evaluate(el=>el.open),true);await android.locator('#install-dialog [data-install-close]').last().click();
  const ios=await browser.newPage({viewport:{width:390,height:844},userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1',reducedMotion:'reduce'});await ios.goto(url);await ios.locator('#install-gate').click();assert.match(await ios.locator('#install-instructions').textContent(),/Safari.*Share.*Add to Home Screen/);
  // The browser's native prompt cannot be accepted from an automated test; exercise integration via a stub event.
  await desktop.evaluate(()=>{const e=new Event('beforeinstallprompt',{cancelable:true});e.prompt=()=>{document.body.dataset.promptCalled='yes'};e.userChoice=Promise.resolve({outcome:'dismissed'});window.dispatchEvent(e)});await desktop.locator('#install-gate').click();assert.equal(await desktop.locator('body').getAttribute('data-prompt-called'),'yes');await desktop.evaluate(()=>window.dispatchEvent(new Event('appinstalled')));assert.equal(await desktop.locator('#install-gate').isVisible(),false);
 }finally{await browser.close();server.close()}
});
