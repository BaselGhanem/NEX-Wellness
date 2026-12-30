const {test}=require('node:test');
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {createServer}=require('node:http');
const {readFileSync,mkdirSync}=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const mime={'.html':'text/html','.css':'text/css','.mjs':'text/javascript','.js':'text/javascript','.svg':'image/svg+xml','.webp':'image/webp','.woff2':'font/woff2','.webmanifest':'application/manifest+json'};
test('new approved pharmacy becomes usable for an order and a visit, across all roles and mobile',async()=>{
 const server=createServer((req,res)=>{
  try{
   const name=new URL(req.url,'http://localhost').pathname;
   const f=path.resolve(root,'.'+(name==='/'?'/index.html':name));
   if(!f.startsWith(root+'/'))throw Error('outside');
   const file=readFileSync(f);res.writeHead(200,{'Content-Type':mime[path.extname(f)]||'application/octet-stream'});res.end(file);
  }catch{res.writeHead(404);res.end();}
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 let browser;
 try{
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_BIN||undefined,args:['--no-sandbox','--disable-gpu']});
  const p=await browser.newPage({viewport:{width:1440,height:920},reducedMotion:'reduce'});
  const errors=[];p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(8500);
  const name='صيدلية سهى الاختبارية';
  const shot=async name=>{if(process.env.NEX_SHOTS){mkdirSync(process.env.NEX_SHOTS,{recursive:true});await p.screenshot({path:path.join(process.env.NEX_SHOTS,name+'.png')})}};
  async function role(id){
   if(await p.locator('#shell').isVisible())await p.locator('#log-out').click();
   assert(await p.locator('#open-roles').isVisible());
   await p.locator('#open-roles').click();
   assert.equal(await p.locator('[data-role=finance]').count(),0);
   if(['mr','rep2','rep3','rep4'].includes(id)){await p.locator('#nx-rep-picker').click();await p.locator('[data-rep-choice='+id+']').click();}else await p.locator('[data-role='+id+']').click(); await p.locator('#nx-demo-password').fill('123456');await p.locator('#enter').click();await p.locator('#shell[data-workspace='+id+']').waitFor();
   await p.locator('#boot').waitFor({state:'hidden'});
  }
  const nav=key=>p.locator('#sidebar-nav [data-page='+key+']').click();
  const noOverflow=()=>p.evaluate(()=>document.scrollingElement.scrollWidth<=innerWidth+1);
  await p.goto('http://127.0.0.1:'+server.address().port+'/');
  await role('mr');await nav('accounts');await shot('request-desktop');
  const form=p.locator('[data-nx-request]');
  await form.locator('[name=name]').fill(name);
  await form.locator('[name=governorate]').selectOption('Amman');
  await form.locator('[name=area]').fill('Jabal Amman');
  await form.getByRole('button',{name:'Send to Commercial Supervisor'}).click();
  await p.getByText('Request sent to the Commercial Supervisor.').waitFor();
  await nav('orders');await p.locator('[data-ow=new]').click();
  await p.locator('#nw-customer-search').fill(name);
  assert.match(await p.locator('#nw-account-options').innerText(),/No matching/);
  await role('supervisor');
  await p.locator('#open-notifications').click();await p.getByRole('button',{name:/Pharmacies to review/}).click();
  await p.getByRole('button',{name:'Approve for GM review',exact:true}).click();
  await p.getByText('Decision saved.').waitFor();
  await nav('stock');await p.getByRole('heading',{name:'Product availability'}).waitFor();
  await role('country');await nav('accounts');await p.getByRole('button',{name:'Approve and add pharmacy'}).click();
  await p.getByText('Pharmacy approved and available for orders.').waitFor();
  await nav('stock');await p.getByRole('heading',{name:'Product availability'}).waitFor();await shot('stock-desktop');
  await role('rep2');await nav('orders');await p.locator('[data-ow=new]').click();
  await p.locator('#nw-customer-search').fill(name);
  assert.match(await p.locator('#nw-account-options').innerText(),/No matching/);
  await role('mr');await nav('orders');await p.locator('[data-ow=new]').click();
  await p.locator('#nw-customer-search').fill(name);
  const select=p.locator('[data-ow=choose]').filter({hasText:name});await select.click();
  assert.equal(await p.locator('#nw-payment').inputValue(),'cash');
  await p.locator('#nw-payment').selectOption('cheque');
  assert(await p.locator('#nw-cheque-date').isVisible());
  await shot('order-with-stock-desktop');
  await nav('visits');await p.getByRole('button',{name:'Log visit'}).click();
  const visit=p.locator('[data-nxcrm-entry]');
  await visit.locator('[name=visitArea]').selectOption(JSON.stringify(['Amman','Amman']));await visit.locator('[name=type]').selectOption('pharmacy');await visit.locator('[name=customerId]').selectOption({label:name});
  await visit.locator('[name=objective]').selectOption('Routine follow-up');
  await visit.locator('[name=outcome]').selectOption('Completed');
  await visit.locator('[name=notes]').fill('Shelf confirmed; schedule a follow-up next week.');
  await visit.getByRole('button',{name:/Save visit/}).click();
  await p.locator('[data-nxcrm-list]').getByText(name,{exact:true}).waitFor();
  await role('country');await nav('visits');
  await p.locator('[data-nxcrm-list]').getByText(name,{exact:true}).waitFor();
  const visitList=p.locator('[data-nxcrm-list]');
  assert.equal(await visitList.locator('[data-type=hospital]').count(),4);
  assert.equal(await visitList.locator('[data-type=doctor]').count(),4);
  assert.equal(await visitList.locator('[data-type=center]').count(),4);
  const typeFilter=p.locator('[data-nxcrm-filter] [name=type]');
  await typeFilter.selectOption('hospital');
  assert.equal(await visitList.locator('[data-type=pharmacy]').count(),0);
  await p.getByRole('button',{name:'Log visit'}).click();
  await visit.locator('[name=visitArea]').selectOption(JSON.stringify(['Amman','Amman']));await visit.locator('[name=type]').selectOption('doctor');
  await visit.locator('[name=customerId]').selectOption('__other__');
  await visit.locator('[name=siteName]').fill('د. اختبار زيارة');
  await visit.locator('[name=objective]').selectOption('Routine follow-up');
  await visit.locator('[name=outcome]').selectOption('Completed');
  await visit.getByRole('button',{name:/Save visit/}).click();
  await visitList.getByText('د. اختبار زيارة',{exact:true}).waitFor();
  await p.locator('[data-nxcrm-filter] [name=rep]').selectOption('CRM-GM');
  assert.equal(await visitList.locator('article').count(),1);
  await role('supervisor');await nav('visits');await p.getByRole('button',{name:'Log visit'}).click();
  await visit.locator('[name=visitArea]').selectOption(JSON.stringify(['','ايدون']));await visit.locator('[name=type]').selectOption('center');
  await visit.locator('[name=customerId]').selectOption('visit-site-NE-02-center');
  await visit.locator('[name=objective]').selectOption('Routine follow-up');
  await visit.locator('[name=outcome]').selectOption('Completed');
  await visit.getByRole('button',{name:/Save visit/}).click();
  await p.locator('[data-nxcrm-filter] [name=rep]').selectOption('CRM-SUPERVISOR');
  assert.equal(await visitList.locator('article').count(),1);
  for(const [width,height] of [[390,844],[320,640]]){
   await p.setViewportSize({width,height});
   for(const section of ['visits','accounts','stock','orders']){
    await p.locator('#mobile-nav [data-page='+section+']').click();
    await p.locator('#view h1,#view h2').first().waitFor();
    assert(await noOverflow(),section+' at '+width);
    await shot(section+'-'+width);
   }
   await p.locator('#nx-mobile-more').click();
   await p.locator('#nx-more-list [data-page=customer]').click();
   assert(await noOverflow(),'customer at '+width);
  }
  assert.deepEqual(errors,[]);
 }finally{if(browser)await browser.close();server.close();}
});
