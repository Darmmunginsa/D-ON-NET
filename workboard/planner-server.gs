// Included verbatim in both canonical Apps Script bundles. Do not deploy as an extra .gs file.
function plannerProtected(req) {
  var names=[req.list].concat(Array.isArray(req.lists)?req.lists:[]);
  if(names.some(function(n){return String(n||'').trim().toLowerCase()==='workboardpersonal';}))throw Error('ข้อมูลส่วนตัวต้องใช้เมนูวางแผนของเจ้าของบัญชี');
}
function plannerValidate(input) {
  if(!input||typeof input!=='object'||Array.isArray(input))throw Error('ข้อมูลรายการไม่ถูกต้อง');
  var trim=function(v,max){if(typeof v!=='string'||v.length>max)throw Error('ข้อความยาวเกินกำหนด');return v.trim();};
  var title=trim(input.title,160),note=trim(input.note||'',8000),start=trim(input.start||'',16),end=trim(input.end||'',16);
  if(!title)throw Error('กรอกชื่องานหรือหัวข้อ');
  function validDate(v){if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(v))return false;var d=new Date(v+':00Z');return Number.isFinite(d.getTime())&&d.toISOString().slice(0,16)===v;}
  if(!!start!==!!end||(start&&(!validDate(start)||!validDate(end)||end<=start)))throw Error('ระบุเวลาเริ่มและสิ้นสุดให้ถูกต้อง โดยสิ้นสุดหลังเริ่ม');
  if(['task','note','discussion'].indexOf(input.kind)<0||['todo','doing','done'].indexOf(input.status)<0||['normal','high'].indexOf(input.priority)<0)throw Error('ประเภทหรือสถานะไม่ถูกต้อง');
  var checklist=input.checklist||[];if(!Array.isArray(checklist)||checklist.length>50)throw Error('งานย่อยได้ไม่เกิน 50 รายการ');
  var seen={};checklist=checklist.map(function(c){if(!c||!/^[\w-]{1,80}$/.test(c.id)||seen[c.id]||typeof c.done!=='boolean')throw Error('งานย่อยไม่ถูกต้อง');seen[c.id]=true;var label=trim(c.text,300);if(!label)throw Error('งานย่อยต้องมีข้อความ');return {id:c.id,text:label,done:c.done};});
  if(input.status==='done'&&checklist.some(function(c){return !c.done;}))throw Error('ทำงานย่อยให้ครบก่อนปิดงาน');
  var quoteId=trim(input.quoteId||'',80);if(quoteId&&!listRows('Quotations').some(function(q){return String(q.id)===quoteId;}))throw Error('ไม่พบใบเสนอราคาที่เลือก');
  return {title:title,note:note,start:start,end:end,kind:input.kind,status:input.status,priority:input.priority,quoteId:quoteId,checklist:checklist};
}
function personalPlanner(req) {
  var email=String(req._actor&&req._actor.email||'').trim().toLowerCase();if(!email||!/@dongroups\.com$/.test(email))throw Error('เข้าสู่ระบบก่อนใช้งาน');
  if(req.op==='capabilities')return {ok:true,version:1,privateByOwner:true};
  var lock=LockService.getScriptLock();lock.waitLock(30000);
  try {
    var rows=listRows('WorkboardPersonal'),owned=rows.filter(function(r){return String(r.OwnerEmail).toLowerCase()===email;});
    function result(r){return {id:r.id,revision:Number(r.Revision),updatedAt:r.UpdatedAt,value:JSON.parse(r.Value)};}
    if(req.op==='list')return {ok:true,version:1,items:owned.filter(function(r){return r.Deleted!=='true';}).map(result)};
    if(['save','delete'].indexOf(req.op)<0)throw Error('คำสั่งวางแผนไม่ถูกต้อง');
    if(!/^[\w-]{1,80}$/.test(req.id||''))throw Error('รหัสรายการไม่ถูกต้อง');
    var old=rows.filter(function(r){return String(r.id)===req.id;})[0];
    if(old&&String(old.OwnerEmail).toLowerCase()!==email)throw Error('ไม่พบรายการส่วนตัวนี้');
    if(!Number.isSafeInteger(req.revision)||req.revision<0)throw Error('เวอร์ชันไม่ถูกต้อง');
    if(req.op==='delete'){
      if(!old||old.Deleted==='true')return {ok:true,deleted:true};
      if(Number(old.Revision)!==req.revision)throw Error('รายการเปลี่ยนจากอีกหน้าจอ กรุณาโหลดล่าสุด');
      var sh=_sheet('WorkboardPersonal'),hdr=_ensureCols(sh,[ID_COL,'OwnerEmail','Revision','Value','UpdatedAt','Deleted']),idx=_findRowIndex(sh,req.id);if(idx<2)throw Error('ไม่พบรายการ');
      var tomb={OwnerEmail:email,Revision:String(req.revision+1),Value:'',UpdatedAt:new Date().toISOString(),Deleted:'true'};tomb[ID_COL]=req.id;
      sh.getRange(idx,1,1,hdr.length).setNumberFormat('@').setValues([hdr.map(function(k){return tomb[k]==null?'':tomb[k];})]);return {ok:true,deleted:true};
    }
    if(old&&old.Deleted==='true')throw Error('รายการนี้ถูกลบแล้ว กรุณาโหลดล่าสุด');
    var value=plannerValidate(req.value),serialized=JSON.stringify(value);
    // A lost response can be retried with the same ID/revision without duplicating a task.
    if(old&&Number(old.Revision)===req.revision+1&&old.Value===serialized)return {ok:true,item:result(old),replayed:true};
    if(old?Number(old.Revision)!==req.revision:req.revision!==0)throw Error('รายการเปลี่ยนจากอีกหน้าจอ กรุณาโหลดล่าสุด');
    if(!old&&owned.filter(function(r){return r.Deleted!=='true';}).length>=500)throw Error('เก็บได้ไม่เกิน 500 รายการ กรุณาลบรายการที่ไม่ใช้');
    var sheet=_sheet('WorkboardPersonal'),headers=_ensureCols(sheet,[ID_COL,'OwnerEmail','Revision','Value','UpdatedAt']),rowIndex=old?_findRowIndex(sheet,req.id):sheet.getLastRow()+1;
    var record={OwnerEmail:email,Revision:String(req.revision+1),Value:serialized,UpdatedAt:new Date().toISOString()};record[ID_COL]=req.id;
    sheet.getRange(rowIndex,1,1,headers.length).setNumberFormat('@').setValues([headers.map(function(k){return record[k]==null?'':record[k];})]);
    return {ok:true,item:{id:req.id,revision:req.revision+1,updatedAt:record.UpdatedAt,value:value}};
  }finally{lock.releaseLock();}
}
