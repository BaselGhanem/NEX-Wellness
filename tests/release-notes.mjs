import test from 'node:test';
import assert from 'node:assert/strict';
import {welcomeState} from '../nex-whats-new.mjs';
test('release notes read state is local and isolated by profile',()=>{
 const m=new Map(),store={getItem:k=>m.get(k),setItem:(k,v)=>m.set(k,v)};
 const a=welcomeState(store);assert.equal(a.seen('mr'),false);a.acknowledge('mr');
 const b=welcomeState(store);assert.equal(b.seen('mr'),true);assert.equal(b.seen('country'),false);assert.equal(b.seen('supervisor'),false);
 const c=welcomeState({getItem(){throw Error();},setItem(){throw Error();}});
 c.acknowledge('rep2');assert.equal(c.seen('rep2'),true);
});
