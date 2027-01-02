import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createLiveOrderDB} from '../live-order-db.mjs';
import {summaryStock,zeroStock,stockChange} from '../live-orders.mjs';
const data={reps:[{id:'R',name:'Fixture Representative'}],products:[{id:'a',name:'Actual product',price:2.5}],customers:[{id:'p',repId:'R'}]};
function harness(){
 const store=new Map([['products/a',{id:'a',price:2.5}],['entities/p',{id:'p',type:'pharmacy',repId:'R'}]]),owner={uid:'owner',role:'country'},rep={uid:'rep',role:'mr',rep:'R'},supervisor={uid:'supervisor',role:'supervisor'};
 let who=owner;
 const key=(c,i)=>c+'/'+i;
 const cloud={identity:()=>who,list:async(c,opts={})=>[...store].filter(([k,x])=>k.startsWith(c+'/')&&(!opts.ownerValue||x[opts.ownerField]===opts.ownerValue)).map(([,x])=>structuredClone(x)),watch:()=>()=>{},transaction:async cb=>{const writes=[];const r=await cb({get:async(c,i)=>structuredClone(store.get(key(c,i))??null),put:(c,i,x)=>writes.push([key(c,i),structuredClone(x)])});for(const [k,x] of writes)store.set(k,x);return r;}};
 return {store,db:createLiveOrderDB(data,()=>{},cloud),set:r=>who={owner,rep,supervisor}[r]};
}
test('production has zero starting stock; actual imports only',async()=>{const h=harness();assert.deepEqual(await h.db.read(),{live:true,orders:[],stock:{},pharmacyCollections:[],pharmacyReceipts:[]});assert.equal(summaryStock(zeroStock('a'),new Date().toISOString()).onHand,0);});
test('production orders reserve only when approved, cost-based issue, one invoice, original return, collections',async()=>{
 const h=harness(),d=h.db;
 await d.stockCommand({type:'opening',productId:'a',lot:'L1',expiry:'2099-01-01',qty:10,costFils:1200});
 h.set('rep');let o=(await d.mutate({type:'create',customerId:'p',lines:[{productId:'a',qty:4,bonus:1}]})).order;
 const step=async(type,more={})=>o=(await d.mutate({id:o.id,version:o.version,type,...more})).order;
 await step('submit');assert.deepEqual((await d.read()).stock,{});await assert.rejects(step('approve'));
 h.set('supervisor');await step('approve');assert.equal(o.status,'commercial');assert.equal((await d.read()).stock.a.onHand,10);await assert.rejects(d.stockCommand({}));
 h.set('owner');h.store.get('products/a').price=99;await assert.rejects(step('approve'),/price does not match/);h.store.get('products/a').price=2.5;h.store.get('entities/p').repId='Other';await assert.rejects(step('approve'),/assignment changed/);h.store.get('entities/p').repId='R';await step('approve');assert.equal(o.status,'approved');assert.equal((await d.read()).stock.a.reserved,5);await step('deliver');assert.equal((await d.read()).stock.a.onHand,5);assert.equal(o.status,'delivered');await assert.rejects(step('post'));await step('post',{invoiceRef:'INV-1'});assert.equal(o.status,'posted');assert.equal(h.store.get('financeAccounts/'+o.id).cogsFils,6000);assert.equal(h.store.get('sales/'+o.id+'_a').value,10);await assert.rejects(step('post',{invoiceRef:'INV-2'}));
 await d.financeCommand({type:'collect',orderId:o.id,amountFils:10000,method:'cash'});
 const batchId=h.store.get('orderPrivate/'+o.id).allocations[0].batchId;
 await step('return-stock',{productId:'a',batchId,qty:2,bonus:1,reason:'Return',disposition:'resalable'});assert.equal((await d.read()).stock.a.onHand,8);assert.equal(h.store.get('financeAccounts/'+o.id).returnedFils,5000);await assert.rejects(step('return-stock',{productId:'a',batchId,qty:3,reason:'Over return',disposition:'resalable'}));await d.financeCommand({type:'refund',orderId:o.id,amountFils:5000,method:'cash'});await assert.rejects(d.financeCommand({type:'refund',orderId:o.id,amountFils:1,method:'cash'}));
});
test('stock count cannot consume approved reservation and expired batches cannot be promised',()=>{
 let x=stockChange(zeroStock('a'),{type:'opening',lot:'L',expiry:'2027-12-20',qty:5,costFils:100},'2026-12-25T00:00:00Z').stock;x.reserved=4;
 assert.throws(()=>stockChange(x,{type:'count',lot:'L',expiry:'2027-12-20',qty:3,costFils:100,reason:'count'},'2026-12-25T00:00:00Z'),/reservations/);
 assert.equal(summaryStock(x,'2028-01-01T00:00:00Z').available,0);
});
test('GM sample issue consumes FEFO stock once, preserves reservations, records cost but never sales',async()=>{
 const h=harness(),d=h.db;
 await d.stockCommand({type:'opening',productId:'a',lot:'Early',expiry:'2098-01-01',qty:4,costFils:1000});
 await d.stockCommand({type:'opening',productId:'a',lot:'Later',expiry:'2099-01-01',qty:6,costFils:1200});
 h.set('rep');let o=(await d.mutate({type:'create',customerId:'p',lines:[{productId:'a',qty:5,bonus:0}]})).order;
 o=(await d.mutate({id:o.id,version:o.version,type:'submit'})).order;
 h.set('supervisor');o=(await d.mutate({id:o.id,version:o.version,type:'approve'})).order;
 h.store.set('visits/V1',{id:'V1',repId:'R',deliveredSample:{productId:'a',qty:6,name:'Product'},sampleStockStatus:'pending'});
 await assert.rejects(d.stockCommand({type:'sample-issue',visitId:'V1'}),/GM/);
 h.set('owner');await d.mutate({id:o.id,version:o.version,type:'approve'});
 await assert.rejects(d.stockCommand({type:'sample-issue',visitId:'V1'}),/unreserved/);
 assert.equal(h.store.get('visits/V1').sampleStockStatus,'pending');
 h.store.set('visits/V2',{id:'V2',repId:'R',deliveredSample:{productId:'a',qty:5,name:'Product'},sampleStockStatus:'pending'});
 await d.stockCommand({type:'sample-issue',visitId:'V2'});
 const v=h.store.get('visits/V2'),stock=(await d.read()).stock.a;
 assert.equal(v.sampleStockStatus,'issued');assert.equal(v.sampleStockIssuedBy,'owner');
 assert.equal(stock.onHand,5);assert.equal(stock.reserved,5);assert.equal(stock.available,0);
 const record=[...h.store.entries()].find(([k,r])=>k.startsWith('inventoryLedger/')&&r.kind==='sample')[1];
 assert.equal(record.costFils,5200);assert.deepEqual(record.allocations.map(a=>a.lot),['Early','Later']);
 assert.equal([...h.store].filter(([k])=>k.startsWith('sales/')).length,0);
 assert.equal([...h.store].filter(([k,r])=>k.startsWith('financeLedger/')&&r.kind==='sample').length,1);
 await assert.rejects(d.stockCommand({type:'sample-issue',visitId:'V2'}),/not pending/);
 assert.equal((await d.read()).stock.a.onHand,5);
});
test('cheque movements match exact invoice reference, amount and pending status',async()=>{
 const {invoiceAccount,accountMovement}=await import('../live-orders.mjs');
 const at='2026-12-25T00:00:00Z',order={id:'O',invoiceRef:'I',lines:[{qty:10,priceFils:1000}]};
 let a=invoiceAccount(order,[],at);
 const run=x=>a=accountMovement(a,x,at);
 run({type:'collect',method:'cheque',reference:'CH-1',chequeDate:'2027-01-03',amountFils:3000});
 run({type:'collect',method:'cheque',reference:'CH-2',chequeDate:'2027-01-04',amountFils:4000});
 assert.throws(()=>run({type:'collect',method:'cheque',reference:'ch-1',chequeDate:'2027-01-03',amountFils:1000}),/already recorded/);
 assert.throws(()=>run({type:'clear-cheque',reference:'CH-3',amountFils:3000}),/exact pending/);
 assert.throws(()=>run({type:'clear-cheque',reference:'CH-1',amountFils:1000}),/exact pending/);
 run({type:'clear-cheque',reference:'CH-1',amountFils:3000});
 assert.equal(a.chequePendingFils,4000);assert.equal(a.paidFils,3000);
 assert.throws(()=>run({type:'clear-cheque',reference:'CH-1',amountFils:3000}),/exact pending/);
 run({type:'bounce-cheque',reference:'CH-2',amountFils:4000});
 assert.equal(a.chequePendingFils,0);assert.equal(a.paidFils,3000);
});

test('drafts reject an inactive item or pharmacy, stale confirmed prices and too many lines',async()=>{
 const {liveTransition}=await import('../live-orders.mjs');
 const products=Array.from({length:6},(_,i)=>({id:'p'+i,price:3,active:true}));
 const data={products,customers:[{id:'c',repId:'NE-01',active:true}],live:true};
 const who={role:'mr',rep:'NE-01',uid:'r'},cmd={type:'create',customerId:'c',payment:'cash',lines:[{productId:'p0',qty:1}],priceFils:{p0:3000}};
 const run=(draft,dataset=data)=>liveTransition(null,draft,who,dataset,'2026-12-26T00:00:00Z','NW-1');
 assert.equal(run(cmd).lines[0].priceFils,3000);
 assert.throws(()=>run({...cmd,priceFils:{p0:2000}}),/Trade prices changed/);
 assert.throws(()=>run(cmd,{...data,customers:[{...data.customers[0],active:false}]}),/active pharmacy/);
 assert.throws(()=>run(cmd,{...data,products:[{...products[0],active:false},...products.slice(1)]}),/one line per product/);
 assert.throws(()=>run({...cmd,lines:products.map(p=>({productId:p.id,qty:1}))}),/maximum of five/);
});

test('GM product gift issue consumes only FEFO unexpired unreserved stock once, no sale or receivable',async()=>{
 const h=harness(),d=h.db;
 await d.stockCommand({type:'opening',productId:'a',lot:'Expired',expiry:'2001-01-01',qty:100,costFils:999});
 await d.stockCommand({type:'receipt',productId:'a',lot:'First',expiry:'2098-01-01',qty:2,costFils:1000});
 await d.stockCommand({type:'receipt',productId:'a',lot:'Second',expiry:'2099-01-01',qty:8,costFils:1600});
 h.store.get('inventoryPrivate/a').reserved=5;
 const product={id:'G1',giftKind:'product',productId:'a',stockStatus:'pending',qty:5,ownerUid:'rep',repId:'R',visitId:'',name:'Actual product',recipient:'Pharmacy'};
 h.store.set('gifts/G1',product);
 h.store.set('gifts/G2',{...product,id:'G2',qty:6});
 h.store.set('gifts/G3',{...product,id:'G3',giftKind:'external'});
 h.set('rep');await assert.rejects(d.stockCommand({type:'gift-issue',giftId:'G1'}),/GM/);
 h.set('owner');await assert.rejects(d.stockCommand({type:'gift-issue',giftId:'G2'}),/unreserved/);
 assert.equal(h.store.get('gifts/G2').stockStatus,'pending');
 await assert.rejects(d.stockCommand({type:'gift-issue',giftId:'G3'}),/not pending/);
 await d.stockCommand({type:'gift-issue',giftId:'G1'});
 const s=h.store.get('inventoryPrivate/a');assert.equal(s.reserved,5);
 assert.deepEqual(s.batches.map(b=>b.qty),[100,0,5]);
 assert.equal(h.store.get('gifts/G1').stockStatus,'issued');
 assert.equal(h.store.get('inventoryLedger/gift_G1').costFils,6800);
 assert.equal(h.store.get('financeLedger/gift_G1').amountFils,6800);
 assert.equal(h.store.get('inventoryLedger/gift_G1').units,-5);
 assert.equal(h.store.get('gifts/G1').cost,undefined);
 assert.equal([...h.store.keys()].filter(k=>k.startsWith('sales/')||k.startsWith('financeAccounts/')).length,0);
 await assert.rejects(d.stockCommand({type:'gift-issue',giftId:'G1'}),/not pending/);
 assert.deepEqual(h.store.get('inventoryPrivate/a').batches.map(b=>b.qty),[100,0,5]);
});

test('batch edit is an audited count correction, never an overwrite or stale count',async()=>{
 const h=harness(),d=h.db;await d.stockCommand({type:'opening',productId:'a',lot:'L1',expiry:'2099-01-01',qty:10,costFils:1000,effectiveDate:'2026-10-01'});
 const original=[...h.store.entries()].find(([k])=>k.startsWith('inventoryLedger/'));
 h.set('supervisor');await assert.rejects(d.stockCommand({type:'count',productId:'a',lot:'L1',expiry:'2099-01-01',qty:7,costFils:1000,reason:'Count',expectedQty:9}),/changed on another device/);
 await d.stockCommand({type:'count',productId:'a',lot:'L1',expiry:'2099-01-01',qty:7,costFils:1000,reason:'Count',expectedQty:10});
 assert.equal((await d.read()).stock.a.onHand,7);assert.deepEqual(h.store.get(original[0]),original[1]);assert.equal([...h.store.keys()].filter(k=>k.startsWith('inventoryLedger/')).length,2);
 h.set('rep');await assert.rejects(d.stockCommand({type:'count',productId:'a',lot:'L1',expiry:'2099-01-01',qty:8,costFils:1000,reason:'Count'}),/authorization/);
});
