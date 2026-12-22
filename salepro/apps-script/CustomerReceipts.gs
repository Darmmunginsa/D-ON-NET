// Receipt numbering is independent of the invoice family and bound to one payment.
function crContext(req){var ctx=cdContext(Object.assign({},req,{op:'plan',kind:'tax'}));ctx.receipts=cdRecords().filter(function(r){return r.recordType==='receipt'&&r.quoteId===String(ctx.q.id);});return ctx;}
function crPayment(payment){
 var gross=Number(payment.AmountPaid),wht=Number(payment.WHTAmount||0),cash=String(payment.PaymentVersion)==='2'&&payment.ReceivedAmount!==''&&payment.ReceivedAmount!=null?Number(payment.ReceivedAmount):gross-wht;
 if(!Number.isFinite(gross)||gross<=0||!Number.isFinite(wht)||wht<0||!Number.isFinite(cash)||cash<0||Math.abs(gross-cash-wht)>.011||['Cancelled','Voided','Refunded'].indexOf(payment.Status)>=0||[true,'true',1,'1'].indexOf(payment.IsVoided)>=0||/ลดหนี้|credit note/i.test(payment.PaymentMethod||''))throw Error('รายการรับชำระนี้ไม่พร้อมออกใบเสร็จ กรุณาตรวจยอดรับจริง');
 return {id:String(payment.id),reference:String(payment.Reference||payment.Title||''),date:cdDate(String(payment.PaymentDate||'').slice(0,10)),method:String(payment.PaymentMethod||''),gross:Math.round(gross*100)/100,wht:Math.round(wht*100)/100,cash:Math.round(cash*100)/100,taxInvoiceId:String(payment.TaxInvoiceId||payment.TaxInvoiceID||'')};
}
function crNext(records,date,prefix){var year=String(Number(date.slice(0,4))+543).slice(2),month=date.slice(5,7),stem=prefix+year+'-'+month+'-',max=0;records.forEach(function(record){Object.keys(record.documents||{}).forEach(function(kind){var n=String(record.documents[kind].number||'');if(n.indexOf(stem)===0&&/^\d{3,}$/.test(n.slice(stem.length)))max=Math.max(max,Number(n.slice(stem.length)));});});if(!Number.isSafeInteger(max+1))throw Error('ตัวนับใบเสร็จไม่ถูกต้อง');return {sequence:max+1,number:stem+String(max+1).padStart(3,'0')};}
function crPlan(ctx,req){
 var raw=listRows('Payments').find(function(p){return String(p.id)===String(req.paymentId)&&String(p.QuoteID)===String(ctx.q.id);});if(!raw)throw Error('ไม่พบรายการรับชำระของใบเสนอราคานี้');
 var payment=crPayment(raw),existing=ctx.receipts.find(function(r){return r.paymentId===payment.id&&r.status==='issued';}),date=existing?existing.documents.receipt.date:cdDate(req.date||payment.date),config=cdConfig(ctx.settings),next=crNext(cdRecords(),date,config.rv),note=String(req.note||'').trim();if(note.length>1000)throw Error('หมายเหตุยาวเกิน 1000 ตัวอักษร');
 var invoice=listRows('SalesTaxInvoices').find(function(i){return String(i.id)===payment.taxInvoiceId&&String(i.QuoteID)===String(ctx.q.id);}),invoiceNumber=invoice?String(invoice.Title||''):ctx.active&&(ctx.active.documents.tax||ctx.active.documents.delivery)?(ctx.active.documents.tax||ctx.active.documents.delivery).number:'';
 var proposed=existing?existing.documents.receipt.number:next.number,plan={payment:payment,date:date,note:note,sequence:existing?existing.sequence:next.sequence,proposed:proposed,record:existing||null,company:crCompany(),customerSnapshot:{name:String(ctx.q.ClientName||''),address:String(ctx.q.CustomerAddress||''),taxId:String(ctx.q.CustomerTaxID||'')},invoiceNumber:invoiceNumber,quoteTotal:Number(ctx.q.TotalAmount)||0};
 plan.expected=JSON.stringify({payment:payment,date:date,note:note,number:proposed,revision:existing?existing.revision:'',quote:{title:ctx.q.Title,customer:ctx.q.ClientName,total:ctx.q.TotalAmount},prefix:config.rv,company:plan.company,customer:plan.customerSnapshot,invoiceNumber:invoiceNumber});return plan;
}
function crCompany(){var company=listRows('Company')[0]||{},extra=listRows('Settings').find(function(r){return r.Title==='CompanyExtra';}),settings=extra?JSON.parse(extra.Value||'{}'):{};var result={};['CompanyName','Address','TaxID','Phone','Website'].forEach(function(k){result[k]=String(company[k]||settings[k]||'');});result.LogoURL=/^https?:\/\//i.test(company.LogoURL||'')?String(company.LogoURL):'';return result;}
function customerReceiptHandle(req){
 var lock=LockService.getScriptLock();lock.waitLock(20000);
 try{
  var ctx=crContext(req);
  if(req.op==='receiptList'){var payments=listRows('Payments').filter(function(p){return String(p.QuoteID)===String(ctx.q.id);}).map(function(p){try{return crPayment(p);}catch(_){return null;}}).filter(Boolean);return {ok:true,payments:payments,records:ctx.receipts,legacy:ctx.own.filter(function(r){return !!r.documents.receipt;}),admin:ctx.admin};}
  var requestId=String(req.requestId||'');
  if(req.op==='receiptPrint'||req.op==='receiptVoid'){
   if(!/^[\w-]{8,80}$/.test(requestId))throw Error('รหัสยืนยันไม่ถูกต้อง');
   var record=ctx.receipts.find(function(r){return r.id===req.recordId;});if(!record)throw Error('ใบเสร็จถูกยกเลิกหรือไม่พบ');
   if(record.history.some(function(h){return h.requestId===requestId;}))return {ok:true,record:record};
   if(record.status!=='issued')throw Error('ใบเสร็จถูกยกเลิกหรือไม่พบ');
   if(record.revision!==req.revision)throw Error('ใบเสร็จเปลี่ยนแล้ว กรุณาโหลดใหม่');
   if(req.op==='receiptVoid'){if(!ctx.admin)throw Error('เฉพาะ Admin ที่ยกเลิกใบเสร็จ');var reason=String(req.reason||'').trim();if(reason.length<3||reason.length>1000)throw Error('ระบุเหตุผลยกเลิกใบเสร็จ');record.status='void';cdEvent(record,'void',ctx.email,'receipt',reason,requestId);}
   else cdEvent(record,'printRequested',ctx.email,'receipt','',requestId);
   cdSave(record);return {ok:true,record:record};
  }
  if(req.op==='receiptIssue'){if(!/^[\w-]{8,80}$/.test(requestId))throw Error('รหัสยืนยันไม่ถูกต้อง');var retry=ctx.receipts.find(function(r){return r.history.some(function(h){return h.action==='issued'&&h.requestId===requestId;});});if(retry)return {ok:true,record:retry,reused:true};}
  var plan=crPlan(ctx,req);if(req.op==='receiptPlan')return {ok:true,plan:plan};
  if(req.op!=='receiptIssue')throw Error('คำสั่งใบเสร็จไม่ถูกต้อง');if(!/^[\w-]{8,80}$/.test(requestId))throw Error('รหัสยืนยันไม่ถูกต้อง');
  var duplicate=ctx.receipts.find(function(r){return r.history.some(function(h){return h.requestId===requestId;});});if(duplicate)return {ok:true,record:duplicate,reused:true};
  if(req.expected!==plan.expected)throw Error('ยอดรับชำระหรือเลขถัดไปเปลี่ยนแล้ว กรุณาตรวจและยืนยันใหม่');if(plan.record)return {ok:true,record:plan.record,reused:true};
  var all=cdRecords();all.forEach(function(r){Object.keys(r.documents||{}).forEach(function(kind){if(r.documents[kind].number.toLowerCase()===plan.proposed.toLowerCase())throw Error('เลขใบเสร็จถูกใช้แล้ว กรุณาตรวจใหม่');});});
  var record={id:_uuid(),recordType:'receipt',quoteId:String(ctx.q.id),quoteTitle:String(ctx.q.Title||''),customer:String(ctx.q.ClientName||''),sequence:plan.sequence,sequenceMode:'receiptMonthly',period:plan.date.slice(0,7),status:'issued',paymentId:plan.payment.id,payment:plan.payment,note:plan.note,company:plan.company,customerSnapshot:plan.customerSnapshot,invoiceNumber:plan.invoiceNumber,quoteTotal:plan.quoteTotal,documents:{receipt:{number:plan.proposed,date:plan.date}},history:[]};
  cdEvent(record,'issued',ctx.email,'receipt','ผูกรายการรับชำระ '+plan.payment.id,requestId);cdSave(record);return {ok:true,record:record};
 }finally{lock.releaseLock();}
}
