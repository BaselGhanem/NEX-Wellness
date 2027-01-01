const assert=require('node:assert/strict');
const {chromium}=require('playwright-core');
const engine=process.env.NEX_CHROMIUM?{args:['--no-sandbox','--disable-dev-shm-usage']}:require('@sparticuz/chromium');
const {createServer}=require('node:http');
const {readFileSync}=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
(async()=>{
 const mime={'.html':'text/html','.css':'text/css','.mjs':'text/javascript','.js':'text/javascript','.svg':'image/svg+xml','.webp':'image/webp','.woff2':'font/woff2','.webmanifest':'application/manifest+json'};
 const server=createServer((req,res)=>{try{const route=new URL(req.url,'http://localhost').pathname;const f=path.resolve(root,'.'+(route==='/'?'/index.html':route));if(!f.startsWith(root+'/'))throw Error();const buf=readFileSync(f);res.writeHead(200,{'Content-Type':mime[path.extname(f)]||'application/octet-stream'});res.end(buf);}catch{res.writeHead(404);res.end();}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const b=await chromium.launch({executablePath:process.env.NEX_CHROMIUM||await engine.executablePath(),args:engine.args,headless:true});
 try{
  const p=await b.newPage({viewport:{width:1440,height:920},reducedMotion:'reduce'}),errors=[];
  p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(9000);
  await p.goto(process.env.NEX_URL||'http://127.0.0.1:'+server.address().port+'/');
  async function role(id){
   if(await p.locator('#shell').isVisible())await p.locator('#log-out').click();
   await p.locator('#open-roles').click();
   if(['mr','rep2'].includes(id)){await p.locator('#nx-rep-picker').click();await p.locator('[data-rep-choice='+id+']').click();}
   else await p.locator('[data-role='+id+']').click();
   await p.locator('#nx-demo-password').fill('123456');
   await p.locator('#enter').click();await p.locator('#shell[data-workspace='+id+']').waitFor();await p.locator('#boot').waitFor({state:'hidden'});if(await p.locator('#nx-release-notes').isVisible())await p.locator('#nx-release-notes').getByRole('button',{name:'Got it',exact:true}).click();
  }
  const nav=id=>p.locator('#sidebar-nav [data-page='+id+']').click();
  const fill=async(f,values)=>{for(const [name,value] of Object.entries(values))await f.locator('[name="'+name+'"]').fill(String(value));};
  const choose=async(f,name,value)=>f.locator('[name="'+name+'"]').selectOption(value);
  const first=async(f,name)=>{const select=f.locator('[name="'+name+'"]'); const val=await select.locator('option').filter({hasNotText:'Choose'}).evaluateAll(x=>x.find(o=>o.value)?.value);assert(val,name);await select.selectOption(val);return val;};
  const status=text=>p.getByText(text,{exact:true}).waitFor();
  const month=await p.evaluate(()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Amman',year:'numeric',month:'2-digit'}).format(new Date()).split('/').reverse().join('-'));
  await role('mr');await nav('accounts');
  const ent=p.locator('[data-action=add]');await fill(ent,{name:'Test Plan Pharmacy',contact:'Test Contact',phone:'0790000000',bestTime:'09:30',frequency:2});await choose(ent,'area','Amman / Amman');await ent.getByRole('button',{name:'Add entity'}).click();await status('Saved.');
  await nav('visits');await p.getByRole('button',{name:'Log visit'}).click();
  let v=p.locator('[data-nxcrm-entry]');await choose(v,'visitArea',JSON.stringify(['Amman','Amman']));await choose(v,'type','pharmacy');const pharmacy=await first(v,'customerId');
  await v.getByText(/Last sale/).first().waitFor();assert.equal(await v.locator('[data-crm-consumption] input').count(),5);
  await choose(v,'companion','supervisor');await choose(v,'objective','Routine follow-up');await choose(v,'outcome','Completed');await v.locator('[data-crm-consumption] input').first().fill('4');
  await v.locator('[data-crm-sample] summary').click();await first(v,'sampleProduct');await fill(v,{sampleQty:2});await v.getByRole('button',{name:'Save visit'}).click();
  await v.waitFor({state:'hidden'});await p.getByText(/Joint visit ·/).first().waitFor();await p.getByText(/Sample: 2/).first().waitFor();
  await nav('plan');await p.getByText('Test Plan Pharmacy',{exact:true}).waitFor();
  await nav('gifts');let f=p.locator('[data-gift-form]');await first(f,'visitId');await fill(f,{name:'Test Gift',qty:2,cost:'3.5'});await f.getByRole('button',{name:'Record gift'}).click();await status('Gift recorded.');
  await p.getByText(/Internal total:/).getByText('JOD 7.000',{exact:true}).waitFor();
  await nav('forecast');f=p.locator('[data-sales-form=forecast]');await choose(f,'forecastArea',JSON.stringify(['Amman','Amman']));await choose(f,'customerId',pharmacy);await first(f,'productId');await fill(f,{qty:7});await f.getByRole('button',{name:'Save draft'}).click();await status('Forecast draft saved.');
  await nav('people');f=p.locator('[data-people-form=leave]');await choose(f,'type','Annual');await f.getByRole('button',{name:'Submit leave request'}).click();await status('Leave request submitted.');
  assert.equal(await p.locator('#sidebar-nav [data-page=online]').count(),0);
  await role('supervisor');await nav('gifts');assert.equal(await p.getByText('Test Gift',{exact:true}).count(),0);
  await nav('online');
  for(const source of ['instagram','website']){f=p.locator('[data-online-form=record]');await choose(f,'source',source);await fill(f,{reference:'QA-'+source,recipient:'Sample '+source});await f.locator('[name^=sku_]').first().fill('2');await f.getByRole('button',{name:'Record and send to GM'}).click();await status('Online order saved.');await p.locator('.nf-list').getByText('Sample '+source+' · '+(source==='instagram'?'Instagram':'Website'),{exact:true}).waitFor();}
  await nav('targets');f=p.locator('[data-sales-form=target]');await choose(f,'rep','NE-01');await fill(f,{sales:'20000',visits:5});await f.getByRole('button',{name:'Save targets'}).click();await status('Targets saved.');
  await role('country');await nav('online');
  for(const source of ['instagram','website']){await p.locator('.nf-list').getByRole('button',{name:new RegExp('Sample '+source)}).click();await p.getByRole('button',{name:'Approve and post'}).click();await p.locator('.nf-list').getByRole('button',{name:new RegExp('Sample '+source+'.*posted')}).waitFor();}
  await nav('targets');await p.getByRole('heading',{name:'Posted online sales by source'}).waitFor();assert.equal(await p.getByRole('row').filter({hasText:'Instagram'}).getByRole('cell').nth(1).innerText(),'1');
  await nav('people');await p.getByRole('button',{name:'Approve',exact:true}).click();await status('Leave decision saved.');
  await p.getByRole('button',{name:'Payroll and SSC'}).click();f=p.locator('[data-people-form=payroll]');
  await choose(f,'employee','mr');await fill(f,{base:1000,benefits:50,other:25,insured:1000,empRate:7.5,companyRate:14.25});
  await choose(f,'method','percentage');await fill(f,{eligible:2400,commissionRate:3.5});await f.getByRole('button',{name:'Calculate and save draft'}).click();await status('Payroll draft saved.');
  await p.getByText('JOD 1034.000',{exact:true}).waitFor();await p.getByRole('button',{name:'Finalize payslip'}).click();await status('Payslip finalized.');
  await role('rep2');await nav('people');await p.getByRole('button',{name:'Payroll and SSC'}).click();assert.equal(await p.getByText('JOD 1034.000',{exact:true}).count(),0);
  await role('mr');await nav('people');await p.getByRole('button',{name:'Payroll and SSC'}).click();await p.getByText('JOD 1034.000',{exact:true}).waitFor();
  for(const width of [320,390]){await p.setViewportSize({width,height:844});await p.getByRole('button',{name:'More',exact:true}).click();await p.locator('#nx-more-list [data-page=gifts]').click();assert(await p.evaluate(()=>document.scrollingElement.scrollWidth<=innerWidth+1));await p.getByRole('button',{name:'More',exact:true}).click();await p.locator('#nx-more-list [data-page=people]').click();assert(await p.evaluate(()=>document.scrollingElement.scrollWidth<=innerWidth+1));}
  assert.deepEqual(errors,[]);
  console.log('Browser PASS: phase 2 visits and gifts; phase 3 two channels, forecast and targets; phase 4 leave, payroll, scoping and mobile.');
 }finally{await b.close();server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
