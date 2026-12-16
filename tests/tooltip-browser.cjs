const {test}=require('node:test');
const {chromium}=require('playwright');
const {createServer}=require('node:http');
const {readFileSync}=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
const mime={'.html':'text/html; charset=utf-8','.css':'text/css','.mjs':'text/javascript','.js':'text/javascript','.webp':'image/webp','.png':'image/png','.svg':'image/svg+xml','.webmanifest':'application/manifest+json','.woff2':'font/woff2'};
test('dashboard analytics tooltip is single, legible, viewport-safe and keyboard/touch accessible',async()=>{
 const server=createServer((req,res)=>{
  try{const url=new URL(req.url,'http://localhost');const f=path.resolve(root,'.'+(url.pathname==='/'?'/index.html':url.pathname));if(!f.startsWith(root+'/'))throw Error('outside');
   res.writeHead(200,{'Content-Type':mime[path.extname(f)]||'application/octet-stream'});res.end(readFileSync(f));}
  catch{res.writeHead(404);res.end();}
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_BIN||undefined,args:['--no-sandbox','--disable-gpu']}).catch(e=>{server.close();throw e;});
 const base='http://127.0.0.1:'+server.address().port+'/';
 async function enter(page){
  page.setDefaultTimeout(7000);
  await page.goto(base);
  await page.locator('#open-roles').click();
  await page.locator('[data-role=country]').click();
  if(await page.locator('#nx-demo-password').count())await page.locator('#nx-demo-password').fill('123456');
  await page.locator('#enter').click();
  await page.locator('#shell[data-workspace=country]').waitFor();
  await page.locator('#boot').waitFor({state:'hidden'});
 }
 async function confirm(page,anchor,includeTarget=false){
  const tip=page.locator('#sales-tooltip');
  await tip.waitFor({state:'visible'});
  assert.equal(await tip.count(),1);
  assert.equal(await anchor.getAttribute('aria-describedby'),'sales-tooltip');
  assert.match(await tip.locator('.sales-tooltip-metric-primary').innerText(),/Net sales\s+.*[\d,.]/i);
  if(includeTarget)assert.match(await tip.innerText(),/Allocated target/i);
  const [tr,ar]=await Promise.all([tip.boundingBox(),anchor.boundingBox()]);
  assert(tr.x>=0&&tr.y>=0&&tr.x+tr.width<=(page.viewportSize().width+1)&&tr.y+tr.height<=(page.viewportSize().height+1),JSON.stringify(tr));
  assert(tr.x+tr.width<=ar.x+1||tr.x>=ar.x+ar.width-1||tr.y+tr.height<=ar.y+1||tr.y>=ar.y+ar.height-1,'Tooltip overlaps active source');
  const paint=await tip.evaluate(el=>{
   const r=el.getBoundingClientRect(),source=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
   return {foreground:el.contains(source),opacity:getComputedStyle(el).opacity,background:getComputedStyle(el).backgroundColor};
  });
  assert.equal(paint.opacity,'1');assert.equal(paint.background,'rgb(41, 27, 35)');assert(paint.foreground);
 }
 try{
  const desktop=await browser.newPage({viewport:{width:1280,height:820},reducedMotion:'reduce'});
  const errors=[];desktop.on('pageerror',e=>errors.push(e.message));
  await enter(desktop);
  const area=desktop.locator('.area-column').first();
  await area.scrollIntoViewIfNeeded();
  await area.hover();
  await confirm(desktop,area);
  await desktop.keyboard.press('Escape');
  await desktop.locator('#sales-tooltip').waitFor({state:'hidden'});
  assert.equal(await area.getAttribute('aria-describedby'),null);
  await desktop.mouse.move(3,3);
  await desktop.keyboard.press('Tab');
  await area.focus();
  await confirm(desktop,area);
  await desktop.locator('[data-tab=charts]').click();
  const bar=desktop.locator('.added-chart .trend-hit').first();
  assert.equal(await desktop.locator('.added-chart svg title').count(),0);
  await bar.scrollIntoViewIfNeeded();
  await bar.hover();
  await confirm(desktop,bar,true);
  assert.deepEqual(errors,[]);
  const mobile=await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce',hasTouch:true,isMobile:true});
  await enter(mobile);
  await mobile.locator('[data-tab=charts]').tap();
  const mobileBar=mobile.locator('.added-chart .trend-hit').last();
  await mobileBar.scrollIntoViewIfNeeded();
  await mobileBar.tap();
  await confirm(mobile,mobileBar,true);
  await mobile.locator('[data-tab=overview]').tap();
  await mobile.locator('#sales-tooltip').waitFor({state:'hidden'});
  assert(await mobile.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 }finally{await browser.close();server.close();}
});
