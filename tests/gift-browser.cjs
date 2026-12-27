// Isolated local demo page, no production sign-in or writes.
const assert=require('node:assert/strict');
const {chromium}=require('playwright-core');
const engine=require('@sparticuz/chromium');
const {createServer}=require('node:http');
const {readFileSync}=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
(async()=>{
 const mime={'.html':'text/html','.css':'text/css','.mjs':'text/javascript','.js':'text/javascript','.svg':'image/svg+xml','.webp':'image/webp','.woff2':'font/woff2','.webmanifest':'application/manifest+json'};
 const server=createServer((req,res)=>{try{const route=new URL(req.url,'http://localhost').pathname;const f=path.resolve(root,'.'+(route==='/'?'/index.html':route));if(!f.startsWith(root+'/'))throw Error();res.writeHead(200,{'Content-Type':mime[path.extname(f)]||'application/octet-stream'});res.end(readFileSync(f));}catch{res.writeHead(404);res.end();}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const b=await chromium.launch({executablePath:process.env.CHROMIUM||await engine.executablePath(),args:engine.args,headless:true});
 try{
  const p=await b.newPage({viewport:{width:1440,height:920},reducedMotion:'reduce'}),errors=[];
  p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(15000);
  await p.goto('http://127.0.0.1:'+server.address().port+'/?demo=1');
  await p.locator('#open-roles').click();await p.locator('#nx-rep-picker').click();await p.locator('[data-rep-choice=mr]').click();await p.locator('#nx-demo-password').fill('123456');await p.locator('#enter').click();await p.locator('#shell[data-workspace=mr]').waitFor();await p.locator('#boot').waitFor({state:'hidden'});if(await p.locator('#nx-release-notes').isVisible())await p.locator('#nx-release-notes').getByRole('button',{name:'Got it',exact:true}).click();
  await p.locator('#sidebar-nav [data-page=gifts]').click();
  const f=p.locator('[data-gift-form]'),toggle=f.locator('[data-gift-picker-toggle]');
  await toggle.click();await f.locator('[data-gift-picker-search]').fill('nothing matches this');
  await f.getByText('No matching recipient.',{exact:true}).waitFor();
  await f.locator('[data-gift-picker-search]').fill('');

  // Search actual visible first recipient name using DOM labels and select.
  const first=f.locator('[data-gift-recipient]:not([data-gift-recipient=""])').first(),name=(await first.locator('bdi').innerText()).trim();
  await f.locator('[data-gift-picker-search]').fill(name);await first.click();assert.notEqual(await f.locator('[name=entityId]').inputValue(),'');
  await f.locator('[name=giftKind]').selectOption('product');
  assert.equal(await f.locator('[name=cost]').isVisible(),false);assert.equal(await f.locator('[name=cost]').isEnabled(),false);
  const sku=await f.locator('[name=productId] option').evaluateAll(x=>x.find(o=>o.value)?.value);assert(sku);
  await f.locator('[name=productId]').selectOption(sku);await f.locator('[name=qty]').fill('2');
  await f.getByRole('button',{name:'Request product gift'}).click();
  await p.getByText(/Product gift requested/).waitFor();await p.getByText('Pending stock issue',{exact:true}).waitFor();
  await toggle.click();assert.equal(await f.locator('[data-gift-recipient]').filter({hasText:name}).first().locator('.nf-picker-badge').innerText(),'1');
  await f.locator('[data-gift-picker-search]').press('Escape');
  await f.locator('[name=recipient]').fill('Gift test other');await f.locator('[name=name]').fill('Purchased cake');await f.locator('[name=qty]').fill('3');await f.locator('[name=cost]').fill('2.000');await f.getByRole('button',{name:'Record gift'}).click();
  await p.getByText('Gift recorded.',{exact:true}).waitFor();await p.getByText('JOD 6.000',{exact:true}).first().waitFor();
  for(const width of [320,390,1440]){
   await p.setViewportSize({width,height:844});await toggle.click();
   const bb=await f.locator('.nf-picker-popup').boundingBox();assert(bb.x>=-1&&bb.x+bb.width<=width+1,'picker exceeds viewport');
   assert(await p.evaluate(()=>document.scrollingElement.scrollWidth<=innerWidth+1));
   await f.locator('[data-gift-picker-search]').press('Escape');
  }
  assert.deepEqual(errors,[]);
  console.log('Browser PASS: scoped searchable recipient counts, product request vs external gift, mobile popup and totals.');
 }finally{await b.close();server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
