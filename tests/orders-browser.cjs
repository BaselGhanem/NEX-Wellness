const {test}=require('node:test');
const {chromium}=require('playwright');
const {createServer}=require('node:http');
const {readFileSync,mkdirSync}=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
const mime={'.html':'text/html','.css':'text/css','.mjs':'text/javascript','.js':'text/javascript','.webp':'image/webp','.png':'image/png','.svg':'image/svg+xml','.webmanifest':'application/manifest+json'};
test('local order studio approves, posts, reconciles, and reloads on mobile',async()=>{
 const server=createServer((req,res)=>{
  try{const p=path.resolve(root,'.'+new URL(req.url,'http://localhost').pathname.replace(/^\/$/,'/index.html'));if(!p.startsWith(root+'/'))throw Error('outside');const data=readFileSync(p);res.writeHead(200,{'Content-Type':mime[path.extname(p)]||'application/octet-stream'});res.end(data)}catch{res.writeHead(404);res.end()}
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_BIN||undefined,args:['--no-sandbox','--single-process','--disable-gpu','--disable-software-rasterizer']}).catch(e=>{server.close();throw e});
 const p=await browser.newPage({viewport:{width:1440,height:960},reducedMotion:'reduce'});
 const errors=[];p.on('pageerror',e=>errors.push(e.message));
 const click=(name,value)=>p.locator('[data-ow="'+name+'"]'+(value?'[data-value="'+value+'"]':'')).click();
 const shot=async name=>{if(process.env.NEX_SHOTS){mkdirSync(process.env.NEX_SHOTS,{recursive:true});await p.screenshot({path:path.join(process.env.NEX_SHOTS,name)})}};
 try{
  await p.goto('http://127.0.0.1:'+server.address().port+'/');
  await p.locator('#fill-demo-code').click();await p.locator('#enter').click();
  await p.locator('#sidebar-nav [data-page=orders]').click();
  await p.locator('#nw-order-list').waitFor();
  assert.equal(await p.locator('.nw-order-row').count(),12);
  await shot('order-studio-inbox.png');
  await click('new');
  await p.locator('#nw-customer-search').fill('NX-0006');
  await click('choose','NX-0006');
  await p.locator('[data-nw-qty=glow]').fill('12');await p.locator('[data-nw-qty=eye]').fill('7');
  await p.locator('#nw-order-note').fill('Trade demo');
  await click('save');await p.locator('.nw-detail').waitFor();
  const id=(await p.locator('.nw-detail-title .eyebrow').first().innerText()).split(' ')[0];
  await click('decide','submit');
  for(const stage of ['supervisor','commercial','finance']){
   await p.locator('.nw-decision [data-ow=role][data-value="'+stage+'"]').click();
   await click('decide','approve');
  }
  await p.locator('.nw-detail-top .nw-state').filter({hasText:'Ready to post'}).waitFor();
  assert.equal(await p.locator('.nw-detail-top .nw-state').innerText(),'Ready to post');
  await shot('order-studio-ready.png');
  await p.locator('.nw-decision [data-ow=role][data-value=desk]').click();
  await click('decide','post');await p.locator('[data-ow=sales]').waitFor();
  assert.equal(await p.locator('.nw-history li').count(),6);
  await click('sales');
  await p.locator('.nex-order-scope').waitFor();
  assert.match(await p.locator('.nex-order-scope').innerText(),new RegExp(id));
  assert.equal(await p.locator('.movement-table tbody tr').count(),2);
  const text=await p.locator('.movement-table tbody').innerText();
  assert.match(text,/234\.000/);assert.match(text,/27\.650/);
  const dl=await Promise.all([p.waitForEvent('download'),p.locator('[data-export=movements]').click()]).then(([file])=>file);
  assert.match(dl.suggestedFilename(),/nex-wellness-movements/);
  await p.reload();
  await p.setViewportSize({width:390,height:844});
  await p.locator('#mobile-nav [data-page=orders]').click();
  await p.locator('#nw-order-list').waitFor();
  await p.locator('#nw-search').fill(id);
  assert.equal(await p.locator('.nw-order-row').count(),1);
  await click('open',id);assert.equal(await p.locator('.nw-detail-top .nw-state').innerText(),'Posted to sales');
  await shot('order-studio-mobile.png');
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  assert.deepEqual(errors,[]);
 } finally {await browser.close();server.close()}
});
