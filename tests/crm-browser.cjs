const {test}=require('node:test');
const {chromium}=require('playwright');
const {createServer}=require('node:http');
const {readFileSync}=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const BASE=path.resolve(__dirname,'..');
const INLINE=`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="/styles.css"><link rel="stylesheet" href="/nex-crm.css"><main id="view"></main><script type="module">
 import { mountNexCrm } from '/nex-crm.mjs';
 import { generateDataset } from '/data.mjs';
 const data=generateDataset();
 const p=new URLSearchParams(location.search);
 const role=p.get('role')||'mr';
 const reps=data.reps.map(r=>({id:r.id,name:r.name}));
 const owner={mr:'NE-01',rep2:'NE-02'}; window.fixtureCustomers=data.customers.filter(c=>c.repId===owner[role]);
 mountNexCrm(document.querySelector('#view'),{getContext:()=>({role,rep:owner[role]||'',customers:data.customers,reps})});
</script>`;
test('visit entry, cross-role persistence, team filtering and mobile fit',async()=>{
 const server=createServer((req,res)=>{
  const url=new URL(req.url,'http://localhost');
  if(url.pathname==='/crm-test'){res.setHeader('Content-Type','text/html; charset=utf-8');return res.end(INLINE);}
  try{const f=path.resolve(BASE,'.'+url.pathname);if(!f.startsWith(BASE+'/'))throw Error();
   res.setHeader('Content-Type',f.endsWith('.css')?'text/css':'text/javascript');res.end(readFileSync(f));
  }catch{res.writeHead(404);res.end();}
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_BIN||undefined,args:['--no-sandbox','--disable-gpu']}).catch(e=>{server.close();throw e});
 try{
 const p=await browser.newPage({viewport:{width:390,height:844}});
 const base='http://127.0.0.1:'+server.address().port+'/crm-test';
 const errors=[];p.on('pageerror',e=>errors.push(e.message));
 async function add(role,outcome,notes){
  await p.goto(base+'?role='+role);
  await p.getByRole('button',{name:'Log visit',exact:true}).click();
  const area=p.locator('[name=visitArea]');const areaValue=await p.evaluate(()=>{const c=window.fixtureCustomers?.[0];return c?JSON.stringify([c.governorate||'',c.area]):null});
  const available=await area.locator('option').evaluateAll(xs=>xs.map(x=>x.value));
  const areas=available.includes(areaValue)?[areaValue]:available.filter(Boolean);
  for(const choice of areas){await area.selectOption(choice);if(await p.locator('[name=customerId] option[data-type=pharmacy]').count()>1)break;}
  await p.locator('[data-nxcrm-entry] [name=type]').selectOption('pharmacy');
  const choices=p.locator('[name=customerId] option');
  assert((await choices.count())>1);
  const chosen=await choices.nth(1).getAttribute('value');
  await p.locator('[name=customerId]').selectOption(chosen);
  assert.equal(await p.locator('[data-nxcrm-entry] [name=outcome]').count(),0);
  assert.equal(await p.locator('[data-nxcrm-entry] [name=objective]').getAttribute('required'),null);
  await p.locator('[name=objective]').selectOption('Routine follow-up');
  await p.locator('[name=notes]').fill(notes);
  await p.getByRole('button',{name:'Save visit',exact:true}).click();
  await p.getByText(notes,{exact:true}).waitFor();
  assert.equal(await p.locator('.nx-crm-visit').count(),1);
  return chosen;
 }
  const first=await add('mr','Follow-up needed','First demo follow-up <script>');
  const second=await add('rep2','Completed','Second demo visit');
  assert.notEqual(first,second);
  await p.reload();
  assert.equal(await p.locator('.nx-crm-visit').count(),1);
  assert.equal(await p.getByText('First demo follow-up <script>',{exact:true}).count(),0);
  for(const role of ['supervisor','country']){
   await p.goto(base+'?role='+role);
   await p.getByRole('button',{name:'Log visit',exact:true}).waitFor();
   await p.getByText('First demo follow-up <script>',{exact:true}).waitFor();
   assert.equal(await p.locator('.nx-crm-visit').count(),2);
   await p.locator('[data-nxcrm-filter] [name=rep]').selectOption('NE-01');
   await p.getByText('First demo follow-up <script>',{exact:true}).waitFor();
   assert.equal(await p.locator('.nx-crm-visit').count(),1);
   await p.getByRole('searchbox').fill('Second demo visit');
   await p.getByText('No visits match your filters.',{exact:true}).waitFor();
   assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  }
  assert.deepEqual(errors,[]);
 }finally{await browser.close();server.close();}
});
