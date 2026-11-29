const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
function runtime(){
 const message={textContent:''},workspace={innerHTML:'',querySelector:()=>null,querySelectorAll:()=>[]},photos={innerHTML:'',querySelectorAll(){return [...this.innerHTML.matchAll(/data-report-photo="(\d+)"/g)].map(m=>({dataset:{reportPhoto:m[1]},checked:false}));},insertAdjacentHTML(pos,value){this.innerHTML+=value;}},root={querySelector:()=>null,classList:{remove(){}}},part={textContent:'',removeAttribute(){},value:0},progress={hidden:true,classList:{remove(){},add(){}},querySelector:()=>part};
 const controls={'report-message':message,'report-workspace':workspace,'sr-report-photo-options':photos,'tech-report-modal':root,'sr-progress':progress};
 const c=vm.createContext({console,Date,Intl,Map,Set,setTimeout:()=>1,clearTimeout(){},document:{getElementById:id=>controls[id]||null,querySelector:()=>null},window:{},confirm:()=>true,currentUser:{email:'tech@example.com'},_driveThumb:url=>url,toast(){}});
 vm.runInContext(fs.readFileSync('shared/donnet-report.js','utf8'),c);const tech=fs.readFileSync('tech/index.html','utf8');vm.runInContext(tech.slice(tech.indexOf('function jobPhotoUrls('),tech.indexOf('function jobPhotoGroups(')),c);
 let source=fs.readFileSync('tech/reports.js','utf8');source=source.replace('return {open,close,toggleReference,','return {_test:{set:v=>{item=v.item;report=v.report||null;meta=v.meta||null;reports=v.reports||[];equipment=v.equipment||[];dirty=false;busy=false;},get:()=>({report,meta,dirty}),prepareServiceDrafts,createLocalReport,setReportSerial,renderReportPhotos,reportPhotoCandidates},open,close,toggleReference,');vm.runInContext(source,c);const api=vm.runInContext('TechReports',c),item={q:{id:'q'},quoteTitle:'JK1',customer:'Client',ds:{},job:{id:'j',techName:'Tech',completionPhotos:['https://example.com/general.jpg','https://example.com/a.jpg','https://example.com/b.jpg'],completionPhotoGroups:[{url:'https://example.com/a.jpg',serial:'SN001'},{url:'https://example.com/b.jpg',serial:'SN002'}]}};return {c,api,item,message,workspace,photos};
}

test('General Job Sheet lists photos from all serial groups and changing serial preserves selected images',()=>{
 const r=runtime();r.api._test.set({item:r.item});r.api._test.createLocalReport('general');assert.equal(r.api._test.reportPhotoCandidates(r.item.job).length,3);assert.equal((r.photos.innerHTML.match(/data-report-photo=/g)||[]).length,3);assert.match(r.photos.innerHTML,/<img/);
 r.api._test.get().report.photos=['https://example.com/a.jpg'];r.api._test.setReportSerial('SN002');assert.equal(r.api._test.get().report.photos.length,1);
 r.api._test.createLocalReport('service');r.api._test.setReportSerial('SN002');assert.deepEqual(Array.from(r.api._test.reportPhotoCandidates(r.item.job)),['https://example.com/b.jpg']);
});

test('zero new drafts with no usable serial keeps the editable unsaved service form',async()=>{
 const r=runtime();r.api._test.set({item:r.item});r.c._call=async req=>req.op==='prepareServiceDrafts'?{created:[],existing:[],remaining:0,skipped:2}:{reports:[],equipment:[]};await r.api._test.prepareServiceDrafts();
 const state=r.api._test.get();assert.equal(state.report.type,'service');assert.equal(state.meta,null);assert.equal(state.dirty,true);assert.match(r.message.textContent,/ยังไม่ได้บันทึก/);assert.doesNotMatch(r.message.textContent,/เก็บไว้แล้ว/);assert.match(r.workspace.innerHTML,/report-save/);
});

for(const status of ['draft','signed'])test('zero new drafts opens existing '+status+' report with truthful status',async()=>{
 const r=runtime(),meta={id:'existing',type:'service',status,serial:'SN001'},report=r.c.DonnetReport.create('service',{customer:'Client',date:'2026-11-29',serial:'SN001'});r.api._test.set({item:r.item});
 r.c._call=async req=>req.op==='prepareServiceDrafts'?{created:[],existing:['existing'],remaining:0}:req.op==='list'?{reports:[meta],equipment:[]}:{meta,report};await r.api._test.prepareServiceDrafts();assert.equal(r.api._test.get().meta.id,'existing');assert.equal(r.api._test.get().dirty,false);assert.doesNotMatch(r.message.textContent,/สร้าง Draft ใหม่ 0/);assert.match(r.message.textContent,status==='draft'?/เปิด Draft เดิม/:/ลงนามแล้ว/);
});

test('no-progress batch response stops instead of repeatedly creating or clearing reports',async()=>{
 const r=runtime();r.api._test.set({item:r.item});let calls=0;r.c._call=async()=>{calls++;return {created:[],existing:[],remaining:1};};await r.api._test.prepareServiceDrafts();assert.equal(calls,1);assert.ok(r.api._test.get().report);assert.match(r.message.textContent,/แบบฟอร์มยังอยู่/);
});


test('typing partial or corrected service serial retains chosen photos and uses general photos until a group matches',()=>{
 const r=runtime();r.api._test.set({item:r.item});r.api._test.createLocalReport('service');
 r.api._test.get().report.photos=['https://example.com/general.jpg'];
 for(const value of ['S','SN','SN00','SN001','TYPO','']){r.api._test.setReportSerial(value);assert.equal(r.api._test.get().report.photos[0],'https://example.com/general.jpg');assert.ok(r.photos.innerHTML.includes('checked'));}
 r.api._test.setReportSerial('SN001');assert.deepEqual(Array.from(r.api._test.reportPhotoCandidates(r.item.job)),['https://example.com/a.jpg']);
 r.api._test.setReportSerial('UNKNOWN');assert.deepEqual(Array.from(r.api._test.reportPhotoCandidates(r.item.job)),['https://example.com/general.jpg']);
});
