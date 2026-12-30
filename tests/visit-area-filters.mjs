import test from 'node:test';
import assert from 'node:assert/strict';
import {visitAreaOptions,visitDestinations,saveVisit} from '../nex-crm.mjs';
import {facetOptions,facetRows,reconcileFacets,facetKey} from '../nex-filters.mjs';
const aa={id:'Amman / صويفية',governorate:'Amman',area:'صويفية',name:'الصويفية'},bb={id:'Amman / طبربور',governorate:'Amman',area:'طبربور',name:'طبربور'},cc={id:'Irbid / اربد',governorate:'Irbid',area:'اربد',name:'اربد'};
const fixture={role:'mr',rep:'NE-01',demoExamples:false,territoryAreas:{'NE-01':[aa,bb],'NE-02':[cc]},customers:[{id:'a',name:'صيدلية أ',area:'صويفية',governorate:'Amman',repId:'NE-01'},{id:'b',name:'صيدلية ب',area:'طبربور',governorate:'Amman',repId:'NE-01'},{id:'x',name:'صيدلية غير مصرح بها',area:'صويفية',governorate:'Amman',repId:'NE-02'},{id:'archived',name:'غير فعالة',area:'صويفية',governorate:'Amman',repId:'NE-01',active:false}],entities:[{id:'d',name:'دكتور أ',type:'doctor',area:'صويفية',governorate:'Amman',repId:'NE-01'},{id:'z',name:'مركز أ',type:'center',area:'صويفية',governorate:'Amman',repId:'NE-01'},{id:'legacy',name:'طبيب قديم',type:'doctor',area:'الخالدي',repId:'NE-01'}]};
const select=(c,a)=>visitAreaOptions(c).find(x=>x.area===a).id;
test('area first: configured labels plus assigned legacy areas, no other rep or archived destinations',()=>{
 const a=visitAreaOptions(fixture);
 assert.equal(a.find(x=>x.area==='صويفية').name,'الصويفية');assert(a.some(x=>x.area==='الخالدي'));assert(!a.some(x=>x.area==='اربد'));
 assert.deepEqual(new Set(visitDestinations(fixture,select(fixture,'صويفية')).map(x=>x.id)),new Set(['a','d','z']));
 assert.deepEqual(visitDestinations(fixture,select(fixture,'صويفية'),'doctor').map(x=>x.id),['d']);
 assert.deepEqual(visitDestinations(fixture,'not assigned'),[]);
 const gm={...fixture,role:'country',rep:''};assert(visitAreaOptions(gm).some(x=>x.area==='اربد'));assert(visitDestinations(gm,select(gm,'صويفية')).some(x=>x.id==='x'));
});
test('visit save verifies active region and type, custom destination inherits chosen area',()=>{
 const area=select(fixture,'صويفية'),entry={visitArea:area,type:'pharmacy',customerId:'a',date:'2026-12-30',objective:'Routine follow-up',outcome:'Completed'},options={buildOnly:true,now:new Date('2026-12-30T12:00:00'),id:()=> 'test'};
 assert.equal(saveVisit(entry,fixture,options).area,'صويفية');
 assert.throws(()=>saveVisit({...entry,customerId:'b'},fixture,options),/assigned accounts/);
 assert.throws(()=>saveVisit({...entry,customerId:'x'},fixture,options),/assigned accounts/);
 assert.throws(()=>saveVisit({...entry,visitArea:''},fixture,options),/Choose an available area first/);
 const custom=saveVisit({...entry,type:'doctor',customerId:'__other__',siteName:'طبيب جديد',siteArea:'غير مصرح'},fixture,options);
 assert.equal(custom.area,'صويفية');assert.equal(custom.rep,'NE-01');assert.equal(custom.type,'doctor');
});
test('facets cascade in both directions with most recent selection priority and Arabic autocomplete',()=>{
 const fields={area:r=>r.area,rep:r=>r.rep,customer:r=>r.customer};
 const rows=[{area:'Amman',rep:'Zaid',customer:'A'},{area:'Irbid',rep:'Yazan',customer:'B'},{area:'Amman',rep:'Zaid',customer:'C'}];
 assert.deepEqual(facetOptions(rows,fields,{rep:'Zaid'}).area.map(x=>x.id),['Amman']);
 assert.deepEqual(reconcileFacets(rows,fields,{rep:'Zaid',area:'Amman',customer:'A'},{area:'Irbid'}),{area:'Irbid'});
 assert.equal(facetRows(rows,fields,{area:'Amman',rep:'Zaid'}).length,2);
 assert.equal(facetKey('أبو نُصير'),'ابو نصير');
});
