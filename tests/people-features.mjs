import test from 'node:test';
import assert from 'node:assert/strict';
import {createLeave,decideLeave,payrollSnapshot,savePayroll,finalizePayroll,payrollScope} from '../nex-people.mjs';
const profiles=[{id:'mr',person:'Rep'},{id:'supervisor',person:'Supervisor'},{id:'country',person:'GM'}],rep={profiles,role:'mr'},gm={profiles,role:'country'};
const x={employee:'mr',month:'2026-12',base:'1000',benefits:'50',other:'25',insured:'1000',empRate:'7.50',companyRate:'14.25',method:'percentage',eligible:'2400',commissionRate:'3.5'};
test('explicit payroll inputs calculate independently and protect final samples',()=>{
 const a=payrollSnapshot(x,gm);
 assert.equal(a.commission,84000);assert.equal(a.employeeSSC,75000);assert.equal(a.employerSSC,142500);assert.equal(a.net,1034000);assert.equal(a.employerCost,1276500);
 assert.throws(()=>payrollSnapshot({...x,empRate:''},gm));
 assert.throws(()=>payrollSnapshot(x,rep));
 const w=savePayroll([],x,gm);
 assert.equal(payrollScope(w,rep,x.month).length,0);
 const f=finalizePayroll(w,x,gm);
 assert.equal(payrollScope(f,rep,x.month).length,1);
 assert.equal(payrollScope(f,{role:'supervisor'},x.month).length,0);
 assert.throws(()=>savePayroll(f,x,gm));
});
test('leave requests overlap guards and GM decision status',()=>{
 const leave={from:'2026-12-20',to:'2026-12-22',type:'Annual'},a=createLeave([],leave,rep,{id:()=> 'l1',date:'2026-12-19'});
 assert.equal(a[0].days,3);assert.throws(()=>createLeave(a,leave,rep));
 assert.throws(()=>decideLeave(a,{id:'l1',decision:'approved'},rep));
 assert.throws(()=>decideLeave(a,{id:'l1',decision:'rejected'},gm));
 assert.equal(decideLeave(a,{id:'l1',decision:'approved'},gm)[0].status,'approved');
});
