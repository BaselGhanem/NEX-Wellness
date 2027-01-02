import {test} from 'node:test';
import assert from 'node:assert/strict';
import {creditRows,creditCollectionCommand} from '../nex-collections-model.mjs';
import {pharmacyInvoiceSummary} from '../nex-pharmacy-collections.mjs';
import {validateDraft} from '../order-model.mjs';
import {invoiceAccount} from '../live-orders.mjs';
const c={id:'c',repId:'R1',type:'clinic',name:'Clinic',active:true},p={id:'p',repId:'R1',type:'pharmacy',name:'Pharmacy'},q={id:'q',repId:'R2',type:'pharmacy',name:'Other'};
const o={id:'o',status:'posted',invoiceRef:'INV',repId:'R1',customerId:'c',payment:'cash',settlementType:'credit',dueDate:'2027-01-03',lines:[{productId:'SKU',priceFils:9000,qty:1,bonus:0}]};
const account=invoiceAccount(o,[],'2027-01-01T12:00:00Z');
const summary=pharmacyInvoiceSummary(o,account,c);
const actor={uid:'rep1',repId:'R1'};
const eventId='cc_12345678-1234-1234-1234-123456789abc',at='2027-01-02T10:00:00Z';
test('trade terms are explicit and carried into verified credit invoice; direct has no due date',()=>{
 const data={customers:[c],products:[{id:'SKU',price:9}]};
 const d=validateDraft({customerId:'c',lines:[{productId:'SKU',qty:1}],payment:'cash',settlementType:'credit',dueDate:'2027-01-03'},data);
 assert.equal(d.dueDate,'2027-01-03');assert.equal(d.settlementType,'credit');assert.equal(account.settlementType,'credit');assert.equal(summary.dueDate,'2027-01-03');
 assert.equal(validateDraft({...d,settlementType:'direct'},data).dueDate,'');assert.throws(()=>validateDraft({...d,dueDate:''},data),/due date/);
});
test('only verified current credit clients appear; collection is exact integer fils and pending cheque is not received',()=>{
 const state={orders:[o],pharmacyCollections:[summary,{...summary,settlementType:'direct'}],pharmacyReceipts:[]};
 assert.equal(creditRows(state,[c,p,q],actor).length,1);assert.equal(creditRows(state,[c,p,q],{repId:'R2'}).length,0);
 assert.equal(creditRows(state,[{...c,repId:'R2'}],actor).length,0);assert.equal(creditRows(state,[{...c,repId:'R2',active:false}],{role:'supervisor'}).length,1);
 const result=creditCollectionCommand(summary,{method:'cash',amountFils:1000,effectiveDate:'2027-01-02'},actor,at,eventId);
 assert.equal(result.projection.collectedFils,1000);assert.equal(result.receipt.amountFils,1000);assert.equal(result.projection.invoicedFils,9000);
 const pending=creditCollectionCommand(summary,{method:'cheque',amountFils:2000,reference:'CHQ',chequeDate:'2027-01-04'},actor,at,eventId);
 assert.equal(pending.projection.collectedFils,0);assert.equal(pending.projection.pendingChequeFils,2000);assert.equal(pending.receipt,null);
 assert.throws(()=>creditCollectionCommand({...summary,pendingChequeFils:2000},{method:'cash',amountFils:7001},actor,at,eventId),/exceeds/);
 assert.throws(()=>creditCollectionCommand(summary,{method:'cash',amountFils:1}, {repId:'R2'},at,eventId),/territory/);
});
