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
 const browser=await chromium.launch({executablePath:process.env.NEX_CHROMIUM||'/usr/bin/chromium',args:['--no-sandbox','--disable-dev-shm-usage','--single-process','--no-zygote'],headless:true});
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
  const card=page.locator('[data-field-appointment-list]'),calendar=page.locator('.nf-calendar');
  const days=()=>calendar.locator('[data-field-calendar-day]').count();
  const byDay=date=>calendar.locator('[data-field-calendar-day="'+date+'"]');
  assert.equal(await days(),31);
  assert.equal(await page.locator('[data-field-day] option').count(),32);
  const lookup=page.locator('[data-field-availability-list]'),lookupSearch=page.locator('[data-field-availability-search]'),lookupDate=page.locator('[data-field-availability-date]');
  // 4 January 2027 is Monday, with weekly preferences even without an appointment.
  await lookupDate.fill('2027-01-04');
  await lookup.getByText('د. أحمد التجريبي',{exact:true}).waitFor();
  assert.equal(await lookup.locator('.nf-availability').count(),3);
  assert.match(await byDay('2027-01-04').getAttribute('aria-label'),/0 logged, 0 appointments, 3 sites with preferred hours/);
  await lookup.getByText('09:15–10:30',{exact:true}).waitFor();
  assert.equal(await lookup.getByText('14:00–15:15',{exact:true}).count(),0);
  await lookup.getByText(/not a booked appointment/).first().waitFor();
  assert.equal(await lookup.getByText('Other rep doctor',{exact:true}).count(),0);
  assert.equal(await lookup.getByText('Legacy time only',{exact:true}).count(),0);
  assert.equal(await lookup.getByText('Archived doctor',{exact:true}).count(),0);
  await lookupSearch.fill('احمد');assert.equal(await lookup.locator('.nf-availability').count(),1);
  await lookupSearch.fill('');await lookupDate.fill('2027-01-05');
  assert.equal(await lookup.locator('.nf-availability').count(),0);
  await lookupDate.fill('2027-01-04');
  await lookup.getByText('Pharmacy QA Monday',{exact:true}).waitFor();
  // Return to all days for ordinary appointment lookup.
  await page.locator('[data-field-day]').selectOption('');
  await card.getByText('صيدلية أحمد للتجربة',{exact:true}).waitFor();
  assert.equal(await card.getByText('Other rep pharmacy',{exact:true}).count(),0);
  assert.equal(await card.getByText('Archived appointment',{exact:true}).count(),0);
  assert.match(await byDay('2027-01-15').getAttribute('aria-label'),/0 logged, 1 appointments/);
  await byDay('2027-01-12').click();
  await page.getByRole('row',{name:/Doctor Synthetic February/}).waitFor();
  assert.equal(await card.locator('.nf-appointment').count(),0);
  await byDay('2027-01-15').click();
  await card.getByText('صيدلية أحمد للتجربة',{exact:true}).waitFor();
  await byDay('2027-01-31').click();
  assert.equal(await card.locator('.nf-appointment').count(),0);
  await page.getByText('No visits logged on this day.',{exact:true}).waitFor();
  // Find an appointment held in a different month from the visit day.
  const search=page.locator('[data-field-appointment-search]');
  await search.fill('February');
  assert.equal(await card.locator('.nf-appointment').count(),0);
  await page.locator('[data-field-all-dates]').click();
  await card.getByText('Doctor Synthetic February',{exact:true}).waitFor();
  await search.fill('احمد');
  await card.getByText('صيدلية أحمد للتجربة',{exact:true}).waitFor();
  assert.equal(await card.locator('.nf-appointment').count(),1);
  await page.locator('[data-field-month]').fill('2028-02');
  assert.equal(await days(),29);
  await page.locator('[data-field-month]').fill('2027-02');
  assert.equal(await days(),28);
  await page.locator('[data-field-month]').fill('2027-04');
  assert.equal(await days(),30);
  await page.locator('[data-field-month]').fill('2027-01');
  await page.locator('[data-field-day]').selectOption('2027-01-15');
  await card.getByText('صيدلية أحمد للتجربة',{exact:true}).waitFor();
  for(const width of [320,390,768,1440]){
   await page.setViewportSize({width,height:844});
   assert.equal(await days(),31);
   assert(await page.evaluate(()=>document.scrollingElement.scrollWidth<=innerWidth+1),'document must not overflow '+width);
   const bb=await calendar.boundingBox();assert(bb.x>=0&&bb.x+bb.width<=width+1,'calendar must remain in viewport '+width);
   const button=await byDay('2027-01-15').boundingBox();assert(button.height>=44,'calendar touch target too small at '+width);
  }
  await login('supervisor');
  assert.match(await byDay('2027-01-15').getAttribute('aria-label'),/0 logged, 2 appointments/);
  await card.getByText('Other rep pharmacy',{exact:true}).waitFor();
  await lookupDate.fill('2027-01-04');assert.equal(await lookup.locator('.nf-availability').count(),4);await lookup.getByText('Other rep doctor',{exact:true}).waitFor();
  await page.locator('[data-field-area]').selectOption('Synthetic Irbid');assert.equal(await lookup.locator('.nf-availability').count(),1);
  await page.locator('[data-field-day]').selectOption('');
  assert.equal(await days(),31,'area must not remove empty days');
  assert.equal(await card.locator('.nf-appointment').count(),1);
  assert.equal(await card.getByText('Other rep pharmacy',{exact:true}).count(),1);
  await login('country');
  await card.getByText('Other rep pharmacy',{exact:true}).waitFor();
  assert.deepEqual(errors,[]);
  console.log('Browser PASS: full month lengths; blank/selected day, log details, search across dates incl Arabic, rep & manager scoping, weekly preferred time lookup by exact date, area filter and 320–1440 px layout.');
 }finally{await browser.close();server.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
