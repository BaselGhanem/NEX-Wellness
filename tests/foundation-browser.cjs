const assert=require('node:assert/strict');
const {chromium}=require('playwright-core');
const {createServer}=require('node:http');
const {readFileSync}=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const engine=require('@sparticuz/chromium');
(async()=>{
const mime={'.html':'text/html','.css':'text/css','.mjs':'text/javascript','.js':'text/javascript','.svg':'image/svg+xml','.webp':'image/webp','.woff2':'font/woff2'};
const server=createServer((req,res)=>{
 try{
  const route=new URL(req.url,'http://localhost').pathname;
  const f=path.resolve(root,'.'+(route==='/'?'/index.html':route));
  if(!f.startsWith(root+'/'))throw Error('outside fixture');
  res.writeHead(200,{'Content-Type':mime[path.extname(f)]||'application/octet-stream'});res.end(readFileSync(f));
 }catch{res.end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const browser=await chromium.launch({executablePath:await engine.executablePath(),args:engine.args,headless:true});
try{
 const p=await browser.newPage({viewport:{width:1440,height:920},reducedMotion:'reduce',serviceWorkers:'block'});
 const errors=[];p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(7000);
 const url=process.env.NEX_URL||'http://127.0.0.1:'+server.address().port+'/';
 const name='صيدلية معاينة نكس';
 await p.goto(url);
 async function role(id){
   if(await p.locator('#shell').isVisible())await p.locator('#log-out').click();
   await p.locator('#open-roles').click();
   if(id==='mr'||id==='rep2'){await p.locator('#nx-rep-picker').click();await p.locator('[data-rep-choice='+id+']').click();}
   else await p.locator('[data-role='+id+']').click();
   await p.locator('#nx-demo-password').fill('123456');await p.locator('#enter').click();await p.locator('#shell[data-workspace='+id+']').waitFor();await p.locator('#boot').waitFor({state:'hidden'});if(await p.locator('#nx-release-notes').isVisible())await p.locator('#nx-release-notes').getByRole('button',{name:'Got it',exact:true}).click();
 }
 const nav=id=>p.locator('#sidebar-nav [data-page='+id+']').click();
 const form=()=>p.locator('[data-action=add]');
 async function add(entityType,name){const f=form();await f.locator('[name=entityType]').selectOption(entityType);await f.locator('[name=name]').fill(name);await f.locator('[name=area]').selectOption('Amman / Amman');await f.locator('[name=contact]').fill('Sample Contact');await f.locator('[name=phone]').fill('0790000000');await f.locator('[name=bestTime]').fill('09:30');await f.locator('[name=frequency]').fill('2');await f.getByRole('button',{name:'Add entity'}).click();await p.getByText('Saved.',{exact:true}).waitFor();}
 const search=value=>p.locator('[data-search-dir]').fill(value);
 await role('mr');await nav('accounts');await add('pharmacy',name);await add('doctor','طبيب اختبار نكس');await search(name);await p.getByRole('button',{name:new RegExp(name)}).click();
 assert.match(await p.locator('.nf-detail').innerText(),/Sample Contact/);
 await nav('orders');await p.locator('[data-ow=new]').click();await p.locator('#nw-customer-search').fill(name);await p.locator('[data-ow=choose]').filter({hasText:name}).click();
 await nav('visits');await p.getByRole('button',{name:'Log visit'}).click();await p.locator('[data-nxcrm-entry] [name=visitArea]').selectOption(JSON.stringify(['Amman','Amman']));await p.locator('[data-nxcrm-entry] [name=type]').selectOption('doctor');await p.locator('[data-nxcrm-entry] [name=customerId]').selectOption({label:'طبيب اختبار نكس'});
 await nav('settings');assert.equal(await p.getByRole('button',{name:'Save price'}).count(),0);
 await role('supervisor');await nav('accounts');await search(name);await p.getByRole('button',{name:new RegExp(name)}).click();await p.locator('[name=repId]').selectOption('NE-02');await p.getByRole('button',{name:'Save assignment'}).click();await p.getByText('Saved.',{exact:true}).waitFor();
 await nav('settings');const pf=p.locator('[data-action=price]').first();await pf.locator('[name=value]').fill('11.222');await pf.getByRole('button',{name:'Save price'}).click();await p.getByText('Saved.',{exact:true}).waitFor();
 await role('rep2');await nav('accounts');await search(name);await p.getByRole('button',{name:new RegExp(name)}).waitFor();
 await nav('orders');await p.locator('[data-ow=new]').click();await p.locator('#nw-customer-search').fill(name);await p.locator('[data-ow=choose]').filter({hasText:name}).click();assert.match(await p.locator('.nw-products').innerText(),/11\.222/);
 await nav('stock');await p.getByRole('heading',{name:'Product availability'}).waitFor();
 await role('country');await nav('settings');await p.getByRole('button',{name:'User profiles'}).click();assert.equal(await p.getByRole('button',{name:'Save name'}).count(),6);
 await role('mr');await nav('accounts');await search(name);assert.match(await p.locator('.nf-list').innerText(),/No matching/);
 await p.setViewportSize({width:320,height:690});assert(await p.evaluate(()=>document.scrollingElement.scrollWidth<=innerWidth+1));
 await p.setViewportSize({width:390,height:844});assert.equal(await p.locator('.nf-head h1').evaluate(e=>getComputedStyle(e).color),'rgb(255, 247, 239)');await p.screenshot({path:'/tmp/nex-phase1-mobile.png',fullPage:true});
 assert(await p.evaluate(()=>document.scrollingElement.scrollWidth<=innerWidth+1));assert.deepEqual(errors,[]);
 console.log('Browser PASS: all three roles, immediate order eligibility, doctor visit, transfer, current price, stock, profile controls, mobile width.');
}finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
