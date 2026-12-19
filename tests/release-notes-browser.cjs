const assert=require('node:assert/strict');
const {chromium}=require('playwright-core');
const engine=require('@sparticuz/chromium');
const {createServer}=require('node:http');
const {readFileSync}=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
(async()=>{
 const mime={'.html':'text/html','.css':'text/css','.mjs':'text/javascript','.js':'text/javascript','.svg':'image/svg+xml','.webp':'image/webp','.woff2':'font/woff2','.webmanifest':'application/manifest+json'};
 const server=createServer((req,res)=>{try{const route=new URL(req.url,'http://localhost').pathname;const f=path.resolve(root,'.'+(route==='/'?'/index.html':route));if(!f.startsWith(root+'/'))throw Error();const buf=readFileSync(f);res.writeHead(200,{'Content-Type':mime[path.extname(f)]||'application/octet-stream'});res.end(buf);}catch{res.writeHead(404);res.end();}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const b=await chromium.launch({executablePath:await engine.executablePath(),args:engine.args,headless:true});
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
   await p.locator('#enter').click();await p.locator('#shell[data-workspace='+id+']').waitFor();await p.locator('#boot').waitFor({state:'hidden'});
  }

  const d=p.locator('#nx-release-notes');
  await role('mr');await d.waitFor({state:'visible'});
  assert.equal(await d.locator('li.nr-card').count(),4);
  await d.getByRole('button',{name:'العربية',exact:true}).click();
  await d.getByRole('heading',{name:'شو الجديد في NEX؟'}).waitFor();assert.equal(await d.getAttribute('dir'),'rtl');
  await p.setViewportSize({width:320,height:690});
  assert(await p.evaluate(()=>document.scrollingElement.scrollWidth<=innerWidth+1));
  assert(await d.evaluate(el=>el.scrollWidth<=el.clientWidth+1&&el.scrollHeight>el.clientHeight));
  await d.getByRole('button',{name:'تمام',exact:true}).click();await d.waitFor({state:'hidden'});
  await role('mr');assert.equal(await d.isVisible(),false);
  await p.locator('#open-release-notes').click();await d.waitFor({state:'visible'});
  await p.keyboard.press('Escape');await d.waitFor({state:'hidden'});
  await role('supervisor');await d.waitFor({state:'visible'});await d.getByRole('button',{name:'Got it',exact:true}).click();
  await role('country');await d.waitFor({state:'visible'});await d.getByRole('button',{name:'Got it',exact:true}).click();
  assert.deepEqual(errors,[]);
  console.log('Browser PASS: four phases, bilingual modal, small-screen scroll, once per role and manual reopen.');
 }finally{await b.close();server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
