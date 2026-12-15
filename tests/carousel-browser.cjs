const {test}=require('node:test');
const {chromium}=require('playwright');
const {createServer}=require('node:http');
const {readFileSync}=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'), types={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.webp':'image/webp','.png':'image/png','.webmanifest':'application/manifest+json'};
test('landing rotation starts, pauses for the picker and user, and respects reduced motion',async()=>{
 const server=createServer((req,res)=>{
  try{const f=path.resolve(root,'.'+new URL(req.url,'http://localhost').pathname.replace(/^\/$/,'/index.html'));if(!f.startsWith(root+'/'))throw Error('outside');const data=readFileSync(f);res.writeHead(200,{'Content-Type':types[path.extname(f)]||'application/octet-stream'});res.end(data)}catch{res.writeHead(404);res.end()}
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_BIN||undefined,args:['--no-sandbox','--single-process','--disable-gpu','--disable-software-rasterizer']}).catch(e=>{server.close();throw e});
 const p=await browser.newPage({viewport:{width:1280,height:720},reducedMotion:'no-preference'});
 try{
  const url='http://127.0.0.1:'+server.address().port+'/';
  await p.clock.install();await p.goto(url);await p.locator('[data-hero-product=firm][aria-pressed=true]').waitFor();
  await p.clock.runFor(5300);
  assert.equal(await p.locator('[data-hero-product=cream]').getAttribute('aria-pressed'),'true');
  await p.locator('#open-roles').click();
  await p.locator('#roles-dialog[open]').waitFor();
  assert.equal(await p.locator('.nx-profile-section--sales [data-role]').count(),4);
  const columns=await p.locator('.nx-profile-section--sales .role-grid').evaluate(el=>getComputedStyle(el).gridTemplateColumns.trim().split(/ +/).length);
  assert.equal(columns,1);
  assert.equal(await p.locator('.nx-role-icon svg path').count(),7);
  await p.clock.fastForward(5500);
  assert.equal(await p.locator('[data-hero-product=cream]').getAttribute('aria-pressed'),'true');
  await p.locator('#close-roles').click();
  await p.locator('#nx-carousel-toggle').click();
  assert.equal(await p.locator('#nx-carousel-toggle').getAttribute('aria-label'),'Play automatic rotation');
  await p.mouse.move(10,10);await p.clock.fastForward(5800);
  assert.equal(await p.locator('[data-hero-product=cream]').getAttribute('aria-pressed'),'true');
  await p.emulateMedia({reducedMotion:'reduce'});await p.reload();
  await p.locator('[data-hero-product=firm][aria-pressed=true]').waitFor();
  await p.clock.fastForward(5500);
  assert.equal(await p.locator('[data-hero-product=firm]').getAttribute('aria-pressed'),'true');
 }finally{await browser.close();server.close()}
});
