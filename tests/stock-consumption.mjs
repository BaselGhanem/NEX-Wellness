import test from 'node:test';
import assert from 'node:assert/strict';
import {stockConsumption,stockConsumptionPanel} from '../nex-stock-consumption.mjs';
const row=(id,date,units,bonus,source='historical-trade')=>({id,productId:'P',date,units,bonus,historical:true,source,sourceArchiveId:id});
const movement=(kind,units,at,extra={})=>({productId:'P',kind,units,at,...extra});
const base={products:[{id:'P',name:'Eye Mask'}],asOf:'2027-01-02',sales:[
 row('before','2026-09-30',500,2),row('trade','2026-10-01',100,3),row('online','2026-11-02',20,1,'historical-online'),
 {id:'live',productId:'P',date:'2027-01-02',units:8,bonus:2,orderRef:'WA-01'},
 {id:'return',productId:'P',date:'2027-01-02',units:-2,bonus:0,orderRef:'WA-01'}],
 stocks:[{productId:'P',batches:[{qty:5192}]}],
 ledger:[movement('opening',5200,'2027-01-02T10:00:00Z',{effectiveDate:'2026-10-01'}),movement('approved',0,'2027-01-01T10:00:00Z',{ref:'WA-01'}),movement('delivered',-10,'2027-01-01T10:00:00Z',{ref:'WA-01'}),movement('gift',-2,'2027-01-01T10:00:00Z',{ref:'G1'}),movement('sample',-1,'2027-01-01T10:00:00Z',{ref:'V1'}),movement('returned',5,'2027-01-01T10:00:00Z',{ref:'WA-01'}),movement('returned',0,'2027-01-01T11:00:00Z',{ref:'WA-01'})]};
test('backdated opening, known historical paid+bonus, online, live delivery, issued gifts/samples and restocked units only; no mutation',()=>{
 const before=JSON.stringify(base),[r]=stockConsumption(base);
 assert.equal(r.start,'2026-10-01');assert.equal(r.opening,5200);assert.equal(r.historical,124);assert.equal(r.recorded,8);assert.equal(r.total,132);assert.equal(r.expected,5068);
 assert.equal(r.tradePaid,100);assert.equal(r.tradeBonus,3);assert.equal(r.onlinePaid,20);assert.equal(r.onlineBonus,1);assert.equal(r.restocked,5);assert.equal(r.unverified,0);
 assert.equal(JSON.stringify(base),before);assert.match(stockConsumptionPanel(base),/5,068/);assert.match(stockConsumptionPanel(base),/Read-only estimate/);
});
test('midnight Amman time is used for physical movements',()=>{
 const [r]=stockConsumption({...base,ledger:[movement('opening',5200,'2026-10-01T10:00:00Z',{effectiveDate:'2026-10-01'}),movement('delivered',-8,'2026-09-30T21:30:00Z',{ref:'WA-01'})]});
 assert.equal(r.recorded,8);assert.equal(r.expected,5068);
});
test('later physical count stops projected balance, preserving consumption',()=>{
 const [r]=stockConsumption({...base,ledger:[...base.ledger,movement('count',0,'2027-01-02T12:00:00Z',{effectiveDate:'2027-01-02'})]});
 assert.equal(r.total,132);assert.equal(r.expected,null);assert.match(r.issues.join(' '),/physical count/i);
});
test('unverified imported or non-stock-applied returns never reduce issue totals',()=>{
 const [r]=stockConsumption({...base,sales:[...base.sales,{id:'raw',productId:'P',date:'2026-11-03',units:100,bonus:0},row('credit','2026-11-03',-3,0)]});
 assert.equal(r.historical,124);assert.equal(r.unverified,2);assert.equal(r.expected,null);
});
test('date differences per lot, duplicate source evidence and missing ledger do not yield falsely precise projections',()=>{
 let [r]=stockConsumption({...base,ledger:[...base.ledger,movement('opening',100,'2027-01-02T10:00:00Z',{effectiveDate:'2026-11-01'})],stocks:[]});
 assert.equal(r.expected,null);assert.match(r.issues.join(' '),/Opening dates differ/);
 [r]=stockConsumption({...base,sales:[...base.sales,row('trade','2026-10-01',100,3)]});
 assert.equal(r.historical,21);assert.equal(r.unverified,2);assert.equal(r.expected,null);
});
test('missing explicit bonus is disclosed and only actual recorded quantity is counted',()=>{
 const [r]=stockConsumption({...base,sales:base.sales.map(x=>x.id==='online'?{...x,bonus:0,sourceBonusSpecified:false}:x)});
 assert.equal(r.historical,123);assert.equal(r.expected,5069);assert.match(r.issues.join(' '),/no explicit bonus/);
});
test('without opening neither historical dates nor quantities are invented',()=>{
 const [r]=stockConsumption({...base,ledger:base.ledger.filter(x=>x.kind!=='opening')});assert.equal(r.expected,null);assert.equal(r.start,'');
 assert.match(stockConsumptionPanel({...base,ledger:[]}),/Opening not set/);
});
test('negative projection is not clamped to zero',()=>{
 const [r]=stockConsumption({...base,sales:[...base.sales,row('big','2026-12-01',6000,0)]});assert.equal(r.expected,-932);assert.match(stockConsumptionPanel({...base,sales:[...base.sales,row('big','2026-12-01',6000,0)]}),/Projected deficit/);
});
test('hidden sales access cannot be mistaken for no historical consumption',()=>{
 const [r]=stockConsumption({...base,salesAvailable:false});
 assert.equal(r.recorded,8);assert.equal(r.historical,null);assert.equal(r.total,null);assert.equal(r.expected,null);
 assert.match(stockConsumptionPanel({...base,salesAvailable:false}),/Historical sales access is unavailable/);
});
