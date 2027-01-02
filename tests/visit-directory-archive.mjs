import test from 'node:test';
import assert from 'node:assert/strict';
import {visitAreaOptions,visitDestinations,saveVisit,getVisits,visibleVisits,canArchiveVisit,archiveVisit,canEditVisit,editVisit} from '../nex-crm.mjs';
import {archiveEntity,canArchiveEntity,restoreEntity,canRestoreEntity} from '../nex-live-data.mjs';
const rep={role:'mr',rep:'NE-01',person:'Fixture representative',demoExamples:false};
const configured=[
 {area:'صويفية',governorate:'Amman',name:'الصويفية'},
 {area:'جبل التاج، جوفه اشرفيه',governorate:'Amman',name:'جبل التاج، جوفه اشرفيه'},
 {area:'البقعة / عين الباشا',governorate:'Balqa',name:'البقعة، عين الباشا'},
 {area:'الساادس',governorate:'Amman',name:'السادس'}
];
const ctx={...rep,territoryAreas:{'NE-01':configured},
 customers:[
  {id:'a',name:'Pharmacy Arabic',area:'الصويفية',governorate:'عمان',repId:'NE-01'},
  {id:'b',name:'Pharmacy English',area:'Sweifieh',governorate:'Amman',repId:'NE-01'},
  {id:'other',name:'Not assigned',area:'Sweifieh',governorate:'Amman',repId:'NE-02'},
  {id:'alias',name:'Duplicate alias',area:'الصويفية',governorate:'عمان',repId:'NE-01',aliasOf:'a'},
  {id:'inactive',name:'Inactive pharmacy',area:'الصويفية',governorate:'عمان',repId:'NE-01',active:false},
  {id:'legacy',name:'Imported pharmacy',area:'الصويفية',governorate:'الصويفية',repId:'NE-01'},
  {id:'different-gov',name:'Similar name elsewhere',area:'صويفية',governorate:'Irbid',repId:'NE-01'},
  {id:'group1',name:'Grouped pharmacy',area:'عين الباشا',governorate:'البلقاء',repId:'NE-01'},
  {id:'group2',name:'Grouped pharmacy',area:'الاشرفية',governorate:'عمان',repId:'NE-01'},
  {id:'ring',name:'Sixth circle',area:'الدوار السادس',governorate:'Amman',repId:'NE-01'}],
 entities:[
  {id:'doc',name:'Assigned doctor',type:'doctor',area:'Sweifieh',repId:'NE-01'},
  {id:'clinic',name:'Assigned clinic',type:'clinic',area:'صويفية',repId:'NE-01'},
  {id:'archivedDoc',name:'Archived doctor',type:'doctor',area:'صويفية',repId:'NE-01',active:false}]
};
test('assigned area matches display label, Arabic and English spellings and legacy source governorate; distinct actual governorate remains separate',()=>{
 const areas=visitAreaOptions(ctx);
 const id=areas.find(x=>x.name==='الصويفية').id;
 assert.deepEqual(new Set(visitDestinations(ctx,id).map(x=>x.id)),new Set(['a','b','legacy','doc','clinic']));
 assert.deepEqual(new Set(visitDestinations(ctx,id,'pharmacy').map(x=>x.id)),new Set(['a','b','legacy']));
 assert.equal(visitDestinations(ctx,areas.find(x=>x.name==='السادس').id,'pharmacy')[0].id,'ring');
 assert.equal(visitDestinations(ctx,areas.find(x=>x.name==='البقعة، عين الباشا').id,'pharmacy')[0].id,'group1');
 assert.equal(visitDestinations(ctx,areas.find(x=>x.name==='جبل التاج، جوفه اشرفيه').id,'pharmacy')[0].id,'group2');
 assert.equal(visitDestinations(ctx,areas.find(x=>x.governorate==='Irbid').id,'pharmacy')[0].id,'different-gov');
 const input={visitArea:id,customerId:'b',type:'pharmacy',date:'2026-12-30'};
 const visit=saveVisit(input,ctx,{buildOnly:true,id:()=> 'v',now:new Date('2026-12-30T12:00:00Z')});
 assert.equal(visit.objective,'');assert.equal(visit.outcome,'');assert.equal(visit.area,'Sweifieh');
 assert.throws(()=>saveVisit({...input,customerId:'other'},ctx,{buildOnly:true,id:()=> 'bad',now:new Date('2026-12-30T12:00:00Z')}),/assigned accounts/);
});
test('archive own visit only and keep the underlying history even after a subsequent visit',async()=>{
 const backing=new Map(),storage={getItem:k=>backing.get(k),setItem:(k,v)=>backing.set(k,v)},now=new Date('2026-12-30T12:00:00Z');
 const selected=visitAreaOptions(ctx).find(x=>x.name==='الصويفية').id;
 const input={visitArea:selected,customerId:'a',date:'2026-12-30',type:'pharmacy',objective:'Routine follow-up',outcome:'Completed'};
 const v=saveVisit(input,ctx,{storage,now,id:()=> 'old'});
 assert.equal(canArchiveVisit(v,ctx),true);
 assert.equal(canArchiveVisit(v,{...ctx,rep:'NE-02'}),false);
 assert.equal(canArchiveVisit({...v,deliveredSample:{qty:1}},ctx),false);
 const archived=await archiveVisit(v,ctx,{storage,now});
 assert.equal(archived.archived,true);assert.equal(archived.archivedByUid,'NE-01');assert.equal(archived.objective,'Routine follow-up');
 assert.deepEqual(getVisits(storage),[]);assert.deepEqual(visibleVisits([archived],ctx),[]);
 await assert.rejects(()=>archiveVisit(v,ctx,{storage,now}),/eligible visits/);
 saveVisit({...input,objective:'',outcome:''},ctx,{storage,now,id:()=> 'new'});
 assert.equal(getVisits(storage).length,1);
 const raw=JSON.parse(backing.get('nex-wellness.field-visits.v1'));assert.equal(raw.length,2);assert.equal(raw[0].archived,true);
});
test('doctor archive is restricted to the assigned representative or authorized manager, honors toggle and preserves original content',async()=>{
 const row={id:'doc',repId:'NE-01',type:'doctor',name:'Doctor fixture',contact:'Reception',sourceStatus:'original'};
 const actor={role:'mr',uid:'fixture',repId:'NE-01'};
 assert.equal(canArchiveEntity(actor,row),true);
 assert.equal(canArchiveEntity({...actor,entityEditEnabled:false},row),false);
 assert.equal(canArchiveEntity(actor,{...row,repId:'NE-02'}),false);
 assert.equal(canArchiveEntity(actor,{...row,type:'pharmacy'}),true);
 assert.equal(canArchiveEntity(actor,{...row,type:'warehouse'}),false);
 assert.equal(canArchiveEntity({role:'supervisor',permissions:{accounts:'view'}},row),false);
 assert.equal(canArchiveEntity({role:'supervisor'},row),true);
 let data=row,current=actor,orders=[];const cloud={identity:()=>current,previewing:()=>false,list:async()=>orders,transaction:fn=>fn({get:async()=>data,put:(k,id,d)=>{assert.equal(k,'entities');assert.equal(id,row.id);data=d;}})};
 orders=[{customerId:row.id,status:'commercial'}];await assert.rejects(()=>archiveEntity(cloud,row),/unfinished order/);
 orders=[{customerId:row.id,status:'posted'}];await archiveEntity(cloud,row,{now:new Date('2026-12-30T12:00:00.000Z')});
 assert.deepEqual(data,{...row,active:false,archivedAt:'2026-12-30T12:00:00.000Z',archivedByUid:'fixture'});
 await assert.rejects(()=>archiveEntity(cloud,row),/no longer available/);
 assert.equal(canRestoreEntity(actor,data),false);current={role:'country',uid:'gm'};assert.equal(canRestoreEntity(current,data),true);await restoreEntity(cloud,data,{now:new Date('2026-12-30T13:00:00.000Z')});assert.equal(data.active,true);assert.equal(data.archivedByUid,'fixture');assert.equal(data.restoredByUid,'gm');
});
test('archived pharmacy remains in historical analytics but is excluded from active coverage and opportunities',async()=>{
 const {createAnalytics}=await import('../analytics.mjs');
 const {projectLiveInputs}=await import('../nex-live-data.mjs');
 const data=projectLiveInputs({me:{role:'mr',repId:'NE-01',email:'rep@example.invalid',uid:'rep',person:'Fixture rep'},collections:{
 users:[],repSlots:[],products:[{id:'p',name:'Fixture',price:5,unit:'commercial',category:'Products'}],
 entities:[{id:'archived',type:'pharmacy',name:'Old pharmacy',area:'Amman',repId:'NE-01',active:false,archivedAt:'2026-12-30T12:00:00.000Z'},{id:'active',type:'pharmacy',name:'Active pharmacy',area:'Amman',repId:'NE-01',active:true}],
 sales:[{id:'sale',date:'2026-12-15',customerId:'archived',productId:'p',repId:'NE-01',units:2,bonus:0,value:10}],targets:[]}});
 assert(data.customers.some(x=>x.id==='archived'));
 data.asOf='2026-12-30';const result=createAnalytics(data).query('mr',{year:2026,month:12,period:'YTD'});
 assert.equal(result.kpis.net,10);assert.equal(result.kpis.eligible,1);assert(!result.opportunities.some(x=>x.id==='archived'));
});

test('edit an own logged visit in place, including delivered-sample history; only editable fields change',async()=>{
 const backing=new Map(),storage={getItem:k=>backing.get(k),setItem:(k,v)=>backing.set(k,v)},now=new Date('2026-12-30T12:00:00Z');
 const v=saveVisit({type:'doctor',customerId:'doc',date:'2026-12-29',notes:'old notes'},ctx,{storage,now,id:()=> 'edit-v'});
 const key='nex-wellness.field-visits.v1',sample={...v,deliveredSample:{productId:'sku',qty:1},sampleStockStatus:'issued',ownerUid:'owner'};
 storage.setItem(key,JSON.stringify([sample]));
 assert.equal(canEditVisit(sample,ctx),true);
 assert.equal(canEditVisit(sample,{...ctx,rep:'NE-02'}),false);
 assert.equal(canEditVisit({...sample,archived:true},ctx),false);
 assert.equal(canEditVisit({...sample,sample:true},ctx),false);
 const input={date:'2026-12-30',objective:'Routine follow-up',followUp:'2027-01-04',notes:'old notes\nnew notes',rep:'NE-02',customerId:'forged',deliveredSample:null};
 await assert.rejects(()=>editVisit(sample,{...input,followUp:'2026-12-29'},ctx,{storage,now}),/on or after/);
 await assert.rejects(()=>editVisit(sample,{...input,date:'2026-12-31'},ctx,{storage,now}),/no later/);
 await assert.rejects(()=>editVisit(sample,input,{...ctx,rep:'NE-02'},{storage,now}),/own active/);
 const updated=await editVisit(sample,input,ctx,{storage,now});
 assert.deepEqual(updated,{...sample,date:'2026-12-30',objective:'Routine follow-up',followUp:'2027-01-04',notes:'old notes\nnew notes',editedAt:now.toISOString(),editedByUid:'NE-01'});
 assert.deepEqual(getVisits(storage),[updated]);
 await assert.rejects(()=>editVisit(sample,input,ctx,{storage,now}),/changed since/);
});
