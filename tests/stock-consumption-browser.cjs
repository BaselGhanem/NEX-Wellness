const assert=require('node:assert/strict');
const {chromium}=require('playwright-core');
const pkg=require('@sparticuz/chromium');const engine=pkg.default||pkg;
const {createServer}=require('node:http');
const {readFileSync}=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const fixture=`<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/styles.css"><link rel="stylesheet" href="/order-studio.css"><link rel="stylesheet" href="/nex-operations.css"></head><body><main id="fixture" style="max-width:1200px;margin:auto;padding:10px"></main><script type="module">
import {stockConsumptionPanel} from '/nex-stock-consumption.mjs';
const products=[{id:'NX-CEZM',name:'Collagen Eye Zone Mask'},{id:'NX-SHF',name:'Snail & Hyaluron Foam'},{id:'NX-HMC',name:'Hyaluronic Moisturizing Cream'}];
const stocks=[{productId:'NX-CEZM',batches:[{qty:5192}]}];
const ledger=[{productId:'NX-CEZM',kind:'opening',units:5192,at:'2027-01-02T11:30:00Z',effectiveDate:'2026-10-01'}];
const sales=[{id:'hist',productId:'NX-CEZM',historical:true,source:'historical-trade',sourceArchiveId:'private-evidence-synthetic',units:100,bonus:3,date:'2026-10-01'}];
document.getElementById('fixture').innerHTML=stockConsumptionPanel({products,sales,stocks,ledger,asOf:'2027-01-02'});
</script></body></html>`;
(async()=>{
 const mime={'.css':'text/css','.mjs':'text/javascript','.woff2':'font/woff2'};
 const server=createServer((req,res)=>{try{const route=new URL(req.url,'http://localhost').pathname;if(route==='/'){res.writeHead(200,{'Content-Type':'text/html'});return res.end(fixture)}const f=path.resolve(root,'.'+route);if(!f.startsWith(root+'/'))throw Error();res.writeHead(200,{'Content-Type':mime[path.extname(f)]||'application/octet-stream'});res.end(readFileSync(f))}catch{if(!res.headersSent)res.writeHead(404);res.end()}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({executablePath:await engine.executablePath(),args:engine.args,headless:true});
 try{for(const width of [320,390,820,1440]){
  const p=await browser.newPage({viewport:{width,height:1000},reducedMotion:'reduce',serviceWorkers:'block'}),errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.goto('http://127.0.0.1:'+server.address().port+'/');await p.locator('.nx-consumption-card').first().waitFor();
  assert.match(await p.locator('.nx-consumption-card').first().innerText(),/5,192/);assert.match(await p.locator('.nx-consumption-card').first().innerText(),/5,089/);
  await p.locator('.nx-consumption-detail summary').first().click();
  assert.match(await p.locator('.nx-consumption-detail[open]').innerText(),/Historical trade · bonus/);
  const geom=await p.evaluate(()=>({width:document.documentElement.scrollWidth,viewport:innerWidth,overflow:[...document.querySelectorAll('.nx-consumption-panel,.nx-consumption-grid,.nx-consumption-card,.nx-consumption-metrics')].filter(e=>e.scrollWidth>e.clientWidth+1).map(e=>e.className)}));
  assert(geom.width<=geom.viewport+1&&!geom.overflow.length,JSON.stringify(geom));
  assert.deepEqual(errors,[]);if(process.env.NEX_SHOTS)await p.screenshot({path:process.env.NEX_SHOTS+'/stock-consumption-'+width+'.png',fullPage:true});await p.close();
  console.log('PASS',width,'projected vs recorded, expanded evidence, no horizontal overflow');
 }}finally{await browser.close();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
