// Synthetic demo records; no live sign-in, Firestore, network writes or production fixtures.
const assert=require('node:assert/strict');
const {chromium}=require('playwright-core');
const {createServer}=require('node:http');
const {readFileSync}=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const visits=[
 {id:'plan-test-1',rep:'NE-01',customerId:'ph-synthetic-1',customerName:'صيدلية أحمد للتجربة',type:'pharmacy',area:'Synthetic Amman',date:'2026-12-31',followUp:'2027-01-15',notes:'Cheque test'},
 {id:'plan-test-2',rep:'NE-01',customerId:'doc-synthetic-2',customerName:'Doctor Synthetic February',type:'doctor',area:'Synthetic Amman',date:'2027-01-12',followUp:'2027-02-08',notes:'Training test'},
 {id:'plan-test-3',rep:'NE-02',customerId:'ph-synthetic-3',customerName:'Other rep pharmacy',area:'Synthetic Irbid',type:'pharmacy',date:'2026-12-31',followUp:'2027-01-15'},
 {id:'plan-test-4',rep:'NE-01',customerId:'ph-synthetic-4',customerName:'Archived appointment',area:'Synthetic Amman',type:'pharmacy',date:'2026-12-31',followUp:'2027-01-15',archived:true}
];
const preferred=[
 {id:'doctor-preferred-1',type:'doctor',name:'د. أحمد التجريبي',repId:'NE-01',area:'Synthetic Amman',specialty:'Dermatology',visitAvailability:[{weekday:1,from:'09:15',to:'10:30'},{weekday:3,from:'14:00',to:'15:15'}]},
 {id:'clinic-preferred-1',type:'center',name:'Clinic QA Monday',repId:'NE-01',area:'Synthetic Amman',visitAvailability:[{weekday:1,from:'08:00',to:'09:00'}]},
 {id:'pharmacy-preferred-1',type:'pharmacy',name:'Pharmacy QA Monday',repId:'NE-01',area:'Synthetic Amman',visitAvailability:[{weekday:1,from:'11:00',to:'12:00'}]},
 {id:'doctor-preferred-other',type:'doctor',name:'Other rep doctor',repId:'NE-02',area:'Synthetic Irbid',visitAvailability:[{weekday:1,from:'08:00',to:'11:00'}]},
 {id:'doctor-preferred-legacy',type:'doctor',name:'Legacy time only',repId:'NE-01',area:'Synthetic Amman',bestTime:'09:00'},
 {id:'doctor-preferred-archived',type:'doctor',name:'Archived doctor',repId:'NE-01',area:'Synthetic Amman',active:false,visitAvailability:[{weekday:1,from:'08:00',to:'11:00'}]}
];
(async()=>{
 const mimes={'.html':'text/html','.mjs':'text/javascript','.js':'text/javascript','.css':'text/css','.webmanifest':'application/manifest+json','.svg':'image/svg+xml','.woff2':'font/woff2','.webp':'image/webp'};
 const server=createServer((req,res)=>{
  try{const route=new URL(req.url,'http://localhost').pathname,f=path.resolve(root,'.'+(route==='/'?'/index.html':route));if(!f.startsWith(root+'/'))throw Error();res.writeHead(200,{'Content-Type':mimes[path.extname(f)]||'application/octet-stream'});res.end(readFileSync(f));}catch{res.writeHead(404);res.end();}
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const enginePackage=require('@sparticuz/chromium'),engine=enginePackage.default||enginePackage;const browser=await chromium.launch({executablePath:process.env.NEX_CHROMIUM||await engine.executablePath(),args:engine.args,headless:true});
 try{
  const page=await browser.newPage({viewport:{width:1440,height:920},reducedMotion:'reduce'}),errors=[];
  page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(12000);
  // Never load live endpoints, seeded data is entirely local.
  await page.route('https://**/*',route=>route.abort());
  await page.addInitScript(({rows,entities})=>{localStorage.setItem('nex-wellness.field-visits.v1',JSON.stringify(rows));localStorage.setItem('nex-wellness.foundation.v1',JSON.stringify({entities,audit:[],assignments:{},prices:{},profiles:{},inactive:{}}))},{rows:visits,entities:preferred});
  await page.goto('http://127.0.0.1:'+server.address().port+'/?demo=1');
  async function login(role){
    if(await page.locator('#shell').isVisible())await page.locator('#log-out').click();
    await page.locator('#open-roles').click();
    if(role==='mr'){await page.locator('#nx-rep-picker').click();await page.locator('[data-rep-choice=mr]').click();}
    else await page.locator('[data-role='+role+']').click();
    await page.locator('#nx-demo-password').fill('123456');
    await page.locator('#enter').click();await page.locator('#shell[data-workspace='+role+']').waitFor();await page.locator('#boot').waitFor({state:'hidden'});
    if(await page.locator('#nx-release-notes').isVisible())await page.locator('#nx-release-notes').getByRole('button',{name:'Got it',exact:true}).click();
    await page.locator('#sidebar-nav [data-page=plan]').click();
    await page.getByRole('heading',{name:'Month calendar'}).waitFor();
    await page.locator('[data-field-month]').fill('2027-01');
  }
  await login('mr');
  const panel=page.locator('[data-field-plan-editor]');
  await panel.getByRole('heading',{name:'Build your monthly plan'}).waitFor();
  await panel.locator('[data-nfp-area-search]').fill('Synthetic Amman');
  await panel.locator('[data-area-label]:visible').filter({hasText:'Synthetic Amman'}).click();
  await panel.locator('[data-nfp-search]').fill('Clinic QA Monday');
  // Select Monday alongside the default date (which depends on the host date).
  const dates=panel.locator('[data-nfp-day]:checked');for(let i=await dates.count()-1;i>=0;i--){const val=await dates.nth(i).getAttribute('value');if(val!=='2027-01-04')await panel.locator('[data-nfp-day][value="'+val+'"]+span').click();}
  if(!await panel.locator('[data-nfp-day][value="2027-01-04"]').isChecked())await panel.locator('[data-nfp-day][value="2027-01-04"]+span').click();
  await panel.getByText(/09:00/).first().waitFor();
  await panel.locator('.nfp-choice').filter({hasText:'Clinic QA Monday'}).click();
  await panel.locator('[data-nfp-time]').fill('08:15');
  await panel.locator('[data-nfp-notes]').fill('QA explicit plan');
  await panel.locator('[data-nfp-save]').click();
  await panel.locator('.nfp-agenda-row').filter({hasText:'Clinic QA Monday'}).waitFor();
  assert.equal(await panel.locator('.nfp-agenda-row').count(),1);
  assert.match(await panel.locator('.nfp-agenda-row').textContent(),/08:15/);
  assert.match(await page.locator('[data-field-calendar-day="2027-01-04"] [data-count-kind="planned"]').textContent(),/1/);
  for(const width of [320,390,768,1440]){await page.setViewportSize({width,height:860});assert(await page.evaluate(()=>document.scrollingElement.scrollWidth<=innerWidth+1),'overflow '+width);const b=await panel.boundingBox();assert(b.x>=0&&b.width+b.x<=width+1);if(process.env.NEX_PLAN_CAPTURE&&width!==320)await panel.screenshot({path:process.env.NEX_PLAN_CAPTURE+'/plan-'+width+'.png'});}
  await panel.locator('[data-nfp-edit]').click();await panel.locator('[data-nfp-time]').fill('08:30');await panel.locator('[data-nfp-save]').click();await panel.locator('.nfp-agenda-row').getByText(/08:30/).waitFor();
  const stored=await page.evaluate(()=>JSON.parse(localStorage.getItem('nex-wellness.field-plans.v1')));assert.equal(stored.length,1);assert.equal(stored[0].version,2);
  page.on('dialog',d=>d.accept());await panel.locator('[data-nfp-remove]').click();await panel.getByText('No explicit visits planned for this selection.',{exact:false}).waitFor();
  const archived=await page.evaluate(()=>JSON.parse(localStorage.getItem('nex-wellness.field-plans.v1')));assert.equal(archived[0].archived,true);
  assert.deepEqual(errors,[]);console.log('PASS explicit monthly plan editor, preferred hours, save/edit/remove, calendar count, 320/390/768/1440 layout');
 }finally{await browser.close();server.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
