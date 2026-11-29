const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const backend=fs.readFileSync('salepro/apps-script/Code.gs','utf8');
function server(){let saved=null,n=0;const snapshot=JSON.stringify({quote:{Title:'JK1'},company:{},totals:{gross:1070,lines:[{Title:'Product',Quantity:1,UnitPrice:1000}]}}),source={id:'approval',QuoteID:'q',Title:'AR-JK1',Status:'approved',ApproverEmail:'boss@example.com',Snapshot:snapshot};const c=vm.createContext({stockEmail:v=>String(v||'').trim().toLowerCase(),LockService:{getScriptLock:()=>({waitLock(){},releaseLock(){}})},retailApprovalRepair(){},_uuid:()=> 'revision-'+(++n),listRows:table=>table==='Quotations'?[{id:'q',SaleEmail:'sale@example.com'}]:table==='RetailReceiptApprovals'?[source]:table==='RetailReceiptLayouts'?(saved?[saved]:[]):[],stockWrite:(table,id,fields)=>{assert.equal(table,'RetailReceiptLayouts');saved={id,...fields};}});vm.runInContext(backend.slice(backend.indexOf('// Receipt presentation layouts')),c);const request={_actor:{email:'sale@example.com'},quoteId:'q',op:'save',revision:'',expectedSnapshot:snapshot,layout:{rows:[{t:'item',name:'Edited product',desc:'Updated detail',qty:1,unit:'ชุด',amount:1070}],note:'Manual note'}};return {c,request,get:()=>saved};}

test('server persists layouts independently and rejects wrong actor, total, revision and changed snapshot',()=>{
 const r=server();assert.throws(()=>r.c.retailReceiptLayout({...r.request,_actor:{email:'other@example.com'}}),/ไม่มีสิทธิ์/);
 assert.throws(()=>r.c.retailReceiptLayout({...r.request,layout:{rows:[{t:'item',amount:1000}],note:''}}),/ตรงกับยอดเอกสาร/);
 assert.throws(()=>r.c.retailReceiptLayout({...r.request,expectedSnapshot:'changed'}),/เอกสารเปลี่ยน/);
 const result=r.c.retailReceiptLayout(r.request);assert.equal(result.revision,'revision-1');assert.match(r.get().Value,/Edited product/);
 assert.throws(()=>r.c.retailReceiptLayout(r.request),/เอกสารเปลี่ยน/);
 const loaded=r.c.retailReceiptLayout({...r.request,op:'get',_actor:{email:'boss@example.com'}});assert.equal(loaded.layout.rows[0].desc,'Updated detail');assert.equal(loaded.source.Snapshot,r.request.expectedSnapshot);
});

function client(){const c=vm.createContext({console,Date,Map,Set,setTimeout,clearTimeout,document:{getElementById:()=>null},window:{addEventListener(){}},escHtml:String,currentUser:{email:'sale@example.com'},companySettings:{},CONFIG:{lists:{quoteItems:'QuoteItems'}}});vm.runInContext(fs.readFileSync('salepro/js/pages/pdf.js','utf8'),c);vm.runInContext(fs.readFileSync('salepro/js/pages/retail-receipt.js','utf8'),c);const q={Title:'JK1',TotalAmount:1070},totals=c.retailReceiptTotals(q,[{Title:'Product',Description:'Original detail',Quantity:1,Unit:'ชิ้น',UnitPrice:1000}]);const source={QuoteID:'q',Title:'AR-JK1',DocumentDate:'2026-11-29',Snapshot:JSON.stringify({quote:q,company:{},totals})};let layout=null,session,writes=0;c.openCDPreview=(kind,copy,s)=>{assert.equal(kind,'retail');assert.equal(copy,'both');session=s;};c._call=async req=>{if(req.op==='get')return {source,layout,revision:writes?'rev'+writes:''};assert.equal(req.action,'retailReceiptLayout');assert.equal(req.expectedSnapshot,source.Snapshot);layout=req.layout;writes++;return {revision:'rev'+writes};};return {c,source,session:()=>session,writes:()=>writes};}

test('manual editor previews both copies, saves and reloads edits, and blocks mismatched totals',async()=>{
 const r=client();await r.c.openRetailReceiptEditor(r.source,'both',true);const s=r.session();assert.equal(s.isDirty(),false);
 s.state.docManual.rows[0].name='Manual product';s.state.docManual.rows[0].desc='Manual detail';s.state.docReferNote.retail='Note';assert.equal(s.isDirty(),true);assert.match(s.build(),/Manual product/);assert.equal((s.build().match(/Manual detail/g)||[]).length,2);
 await s.save();assert.equal(s.isDirty(),false);await r.c.openRetailReceiptEditor(r.source,'both',true);assert.equal(r.session().state.docManual.rows[0].name,'Manual product');
 r.session().state.docManual.rows[0].amount=1000;assert.throws(()=>r.session().buildBoth(),/ยอดรวม/);await assert.rejects(()=>r.session().save(),/ยอดรวม/);assert.equal(r.writes(),1);
 r.c.currentUser={email:'other@example.com'};await assert.rejects(()=>s.save(),/บัญชีเปลี่ยน/);
});

test('shared editor shows receipt options and hides unsupported column and page-break controls',async()=>{
 const r=client();await r.c.openRetailReceiptEditor(r.source);vm.runInContext(fs.readFileSync('salepro/js/pages/saletracker.js','utf8'),r.c);r.c.session=r.session();vm.runInContext("_cdExternal=session;_cdPreview={kind:'retail',copy:'both'};",r.c);
 const html=r.c.renderCDEditor();assert.match(html,/ใบเสร็จรับเงินอย่างย่อ/);assert.match(html,/A4 แนวนอน/);assert.match(html,/Manual/);assert.doesNotMatch(html,/คอลัมน์ตาราง|ขึ้นหน้าใหม่|ใบวางบิล/);
});


test('print blocks overflowing fixed receipt content rather than clipping it',()=>{
 const code=fs.readFileSync('salepro/js/pages/saletracker.js','utf8'),a=code.indexOf('function _cdPrintHTML('),b=code.indexOf('\n',a);
 for(const overflow of [false,true]){let printed=0,closed=0,message='';const w={document:{open(){},write(){},close(){},querySelector:()=>({querySelectorAll:()=>[{scrollHeight:overflow?200:100,clientHeight:100}]})},focus(){},print(){printed++;},close(){closed++;}};
 const c=vm.createContext({window:{open:()=>w},setTimeout:fn=>fn(),toast:m=>message=m});vm.runInContext(code.slice(a,b),c);c._cdPrintHTML('<html></html>');assert.equal(printed,overflow?0:1);assert.equal(closed,overflow?1:0);if(overflow)assert.match(message,/รายละเอียดมากเกินพื้นที่/);
 }
});
