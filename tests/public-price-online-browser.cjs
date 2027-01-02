const assert=require('node:assert/strict');
const {chromium}=require('playwright-core'),pkg=require('@sparticuz/chromium'),engine=pkg.default||pkg;
const {createServer}=require('node:http'),{readFileSync}=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..');
const html=`<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/styles.css"><link rel="stylesheet" href="/nex-foundation.css"><link rel="stylesheet" href="/nex-operations.css"><link rel="stylesheet" href="/nex-online.css"><main style="padding:12px" id="host"></main><script type="module">
import {mountOnline} from '/nex-performance.mjs';
import {mountLiveMaster} from '/nex-live-data.mjs';
import {liveTransition} from '/live-orders.mjs';
const products=[['NX-CEZM','Collagen Eye Zone Mask',4.99],['NX-SHF','Snail & Hyaluron Foam',14.99],['NX-HMC','Hyaluronic Moisturizing Cream',18.99],['NX-VCBS','Vitamin C Brightening Serum',24.99],['NX-CFS','Collagen Firming Serum',27.99]].map(([id,name,price])=>({id,name,category:'Skin care',unit:'commercial',price,active:true}));
const data={products,customers:[],entities:[],reps:[],roles:[]};
let role='supervisor',permissions={},writes=0,state={live:true,orders:[],stock:Object.fromEntries(products.map(p=>[p.id,{onHand:20,available:20,reserved:0}]))};
const actor=()=>({role,uid:'actor',email:'qa@example.invalid',permissions});
const cloud={isLive:()=>true,identity:actor,previewing:()=>false,list:async k=>k==='products'?products.slice():[],transaction:async cb=>cb({get:async(c,id)=>products.find(x=>x.id===id),put(c,id,p){const i=products.findIndex(x=>x.id===id);products[i]=p;writes++}})};
globalThis.NexCloud=cloud;
const host=document.querySelector('#host');
globalThis.fixture={products,get writes(){return writes},get orders(){return state.orders}};
globalThis.online=(r='supervisor',p={})=>{role=r;permissions=p;mountOnline(host,{context:()=>({...data,role,orders:state}),save:async cmd=>{writes++;const old=state.orders.find(o=>o.id===cmd.id),order=liveTransition(old,cmd,actor(),data,'2027-01-02T12:00:00Z',old?.id||('QA-'+writes));state.orders=old?state.orders.map(o=>o.id===old.id?order:o):[order,...state.orders];return {state,order}}});};
globalThis.master=(r='country',p={})=>{role=r;permissions=p;mountLiveMaster(host,{cloud,settings:true});};
online();globalThis.ready=true;
</script>`;
(async()=>{
 const server=createServer((req,res)=>{try{const route=new URL(req.url,'http://localhost').pathname;if(route==='/'){res.setHeader('Content-Type','text/html');res.end(html);return;}const f=path.resolve(root,'.'+route);if(!f.startsWith(root+'/'))throw Error();res.setHeader('Content-Type',path.extname(f)==='.css'?'text/css':'text/javascript');res.end(readFileSync(f));}catch{res.writeHead(404);res.end();}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const b=await chromium.launch({executablePath:await engine.executablePath(),args:engine.args,headless:true});try{
  const p=await b.newPage({viewport:{width:390,height:844}}),errors=[];p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(5000);await p.goto('http://127.0.0.1:'+server.address().port);await p.waitForFunction(()=>window.ready);
  await p.locator('[data-online-channel=website]').click();assert.equal(await p.locator('[name=source]').inputValue(),'website');
  await p.locator('[name=reference]').fill('S1');await p.locator('[name=recipient]').fill('Buyer 1');await p.locator('[name=sku_NX-CEZM]').fill('3');
  assert.equal(await p.locator('[data-online-total]').innerText(),'JOD 20.970');
  await p.getByRole('button',{name:'Record and send to GM'}).click();await p.getByText('Online order saved.',{exact:true}).waitFor();assert.equal(await p.evaluate(()=>fixture.orders[0].lines[0].priceFils),6990);
  await p.locator('[data-online-channel=instagram]').click();assert.equal(await p.locator('[name=source]').inputValue(),'instagram');assert.equal(await p.locator('[data-online-id]').count(),0);
  await p.locator('[name=reference]').fill('I1');await p.locator('[name=recipient]').fill('Buyer 2');await p.locator('[name=sku_NX-SHF]').fill('1');
  await p.evaluate(()=>{fixture.products[1].publicPrice=22;});
  await p.getByRole('button',{name:'Record and send to GM'}).click();await p.getByText('Public prices changed. Review the new amounts and save again.',{exact:true}).waitFor();
  assert.equal(await p.evaluate(()=>fixture.writes),1);assert.equal(await p.locator('[name=recipient]').inputValue(),'Buyer 2');
  await p.getByRole('button',{name:'Record and send to GM'}).click();await p.getByText('Online order saved.',{exact:true}).waitFor();assert.equal(await p.evaluate(()=>fixture.orders[0].lines[0].priceFils),22000);
  await p.locator('[data-online-channel=website]').click();await p.locator('[data-online-id]').click();await p.getByRole('button',{name:'Edit order'}).click();await p.evaluate(()=>{fixture.products[0].publicPrice=9;});await p.locator('[name=sku_NX-CEZM]').fill('4');await p.getByRole('button',{name:'Save changes'}).click();await p.getByText('Online order saved.',{exact:true}).waitFor();assert.equal(await p.evaluate(()=>fixture.orders.find(o=>o.source==='website').lines[0].priceFils),6990);
  await p.evaluate(()=>online('mr'));assert.equal(await p.locator('[data-online-channel]').count(),0);
  await p.evaluate(()=>online('supervisor',{online:'hidden',orders:'edit'}));assert.equal(await p.locator('[data-online-form]').count(),0);
  await p.evaluate(()=>online('supervisor',{online:'view'}));assert.equal(await p.locator('[data-online-channel]').count(),3);assert.equal(await p.locator('[data-online-form]').count(),0);
  await p.evaluate(()=>master());await p.locator('.nx-price-card').first().waitFor();
  const card=p.locator('.nx-price-card').first();assert.equal(await card.locator('[name=price]').inputValue(),'4.99');assert.equal(await card.locator('[name=publicPrice]').inputValue(),'9');
  await card.locator('[name=publicPrice]').fill('8.5');await card.getByRole('button',{name:'Save prices'}).click();await p.waitForFunction(()=>fixture.products[0].publicPrice===8.5);assert.equal(await p.evaluate(()=>fixture.products[0].price),4.99);
  for(const width of [320,768,1440]){await p.setViewportSize({width,height:900});assert(await p.evaluate(()=>document.scrollingElement.scrollWidth<=innerWidth+1));await p.screenshot({path:'/tmp/nex-public-price-master-'+width+'.png',fullPage:true});await p.evaluate(()=>online());await p.locator('[data-online-channel]').first().waitFor();assert(await p.evaluate(()=>document.scrollingElement.scrollWidth<=innerWidth+1));await p.screenshot({path:'/tmp/nex-public-price-online-'+width+'.png',fullPage:true});await p.evaluate(()=>master());await p.locator('.nx-price-card').first().waitFor();}
  assert.deepEqual(errors,[]);console.log('PASS channels, stale price re-confirmation, historic snapshot edit, scoped manager view, separate price save, 320/768/1440 widths; no production writes.');
 }finally{await b.close();server.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
