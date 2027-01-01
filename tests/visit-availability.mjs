import test from 'node:test';
import assert from 'node:assert/strict';
import {maxVisitAvailabilityRanges,normalizeVisitAvailability,visitAvailabilityRows,visitAvailabilityForDate,visitWeekdayForDate,visitAvailabilityText} from '../nex-visit-availability.mjs';
import {fieldAvailability,fieldCalendar} from '../nex-field.mjs';

const mondayMorning={weekday:1,from:'09:00',to:'10:00'},mondayAfternoon={weekday:1,from:'14:00',to:'16:30'},wednesdayAfternoon={...mondayAfternoon,weekday:3};
test('weekly visit windows validate strict times, weekday, finite length, order and one range per weekday',()=>{
 assert.equal(maxVisitAvailabilityRanges,7);
 assert.deepEqual(normalizeVisitAvailability(undefined),[]);
 const wholeWeek=Array.from({length:7},(_,weekday)=>({...mondayMorning,weekday}));
 assert.deepEqual(normalizeVisitAvailability(wholeWeek),wholeWeek);
 assert.throws(()=>normalizeVisitAvailability([...wholeWeek,mondayAfternoon]),/at most 7/);
 assert.deepEqual(normalizeVisitAvailability([wednesdayAfternoon,mondayMorning]),[mondayMorning,wednesdayAfternoon]);
 assert.throws(()=>normalizeVisitAvailability([mondayMorning,mondayAfternoon]),/one visiting time range per weekday/);
 assert.throws(()=>normalizeVisitAvailability([mondayMorning,{weekday:1,from:'10:00',to:'11:00'}]),/one visiting time range per weekday/);
 for(const value of [42,{},'09:00',[{weekday:'1',from:'09:00',to:'10:00'}],[{...mondayMorning,weekday:7}],[{...mondayMorning,from:'9:00'}],[{...mondayMorning,to:'24:00'}],[{...mondayMorning,to:'09:00'}],[mondayMorning,{...mondayAfternoon,from:'09:30'}],[mondayMorning,mondayAfternoon,{weekday:1,from:'11:00',to:'12:00'}],Array(8).fill(mondayMorning)])assert.throws(()=>normalizeVisitAvailability(value));
});
test('exact date uses the Jordan weekday, rejects invalid days, and never assumes old preferred time',()=>{
 assert.equal(visitWeekdayForDate('2027-01-04'),1);
 assert.equal(visitWeekdayForDate('2027-01-03'),0);
 assert.equal(visitWeekdayForDate('2027-01-09'),6);
 assert.equal(visitWeekdayForDate('2027-02-29'),null);
 assert.equal(visitWeekdayForDate('2028-02-29'),2);
 const doctor={type:'doctor',visitAvailability:[wednesdayAfternoon,mondayMorning]};
 assert.deepEqual(visitAvailabilityForDate(doctor,'2027-01-04'),[mondayMorning]);
 assert.deepEqual(visitAvailabilityForDate(doctor,'2027-01-05'),[]);
 assert.deepEqual(visitAvailabilityRows({type:'doctor',bestTime:'09:00'}),[]);
 assert.deepEqual(visitAvailabilityRows({type:'doctor',visitAvailability:[mondayMorning,{...mondayMorning,from:'invalid'}]}),[]);
 assert.deepEqual(visitAvailabilityRows({type:'warehouse',visitAvailability:[mondayMorning]}),[]);
 assert.match(visitAvailabilityText(doctor),/Monday 09:00.*Wednesday 14:00/);
});
test('date lookup joins role-scoped active entities, preserves optional pharmacy/clinic, and counts entities once',()=>{
 const own={id:'own',name:'د. أحمد',repId:'R1',area:'Amman',type:'doctor',specialty:'Skin care',visitAvailability:[mondayMorning,wednesdayAfternoon]};
 const ctx={role:'mr',rep:'R1',reps:[{id:'R1',name:'Zaid'}],customers:[{...own,id:'ph',name:'Pharmacy',type:'pharmacy'}],entities:[
 own,{...own,id:'clinic',name:'Clinic',type:'center',visitAvailability:[{weekday:1,from:'08:00',to:'09:00'}]},
 {...own,id:'other',repId:'R2',name:'Other rep',area:'Irbid'},
 {...own,id:'disabled',active:false},{...own,id:'archived',archived:true},{...own,id:'alias',aliasOf:'own'},
 {...own,id:'legacy',visitAvailability:undefined,bestTime:'09:00'}
 ]};
 assert.deepEqual(fieldAvailability(ctx,{date:'2027-01-04'}).map(x=>x.id),['clinic','own','ph']);
 assert.deepEqual(fieldAvailability(ctx,{date:'2027-01-04',query:'احمد skin 09:00'}).map(x=>x.id),['own']);
 assert.deepEqual(fieldAvailability(ctx,{date:'2027-01-05'}),[]);
 assert.deepEqual(fieldAvailability(ctx,{date:'2027-01-04',area:'Irbid'}),[]);
 assert.deepEqual(fieldAvailability({...ctx,role:'supervisor',rep:''},{date:'2027-01-04',area:'Irbid'}).map(x=>x.id),['other']);
 assert.deepEqual(fieldAvailability({role:'unknown',entities:ctx.entities},{date:'2027-01-04'}),[]);
 const cal=fieldCalendar(ctx,[],'2027-01');
 const date=d=>cal.find(x=>x.date===d);
 assert.equal(date('2027-01-04').preferred,3);assert.equal(date('2027-01-11').preferred,3);
 assert.equal(date('2027-01-04').appointments,0);assert.equal(date('2027-01-04').logged,0);
 assert.equal(date('2027-01-05').preferred,0);
});
