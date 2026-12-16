const assert=require('node:assert/strict');
const {test}=require('node:test');
const {chromium}=require('playwright');
const {createServer}=require('node:http');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const mime={'.html':'text/html; charset=utf-8','.css':'text/css','.mjs':'text/javascript','.js':'text/javascript','.webp':'image/webp','.png':'image/png','.svg':'image/svg+xml','.webmanifest':'application/manifest+json','.woff2':'font/woff2'};
test('KPI roll settles at exact totals and respects reduced motion', async()=>{
 const server=createServer((request,response)=>{
  try{const u=new URL(request.url,'http://localhost');const p=path.resolve(root,'.'+(u.pathname==='/'?'/index.html':u.pathname));if(!p.startsWith(root+'/'))throw Error('bad path');const bytes=fs.readFileSync(p);response.writeHead(200,{'Content-Type':mime[path.extname(p)]??'application/octet-stream'});response.end(bytes);}
  catch { response.writeHead(404); response.end(); }
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const url='http://127.0.0.1:'+server.address().port+'/';
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_BIN||undefined,args:['--no-sandbox','--disable-gpu','--disable-software-rasterizer']}).catch(error=>{server.close();throw error;});
 const page=await browser.newPage({viewport:{width:1440,height:950},reducedMotion:'no-preference',acceptDownloads:true});
 page.setDefaultTimeout(12000);
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 async function shot(file){if(process.env.NEX_SHOTS){fs.mkdirSync(process.env.NEX_SHOTS,{recursive:true});await page.screenshot({path:process.env.NEX_SHOTS+'/'+file});}}
 async function signIn(role) {
  if(!(await page.locator('#roles-dialog').getAttribute('open')!==null))await page.locator('#open-roles').click();
  if(['mr','rep2','rep3','rep4'].includes(role)){await page.locator('#nx-rep-picker').click();await page.locator('[data-rep-choice='+role+']').click();}
  else await page.locator('[data-role="'+role+'"]').click();
  await page.locator('#nx-demo-password').fill('123456');
  await page.locator('#enter').click();
  await page.locator('#shell[data-workspace='+role+']').waitFor();
 }

 try{
  await page.goto(url); await signIn('country'); await page.locator('#boot').waitFor({state:'hidden'});
  const change=year=>page.locator('[data-year]').selectOption(year);
  const kpi=page.locator('[data-kpi-key="Net sales"]');
  await change('2025');
  assert.equal(await kpi.locator('[data-rolling-value][aria-hidden=true]').count(),1);
  const exact=await kpi.locator('.sr-only').textContent();
  assert.match(exact,/^JOD [\d,]+$/);
  await change('2026'); await change('2025');
  await page.locator('[data-rolling-value]').first().waitFor({state:'hidden'});
  assert.equal(await kpi.textContent(),exact);
  await page.emulateMedia({reducedMotion:'reduce'});
  await change('2026'); await change('2025');
  assert.equal(await kpi.locator('[data-rolling-value]').count(),0);
  assert.equal(await kpi.textContent(),exact);
  assert.deepEqual(errors,[]);
 }finally{ await browser.close();server.close(); }
});
