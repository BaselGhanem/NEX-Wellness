import assert from 'node:assert/strict';
import {test} from 'node:test';
import {generateDataset} from '../data.mjs';
import {applyOrderAs,exampleOrders} from '../order-model.mjs';
import {orderNotifications} from '../notifications.mjs';
const data=generateDataset(),state=exampleOrders(data);
test('notifications include only orders requiring the current authority or owned updates',()=>{
 assert.deepEqual(orderNotifications(state,data,'country').map(row=>row.id),['NW-1002','NW-1003','NW-1004','NW-1009','NW-1010','NW-1011']);
 assert.equal(orderNotifications(state,data,'supervisor').length,3);
 assert.equal(orderNotifications(state,data,'finance').length,0);
 assert.equal(orderNotifications(state,data,'mr').length,0);
 assert.equal(orderNotifications(state,data,'unknown').length,0);
 const order=state.orders.find(o=>o.id==='NW-1001');
 const outcome=applyOrderAs(state,{id:order.id,version:order.version,type:'return',reason:'Confirm the quantity with the pharmacy.'},'supervisor',data);
 const ref=orderNotifications(outcome.state,data,'mr')[0];
 assert.equal(ref.title,'Order needs changes');
 assert.equal(ref.id,'NW-1001');
 assert.equal(ref.description,'Confirm the quantity with the pharmacy.');
 assert.equal(orderNotifications(outcome.state,data,'rep2').length,0);
 assert.notEqual(ref.key,order.id+':'+order.version);
});

import {collectionReminders,notificationItems,ammanDate} from '../notifications.mjs';
test('actual credit due only, with ownership, valid dates, and unpaid amount',()=>{
 const data={entities:[
  {id:'a',name:'A clinic',repId:'NE-01'},
  {id:'b',name:'B pharmacy',repId:'NE-02'},
  {id:'c',name:'Moved',repId:'NE-02'},
  {id:'d',name:'Archived',repId:'NE-01',archived:true}
 ]};
 const credit=(orderId,customerId,dueDate,extras={})=>({orderId,customerId,dueDate,settlementType:'credit',repId:'NE-01',invoicedFils:25000,collectedFils:10000,...extras});
 const state={pharmacyCollections:[
  credit('due','a','2027-01-02'),credit('old','a','2027-01-01'),
  credit('future','a','2027-01-03'),credit('invalid','a','2027-02-30'),credit('cash','a','2027-01-02',{settlementType:'direct'}),
  credit('settled','a','2027-01-02',{collectedFils:25000}),
  credit('other','b','2027-01-02',{repId:'NE-02'}),
  credit('moved','c','2027-01-02'),credit('archived','d','2027-01-02'),
  credit('undated','a','')
 ]};
 const own=collectionReminders(state,data,{repId:'NE-01'},'2027-01-02');
 assert.deepEqual(own.map(x=>x.id),['due','old']);
 assert.ok(own.every(x=>x.amount.includes('15.000')));
 assert.equal(collectionReminders(state,data,{role:'country'},'2027-01-02').length,4);
 assert.equal(ammanDate(new Date('2027-01-01T21:30:00Z')),'2027-01-02');
});
test('read reminders remain outstanding; done removes only reminder occurrence',()=>{
 const today='2027-01-02',r=(key,dueDate)=>({key,dueDate,kind:'field-plan'});
 const notices=[r('today',today),r('old','2027-01-01'),{key:'order'},r('old','2027-01-01')];
 const read=new Set(['old','order']),done=new Set();
 const a=notificationItems(notices,read,done,today);
 assert.deepEqual(a.active.map(x=>x.key),['old','today','order']);
 assert.equal(a.unread,1);assert.equal(a.count,2);
 const b=notificationItems(notices,read,new Set(['old']),today);
 assert.deepEqual(b.active.map(x=>x.key),['today','order']);assert.equal(b.count,1);
});
