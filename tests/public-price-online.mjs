import test from 'node:test';
import assert from 'node:assert/strict';
import {publicPriceFor,publicPriceFils,validateDraft,onlineSources,applyOnlineOrder} from '../order-model.mjs';
import {liveTransition} from '../live-orders.mjs';
import {updateMasterFields,parseImport} from '../nex-live-data.mjs';
const pairs=Object.entries({'NX-CEZM':6.99,'NX-SHF':20.99,'NX-HMC':25.99,'NX-VCBS':33.99,'NX-CFS':37.99});
const products=pairs.map(([id])=>({id,name:id,price:4,active:true}));
const data={products,customers:[{id:'QA',type:'pharmacy',repId:'NE-01'}],reps:[{id:'NE-01',name:'QA'}]};
const actor={role:'supervisor',uid:'QA'};
const at='2027-01-02T12:00:00Z';
const online={type:'online-create',source:'website',recipient:'QA',reference:'ref-test',payment:'cash',lines:[{productId:'NX-CEZM',qty:1}]};
test('approved defaults and override are independent from trade prices; unknown SKU is not silently priced online',()=>{
 for(const [id,price] of pairs){const product={id,price:4};assert.equal(publicPriceFor(product),price);assert.equal(publicPriceFils(product),Math.round(price*1000));}
 assert.equal(publicPriceFor({id:'NX-CEZM',price:4,publicPrice:8}),8);
 assert.equal(publicPriceFor({id:'other',price:4}),null);
 assert.equal(publicPriceFor({id:'NX-CEZM',price:4,publicPrice:-1}),null);
 const trade=validateDraft({customerId:'QA',payment:'cash',lines:online.lines},data);
 assert.equal(trade.lines[0].priceFils,4000);
 const priced=liveTransition(null,{...online,lines:products.map(p=>({productId:p.id,qty:1}))},actor,data,at,'onlineID');
 assert.deepEqual(priced.lines.map(l=>l.priceFils),pairs.slice().sort(([a],[b])=>a<b?-1:1).map(([,n])=>Math.round(n*1000)));
});
test('live online edits retain earlier accepted prices but add new current public-price lines; permission remains independent',()=>{
 const old=liveTransition(null,online,actor,data,at,'onlineID');
 const changed={...data,products:products.map(p=>({...p,publicPrice:p.id==='NX-CEZM'?10:30}))};
 const edit={...online,type:'online-edit',version:old.version,lines:[{productId:'NX-CEZM',qty:2},{productId:'NX-SHF',qty:1}],priceFils:{'NX-CEZM':6990,'NX-SHF':30000}};
 assert.deepEqual(liveTransition(old,edit,actor,changed,at,old.id).lines.map(l=>l.priceFils),[6990,30000]);
 assert.throws(()=>liveTransition(old,{...edit,priceFils:{'NX-CEZM':10000,'NX-SHF':30000}},actor,changed,at,old.id),/Public prices changed/);
 assert.throws(()=>liveTransition(null,online,{...actor,permissions:{orders:'edit',online:'hidden'}},data,at,'bad'),/cannot create/);
 assert.throws(()=>liveTransition(null,online,{role:'mr',rep:'NE-01',uid:'r'},data,at,'bad'),/cannot create/);
 assert.throws(()=>liveTransition(null,{...online,lines:[{productId:'unknown',qty:1}]},actor,{...data,products:[{id:'unknown',price:1}]},at,'bad'),/not configured/);
 assert.deepEqual(onlineSources,{instagram:'Instagram',website:'Website'});
});
test('GM and supervisor can update public prices independently without overwriting concurrent fields',async()=>{
 let product={id:'NX-CEZM',price:4,active:true,name:'Fixture'};
 const cloud={identity:()=>({role:'country'}),transaction:cb=>cb({get:()=>product,put:(c,id,value)=>{product=value;}})};
 await updateMasterFields(cloud,'products',product.id,{publicPrice:6.99},{publicPrice:7.5});
 assert.equal(product.publicPrice,7.5);assert.equal(product.price,4);
 await updateMasterFields(cloud,'products',product.id,{price:4},{price:4.25});
 assert.equal(product.price,4.25);assert.equal(product.publicPrice,7.5);
 await assert.rejects(()=>updateMasterFields(cloud,'products',product.id,{publicPrice:6.99},{publicPrice:8}),/Another user changed/);
 await assert.rejects(()=>updateMasterFields(cloud,'products',product.id,{publicPrice:7.5},{publicPrice:0}),/positive/);
 await assert.rejects(()=>updateMasterFields({...cloud,identity:()=>({role:'supervisor',permissions:{settings:'view'}})},'products',product.id,{publicPrice:7.5},{publicPrice:8}),/edit access/);
 const parsed=parseImport('id,name,category,unit,price,publicPrice\nQA,Demo,Test,commercial,4.25,6.99','products',{});
 assert.equal(parsed.records[0].publicPrice,6.99);assert.equal(parsed.records[0].price,4.25);
});
