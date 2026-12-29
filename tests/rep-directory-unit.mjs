import {test} from 'node:test';import assert from 'node:assert/strict';
import {screenMode,canWriteCollection,canManageRepEntityEditing} from '../nex-access.mjs';
import {repEntityPatch,updateRepEntity} from '../nex-live-data.mjs';
const actor={role:'mr',repId:'NE-01'},row={id:'x',repId:'NE-01',type:'doctor',name:'Old Client',sourceSample:'original',frequency:2,interval:'month'};
test('default-on, per-rep toggle and GM supervisor permissions',()=>{
 assert.equal(screenMode(actor,'accounts'),'edit');
 assert.equal(screenMode({...actor,entityEditEnabled:false},'accounts'),'view');
 assert.equal(screenMode({...actor,entityEditEnabled:false},'orders'),'edit');
 assert(canWriteCollection(actor,'entities',row));assert(!canWriteCollection({...actor,entityEditEnabled:false},'entities',row));
 assert(!canWriteCollection(actor,'entities',{...row,repId:'NE-02'}));assert(!canWriteCollection(actor,'entities',{...row,type:'warehouse'}));
 assert(canManageRepEntityEditing({role:'supervisor'}));assert(!canManageRepEntityEditing({role:'supervisor',permissions:{accounts:'view'}}));
 assert(!canManageRepEntityEditing({role:'supervisor',permissions:{accounts:'hidden'}}));assert(!canManageRepEntityEditing(actor));
});
test('field-level patch preserves protected and concurrent fields',async()=>{
 const patch=repEntityPatch(actor,row,{name:'New Client',frequency:'2',interval:'month',repId:'NE-02',specialty:'Cardiology'});
 assert.deepEqual(patch,{name:'New Client',specialty:'Cardiology'});
 let actual={...row,address:'Another operator saved this'},actor2=actor;
 const mock={identity:()=>actor2,transaction:fn=>fn({get:()=>actual,put:(_,__,data)=>{actual=data}})};
 assert.equal(await updateRepEntity(mock,row,patch),true);
 assert.equal(actual.sourceSample,'original');assert.equal(actual.repId,'NE-01');assert.equal(actual.address,'Another operator saved this');
 await assert.rejects(updateRepEntity(mock,row,{name:'Collision'}),/Another user changed/);
 await assert.rejects(updateRepEntity(mock,row,{repId:'NE-02'}),/cannot be changed/);
 actor2={...actor,entityEditEnabled:false};await assert.rejects(updateRepEntity(mock,row,{contact:'Xx'}),/disabled/);
 assert.throws(()=>repEntityPatch({...actor,entityEditEnabled:false},row,{name:'New'}),/only edit/);
 assert.throws(()=>repEntityPatch(actor,{...row,repId:'NE-02'},{name:'New'}),/only edit/);
 assert.throws(()=>repEntityPatch(actor,row,{frequency:'0',interval:'month'}),/frequency/);
});
