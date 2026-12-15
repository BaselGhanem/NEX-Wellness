import assert from 'node:assert/strict';
import {generateDataset} from '../data.mjs';
import {createAnalytics} from '../analytics.mjs';
const data=generateDataset();
const {query}=createAnalytics(data);
assert.equal(data.rows.length,24000);
assert.equal(data.customers.length,480);
assert.equal(data.reps.length,24);
assert.equal(data.products.length,5);
assert.equal(data.roles.length,5);
for(const year of [2025,2026])assert.equal(query('country',{year,period:'FULL'}).kpis.transactions,12000);
const current={year:2026,period:'YTD',month:12};
const mr=query('mr',{...current,area:'Gardens'});
const supervisor=query('supervisor',{...current,area:'Gardens',rep:data.roles.find(x=>x.id==='mr').repId});
assert.deepEqual([mr.kpis.eligible,mr.kpis.active,mr.opportunities.length,mr.kpis.coverage],[10,4,6,.4]);
assert.deepEqual(mr.kpis,supervisor.kpis);
const national=query('country',current);
assert.ok(national.kpis.growth>.04);
assert.deepEqual(new Set(national.groups.unit.map(x=>x.id)),new Set(['serums','routine']));
assert.ok(Math.abs(national.groups.unit.reduce((n,x)=>n+x.net,0)-national.kpis.net)<.01);
assert.ok(Math.abs(national.groups.unit.reduce((n,x)=>n+x.target,0)-national.kpis.target)<.02);
assert.ok(national.groups.team.find(t=>t.id==='Southern Territory').net/national.groups.team.find(t=>t.id==='Southern Territory').target<.85);
assert.equal(query('country',{...current,year:2025}).kpis.growth,null);
assert.ok(Math.abs(query('serums',current).kpis.net+query('routine',current).kpis.net-national.kpis.net)<.01);
console.log('PASS dataset, scopes, matched periods, national sales, coverage and target story');

assert.equal(new Set(data.customers.map(x=>x.name)).size,480);
assert.ok(data.customers.every(x=>/^نقطة عناية [\p{Script=Arabic} ]+$/u.test(x.name) && !/\p{Number}/u.test(x.name)));
for(const {id} of data.roles){
 const view=query(id,current);
 assert.ok(view.groups.customer.length>0);
 assert.ok(view.groups.customer.every(x=>x.label.startsWith('نقطة عناية ')));
 assert.ok(view.facets.customer.every(x=>x.label.startsWith('نقطة عناية ')));
}
console.log('PASS 480 distinct Arabic-only retail account names, no digits, all five role scopes');

const all=query('country',{year:2026,period:'FULL'});
assert.equal(all.movementStats().count,12000);
assert.equal(all.movementStats().net,all.kpis.net);
assert.deepEqual(all.movementMonths,[1,2,3,4,5,6,7,8,9,10,11,12]);
const firstPage=[...all.movementRows(0,0,50)], lastPage=[...all.movementRows(0,11950,50)];
assert.equal(firstPage.length+lastPage.length,100);
assert.equal(firstPage[0].date,'2026-12-31');
assert.equal(lastPage.at(-1).date,'2026-01-01');
for(const m of all.movementMonths){
 let count=0,fils=0;
 for(const row of all.movementRows(m)){count++;fils+=Math.round(row.value*1000);assert.equal(Number(row.date.slice(5,7)),m)}
 assert.equal(count,all.movementStats(m).count);
 assert.equal(fils,Math.round(all.movementStats(m).net*1000));
}
const filtered=query('mr',{year:2026,period:'YTD',month:12,customer:'NX-0001',area:'Gardens'});
assert.equal([...filtered.movementRows()].length,filtered.kpis.transactions);
assert(filtered.kpis.transactions>0);
assert([...filtered.movementRows()].every(r=>r.customerId==='NX-0001'&&r.date<='2026-12-07'));
console.log('PASS full movements, pagination, month reconciliation and account drill-down');

const {catalog,routine}=await import('../brand.mjs');
assert.deepEqual(catalog.map(p=>p.retail),[33.99,37.99,25.99,6.99,20.99]);
assert.deepEqual(routine.map(([id])=>id),['foam','eye','firm','glow','cream']);
assert.ok(catalog.every(p=>data.products.some(x=>x.id===p.id&&x.price!==p.retail)&&p.url.startsWith('https://shop.nexoffic.com/shop/')));
console.log('PASS actual catalog identities, retail snapshot and separate synthetic trading prices');
