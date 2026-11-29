const {test}=require('node:test'),assert=require('node:assert/strict'),D=require('../tech/dashboard-core.js');
const jobs=[{quoteTitle:'JK15',customer:'บริษัท เอ็ม ออล',job:{status:'assigned',contactName:'คุณเพชร'}},{quoteTitle:'JK16',customer:'ลูกค้า',job:{status:'completed',materials:'APC UPS'}}];
test('live search intersects status and matches all words across fields',()=>{assert.equal(D.filter(jobs,'all','jk15 เพชร').length,1);assert.equal(D.filter(jobs,'completed','apc').length,1);assert.equal(D.filter(jobs,'assigned','APC').length,0);assert.equal(D.filter(jobs,'all','missing').length,0);});
test('summary counts reflect all assigned jobs',()=>assert.deepEqual(D.counts(jobs),{all:2,assigned:1,accepted:0,inprogress:0,completed:1}));
test('card labels escape markup',()=>assert.equal(D.escape('<img>&'), '&lt;img&gt;&amp;'));
