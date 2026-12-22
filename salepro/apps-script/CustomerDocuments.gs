// Important customer document numbers. All mutations run under one script lock.
function cdRecords(){return listRows('CustomerDocuments').map(function(row){var record=JSON.parse(row.Value||'null');if(!record||record.id!==row.id)throw Error('ทะเบียนเลขเอกสารไม่สมบูรณ์ กรุณาให้ Admin ตรวจสอบ');return record;});}
function cdDate(value){var date=String(value||Utilities.formatDate(new Date(),'Asia/Bangkok','yyyy-MM-dd'));if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||new Date(date+'T00:00:00Z').toISOString().slice(0,10)!==date)throw Error('วันที่เอกสารไม่ถูกต้อง');return date;}
function cdConfig(settings){var row=settings.find(function(r){return r.Title==='CompanyExtra';}),c=row?JSON.parse(row.Value||'{}'):{};return {format:String(c.DocPfxIV||'IV')+'{BB}-{MM}-{NNN}',legacyFormat:String(c.DocNoFormat||'TIS-{YY}{MM}-{NO}'),iv:String(c.DocPfxIV||'IV'),rv:String(c.DocPfxRV||'RV'),tax:String(c.DocPfxTAX||'TAX'),types:Array.isArray(c.DocTypes)?c.DocTypes:[]};}
function cdNumber(sequence,date,config,kind,input){
  var y=Number(date.slice(0,4)),values={YYYY:String(y),YY:String(y).slice(2),BBBB:String(y+543),BB:String(y+543).slice(2),MM:date.slice(5,7),DD:date.slice(8,10),NO:String(sequence),NNN:String(sequence).padStart(3,'0'),NNNN:String(sequence).padStart(4,'0')};
  if(!/\{(NO|NNN|NNNN)\}/.test(config.format))throw Error('รูปแบบเลขเอกสารต้องมี {NO}, {NNN} หรือ {NNNN}');
  var number=config.format.replace(/\{(YYYY|YY|BBBB|BB|MM|DD|NO|NNN|NNNN)\}/g,function(_,key){return values[key];});
  function replacePrefix(from,to){var at=number.toLowerCase().indexOf(from.toLowerCase());if(at>=0)number=number.slice(0,at)+to+number.slice(at+from.length);}
  if(kind==='receipt')replacePrefix(config.iv,config.rv);
  var prefix='';if(input.hardware)prefix=config.tax;
  else if(input.prefixKey){var type=config.types.find(function(t){return String(t.key)===String(input.prefixKey);});if(!type||!String(type.prefix||'').trim())throw Error('คำนำหน้าเอกสารเปลี่ยนแล้ว กรุณาโหลดใหม่');prefix=String(type.prefix).trim();}
  if(prefix){if(number.toLowerCase().includes(config.iv.toLowerCase()))replacePrefix(config.iv,prefix);else replacePrefix(config.rv,prefix);}
  cdValidNumber(number);return number;
}
function cdValidNumber(value){if(typeof value!=='string'||!value.trim()||value.length>100||!/[\p{L}\p{N}]/u.test(value.charAt(0))||/[\r\n<>\x00-\x1f]/.test(value))throw Error('เลขที่เอกสารไม่ถูกต้อง');}
function cdSave(record){var text=JSON.stringify(record);if(text.length>45000)throw Error('ประวัติทะเบียนยาวเกินกำหนด กรุณาให้ Admin ตรวจสอบ');stockWrite('CustomerDocuments',record.id,{QuoteID:record.quoteId,Sequence:record.sequence,Status:record.status,Value:text});}
function cdEvent(record,action,email,kind,reason,requestId){record.revision=_uuid();record.history.push({action:action,by:email,at:new Date().toISOString(),kind:kind||'',reason:reason||'',requestId:requestId||''});}
function cdContext(req){
  var email=String(req._actor&&req._actor.email||'').trim().toLowerCase();if(!email)throw Error('เข้าสู่ระบบก่อนออกเอกสาร');
  var settings=listRows('Settings'),role=settings.find(function(r){return r.Title==='Role_'+email||r.Title==='Role_'+email.split('@')[0];}),admin=email==='admin@dongroups.com'||String(role&&role.Value||'').trim().toLowerCase()==='admin';
  var quotes=listRows('Quotations'),records=cdRecords(),q=quotes.find(function(q){return String(q.id)===String(req.quoteId);});
  if(req.op==='list')return {email:email,admin:admin,records:records.filter(function(r){var source=quotes.find(function(q){return String(q.id)===r.quoteId;});return admin||source&&String(source.SaleEmail||'').trim().toLowerCase()===email;}),settings:settings,quotes:quotes};
  if(!q&&admin&&req.op==='voidLegacy')q={id:String(req.quoteId),Title:'(ไม่พบใบเสนอราคาเดิม)',ClientName:''};
  if(!q||!admin&&String(q.SaleEmail||'').trim().toLowerCase()!==email)throw Error('เฉพาะเจ้าของงานหรือ Admin ที่จัดการเอกสารได้');
  var kind=String(req.kind||'delivery');if(['delivery','tax','receipt','tempdelivery'].indexOf(kind)<0)throw Error('ชนิดเอกสารไม่ถูกต้อง');
  records=records.filter(function(r){return r.recordType!=='receipt';});
  var own=records.filter(function(r){return r.quoteId===String(q.id);}),active=own.find(function(r){return r.status==='issued';});
  return {email:email,admin:admin,settings:settings,records:records,q:q,kind:kind,own:own,active:active};
}
function cdMonthMaximum(records,invoices,period,config){
  var max=0;records.forEach(function(record){if(record.sequenceMode==='monthly'&&record.period===period)max=Math.max(max,Number(record.sequence));});
  var year=String(Number(period.slice(0,4))+543).slice(2),month=period.slice(5,7),prefixes=[config.iv,config.rv,config.tax].concat(config.types.map(function(type){return type.prefix||'';})).filter(Boolean);
  function escape(value){return String(value).replace(/[.*+?^$()|[\]\\{}]/g,'\\$&');}
  var pattern=new RegExp('^(?:'+prefixes.map(escape).join('|')+')'+year+'-'+month+'-(\\d{3,})$','i');
  records.forEach(function(record){Object.keys(record.documents||{}).forEach(function(kind){invoices=invoices.concat([{Title:record.documents[kind].number}]);});});
  invoices.forEach(function(invoice){var match=String(invoice.Title||'').trim().match(pattern);if(match)max=Math.max(max,Number(match[1]));});
  if(!Number.isSafeInteger(max+1)||max<0)throw Error('ตัวนับรายเดือนไม่ถูกต้อง กรุณาให้ Admin ตรวจสอบ');return max;
}
function cdPlan(ctx,req){
  var legacy=ctx.settings.find(function(r){return r.Title==='CustDocNo_'+ctx.q.id;}),legacySeq=Number(legacy&&legacy.Value||0);
  if(!Number.isSafeInteger(legacySeq)||legacySeq<0)throw Error('ลำดับเดิมไม่ถูกต้อง กรุณาให้ Admin ตรวจสอบ');
  var invoices=listRows('SalesTaxInvoices'),invoice=invoices.find(function(r){return String(r.QuoteID)===String(ctx.q.id)&&r.DocumentType!=='abbreviated';});
  var active=ctx.active,document=active&&active.documents[ctx.kind]||null,date=cdDate(req.date),currentConfig=cdConfig(ctx.settings),config=document?(document.formatConfig||active.config):active?active.config:currentConfig;
  var legacyPending=legacySeq>0&&!ctx.own.some(function(r){return r.sequence===legacySeq;})||!!invoice&&!ctx.own.length&&!active;
  var mode=active?(active.sequenceMode||'legacy'):legacyPending?'legacy':'monthly',period=mode==='monthly'?(active?active.period:date.slice(0,7)):'';
  if(mode==='legacy'&&!active)config=Object.assign({},currentConfig,{format:currentConfig.legacyFormat});
  var max=cdMonthMaximum(ctx.records,invoices,period||date.slice(0,7),currentConfig),sequence=active?active.sequence:legacyPending&&legacySeq>0?legacySeq:max+1;
  var numberingDate=mode==='monthly'?period+'-01':date,proposed=document?document.number:cdNumber(sequence,numberingDate,config,ctx.kind,req);
  if(legacyPending&&invoice&&ctx.kind==='tax')proposed=invoice.Title;
  var plan={kind:ctx.kind,date:document?document.date:date,proposed:proposed,sequence:sequence,sequenceMode:mode,period:period,legacyPending:legacyPending,requiresSequence:legacyPending&&legacySeq===0,legacyInvoice:invoice?{number:invoice.Title,date:invoice.DocumentDate}:null,document:document,active:active,history:ctx.own,admin:ctx.admin,formatConfig:config};
  plan.expected=JSON.stringify({revision:active&&active.revision||'',mode:mode,period:period,maximum:active?null:max,legacy:legacySeq,invoice:invoice?{number:invoice.Title,date:invoice.DocumentDate}:null,sequence:sequence,date:date,number:proposed,config:config,status:ctx.q.Status,po:cdDeal(ctx).custPOs||[],waiver:cdDeal(ctx).poWaiver||null});return plan;
}
function cdDeal(ctx){var row=ctx.settings.find(function(r){return r.Title==='DealStatus_'+ctx.q.id;});return row?JSON.parse(row.Value||'{}'):{};}
function cdCanIssue(ctx){var deal=cdDeal(ctx);if(['Draft','Pending','Rejected','Cancelled'].indexOf(ctx.q.Status)>=0)throw Error('งานยังไม่พร้อมออกเอกสารหรือถูกยกเลิก');if(!(deal.custPOs||[]).length&&!(deal.poWaiver&&deal.poWaiver.status==='approved'))throw Error('ต้องมี PO ลูกค้าหรืออนุมัติข้าม PO ก่อนออกเอกสาร');}
function cdUnique(number,ctx){
  ctx.records.forEach(function(r){Object.keys(r.documents||{}).forEach(function(kind){if(r.documents[kind].number.toLowerCase()===number.toLowerCase()&&(!ctx.active||r.id!==ctx.active.id))throw Error('เลขที่นี้ถูกใช้แล้วหรือยกเลิกไปแล้ว ห้ามนำกลับมาใช้ซ้ำ');});});
  var invoice=listRows('SalesTaxInvoices').find(function(r){return String(r.Title||'').trim().toLowerCase()===number.toLowerCase()&&String(r.QuoteID)!==String(ctx.q.id);});if(invoice)throw Error('เลขที่นี้ใช้กับงานอื่นแล้ว');
}
function cdLegacyRows(ctx){return ctx.settings.filter(function(row){return /^CustDocNo_/.test(row.Title||'')&&Number(row.Value)>0;}).map(function(row){var quoteId=row.Title.slice(10),q=ctx.quotes.find(function(q){return String(q.id)===quoteId;});if(!ctx.admin&&(!q||String(q.SaleEmail||'').trim().toLowerCase()!==ctx.email))return null;if(ctx.records.some(function(r){return r.recordType!=='receipt'&&r.quoteId===quoteId&&r.sequence===Number(row.Value);}))return null;return {id:'legacy:'+quoteId,quoteId:quoteId,quoteTitle:q?q.Title:'(ไม่พบใบเสนอราคาเดิม)',customer:q?q.ClientName:'',sequence:Number(row.Value),status:'legacy',documents:{},history:[{action:'legacyReserved',by:'ระบบเดิม',at:'ไม่ทราบวันที่',reason:'จองลำดับเมื่อเปิดพรีวิว ยังไม่รับรองว่าเคยออกเอกสารจริง'}]};}).filter(Boolean);}
function customerDocumentHandle(req){
  if(/^receipt/.test(req.op||''))return customerReceiptHandle(req);
  if(req.kind==='receipt')throw Error('ใบเสร็จแยกตามรายการรับชำระ กรุณาเปิดทะเบียนใบเสร็จ');
  if(req.kind==='tempdelivery')throw Error('ใบส่งของชั่วคราวไม่ต้องจองเลข Invoice กรุณาโหลดหน้าใหม่');
  var lock=LockService.getScriptLock();lock.waitLock(20000);
  try{
    var ctx=cdContext(req);if(req.op==='list')return {ok:true,items:ctx.records.concat(cdLegacyRows(ctx)),admin:ctx.admin,legacyCounter:Number((ctx.settings.find(function(r){return r.Title==='CustDocCounter';})||{}).Value||0)};
    var plan=cdPlan(ctx,req);if(req.op==='plan')return {ok:true,plan:plan};
    var requestId=String(req.requestId||'');if(!/^[\w-]{8,80}$/.test(requestId))throw Error('รหัสยืนยันไม่ถูกต้อง');
    var duplicate=ctx.own.find(function(r){return r.history.some(function(h){return h.requestId===requestId;});});if(duplicate)return {ok:true,record:duplicate,reused:true};
    if(req.op==='issue'||req.op==='adopt'){
      if(req.op==='issue')cdCanIssue(ctx);
      if(req.expected!==plan.expected)throw Error('เลขถัดไปหรือข้อมูลงานเปลี่ยนแล้ว กรุณาตรวจและยืนยันใหม่');
      if(plan.document)return {ok:true,record:ctx.active,reused:true};
      if(plan.legacyPending&&req.op!=='adopt')throw Error('พบลำดับเดิม ให้ Admin รับรองเลขเดิมหรือยกเลิกลำดับเดิมพร้อมเหตุผลก่อน');
      if(req.op==='adopt'&&(!ctx.admin||!plan.legacyPending&&!ctx.active))throw Error('เฉพาะ Admin ที่รับรองเลขเดิม');
      var number=plan.proposed,date=cdDate(req.date),reason=String(req.reason||'').trim();
      if(req.op==='adopt'){number=String(req.number||'').trim();cdValidNumber(number);if(reason.length<3||reason.length>1000)throw Error('ระบุเหตุผลและหลักฐานการรับรองเลขเดิม');if(plan.legacyInvoice&&ctx.kind==='tax'&&(number!==plan.legacyInvoice.number||date!==plan.legacyInvoice.date))throw Error('เลขที่หรือวันที่ไม่ตรงกับใบกำกับภาษีเดิม');}
      var sequence=plan.requiresSequence?Number(req.sequence):plan.sequence;if(!Number.isSafeInteger(sequence)||sequence<1)throw Error('ระบุลำดับเลขเดิมที่ตรวจสอบแล้ว');
      cdUnique(number,ctx);
      var record=ctx.active||{id:_uuid(),quoteId:String(ctx.q.id),quoteTitle:String(ctx.q.Title||''),customer:String(ctx.q.ClientName||''),sequence:sequence,sequenceMode:plan.sequenceMode,period:plan.period,numberDate:date,config:cdConfig(ctx.settings),status:'issued',documents:{},history:[]};
      record.documents[ctx.kind]={number:number,date:date,confirmedBy:ctx.email,confirmedAt:new Date().toISOString(),formatConfig:plan.formatConfig,legacy:req.op==='adopt'};
      cdEvent(record,req.op==='adopt'?'adopted':'issued',ctx.email,ctx.kind,reason,requestId);cdSave(record);return {ok:true,record:record};
    }
    if(req.op==='print'){
      var current=ctx.active;if(!current||!current.documents[ctx.kind]||current.id!==req.recordId||current.revision!==req.revision)throw Error('เลขเอกสารเปลี่ยนหรือถูกยกเลิก กรุณาตรวจใหม่ก่อนพิมพ์');
      cdEvent(current,'printRequested',ctx.email,ctx.kind,'',requestId);cdSave(current);return {ok:true,record:current};
    }
    if(req.op==='void'||req.op==='voidLegacy'){
      if(!ctx.admin)throw Error('เฉพาะ Admin ที่ยกเลิกเลขเอกสาร');var reason=String(req.reason||'').trim();if(reason.length<3||reason.length>1000)throw Error('กรุณาระบุเหตุผลยกเลิกเลขเอกสาร');
      var record;if(req.op==='voidLegacy'){
        if(!plan.legacyPending||ctx.active)throw Error('ไม่มีลำดับเดิมที่รอตรวจ');if(plan.legacyInvoice)throw Error('พบใบกำกับภาษีเดิม ต้องรับรองเลขเดิมก่อนยกเลิก');
        record={id:_uuid(),quoteId:String(ctx.q.id),quoteTitle:String(ctx.q.Title||''),customer:String(ctx.q.ClientName||''),sequence:plan.sequence,sequenceMode:'legacy',period:'',status:'void',documents:{},history:[],legacySlot:true};
      }else{record=ctx.active;if(!record||record.id!==req.recordId||record.revision!==req.revision)throw Error('ทะเบียนเปลี่ยนแล้ว กรุณาโหลดใหม่');record.status='void';}
      cdEvent(record,req.op,ctx.email,'',reason,requestId);cdSave(record);return {ok:true,record:record};
    }
    throw Error('คำสั่งทะเบียนเอกสารไม่ถูกต้อง');
  }finally{lock.releaseLock();}
}
function cdProtectGeneric(req){
  var a=req.action,names=Array.isArray(req.lists)?req.lists.slice():[];if(req.list)names.push(req.list);if(names.some(function(name){return String(name).toLowerCase()==='customerdocuments';}))throw Error('ใช้เมนูทะเบียนเลขเอกสารสำคัญ');
  if(String(req.list||'').toLowerCase()!=='settings'||['create','add','update','batchCreate','delete','deleteWhere'].indexOf(a)<0)return;
  function protectedTitle(title){return title==='CustDocCounter'||/^CustDocNo_/.test(title||'');}
  var rows=listRows('Settings'),target=rows.find(function(r){return String(r.id)===String(req.id);});
  if(protectedTitle((req.fields||req.data||{}).Title)||target&&protectedTitle(target.Title)||(req.rows||[]).some(function(r){return protectedTitle(r.Title);})||a==='deleteWhere'&&rows.some(function(r){return protectedTitle(r.Title)&&String(r[req.field])===String(req.value);}))throw Error('เลขเอกสารต้องจัดการผ่านทะเบียนเท่านั้น');
}
