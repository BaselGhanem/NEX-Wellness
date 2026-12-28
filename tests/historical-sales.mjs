import test from 'node:test';
import assert from 'node:assert/strict';
import {makeArchivePlan} from '../nex-migration-review.mjs';
import {makeHistoricalSalesPlan,commitHistoricalSales} from '../nex-historical-sales.mjs';
import {projectLiveInputs} from '../nex-live-data.mjs';
import {createAnalytics} from '../analytics.mjs';
import {validateReferences} from '../tools/restore-backup.mjs';
import {COLLECTIONS} from '../nex-backup.mjs';
const A=n=>'NX-ARCH-'+String(n).padStart(20,'0');
const O='NX-ONLINE-HIST-'+String(2).padStart(16,'0');
const H='NX-HIST-'+String(1).padStart(16,'0');
const row=(n,kind,d)=>({id:A(n),kind,sourceFile:'Fixture.xlsx',sourceSheet:'Fixture',sourceRow:String(n),data:d});
const raw=[
 row(1,'trade-order',{id:H,date_candidate:'2025-11-01',date_method:'Excel day/month swapped candidate',date_source:'2025-01-11T00:00:00',product_id:'SKU',candidate_customerId:'clinic',customer_match_status:'confirmed doctor; trade eligibility still pending',representative:'Test Rep',units:'2',bonus:'1',trade_price_source:'5.50',value_source:'11'}),
 row(2,'online-order',{id:O,date_source:'02/11/2025',status_source:'Delivered',order_reference_source:'TEST-REF',products_value_before_discount:'15.00',source_subtotal:'15',shipping_source:'2',source_order_total:'10.123',discount_code:'CODE'}),
 row(3,'online-line',{id:O+'-3',order_id:O,product_id:'SKU',units:'1',bonus_source:'0',unit_price:'5',gross_line_value:'5'}),
 row(4,'online-line',{id:O+'-4',order_id:O,product_id:'OTHER',units:'1',bonus_source:'',unit_price:'10',gross_line_value:'10'}),
 row(5,'rep-order-reference',{id:'ref',name:'Never post representative copies'})
];
const archive=makeArchivePlan(JSON.stringify(raw)).records;
const manifest={version:1,confirmedInvoiced:true,archiveIds:raw.slice(0,4).map(r=>r.id),onlineShipping:{[O]:'formula-95-percent'}};
const products=[{id:'SKU',name:'SKU',category:'test',unit:'piece',price:9},{id:'OTHER',name:'Other',category:'test',unit:'piece',price:10}];
const entities=[{id:'clinic',name:'Clinic',repId:'NE-01',type:'doctor',area:'Amman'},{id:'pharmacy',name:'Pharmacy',repId:'NE-01',type:'pharmacy',area:'Amman'}];
const owner={role:'country',email:'baselghanem21@gmail.com',uid:'owner'};
const reps=[{id:'NE-01',name:'Test Rep'}];
const dataset={products,allEntities:entities,reps,asOf:'2025-12-01'};
const plan=(input=manifest,d=dataset,a=archive,existing=[])=>makeHistoricalSalesPlan(JSON.stringify(input),d,a,existing);
const fake=()=>{
 const db=new Map(archive.map(x=>['migrationReview/'+x.id,x]));const writes=[];
 const cloud={identity:()=>owner,transaction:async fn=>{const queue=[];const result=await fn({get:async(k,id)=>{assert.equal(queue.length,0);return db.get(k+'/'+id);},put:(k,id,r)=>{assert(['sales','onlineRefs'].includes(k));queue.push([k,id,r]);}});for(const [k,id,r]of queue){db.set(k+'/'+id,r);writes.push(k);}return result;}};
 const list=k=>[...db].filter(([id])=>id.startsWith(k+'/')).map(([id,r])=>({...r,id:id.slice(k.length+1)}));
 return {db,writes,cloud,list};
};
test('source-backed historical dispatch, price control, exact online allocation and no false coverage',()=>{
 const p=plan();assert.deepEqual(p.errors,[]);assert.equal(p.records.length,3);assert.equal(p.stats.clinicLines,1);assert.equal(p.stats.tradeFils,11000);assert.equal(p.stats.onlineBilledFils,10123);assert.equal(p.stats.onlineShippingFils,1900);assert.equal(p.stats.onlineNetFils,8223);
 assert.equal(p.records.find(x=>x.id===H).sourceUnitPriceFils,5500);
 assert.equal(p.records.find(x=>x.id===O+'-4').sourceBonusSpecified,false);
 const input={me:owner,collections:{users:[{role:'mr',repId:'NE-01',person:'Test Rep',email:'rep@fixture.invalid'}],products,entities,sales:p.records,targets:[]}};
 const actual=projectLiveInputs(input);assert.equal(actual.customers.filter(x=>x.type==='pharmacy').length,1);
 const k=createAnalytics(actual).query('country',{year:2025,period:'FULL'});
 assert.equal(k.kpis.net,19.223);assert.equal(k.kpis.eligible,1);assert.equal(k.kpis.active,0);assert.equal(k.kpis.transactions,3);
 assert([...k.movementRows()].every(x=>x.sourceLabel.startsWith('Historical invoice')));
 assert.equal(createAnalytics(actual).query('mr',{year:2025,period:'FULL'}).kpis.net,11);
});
test('commit is owner-only, immutable, atomic per online group, repeat-safe and no ledger writes',async()=>{
 const f=fake(),p=plan();assert.equal(await commitHistoricalSales(f.cloud,p),3);assert.equal(f.list('sales').length,3);assert.equal(f.list('onlineRefs').length,2);assert.deepEqual(new Set(f.writes),new Set(['sales','onlineRefs']));
 const again=plan(manifest,{...dataset,existingOnlineRefs:f.list('onlineRefs')},archive,f.list('sales'));assert.deepEqual(again.errors,[]);assert.equal(again.records.length,0);assert.equal(again.skip,3);assert.equal(await commitHistoricalSales(f.cloud,again),0);assert.equal(f.writes.length,5);
 await assert.rejects(()=>commitHistoricalSales({...f.cloud,identity:()=>({role:'country',email:'gm@fixture.invalid'})},p),/owner/);
 const changed=fake();changed.db.set('migrationReview/'+A(1),{...archive[0],payload:'{}'});await assert.rejects(()=>commitHistoricalSales(changed.cloud,p),/Archive evidence changed/);assert.equal(changed.writes.length,0);
 const b=Object.fromEntries(COLLECTIONS.map(c=>[c,[]]));
 for(const k of ['sales','onlineRefs','migrationReview'])b[k]=f.list(k).map(r=>({id:r.id,data:r}));
 b.products=products.map(r=>({id:r.id,data:r}));b.entities=entities.map(r=>({id:r.id,data:r}));
 assert.doesNotThrow(()=>validateReferences({records:b}));
 const bad=structuredClone(b);bad.sales=[];assert.throws(()=>validateReferences({records:bad}),/no adopted sales/);
});
test('unresolved, incomplete, conflicting or duplicate evidence fails closed',()=>{
 for(const x of [{...manifest,confirmedInvoiced:false},{...manifest,archiveIds:[A(1),A(1)]},{...manifest,archiveIds:[A(2),A(3)]},{...manifest,archiveIds:[A(5)]}])assert(plan(x).errors.length);
 assert(plan(manifest,{...dataset,allEntities:[]}).errors.length);
 assert(plan(manifest,{...dataset,existingOnlineRefs:[{source:'website',reference:'test-ref',orderId:'NW-existing'}]}).errors.length);
 const p=plan();assert(plan(manifest,dataset,archive,[{...p.records[0],value:999}]).errors.length);
 const generic=makeArchivePlan(JSON.stringify(raw.map(x=>x.kind==='online-order'?{...x,data:{...x.data,order_reference_source:'instagram'}}:x))).records;
 assert.equal(plan(manifest,dataset,generic).referenceGuards.length,0);
});
