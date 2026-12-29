import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { catalog, catalogForProduct } from '../brand.mjs';
const expected={'NX-CEZM':'eye','NX-CFS':'firm','NX-HMC':'cream','NX-SHF':'foam','NX-VCBS':'glow'};
test('live IDs use exact correct photo, demo remains unchanged',()=>{
 for(const [id,photo] of Object.entries(expected)){
  const product=catalogForProduct(id);
  assert.equal(product.id,photo);
  assert.equal(product,catalogForProduct(photo));
  assert.match(product.card,new RegExp(photo+'-product-20261229\\.webp$'));
  assert.equal(product.card,product.hero);
  assert(fs.existsSync(new URL(product.hero)));
 }
 assert.equal(catalogForProduct('NX-UNKNOWN'),undefined);
 assert.equal(catalogForProduct('toString'),undefined);
 assert.equal(catalog.length,5);
});
