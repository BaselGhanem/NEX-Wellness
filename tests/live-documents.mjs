import {test} from 'node:test';
import assert from 'node:assert/strict';
import {internalOrderSummary,csvTable,operationalCSV} from '../live-operations.mjs';
test('internal printable summaries disclose document type and actual values without script injection',()=>{
 const data={customers:[{id:'ph',name:'<script>oops</script>'}],products:[{id:'p',name:'Serum & Cream'}]};
 const order={id:'NW-1',status:'posted',customerId:'ph',approvedAt:'2026-12-25T01:00:00Z',deliveredAt:'2026-12-25T04:00:00Z',postedDate:'2026-12-25',invoiceRef:'Invoice QA',payment:'cash',lines:[{productId:'p',qty:3,bonus:1,priceFils:2500}],returned:[{productId:'p',qty:1,bonus:0}]};
 const html=internalOrderSummary(order,data);
 assert.match(html,/not a statutory tax invoice/);assert.match(html,/Invoice QA/);assert.match(html,/Serum &amp; Cream/);
 assert.match(html,/JOD 7\.500/);assert.match(html,/1 \+ 0/);assert.match(html,/&lt;script&gt;oops&lt;\/script&gt;/);assert.ok(!html.includes('<script>oops'));
 for(const status of ['approved','delivered'])assert.match(internalOrderSummary({...order,status},data),/Internal order summary/);
 assert.throws(()=>internalOrderSummary({...order,status:'draft'},data),/Only approved/);
});
test('CSV neutralizes risky text, preserves numeric negatives and reconciles unique SKU balances',()=>{
 const csv=csvTable(['Text','Units'],[['=1+1',-3],['"text, quoted"',0],['\t@formula',1]]);
 assert.ok(csv.startsWith('\ufeff'));assert.ok(csv.includes("\"'=1+1\",-3"));assert.ok(csv.includes('"""text, quoted""",0'));
 assert.ok(csv.includes("\"'\t@formula\",1"));
 const rows={stocks:[{productId:'SKU',reserved:3,batches:[{lot:'A',expiry:'2099-01-01',qty:5,costFils:1200},{lot:'B',expiry:'2000-01-01',qty:1,costFils:2000}]}]};
 const balance=operationalCSV('stock',rows);assert.ok(balance.includes('"SKU",6,5,3,2,8'));
 const lots=operationalCSV('batches',rows);assert.ok(!lots.includes('Reserved units'));assert.ok(lots.includes('"SKU","A","2099-01-01",5,1.2,6'));
});
