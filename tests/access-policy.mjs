import {test} from 'node:test';
import assert from 'node:assert/strict';
import {supervisorScreens,normalizedPermissions,canReadScreen,canWriteScreen,canReadCollection,canWriteCollection} from '../nex-access.mjs';
const manager={role:'country',email:'gm@example.invalid'},owner={role:'country',email:'baselghanem21@gmail.com'},sup={role:'supervisor',email:'sup@example.invalid',permissions:{orders:'view',settings:'hidden',stock:'view'}},rep={role:'mr',email:'rep@example.invalid'};
test('owner only screens; supervisor separate visibility and write intent',()=>{
 for(const p of ['backup','migration','import']){assert(canReadScreen(owner,p));for(const r of [manager,sup,rep])assert(!canReadScreen(r,p));}
 assert(canReadScreen(sup,'orders'));assert(!canWriteScreen(sup,'orders'));assert(!canReadScreen(sup,'settings'));assert(canReadCollection(sup,'products'));assert(!canWriteCollection(sup,'products',{}));assert(!canWriteCollection(sup,'orders',{}));assert(canWriteCollection(sup,'orders',{source:'website'}));
 for(const role of ['mr','rep2','rep3','rep4']){const r={...rep,role};assert(!canReadScreen(r,'stock'));for(const c of ['inventory','inventoryPrivate','inventoryLedger']){assert(!canReadCollection(r,c));assert(!canWriteCollection(r,c,{}));}assert(canReadScreen(r,'orders'));assert(canReadScreen(r,'visits'));}
 assert(canReadCollection(sup,'inventoryPrivate'));assert(!canWriteCollection(sup,'inventoryPrivate',{}));assert(canReadCollection(sup,'financeLedger'));assert(canWriteCollection(sup,'financeLedger',{}));assert(!canWriteCollection({...sup,permissions:{finance:'view'}},'financeLedger',{}));assert(!canReadCollection({...sup,permissions:{finance:'hidden'}},'financeDocuments'));assert(canReadScreen(rep,'finance'));assert(!canReadCollection(rep,'financeAccounts'));assert(!canWriteCollection(rep,'financeAccounts',{}));
 const denied={...sup,permissions:Object.fromEntries(Object.keys(supervisorScreens).map(k=>[k,'hidden']))};for(const c of ['users','entities','orders','sales','inventory','visits','gifts','payroll'])assert(!canReadCollection(denied,c));
 assert.equal(normalizedPermissions({dashboard:'edit'}).dashboard,'view');
});
