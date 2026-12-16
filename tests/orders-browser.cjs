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
 async function login(role){
  if(await p.locator('#shell').isVisible()){await p.getByRole('button',{name:'Log Out',exact:true}).click();await p.locator('#gate').waitFor()}
  if(!(await p.locator('#roles-dialog').evaluate(el=>el.open)))await p.locator('#open-roles').click();
  if(['mr','rep2','rep3','rep4'].includes(role)){await p.locator('#nx-rep-picker').click();await p.locator('[data-rep-choice='+role+']').click();}else await p.locator('[data-role='+role+']').click(); await p.locator('#nx-demo-password').fill('123456');await p.locator('#enter').click();
  await p.locator('#shell[data-workspace='+role+']').waitFor();
 }
 async function availableGlow(){
  await p.locator('#sidebar-nav [data-page=stock]').click();
  const glow=p.locator('.nw-stock-list li').filter({hasText:'GLOW'});await glow.waitFor();
  return (await glow.locator('dd').allTextContents()).map(Number);
 }
 async function launchOrders(){
  if(!(await p.locator('#nw-order-list').isVisible()))await p.locator('#sidebar-nav [data-page=orders]').click();
  await p.locator('#nw-order-list').waitFor();
 }
 try{
  await p.goto('http://127.0.0.1:'+server.address().port+'/');
  await login('country');
  await p.locator('#shell[data-workspace=country]').waitFor();
  await p.locator('#sidebar-nav [data-page=opportunities]').click();
  await shot('opportunities-signature.png');
  await login('mr');const [openingOnHand,openingHeld,openingFree]=await availableGlow();await launchOrders();
  assert.equal(await p.locator('.nw-order-row').count(),5);
  assert.equal(await p.locator('[data-ow=role]').count(),0);
  await shot('order-studio-inbox.png');
  await click('new');
  await p.locator('#nw-customer-search').fill('NX-0500');
  assert.match(await p.locator('#nw-account-options').innerText(),/No matching/);
  await p.locator('#nw-customer-search').fill('NX-0164');
  assert.match(await p.locator('#nw-account-options').innerText(),/No matching/);
  await p.locator('#nw-customer-search').fill('NX-0006');
  assert.match(await p.locator('#nw-account-options').innerText(),/No matching/);
  const {generateDataset}=await import('../data.mjs');
  const byName=generateDataset().customers.find(x=>x.id==='NX-0006').name.split(' / ')[0];
  await p.locator('#nw-customer-search').fill(byName);
  await click('choose','NX-0006');
  await p.locator('[data-nw-qty=glow]').fill('12');await p.locator('[data-nw-qty=eye]').fill('7');
  assert.match(await p.locator('[data-nw-product=glow] .nw-stock-caption').innerText(),new RegExp(String(openingFree)+' available'));
  await p.locator('[data-nw-bonus=glow]').fill('2');
  await p.locator('#nw-payment').selectOption('cheque');
  await click('save');await p.locator('#nw-feedback').filter({hasText:'valid cheque date'}).waitFor();
  await p.locator('#nw-cheque-date').fill('2026-12-22');
  await p.locator('#nw-order-note').fill('Trade demo');
  await shot('order-studio-entry.png');
  await click('save');await p.locator('.nw-detail').waitFor();
  const id=(await p.locator('.nw-detail-title .eyebrow').first().innerText()).split(' ')[0];
  await click('decide','submit');
  await p.locator('.nw-detail-top .nw-state').filter({hasText:'Commercial Supervisor review'}).waitFor();
  assert.equal(await p.locator('[data-ow=decide]').count(),0);
  await login('supervisor');assert.deepEqual(await availableGlow(),[openingOnHand,openingHeld+14,openingFree-14]);await launchOrders();
  assert.equal(await p.locator('[data-ow=open][data-value=NW-1012]').count(),1);
  assert.equal(await p.locator('[data-ow=new]').count(),0);
  await click('open',id);
  await p.locator('.nw-payment-summary').filter({hasText:'2026-12-22'}).waitFor();
  await click('decide','approve');
  await p.locator('.nw-detail-top .nw-state').filter({hasText:'GM review'}).waitFor();
  await login('country');assert.deepEqual(await availableGlow(),[openingOnHand,openingHeld+14,openingFree-14]);await launchOrders();
  assert.equal(await p.locator('#nw-stage').inputValue(),'commercial');
  await click('open',id);await shot('order-studio-ready.png');
  await click('decide','approve');
  await p.locator('.nw-detail-top .nw-state').filter({hasText:'Posted to sales'}).waitFor();
  assert.equal(await p.locator('.nw-history li').count(),4);
  assert.equal(await p.locator('[data-ow=sales]').count(),1);
  assert.deepEqual(await availableGlow(),[openingOnHand-14,openingHeld,openingFree-14]);
  await login('rep2');await launchOrders();
  await p.locator('#nw-search').fill(id);
  assert.equal(await p.locator('.nw-order-row').count(),0);
  await login('mr');await launchOrders();await click('open',id);
  await click('sales');await p.locator('.nex-order-scope').waitFor();
  assert.equal(await p.locator('#shell').getAttribute('data-workspace'),'mr');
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
  assert.equal(await p.locator('[data-ow=role]').count(),0);
  await shot('order-studio-mobile.png');
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await p.locator('#mobile-nav [data-page=stock]').click();
  await p.locator('.nw-stock-list li').first().waitFor();
  assert.equal(await p.locator('.nw-stock-list li').count(),5);await shot('stock-mobile.png');
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  assert.deepEqual(errors,[]);
 } finally {await browser.close();server.close()}
});
