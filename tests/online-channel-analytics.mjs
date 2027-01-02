import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createAnalytics} from '../analytics.mjs';
const reps=[{id:'NE-01',name:'Rep',team:'NEX Commercial',supervisor:'NEX Commercial'},{id:'ONLINE',name:'Online channels',team:'Online',supervisor:'Online'}];
const customers=[{id:'A',name:'Pharmacy',repId:'NE-01',area:'Amman',governorate:'Amman',segment:''},{id:'ONLINE',name:'Online channels',repId:'ONLINE',area:'Online',governorate:'Online',segment:'Online',type:'online'}];
const product={id:'NX-SHF',name:'Foam',unit:'commercial',category:'Products'}, base={date:'2027-01-01',year:2027,productId:product.id,units:1,bonus:0};
const data={live:true,asOf:'2027-01-02',products:[product],reps,customers,roles:[{id:'country'},{id:'supervisor',supervisor:'NEX Commercial',canOnline:true},{id:'mr',repId:'NE-01'}],rows:[{...base,customerId:'A',repId:'NE-01',value:5},{...base,customerId:'ONLINE',repId:'ONLINE',value:20.99,source:'website'},{...base,customerId:'ONLINE',repId:'ONLINE',value:6.99,source:'instagram'},{...base,customerId:'ONLINE',repId:'ONLINE',value:4,source:'historical-online'}]};
test('online channels are separately filterable without duplicating or reclassifying historical sales',()=>{
 const a=createAnalytics(data),q=a.query('country',{year:2027});
 assert.equal(q.kpis.net,36.98);
 assert.equal(q.groups.rep.find(x=>x.id==='ONLINE-WEBSITE').net,20.99);
 assert.equal(q.groups.rep.find(x=>x.id==='ONLINE-INSTAGRAM').net,6.99);
 assert.equal(q.groups.rep.find(x=>x.id==='ONLINE').net,4);
 assert.equal(a.query('country',{rep:'ONLINE-WEBSITE',year:2027}).kpis.net,20.99);
 assert.equal(a.query('supervisor',{year:2027}).kpis.net,36.98);
 assert.equal(a.query('mr',{year:2027}).kpis.net,5);
 assert.equal(createAnalytics({...data,roles:data.roles.map(r=>r.id==='supervisor'?{...r,canOnline:false}:r)}).query('supervisor',{year:2027}).kpis.net,5);
 assert.equal(data.rows.length,4);
});
