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
  var clientboard={},extra=input.clientboard||{};
  ['ListID','Order'].forEach(function(k){if(extra[k]!=null){if(!Number.isFinite(extra[k])||Math.abs(extra[k])>1000000000||(k==='ListID'&&(!Number.isInteger(extra[k])||extra[k]<1||extra[k]>1000000000)))throw Error('ลำดับคอลัมน์ไม่ถูกต้อง');clientboard[k]=extra[k];}});
  if(extra.BarColor!=null){if(extra.BarColor!==''&&!/^#[0-9a-f]{6}$/i.test(extra.BarColor))throw Error('สีไม่ถูกต้อง');clientboard.BarColor=extra.BarColor;}
  ['Flow','Checklist','Activity','Brief','Comments','Config','Description','Labels','Priority','Status','CardType','Cover','LinkedCards','Solution','Members','ClosedAt','ClosedDate','CreatedByEmail','DateFields'].forEach(function(k){if(extra[k]!=null){if(typeof extra[k]!=='string'||extra[k].length>24000)throw Error('รายละเอียด Timeline ยาวเกินกำหนด');if(['Flow','Checklist','Activity','Comments','Config','Solution','DateFields'].indexOf(k)>=0&&extra[k]!=='')JSON.parse(extra[k]);clientboard[k]=extra[k];}});
  if(extra.Archived!=null){if(typeof extra.Archived!=='boolean')throw Error('สถานะเก็บถาวรไม่ถูกต้อง');clientboard.Archived=extra.Archived;}
  if(clientboard.Config){var cfg=JSON.parse(clientboard.Config),listIds={};if(!cfg||!Array.isArray(cfg.lists)||cfg.lists.length<1||cfg.lists.length>30)throw Error('คอลัมน์ต้องมี 1–30 คอลัมน์');if(cfg.title!=null&&(typeof cfg.title!=='string'||!cfg.title.trim()||cfg.title.length>120))throw Error('ชื่อ Board ไม่ถูกต้อง');cfg.lists.forEach(function(l){if(!Number.isSafeInteger(l.id)||l.id<1||l.id>1000000000||listIds[l.id]||typeof l.Title!=='string'||!l.Title.trim()||l.Title.length>120||!Number.isFinite(l.Order)||Math.abs(l.Order)>1000000000)throw Error('ข้อมูลคอลัมน์ไม่ถูกต้อง');listIds[l.id]=true;});}
  return {title:title,note:note,start:start,end:end,kind:input.kind,status:input.status,priority:input.priority,quoteId:quoteId,checklist:checklist,clientboard:clientboard};
}
function personalPlanner(req) {
  var email=String(req._actor&&req._actor.email||'').trim().toLowerCase();if(!email||!/@dongroups\.com$/.test(email))throw Error('เข้าสู่ระบบก่อนใช้งาน');
  if(req.op==='capabilities')return {ok:true,version:1,clientboardVersion:2,boardVersion:1,scheduleVersion:1,personalBoardsVersion:1,systemColumnsVersion:1,privateByOwner:true};
  var lock=LockService.getScriptLock();lock.waitLock(30000);
  try {
    if(req.op==='schedule')return plannerSchedule(req,email);
    var rows=listRows('WorkboardPersonal'),owned=rows.filter(function(r){return String(r.OwnerEmail).toLowerCase()===email;});
    function result(r){return {id:r.id,revision:Number(r.Revision),updatedAt:r.UpdatedAt,value:JSON.parse(r.Value)};}
    if(req.op==='list')return {ok:true,version:1,clientboardVersion:2,boardVersion:1,scheduleVersion:1,personalBoardsVersion:1,systemColumnsVersion:1,items:owned.filter(function(r){return r.Deleted!=='true';}).map(result)};
    if(['save','delete','upload','removeAttachment','removeComment','moveTask','linkCards','boardState'].indexOf(req.op)<0)throw Error('คำสั่งวางแผนไม่ถูกต้อง');
    if(!/^[\w-]{1,80}$/.test(req.id||''))throw Error('รหัสรายการไม่ถูกต้อง');
    var old=rows.filter(function(r){return String(r.id)===req.id;})[0];
    if(old&&String(old.OwnerEmail).toLowerCase()!==email)throw Error('ไม่พบรายการส่วนตัวนี้');
    if(!Number.isSafeInteger(req.revision)||req.revision<0)throw Error('เวอร์ชันไม่ถูกต้อง');
    if(req.op==='boardState')return plannerBoardState(req,old,owned,email);
    if(old&&old.Deleted!=='true'){var boardMeta=plannerBoardMeta(JSON.parse(old.Value));if(boardMeta&&boardMeta.kind==='personal-board-v1'&&req.op!=='save')throw Error('ใช้เมนู Board เพื่อเก็บถาวรหรือลบ');plannerBoardAccess(JSON.parse(old.Value),owned);}
    if(req.op==='moveTask')return plannerMoveTask(req,old,rows,email);
    if(req.op==='linkCards')return plannerLinkCards(req,old,rows,email);
    if(['upload','removeAttachment','removeComment'].indexOf(req.op)>=0)return plannerAttachment(req,old,email);
    if(req.op==='delete'){
      if(!old||old.Deleted==='true')return {ok:true,deleted:true};
      if(Number(old.Revision)!==req.revision)throw Error('รายการเปลี่ยนจากอีกหน้าจอ กรุณาโหลดล่าสุด');
      (JSON.parse(old.Value).attachments||[]).forEach(function(f){DriveApp.getFileById(f.fileId).setTrashed(true);});
      var sh=_sheet('WorkboardPersonal'),hdr=_ensureCols(sh,[ID_COL,'OwnerEmail','Revision','Value','UpdatedAt','Deleted']),idx=_findRowIndex(sh,req.id);if(idx<2)throw Error('ไม่พบรายการ');
      var tomb={OwnerEmail:email,Revision:String(req.revision+1),Value:'',UpdatedAt:new Date().toISOString(),Deleted:'true'};tomb[ID_COL]=req.id;
      sh.getRange(idx,1,1,hdr.length).setNumberFormat('@').setValues([hdr.map(function(k){return tomb[k]==null?'':tomb[k];})]);return {ok:true,deleted:true};
    }
    if(old&&old.Deleted==='true')throw Error('รายการนี้ถูกลบแล้ว กรุณาโหลดล่าสุด');
    var value=plannerValidate(req.value),previous=old?JSON.parse(old.Value):{};
    if(req.value.clientboard==null&&previous.clientboard)value.clientboard=previous.clientboard;
    plannerBoardCheck(value,previous,owned,req.id);
    value.attachments=previous.attachments||[];if(value.status==='done'&&previous.status!=='done')value.clientboard.ClosedDate=new Date().toISOString();if(value.status!=='done'&&previous.status==='done')value.clientboard.ClosedDate='';
    var configs=owned.filter(function(r){if(r.Deleted==='true')return false;try{return !!JSON.parse(r.Value).clientboard.Config;}catch(_){return false;}});
    if(value.clientboard.Config){
      if(configs.some(function(r){return r.id!==req.id;}))throw Error('การตั้งค่า Board เปลี่ยนจากอีกหน้าจอ กรุณาโหลดล่าสุด');
      var listIds=JSON.parse(value.clientboard.Config).lists.map(function(l){return l.id;});
      if(owned.some(function(r){if(r.id===req.id||r.Deleted==='true')return false;var v=JSON.parse(r.Value);if(v.clientboard&&v.clientboard.Config)return false;var id=v.clientboard&&v.clientboard.ListID||({note:2,discussion:3}[v.kind]||1);return listIds.indexOf(id)<0;}))throw Error('ยังมีการ์ดในคอลัมน์ที่จะลบ กรุณาโหลดล่าสุดและย้ายการ์ดก่อน');
    }else{
      var available=configs.length?JSON.parse(JSON.parse(configs[0].Value).clientboard.Config).lists.map(function(l){return l.id;}):[1,2,3];
      if(value.clientboard.ListID!=null&&available.indexOf(value.clientboard.ListID)<0)throw Error('คอลัมน์นี้ถูกลบแล้ว กรุณาโหลดล่าสุด');
      if(value.clientboard.ListID==null&&available.indexOf(({note:2,discussion:3}[value.kind]||1))<0)value.clientboard.ListID=available[0];
    }
    var serialized=JSON.stringify(value);if(serialized.length>45000)throw Error('รายละเอียดรายการยาวเกินกำหนด กรุณาแบ่งเป็นหลายการ์ด');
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
function plannerMoveTask(req,from,rows,email){
  var to=rows.filter(function(r){return r.id===req.toId;})[0];
  if(!from||!to||from.id===to.id||from.Deleted==='true'||to.Deleted==='true'||String(to.OwnerEmail).toLowerCase()!==email)throw Error('ไม่พบการ์ดส่วนตัวต้นทางหรือปลายทาง');
  plannerBoardAccess(JSON.parse(to.Value),rows.filter(function(r){return String(r.OwnerEmail).toLowerCase()===email;}),true);
  var a=JSON.parse(from.Value),b=JSON.parse(to.Value),task=a.checklist.filter(function(t){return t.id===req.taskId;})[0],already=b.checklist.some(function(t){return t.id===req.taskId;});
  function result(r,v){return {id:r.id,revision:Number(r.Revision),updatedAt:r.UpdatedAt,value:v};}
  if(!task&&already)return {ok:true,replayed:true,items:[result(from,a),result(to,b)]};
  if(Number(from.Revision)!==req.revision||Number(to.Revision)!==req.toRevision)throw Error('รายการเปลี่ยนจากอีกหน้าจอ กรุณาโหลดล่าสุด');
  if(!task||already||a.status==='done'||b.status==='done'||b.checklist.length>=50)throw Error('ย้ายงานย่อยนี้ไม่ได้');
  var changes=req.changes||{};Object.keys(changes).forEach(function(k){if(['start','due'].indexOf(k)<0||typeof changes[k]!=='string'||changes[k].length>32||(changes[k]&&!Number.isFinite(new Date(changes[k]).getTime())))throw Error('ช่วงเวลางานย่อยไม่ถูกต้อง');});
  var ax=a.clientboard||{},bx=b.clientboard||{},rawA=JSON.parse(ax.Checklist||'[]'),rawB=JSON.parse(bx.Checklist||'[]'),detail=rawA.filter(function(t){return String(t.id)===req.taskId;})[0]||task;
  detail=Object.assign({},detail,changes,{id:task.id,text:task.text,done:task.done});delete detail.fromNote;
  a.checklist=a.checklist.filter(function(t){return t.id!==req.taskId;});b.checklist.push(task);ax.Checklist=JSON.stringify(rawA.filter(function(t){return String(t.id)!==req.taskId;}));bx.Checklist=JSON.stringify(rawB.concat(detail));var log={at:new Date().toISOString(),by:email,type:'task-move',text:'ย้ายงานย่อย '+task.text+' จาก '+a.title+' ไป '+b.title};[ax,bx].forEach(function(cb){var history=JSON.parse(cb.Activity||'[]');history.push(log);cb.Activity=JSON.stringify(history.slice(-50));});a.clientboard=ax;b.clientboard=bx;
  var sh=_sheet('WorkboardPersonal'),hdr=_headers(sh),ai=_findRowIndex(sh,from.id),bi=_findRowIndex(sh,to.id),first=Math.min(ai,bi),last=Math.max(ai,bi),matrix=sh.getRange(first,1,last-first+1,hdr.length).getValues(),updated=new Date().toISOString(),out=[];
  [[from,a,ai],[to,b,bi]].forEach(function(pair){var row=pair[0],value=pair[1],serialized=JSON.stringify(value);if(serialized.length>45000)throw Error('รายละเอียดการ์ดยาวเกินกำหนด');var record={OwnerEmail:email,Revision:String(Number(row.Revision)+1),Value:serialized,UpdatedAt:updated};record[ID_COL]=row.id;matrix[pair[2]-first]=hdr.map(function(k){return record[k]==null?'':record[k];});out.push({id:row.id,revision:Number(record.Revision),updatedAt:updated,value:value});});
  sh.getRange(first,1,last-first+1,hdr.length).setNumberFormat('@').setValues(matrix);return {ok:true,items:out};
}
function plannerAttachment(req,old,email){
  if(!old||old.Deleted==='true')throw Error('ไม่พบรายการส่วนตัวนี้');
  var value=JSON.parse(old.Value),files=value.attachments||[],existing=files.filter(function(f){return f.id===req.uploadId;})[0];
  if(req.op==='removeComment'){
    if(!/^[\w-]{1,80}$/.test(String(req.commentId||'')))throw Error('รหัสความคิดเห็นไม่ถูกต้อง');
    if(!JSON.parse(value.clientboard&&value.clientboard.Comments||'[]').some(function(c){return String(c.id)===String(req.commentId);}))return {ok:true,item:{id:old.id,revision:Number(old.Revision),updatedAt:old.UpdatedAt,value:value}};
  }
  if(req.op==='upload'&&existing)return {ok:true,item:{id:old.id,revision:Number(old.Revision),updatedAt:old.UpdatedAt,value:value},file:existing};
  if(req.op==='removeAttachment'&&!files.some(function(f){return f.id===req.fileId;}))return {ok:true,item:{id:old.id,revision:Number(old.Revision),updatedAt:old.UpdatedAt,value:value}};
  if(Number(old.Revision)!==req.revision)throw Error('รายการเปลี่ยนจากอีกหน้าจอ กรุณาโหลดล่าสุด');
  var created=null;
  try{
    if(req.op==='removeComment'){
      var comments=JSON.parse(value.clientboard&&value.clientboard.Comments||'[]');
      files.filter(function(f){return String(f.commentId)===String(req.commentId);}).forEach(function(f){DriveApp.getFileById(f.fileId).setTrashed(true);});
      value.attachments=files.filter(function(f){return String(f.commentId)!==String(req.commentId);});value.clientboard=value.clientboard||{};value.clientboard.Comments=JSON.stringify(comments.filter(function(c){return String(c.id)!==String(req.commentId);}));
    }else if(req.op==='upload'){
      if(files.length>=20||!/^[\w-]{1,80}$/.test(req.uploadId||''))throw Error('แนบได้ไม่เกิน 20 ไฟล์');
      if(typeof req.fileName!=='string'||!req.fileName.trim()||req.fileName.length>180||typeof req.base64!=='string'||req.base64.length>11000000||!/^[-A-Za-z0-9+/]*={0,2}$/.test(req.base64))throw Error('ไฟล์ไม่ถูกต้องหรือใหญ่เกิน 8 MB');
      var bytes=Utilities.base64Decode(req.base64);if(bytes.length===0||bytes.length>8*1024*1024)throw Error('ไฟล์ต้องมีขนาดไม่เกิน 8 MB');
      var props=PropertiesService.getScriptProperties(),folderId=props.getProperty('PLANNER_PRIVATE_FOLDER_ID'),folder;
      if(folderId)folder=DriveApp.getFolderById(folderId);else{folder=DriveApp.createFolder('D On Net · Private Planner');props.setProperty('PLANNER_PRIVATE_FOLDER_ID',folder.getId());}
      var displayName=req.fileName,counter=2;while(files.some(function(f){return f.name===displayName;})){displayName=req.fileName.replace(/(\.[^.]+)?$/,function(ext){return ' ('+(counter++)+')'+ext;});}created=folder.createFile(Utilities.newBlob(bytes,req.mimeType||'application/octet-stream',displayName));created.addViewer(email);
      if(req.commentId!=null&&!JSON.parse(value.clientboard&&value.clientboard.Comments||'[]').some(function(c){return String(c.id)===String(req.commentId);}))throw Error('ไม่พบความคิดเห็น');
      existing={id:req.uploadId,fileId:created.getId(),name:displayName,url:created.getUrl(),at:new Date().toISOString()};if(req.commentId!=null)existing.commentId=String(req.commentId);value.attachments=files.concat(existing);
    }else{var file=files.filter(function(f){return f.id===req.fileId;})[0];DriveApp.getFileById(file.fileId).setTrashed(true);value.attachments=files.filter(function(f){return f.id!==req.fileId;});}
    value.clientboard=value.clientboard||{};var history=JSON.parse(value.clientboard.Activity||'[]');history.push({at:new Date().toISOString(),by:email,type:req.op==='upload'?'file-upload':'file-delete',text:req.op==='upload'?'แนบไฟล์ '+existing.name:'ลบไฟล์แนบ'});value.clientboard.Activity=JSON.stringify(history.slice(-50));var serialized=JSON.stringify(value);if(serialized.length>45000)throw Error('รายละเอียดรายการยาวเกินกำหนด');
    var sh=_sheet('WorkboardPersonal'),hdr=_ensureCols(sh,[ID_COL,'OwnerEmail','Revision','Value','UpdatedAt']),idx=_findRowIndex(sh,old.id),record={OwnerEmail:email,Revision:String(Number(old.Revision)+1),Value:serialized,UpdatedAt:new Date().toISOString()};record[ID_COL]=old.id;
    sh.getRange(idx,1,1,hdr.length).setNumberFormat('@').setValues([hdr.map(function(k){return record[k]==null?'':record[k];})]);
    return {ok:true,item:{id:old.id,revision:Number(record.Revision),updatedAt:record.UpdatedAt,value:value},file:existing};
  }catch(error){if(created)try{created.setTrashed(true);}catch(_){}throw error;}
}
function plannerLinkCards(req,from,rows,email){
  var to=rows.filter(function(r){return r.id===req.toId;})[0];
  if(!from||!to||from.id===to.id||from.Deleted==='true'||to.Deleted==='true'||String(to.OwnerEmail).toLowerCase()!==email)throw Error('ไม่พบการ์ดส่วนตัว');
  if(!Number.isSafeInteger(req.fromNumber)||!Number.isSafeInteger(req.toNumber)||req.fromNumber<1||req.toNumber<1||req.fromNumber>1000000000||req.toNumber>1000000000)throw Error('รหัสการ์ดไม่ถูกต้อง');
  var a=JSON.parse(from.Value),b=JSON.parse(to.Value);a.clientboard=a.clientboard||{};b.clientboard=b.clientboard||{};
  var ids=function(v){return String(v||'').split(',').map(Number).filter(function(n){return Number.isSafeInteger(n)&&n>0;});},ai=ids(a.clientboard.LinkedCards),bi=ids(b.clientboard.LinkedCards);
  function result(r,v){return {id:r.id,revision:Number(r.Revision),updatedAt:r.UpdatedAt,value:v};}
  if(req.remove?ai.indexOf(req.toNumber)<0&&bi.indexOf(req.fromNumber)<0:ai.indexOf(req.toNumber)>=0&&bi.indexOf(req.fromNumber)>=0)return {ok:true,replayed:true,items:[result(from,a),result(to,b)]};
  if(Number(from.Revision)!==req.revision||Number(to.Revision)!==req.toRevision)throw Error('รายการเปลี่ยนจากอีกหน้าจอ กรุณาโหลดล่าสุด');
  a.clientboard.LinkedCards=(req.remove?ai.filter(function(n){return n!==req.toNumber;}):Array.from(new Set(ai.concat(req.toNumber)))).join(',');
  b.clientboard.LinkedCards=(req.remove?bi.filter(function(n){return n!==req.fromNumber;}):Array.from(new Set(bi.concat(req.fromNumber)))).join(',');
  var sh=_sheet('WorkboardPersonal'),hdr=_headers(sh),ar=_findRowIndex(sh,from.id),br=_findRowIndex(sh,to.id),first=Math.min(ar,br),last=Math.max(ar,br),matrix=sh.getRange(first,1,last-first+1,hdr.length).getValues(),updated=new Date().toISOString(),out=[];
  [[from,a,ar],[to,b,br]].forEach(function(pair){var record={OwnerEmail:email,Revision:String(Number(pair[0].Revision)+1),Value:JSON.stringify(pair[1]),UpdatedAt:updated};if(record.Value.length>45000)throw Error('รายละเอียดการ์ดยาวเกินกำหนด');record[ID_COL]=pair[0].id;matrix[pair[2]-first]=hdr.map(function(k){return record[k]==null?'':record[k];});out.push({id:pair[0].id,revision:Number(record.Revision),updatedAt:updated,value:pair[1]});});
  sh.getRange(first,1,last-first+1,hdr.length).setNumberFormat('@').setValues(matrix);return {ok:true,items:out};
}
// Called only under personalPlanner's script lock. Writes one source row, never amounts/statuses.
function plannerSchedule(req,email){
  var t=req.target||{},start=req.start,end=req.end;
  function valid(v){return typeof v==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(v)&&Number.isFinite(Date.parse(v+':00Z'))&&new Date(v+':00Z').toISOString().slice(0,16)===v;}
  if(!valid(start)||!valid(end)||end<start||(Date.parse(end+':00Z')-Date.parse(start+':00Z'))>366*86400000)throw Error('ระบุช่วงวันที่ถูกต้อง ไม่เกิน 366 วัน');
  if(typeof t.expected!=='string'||t.expected.length>45000)throw Error('กรุณาโหลดข้อมูลต้นทางล่าสุด');
  var settings=listRows('Settings'),role=settings.find(function(r){return r.Title==='Role_'+email||r.Title==='Role_'+email.split('@')[0];}),admin=email==='admin@dongroups.com'||String(role&&role.Value||'').trim().toLowerCase()==='admin';
  var q=null,ds=null,row=null,raw=null,data=null,name='Settings',fields=null,kind=t.kind;
  function owner(v){return email===String(v||'').trim().toLowerCase();}
  function quote(id){var q=listRows('Quotations').find(function(r){return String(r.id)===String(id);});if(!q||/cancelled|canceled|rejected|lost/i.test(q.Status||''))throw Error('ไม่พบงานหรือถูกยกเลิก');return q;}
  function item(arr){if(!Number.isSafeInteger(t.index)||t.index<0||!Array.isArray(arr)||!arr[t.index])throw Error('ไม่พบรายการนัด');return arr[t.index];}
  if(['job','payment','expiry'].indexOf(kind)>=0){
    q=quote(t.quoteId);row=settings.find(function(r){return r.Title==='DealStatus_'+q.id;});ds=JSON.parse(row?row.Value:q.DealStatus||'{}');data=ds;
    raw=kind==='job'?item(ds.techJobs):kind==='expiry'?item(ds.expiries):{due:q.PaymentDueDate||ds.paymentDueDate||''};
    if(!admin&&!owner(q.SaleEmail)&&!(kind==='job'&&owner(raw.techEmail)))throw Error('เฉพาะเจ้าของงาน ช่างที่ได้รับมอบหมาย หรือ Admin');
    if(kind==='payment'&&String(q.PaymentDueDate||'').trim()){name='Quotations';row=q;data=null;}
  }else if(kind==='queue'||kind==='appointment'){
    row=settings.find(function(r){return String(r.id)===String(t.id)&&String(r.Title||'').indexOf(kind==='queue'?'QueueAppointment_v1_':'PersonalEvent_v1_')===0;});if(!row)throw Error('ไม่พบนัดหมาย');raw=data=JSON.parse(row.Value||'{}');
    if(kind==='queue'){q=quote(raw.quoteId);if(!admin&&!owner(q.SaleEmail))throw Error('เฉพาะเจ้าของงานหรือ Admin');}else if(!admin&&!owner(raw.owner))throw Error('เฉพาะเจ้าของนัดหมายหรือ Admin');
  }else if(kind==='service'){
    name='Contracts';row=listRows(name).find(function(r){return String(r.id)===String(t.id);});if(!row)throw Error('ไม่พบสัญญา');data=JSON.parse(row.Value||'{}');raw=item(data.serviceAgreement&&data.serviceAgreement.visits);
    var links=Array.isArray(data.quoteId)?data.quoteId:String(data.quoteId||'').split(',');var own=links.some(function(id){var linked=listRows('Quotations').find(function(r){return String(r.id)===String(id).trim();});return linked&&owner(linked.SaleEmail);});
    if(!admin&&!owner(data.coordinator)&&!owner(raw.techEmail)&&!own)throw Error('เฉพาะผู้รับผิดชอบสัญญาหรือ Admin');if(/cancelled|canceled/i.test(data.status||''))throw Error('สัญญาถูกยกเลิก');
  }else throw Error('รายการนี้แก้ช่วงเวลาจาก Timeline ไม่ได้');
  if(raw.status==='completed'||raw.status==='cancelled'||raw.renewed===true||kind==='job'&&(ds&&ds.closed===true||q&&String(q.Status).toLowerCase()==='closed'))throw Error('งานปิดหรือเสร็จแล้ว คงประวัติเดิมไว้');
  if((kind==='payment'||kind==='expiry')&&start.slice(0,10)!==end.slice(0,10))throw Error('กำหนดชำระและหมดอายุเป็นวันเดียว กรุณาลากย้ายทั้งแท่ง');
  if(kind==='payment'){var payments=listRows('Payments').filter(function(p){return String(p.QuoteID)===String(q.id);}),settled=payments.length?payments.reduce(function(n,p){return n+Number(p.AmountPaid||0);},0):Number(q.PaidAmount||0);if(Number(q.TotalAmount||0)-settled<=.009)throw Error('รับชำระครบแล้ว คงประวัติเดิมไว้');}
  var before=JSON.stringify(raw),same=kind==='payment'?raw.due===start.slice(0,10):kind==='expiry'?raw.expiryDate===start.slice(0,10):kind==='appointment'?raw.date===start.slice(0,10)&&String(raw.time||'')===start.slice(11)&&raw.timelineEnd===end:raw[kind==='service'?'plannedDate':'scheduledAt']===start&&raw.timelineEnd===end;
  if(same)return {ok:true,replayed:true};
  if(before!==t.expected)throw Error('นัดถูกแก้จากอีกหน้าจอ กรุณาโหลดล่าสุดก่อนย้าย');
  if(kind==='payment'){if(data)data.paymentDueDate=start.slice(0,10);else fields={PaymentDueDate:start.slice(0,10)};}
  else if(kind==='expiry')raw.expiryDate=start.slice(0,10);
  else {if(kind==='appointment'){raw.date=start.slice(0,10);raw.time=!raw.time&&start.slice(11)==='00:00'?'':start.slice(11);}else raw[kind==='service'?'plannedDate':'scheduledAt']=start;raw.timelineEnd=end;}
  var audit={at:new Date().toISOString(),by:email,action:'timelineSchedule',kind:kind,start:start,end:end};
  if(data){if(ds){ds.notes=ds.notes||[];ds.notes.push({id:_uuid(),ts:audit.at,user:email,type:'timeline',text:'Timeline: เปลี่ยนช่วงแผน '+kind+' → '+start+' – '+end});}else{data.timelineHistory=(data.timelineHistory||[]).concat(audit).slice(-50);}fields={Value:JSON.stringify(data)};if(fields.Value.length>45000)throw Error('ข้อมูลต้นทางยาวเกินกำหนด');}
  if(!row){srWrite('DealStatus_'+q.id,data);return {ok:true};}
  var sh=_sheet(name),hdr=_ensureCols(sh,Object.keys(fields)),at=_findRowIndex(sh,row.id);if(at<0)throw Error('ไม่พบแถวต้นทาง');var range=sh.getRange(at,1,1,hdr.length),values=range.getValues()[0];Object.keys(fields).forEach(function(k){values[hdr.indexOf(k)]=String(fields[k]);});range.setNumberFormat('@').setValues([values]);return {ok:true};
}
function plannerBoardMeta(value){try{var m=JSON.parse(value.clientboard&&value.clientboard.Brief||'null');return m&&['personal-board-v1','board-card-v1','source-plan-v1'].indexOf(m.kind)>=0?m:null;}catch(_){return null;}}
function plannerBoardValidate(m){
  if(m.systemExtension!=null&&typeof m.systemExtension!=='boolean')throw Error('ชนิดคอลัมน์ไม่ถูกต้อง');
  if(m.kind!=='personal-board-v1'||typeof m.title!=='string'||!m.title.trim()||m.title.length>120||typeof m.description!=='string'||m.description.length>2000||!/^#[0-9a-f]{6}$/i.test(m.color)||['active','archived','deleted'].indexOf(m.state)<0||typeof m.favorite!=='boolean'||!Array.isArray(m.lists)||m.lists.length<1||m.lists.length>30)throw Error('ข้อมูล Board ไม่ถูกต้อง');
  var ids={};m.lists.forEach(function(l){if(!Number.isSafeInteger(l.id)||l.id<1||l.id>1000000000||ids[l.id]||typeof l.Title!=='string'||!l.Title.trim()||l.Title.length>120||!Number.isFinite(l.Order)||Math.abs(l.Order)>1000000000)throw Error('คอลัมน์ Board ไม่ถูกต้อง');ids[l.id]=true;});return m;
}
function plannerBoardAccess(value,owned,cardOnly){var m=plannerBoardMeta(value);if(cardOnly&&m&&m.kind==='personal-board-v1')throw Error('เลือกการ์ด ไม่ใช่การตั้งค่า Board');if(m&&m.kind==='source-plan-v1'&&Number(m.group)>=1001){var ext=owned.find(function(r){if(r.Deleted==='true')return false;return plannerBoardMeta(JSON.parse(r.Value))?.systemExtension===true;}),x=ext&&plannerBoardMeta(JSON.parse(ext.Value));if(!x||x.state!=='active'||!x.lists.some(function(l){return l.id===m.group;}))throw Error('คอลัมน์ส่วนตัวถูกลบแล้ว กรุณาโหลดล่าสุด');}if(!m||m.kind!=='board-card-v1')return;if(typeof m.boardId!=='string'||m.boardId==='salepro'||!Number.isSafeInteger(m.columnId))throw Error('ข้อมูล Board ของการ์ดไม่ถูกต้อง');var board=owned.find(function(r){return r.id===m.boardId&&r.Deleted!=='true';}),b=board&&plannerBoardMeta(JSON.parse(board.Value));if(!b||b.kind!=='personal-board-v1'||b.state!=='active')throw Error('Board ถูกเก็บถาวรหรือลบ กรุณาโหลดล่าสุด');if(!b.lists.some(function(l){return l.id===m.columnId;}))throw Error('คอลัมน์ถูกลบแล้ว กรุณาโหลดล่าสุด');}
function plannerBoardCheck(value,previous,owned,id){
  var m=plannerBoardMeta(value),old=plannerBoardMeta(previous||{});
  if(old&&old.kind==='personal-board-v1'&&(!m||m.kind!=='personal-board-v1'))throw Error('เปลี่ยนชนิด Board ไม่ได้');
  if(m&&m.kind==='personal-board-v1'){
    if(id==='salepro')throw Error('Board ระบบแก้ไขหรือลบไม่ได้');plannerBoardValidate(m);if(old&&!!old.systemExtension!==!!m.systemExtension)throw Error('เปลี่ยนชนิดส่วนขยายระบบไม่ได้');if(m.systemExtension)plannerSystemColumns(m,owned,id);if(old&&old.state!==m.state)throw Error('ใช้เมนู Board เพื่อเปลี่ยนสถานะ');if(m.state!=='active')throw Error('กู้คืน Board ก่อนแก้ไข');
    if(!old&&!m.systemExtension&&owned.filter(function(r){if(r.Deleted==='true')return false;var b=plannerBoardMeta(JSON.parse(r.Value));return b&&b.kind==='personal-board-v1'&&!b.systemExtension;}).length>=50)throw Error('สร้าง Board ได้ไม่เกิน 50 บอร์ด');
    if(owned.some(function(r){if(r.Deleted==='true'||r.id===id)return false;var c=plannerBoardMeta(JSON.parse(r.Value));return c&&(c.kind==='board-card-v1'&&c.boardId===id&&!m.lists.some(function(l){return l.id===c.columnId;})||m.systemExtension&&c.kind==='source-plan-v1'&&c.group>=1001&&!m.lists.some(function(l){return l.id===c.group;}));}))throw Error('ยังมีการ์ดในคอลัมน์ที่จะลบ รวมรายการที่เก็บถาวร');
  }
  plannerBoardAccess(value,owned);
}
function plannerBoardState(req,old,owned,email){
  if(req.id==='salepro'||!old||old.Deleted==='true')throw Error('Board ระบบเปลี่ยนสถานะหรือลบไม่ได้');var value=JSON.parse(old.Value),m=plannerBoardMeta(value);if(!m||m.kind!=='personal-board-v1')throw Error('เลือกเฉพาะ Board ส่วนตัว');if(m.systemExtension)throw Error('ส่วนขยาย Board ระบบลบหรือเก็บถาวรไม่ได้');if(['active','archived','deleted'].indexOf(req.state)<0)throw Error('สถานะ Board ไม่ถูกต้อง');
  function result(){return {ok:true,item:{id:old.id,revision:Number(old.Revision),updatedAt:old.UpdatedAt,value:value}};}
  if(m.state===req.state)return result();if(Number(old.Revision)!==req.revision)throw Error('Board เปลี่ยนจากอีกหน้าจอ กรุณาโหลดล่าสุด');m.state=req.state;m.stateChangedAt=new Date().toISOString();m.stateChangedBy=email;value.clientboard.Brief=JSON.stringify(m);var sh=_sheet('WorkboardPersonal'),hdr=_headers(sh),at=_findRowIndex(sh,old.id);if(at<2)throw Error('ไม่พบแถว Board');var row=sh.getRange(at,1,1,hdr.length),cells=row.getValues()[0];cells[hdr.indexOf('Value')]=JSON.stringify(value);cells[hdr.indexOf('Revision')]=String(Number(old.Revision)+1);cells[hdr.indexOf('UpdatedAt')]=m.stateChangedAt;row.setNumberFormat('@').setValues([cells]);old.Revision=String(Number(old.Revision)+1);old.UpdatedAt=m.stateChangedAt;return result();
}
function plannerSystemColumns(m,owned,id){
  var labels=['เป้าหมายลูกค้า','ติดตั้ง','นัดชำระเงิน','หมดอายุ','PM / MA','นัดหมาย','Google ส่วนตัว','รวมงานเสร็จแล้ว'],ids=[108,101,102,103,104,105,106,107];
  if(m.state!=='active'||m.lists.length<ids.length||ids.some(function(n,i){var l=m.lists[i];return l.id!==n||l.Title!==labels[i]||l.Order!==i*1000;})||m.lists.slice(ids.length).some(function(l){return l.id<1001;}))throw Error('คอลัมน์ระบบต้องคงเดิม เพิ่มได้เฉพาะคอลัมน์ส่วนตัว');
  if(owned.some(function(r){return r.id!==id&&r.Deleted!=='true'&&plannerBoardMeta(JSON.parse(r.Value))?.systemExtension===true;}))throw Error('คอลัมน์เปลี่ยนจากอีกหน้าจอ กรุณาโหลดล่าสุด');
}
