const assert=require('node:assert/strict');
const {test}=require('node:test');
const {chromium}=require('playwright');
const {createServer}=require('node:http');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const mime={'.html':'text/html; charset=utf-8','.css':'text/css','.mjs':'text/javascript','.js':'text/javascript','.webp':'image/webp','.png':'image/png','.svg':'image/svg+xml','.webmanifest':'application/manifest+json','.woff2':'font/woff2'};
test('New visual identity, role access, analytics, catalog, Excel and mobile support', async()=>{
 const server=createServer((request,response)=>{
  try{const u=new URL(request.url,'http://localhost');const p=path.resolve(root,'.'+(u.pathname==='/'?'/index.html':u.pathname));if(!p.startsWith(root+'/'))throw Error('bad path');const bytes=fs.readFileSync(p);response.writeHead(200,{'Content-Type':mime[path.extname(p)]??'application/octet-stream'});response.end(bytes);}
  catch { response.writeHead(404); response.end(); }
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const url='http://127.0.0.1:'+server.address().port+'/';
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_BIN||undefined,args:['--no-sandbox','--disable-gpu','--disable-software-rasterizer']}).catch(error=>{server.close();throw error;});
 const page=await browser.newPage({viewport:{width:1440,height:950},reducedMotion:'reduce',acceptDownloads:true});
 page.setDefaultTimeout(12000);
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 async function shot(file){if(process.env.NEX_SHOTS){fs.mkdirSync(process.env.NEX_SHOTS,{recursive:true});await page.screenshot({path:process.env.NEX_SHOTS+'/'+file});}}
 async function signIn(role) {
  if(!(await page.locator('#roles-dialog').getAttribute('open')!==null))await page.locator('#open-roles').click();
  if(['mr','rep2','rep3','rep4'].includes(role)){await page.locator('#nx-rep-picker').click();await page.locator('[data-rep-choice='+role+']').click();}else await page.locator('[data-role="'+role+'"]').click(); await page.locator('#nx-demo-password').fill('123456');
  await page.locator('#enter').click();
  await page.locator('#shell[data-workspace='+role+']').waitFor();
 }
 try{
  await page.goto(url);
  await page.locator('.gate-story h1').waitFor();
  assert.equal(await page.locator('#hero-products button').count(),5);
  await page.locator('#hero-product-image').evaluate(img=>img.decode());
  for(const [width,height] of [[1440,950],[1280,720],[390,844],[320,568],[814,390]]){
   await page.setViewportSize({width,height});
   await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
   const metrics=await page.evaluate(()=>({page:document.scrollingElement.scrollHeight,inner:innerHeight,gate:document.querySelector('#gate').getBoundingClientRect().height,body:document.body.getBoundingClientRect().height}));
   await shot('gate-'+width+'x'+height+'.png');
   assert(Math.abs(metrics.page-metrics.inner)<=1,width+'x'+height+' scroll '+JSON.stringify(metrics));
   assert(await page.locator('#open-roles').evaluate(el=>{const r=el.getBoundingClientRect();return r.bottom<=innerHeight&&r.top>=0}),width+'x'+height+' role CTA');
   await shot('gate-'+width+'x'+height+'.png');
  }
  await page.setViewportSize({width:1440,height:950});
  await shot('gate-desktop.png');
  await page.locator('[data-hero-product="eye"]').click();
  await page.locator('#hero-product-image').evaluate(img=>img.decode());
  assert.match(await page.locator('#hero-product-name').innerText(),/Collagen Eye Mask/);
  assert.equal(await page.locator('.nx-trace').first().evaluate(el=>el.getAnimations().length),0);
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.locator('[data-hero-product="firm"]').click();
  assert.equal(await page.locator('#nx-edition-index').innerText(),'02');
  assert(await page.locator('.nx-trace').first().evaluate(el=>el.getAnimations().some(a=>a.playState==='running')));
  await page.emulateMedia({reducedMotion:'reduce'});
  assert.equal(await page.locator('#start-showcase,#password,#open-tour').count(),0);
  await page.locator('#open-roles').click();
  assert.equal(await page.locator('#roles-dialog [data-role]').count(),2);
  assert.equal(await page.locator('#nx-rep-options [role=option]').count(),4);
  await page.locator('#nx-demo-password').fill('111111');
  await page.locator('#enter').click();
  await page.getByText('That password is incorrect. Try again.',{exact:true}).waitFor();
  await page.locator('#nx-demo-eye').click();
  assert.equal(await page.locator('#nx-demo-password').getAttribute('type'),'text');
  await page.locator('#nx-demo-eye').click();
  assert.equal(await page.locator('#nx-demo-password').getAttribute('type'),'password');
  await page.locator('#nx-demo-password').fill('');
  await page.locator('#nx-demo-remember').check();
  await shot('roles-list-desktop.png');
  await page.emulateMedia({reducedMotion:'no-preference'});
  const picker=page.locator('#nx-rep-picker');
  await picker.press('ArrowDown');
  await page.locator('[data-rep-choice=mr]').waitFor();
  assert.equal(await picker.getAttribute('aria-expanded'),'true');
  assert(await page.locator('#nx-rep-tray').evaluate(el=>parseFloat(getComputedStyle(el).transitionDuration)>0));
  await page.keyboard.press('End');await page.keyboard.press('Enter');
  assert.equal(await picker.getAttribute('aria-expanded'),'false');
  assert.match(await picker.innerText(),/Layan Haddad/);
  await picker.press('ArrowDown');await page.keyboard.press('Escape');
  assert.equal(await picker.getAttribute('aria-expanded'),'false');
  assert(await page.locator('#roles-dialog').isVisible());
  await page.emulateMedia({reducedMotion:'reduce'});
  await picker.click();
  assert.equal(await page.locator('#nx-rep-tray').evaluate(el=>getComputedStyle(el).transitionDuration),'0s');
  await picker.click();
  assert.match(await page.locator('[data-role=country]').innerText(),/Batool Alkhawaldeh/);
  assert.match(await page.locator('[data-role=supervisor]').innerText(),/Maha Mahroos/);
  await signIn('country');
  assert.equal(await page.locator('#shell').getAttribute('data-workspace'),'country');
  assert(await page.locator('.dashboard-kpis').isVisible());
  await shot('dashboard-desktop.png');
  await page.locator('#sidebar-nav [data-page=catalog]').click();
  assert.equal(await page.locator('.nex-product-card').count(),5);
  assert.equal(await page.locator('.nex-ritual a').count(),5);
  assert.match(await page.locator('.nex-product-card').first().innerText(),/JOD 33.99/);
  await page.locator('.nex-product-card img').evaluateAll(imgs=>Promise.all(imgs.map(img=>{img.loading='eager';return img.decode();})));
  await shot('catalog-desktop.png');
  for(const key of ['opportunities','follow','customer','dashboard']){
   await page.locator('#sidebar-nav [data-page="'+key+'"]').click();
   assert(await page.locator('.title-row h1').isVisible(),key);
  }
  await page.locator('[data-filters]').click();
  assert(await page.locator('#filter-dialog').isVisible());
  await page.locator('#apply-filters').click();
  const anyExport=page.locator('[data-export=movements]').first();
  if(!(await anyExport.isVisible())&&await page.locator('[data-tab=movements]').count())await page.locator('[data-tab=movements]').click();
  const dl=page.waitForEvent('download',{timeout:10000}).catch(e=>e);
  await anyExport.click();
  const download=await dl; if(download instanceof Error)throw new Error(await page.locator("#export-notice").textContent(),{cause:download});
  assert.match(download.suggestedFilename(),/^nex-wellness-.*\.xlsx$/);
  for(const role of ['mr','rep2','rep3','rep4','supervisor']){
   await page.getByRole('button',{name:'Log Out',exact:true}).click();
   await page.locator('#gate').waitFor();await signIn(role);
   assert.equal(await page.locator('#shell').getAttribute('data-workspace'),role);
   assert(await page.locator('.dashboard-kpis').isVisible(),role);
  }
  const roleUrl=page.url();
  await page.getByRole('button',{name:'Log Out',exact:true}).click();
  await page.locator('#gate').waitFor();
  assert.equal(new URL(page.url()).searchParams.has('role'),false);
  assert(await page.evaluate(()=>![...Object.values(localStorage),...Object.values(sessionStorage)].some(v=>v==='123456')));
  assert(!(await page.locator('#roles-dialog').isVisible()));
  assert(!(await page.locator('#shell').isVisible()));
  await page.goto(roleUrl);
  await page.locator('#gate').waitFor();
  assert(!(await page.locator('#shell').isVisible()));
  await page.goto(url);
  await page.locator('#gate').waitFor();
  await page.setViewportSize({width:390,height:844});
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await shot('gate-mobile.png');
  await page.locator('#open-roles').click();
  await page.locator('#nx-rep-picker').click();
  await page.locator('[data-rep-choice=mr]').waitFor();
  await shot('roles-list-mobile.png');
  await page.locator('[data-rep-choice=mr]').click();
  assert(await page.locator('#roles-dialog').evaluate(x=>x.scrollWidth<=x.clientWidth+1));
  await signIn('mr');
  assert(await page.locator('#mobile-nav [data-page=stock]').isVisible());
  assert(await page.getByRole('button',{name:'Log Out',exact:true}).isVisible());
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await shot('dashboard-mobile.png');
  await page.locator('#nx-mobile-more').click();await page.locator('#nx-more-list [data-page=catalog]').click();
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await shot('catalog-mobile.png');
  await page.setViewportSize({width:320,height:760});
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  for(const key of ['dashboard','opportunities','follow','customer','orders']){
   const direct=page.locator('#mobile-nav [data-page='+key+']');
   if(await direct.count())await direct.click();else{await page.locator('#nx-mobile-more').click();await page.locator('#nx-more-list [data-page='+key+']').click();}
   await page.locator('#view h1').waitFor();
   assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),key);
   await shot(key+'-small-mobile.png');
  }
  assert.deepEqual(errors,[]);
 } finally {await browser.close();server.close();}
});
