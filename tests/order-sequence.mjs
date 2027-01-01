import {test} from 'node:test';
import assert from 'node:assert/strict';
import {nextTradeReference} from '../live-order-db.mjs';
test('new trade IDs use stable per-representative sequences, zero padded up to 99 and never reset by display names',()=>{
 const first=nextTradeReference('NE-01','Zaid Yaghmour',null);
 assert.equal(first.orderId,'ZY-01');
 assert.equal(nextTradeReference('NE-01','Renamed Person',first).orderId,'ZY-02');
 assert.equal(nextTradeReference('NE-02','Yazan Alqaise',null).orderId,'YA-01');
 assert.equal(nextTradeReference('NE-03','Waleed Abu Oun',null).orderId,'WA-01');
 assert.equal(nextTradeReference('NE-01','Zaid Yaghmour',{...first,last:99}).orderId,'ZY-100');
 assert.equal(nextTradeReference('NE-04','New Person',null).orderId,'NP-01');
 assert.throws(()=>nextTradeReference('NE-01','Zaid',{...first,last:-1}));
 assert.throws(()=>nextTradeReference('NE-04','Single',null));
});
