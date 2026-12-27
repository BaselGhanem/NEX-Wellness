import test from 'node:test';
import assert from 'node:assert/strict';
import {pharmacySales,extraVisitFields,makeGift,monthlyPlan,visibleGifts} from '../nex-field.mjs';
const p={id:'p1',name:'Sample item'},c={id:'ph',name:'Test pharmacy',repId:'r1',area:'Amman',interval:'month',frequency:2};
const ctx={role:'mr',rep:'r1',products:[p],customers:[c],salesRows:[
 {customerId:'ph',productId:'p1',date:'2025-01-02',units:6,value:12},{customerId:'ph',productId:'p1',date:'2026-04-03',units:4,value:8},
 {customerId:'ph',productId:'p1',date:'2026-12-04',units:-2,value:-4},{customerId:'other',productId:'p1',date:'2026-12-05',units:99,value:100}],
 postedRows:[{customerId:'ph',productId:'p1',date:'2026-06-01',units:3,value:6}]};
test('all-period sales and last sale exclude returns and other entities',()=>{
 assert.deepEqual(pharmacySales(ctx,'ph'),[{id:'p1',name:p.name,sold:13,last:'2026-06-01'}]);
 assert.equal(pharmacySales(ctx,'unknown')[0].last,'');
 const v=extraVisitFields({companion:'country',pull_p1:'0',sampleProduct:'p1',sampleQty:'2'},ctx,c,'pharmacy');
 assert.equal(v.consumption[0].qty,0);assert.equal(v.deliveredSample.qty,2);
 assert.equal(extraVisitFields({},ctx,c,'doctor').deliveredSample,null);
 assert.throws(()=>extraVisitFields({sampleProduct:'p1',sampleQty:'2'},ctx,c,'warehouse'));
 assert.throws(()=>extraVisitFields({companion:'rep2'},ctx,c,'pharmacy'));
});
test('plan counts completed visits by owner and gift expenses never change sales',()=>{
 const v={id:'v1',rep:'r1',customerId:'ph',customerName:c.name,date:'2026-12-19',deliveredSample:{qty:1}};
 assert.equal(monthlyPlan(ctx,[v,{...v,rep:'r2'}],'2026-12','Amman')[0].remaining,1);
 const make=(role,rep)=>makeGift({name:'Gift A',date:'2026-12-19',qty:'2',cost:'3.500',recipient:'Example'}, {...ctx,role,rep},[v],{at:'2026-12-19',id:()=>role});
 const rows=[make('mr','r1'),make('supervisor',''),make('country','')];
 assert.equal(visibleGifts(rows,ctx,'2026-12')[0].cost*2,7000);
 assert.equal(visibleGifts(rows,{role:'country'},'2026-12').length,1);
 assert.throws(()=>makeGift({name:'Gift',date:'2026-12-19',qty:'2',cost:'1',visitId:'v1'},{role:'country'},[v],{at:'2026-12-19'}));
});

test('gift source distinguishes external from NEX stock; pending is not distributed or costed',async()=>{
 const {giftSummary,giftRecipients,giftState}=await import('../nex-field.mjs');
 const base={date:'2026-12-19',qty:'2',entityId:'ph'},opts={at:'2026-12-19',id:()=> 'G1'};
 const stock=makeGift({...base,giftKind:'product',productId:'p1',cost:'99.999',name:'FORGED'},ctx,[],opts);
 assert.equal(stock.name,p.name);assert.equal(stock.productId,p.id);assert.equal(stock.stockStatus,'pending');assert.ok(!('cost' in stock));
 const ext=makeGift({...base,giftKind:'external',name:'Cake',cost:'3.500'},ctx,[],{...opts,id:()=> 'G2'});
 assert.equal(ext.cost,3500);assert.ok(!('productId' in ext));
 assert.deepEqual(giftSummary([stock,ext]),{distributedUnits:2,pendingUnits:2,externalCostFils:7000});
 assert.deepEqual(giftSummary([{...stock,stockStatus:'issued'},ext]),{distributedUnits:4,pendingUnits:0,externalCostFils:7000});
 assert.equal(giftState(stock),'Pending stock issue');
 assert.equal(giftRecipients(ctx,[stock,ext])[0].count,2);
 assert.throws(()=>makeGift({...base,giftKind:'product',productId:'bad'},ctx,[],opts),/active NEX product/);
 assert.throws(()=>makeGift({...base,giftKind:'product',productId:'p1',visitId:'v'},ctx,[{id:'v',rep:'r1',customerId:'ph',customerName:c.name,deliveredSample:{productId:'p1',qty:2}}],opts),/already recorded/);
});
