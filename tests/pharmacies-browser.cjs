const {test}=require('node:test');
const assert=require('node:assert/strict');
const {createServer}=require('node:http');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const {chromium}=require('playwright');
test('mobile and desktop pharmacy request controls follow the approval route',async()=>{
 const html=`<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/styles.css"><link rel="stylesheet" href="/nex-pharmacies.css"><div id="main"></div>
 <script type="module">import {mountNexPharmacies,approvedPharmacies} from '/nex-pharmacies.mjs';let role='mr';const context=()=>({role,rep:role==='rep2'?'NE-02':'NE-01',person:'Demo profile',customers:[]});const render=mountNexPharmacies(document.querySelector('#main'),{getContext:context});window.useRole=(value)=>{role=value;render()};window.approved=()=>approvedPharmacies();</script>`;
 const modules={'/styles.css':'text/css','/nex-pharmacies.css':'text/css','/nex-pharmacies.mjs':'text/javascript'};
 const server=createServer((req,res)=>{
   if(req.url==='/'){res.writeHead(200,{'Content-Type':'text/html;charset=utf-8'});return res.end(html)}
   if(modules[req.url]){res.writeHead(200,{'Content-Type':modules[req.url]});return res.end(readFileSync(join(__dirname,'..',req.url.slice(1))))}
   res.writeHead(404);res.end();
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 let browser;
 try{
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_BIN||undefined,args:['--no-sandbox']});
  const p=await browser.newPage({viewport:{width:390,height:844}});
  const errors=[];p.on('pageerror',error=>errors.push(error.message));
  await p.goto('http://127.0.0.1:'+server.address().port);
  await p.getByLabel('Pharmacy name').fill('صيدلية باب عمان');
  await p.getByLabel('Governorate').selectOption('Amman');
  await p.getByLabel('Area',{exact:true}).fill('Jabal Amman');
  await p.getByRole('button',{name:'Send to Commercial Supervisor'}).click();
  assert.equal(await p.locator('[role=status]').textContent(),'Request sent to the Commercial Supervisor.');
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),390);
  assert.equal(await p.evaluate(()=>window.approved().length),0);
  await p.evaluate(()=>window.useRole('rep2'));
  assert.equal(await p.getByText('صيدلية باب عمان',{exact:true}).count(),0);
  await p.evaluate(()=>window.useRole('supervisor'));
  await p.getByRole('button',{name:'Request changes'}).click();
  assert.match(await p.locator('[role=status]').textContent(),/Add a note/);
  await p.getByLabel('Decision note',{exact:false}).fill('Please clarify the location.');
  await p.getByRole('button',{name:'Request changes'}).click();
  await p.evaluate(()=>window.useRole('mr'));
  await p.getByRole('button',{name:'Revise and resubmit'}).click();
  assert.equal(await p.getByLabel('Pharmacy name').inputValue(),'صيدلية باب عمان');
  await p.getByLabel('Address',{exact:false}).fill('West 12');
  await p.getByRole('button',{name:'Resubmit to Supervisor'}).click();
  await p.setViewportSize({width:1366,height:900});
  await p.evaluate(()=>window.useRole('supervisor'));
  await p.getByRole('button',{name:'Approve for GM review',exact:true}).click();
  const gm=await p.evaluate(()=>window.useRole('country'));
  await p.getByRole('button',{name:'Approve and add pharmacy',exact:true}).click();
  const approved=await p.evaluate(()=>window.approved());
  assert.equal(approved[0].repId,'NE-01');
  assert.equal(approved[0].address,'West 12');
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),1366);
  await p.reload();
  await p.evaluate(()=>window.useRole('country'));
  await p.getByRole('button',{name:'All',exact:true}).click();
  assert.match(await p.locator('.nx-ph-detail h3').textContent(),/صيدلية باب عمان/);
  assert.deepEqual(errors,[]);
 }finally{if(browser)await browser.close();await new Promise(r=>server.close(r));}
});
