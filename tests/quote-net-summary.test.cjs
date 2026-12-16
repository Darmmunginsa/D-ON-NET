const {test}=require('node:test'),assert=require('node:assert/strict'),{calculate}=require('../salepro/js/quote-net-core.js');
const sample={base:8500,vat:595,grand:9095,cost:5310,purchaseVAT:371.7,credit:371.7,expense:1850,whtRate:3,whtBase:8500};
test('net cash deducts purchase VAT once and keeps withholding separate from profit',()=>{const r=calculate(sample);assert.equal(r.received,8840);assert.equal(r.purchaseCash,5681.7);assert.equal(r.vatPayable,223.3);assert.equal(r.cash,1085);assert.equal(r.profit,1340);assert.equal(r.profit-r.cash,255);});
test('inclusive costs produce identical results to their exclusive equivalent',()=>{assert.deepEqual(calculate({...sample,cost:5681.7,costInclusive:true}),{...calculate(sample),cost:5681.7});});
test('noncreditable VAT remains part of economic cost',()=>{const r=calculate({...sample,credit:0});assert.equal(r.profit,968.3);assert.equal(r.cash,713.3);assert.equal(r.vatPayable,595);});
test('excess input VAT is carried as credit and never treated as cash refund',()=>{const r=calculate({...sample,purchaseVAT:700,credit:700});assert.equal(r.vatCarry,105);assert.equal(r.vatPayable,0);assert.equal(r.profit-r.cash,360);});
test('mixed goods and service quote uses chosen pre VAT withholding base and zero rate works',()=>{assert.equal(calculate({...sample,whtBase:2000}).wht,60);assert.equal(calculate({...sample,whtRate:0}).received,9095);});
