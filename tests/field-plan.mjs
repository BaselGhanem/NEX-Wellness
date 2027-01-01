import test from 'node:test';
import assert from 'node:assert/strict';
import {fieldMonthDays,fieldCalendar,fieldAppointments,monthlyPlan} from '../nex-field.mjs';

const rep={role:'mr',rep:'NE-01',reps:[{id:'NE-01',name:'Rep A'},{id:'NE-02',name:'Rep B'}],customers:[{id:'ph1',name:'صيدلية أحمد',area:'Amman',repId:'NE-01',frequency:2,interval:'week'},{id:'ph2',name:'Pharmacy B',area:'Irbid',repId:'NE-02',frequency:1,interval:'month'}],entities:[{id:'doc1',name:'Doctor A',type:'doctor',repId:'NE-01',area:'Amman',frequency:1,interval:'month'},{id:'old',name:'Archived site',area:'Amman',repId:'NE-01',frequency:3,active:false}]};
const manager={...rep,role:'supervisor',rep:''};
const visits=[
 {id:'v1',rep:'NE-01',customerId:'ph1',customerName:'صيدلية أحمد',area:'Amman',type:'pharmacy',date:'2024-01-30',followUp:'2024-02-29',notes:'شيك ومتابعة'},
 {id:'v2',rep:'NE-01',customerId:'ph1',customerName:'صيدلية أحمد',area:'Amman',type:'pharmacy',date:'2024-02-02',followUp:'2024-03-01',notes:'Next order'},
 {id:'v3',rep:'NE-02',customerId:'ph2',customerName:'Pharmacy B',area:'Irbid',type:'pharmacy',date:'2024-02-03',followUp:'2024-02-29'},
 {id:'v4',rep:'NE-01',customerId:'doc1',customerName:'Doctor A',area:'Amman',type:'doctor',date:'2024-02-04',followUp:'2024-02-07',archived:true},
 {id:'v5',rep:'NE-01',customerId:'doc1',customerName:'Doctor A',area:'Amman',type:'doctor',date:'2024-02-04',followUp:'2024-02-08',sample:true},
 {id:'v6',rep:'NE-01',customerId:'doc1',customerName:'Doctor A',area:'Amman',type:'doctor',date:'2024-02-06',followUp:'2024-02-30'},
 {id:'v7',rep:'NE-01',customerId:'doc1',customerName:'Doctor A',area:'Zarqa',type:'doctor',date:'2024-02-07',followUp:'2024-02-21'}
];
test('every real day is represented, including leap day and blank days',()=>{
 assert.equal(fieldMonthDays('2024-02').length,29);
 assert.equal(fieldMonthDays('2023-02').length,28);
 assert.equal(fieldMonthDays('2027-01').length,31);
 assert.equal(fieldMonthDays('2027-04').length,30);
 assert.throws(()=>fieldMonthDays('2024-13'),/valid month/);
 assert.equal(fieldMonthDays('2024-02')[0].weekday,4);
 const cal=fieldCalendar(rep,visits,'2024-02');
 assert.equal(cal.length,29);
 assert.deepEqual(cal[0],{date:'2024-02-01',day:1,weekday:4,logged:0,appointments:0,preferred:0});
 assert.equal(cal[1].logged,1);
 assert.equal(cal[2].logged,0);
 assert.equal(cal[3].logged,0);
 assert.equal(cal[6].appointments,0);
 assert.equal(cal[20].appointments,1);
 assert.equal(cal[28].appointments,1);
 assert.equal(fieldCalendar(manager,visits,'2024-02')[28].appointments,2);
 assert.equal(fieldCalendar(rep,visits,'2024-02','Amman')[20].appointments,0);
});
test('appointments remain saved-date lookups, searchable by Arabic name, note, date and area',()=>{
 assert.deepEqual(fieldAppointments(rep,visits,{month:'2024-02'}).map(v=>v.id),['v7','v1']);
 assert.deepEqual(fieldAppointments(rep,visits,{month:'2024-02',day:'2024-02-29'}).map(v=>v.id),['v1']);
 assert.deepEqual(fieldAppointments(rep,visits,{month:'2024-02',area:'Amman',query:'احمد شيك'}).map(v=>v.id),['v1']);
 assert.deepEqual(fieldAppointments(rep,visits,{month:'2024-02',query:'29/02/2024'}).map(v=>v.id),['v1']);
 assert.deepEqual(fieldAppointments(rep,visits,{month:'2024-02',query:'Irbid'}),[]);
 assert.deepEqual(fieldAppointments(manager,visits,{month:'2024-02',area:'Irbid'}).map(v=>v.id),['v3']);
 assert.deepEqual(fieldAppointments(rep,visits,{month:'2024-02',day:'2024-02-01',query:'Next order',allDates:true}).map(v=>v.id),['v2']);
 assert.deepEqual(fieldAppointments({role:'unauthenticated'},visits,{allDates:true}),[]);
});
test('monthly coverage ignores appointments and archived/demo visits; uses owner and active entity identity',()=>{
 const rows=monthlyPlan(rep,visits,'2024-02','Amman');
 assert.deepEqual(rows.map(({id,planned,done,remaining})=>({id,planned,done,remaining})),[
  {id:'ph1',planned:9,done:1,remaining:8},{id:'doc1',planned:1,done:2,remaining:0}
 ]);
 assert.equal(monthlyPlan(manager,visits,'2024-02').find(x=>x.id==='ph2').done,1);
});
