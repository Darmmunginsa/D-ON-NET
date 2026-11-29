/* Tech report editor. Storage and signing are authorized and version-checked by Apps Script. */
const TechReports=(()=>{
  let profiles=[],selectedProfile='',editingProfile='';
  let item=null,report=null,meta=null,reports=[],equipment=[],config={},dirty=false,busy=false,parentId='',ink=false;
  const E=DonnetReport.esc;
  const fields=[['customer','ลูกค้า / หน่วยงาน'],['site','สถานที่ปฏิบัติงาน'],['contact','ผู้ติดต่อ'],['phone','โทรศัพท์'],['date','วันที่บริการ','date'],['startTime','เวลาเข้า','time'],['endTime','เวลาออก','time'],['brand','Brand'],['model','Model'],['rating','Rating'],['serial','Serial Number'],['unit','Unit No.'],['engineer','ผู้ปฏิบัติงาน'],['customerSigner','ผู้รับมอบงาน'],['problem','งานที่แจ้ง / ปัญหาที่พบ','textarea'],['work','รายละเอียดการดำเนินงาน','textarea'],['status','สถานะงาน'],['nextDate','นัดหมายถัดไป','date'],['comment','หมายเหตุ / งานค้าง','textarea']];
  let pendingRequests=0,progressTimer=null,progressFailed=false;
  const operationLabels={list:'กำลังโหลดรายการ Report',configGet:'กำลังโหลดการตั้งค่า',get:'กำลังโหลดข้อมูล Report',save:'กำลังบันทึก Draft',sign:'กำลังเซ็นและเก็บฉบับสมบูรณ์',prepareServiceDrafts:'กำลังสร้าง Draft ตาม Serial',configSave:'กำลังบันทึกการตั้งค่า',publish:'กำลังเผยแพร่รายงาน',unpublish:'กำลังหยุดเผยแพร่'};
  function progress(label,value){clearTimeout(progressTimer);const box=document.getElementById('sr-progress');if(!box)return;box.hidden=false;box.classList.remove('sr-progress-error');box.querySelector('span').textContent=label;const bar=box.querySelector('progress');if(value==null)bar.removeAttribute('value');else bar.value=value;}
  async function api(op,extra={}){
    if(pendingRequests===0)progressFailed=false;pendingRequests++;progress(operationLabels[op]||'กำลังดำเนินการ');const host=document.getElementById('report-workspace');if(host)host.inert=true;
    let failed=false;try{return await _call({action:'serviceReport',op,quoteId:item?.q.id,jobId:item?.job.id,...extra});}
    catch(e){failed=true;progressFailed=true;throw e;}
    finally{pendingRequests--;if(pendingRequests===0){if(host)host.inert=false;if(progressFailed){progress('ดำเนินการไม่สำเร็จ กรุณาดูข้อความแจ้งเตือน',0);document.getElementById('sr-progress')?.classList.add('sr-progress-error');}else{progress('เสร็จเรียบร้อย',100);progressTimer=setTimeout(()=>{const box=document.getElementById('sr-progress');if(box)box.hidden=true;},900);}}}
  }
  const notice=m=>{const e=document.getElementById('report-message');if(e)e.textContent=m;else toast(m,'error');};
  function close(){if(busy)return;if(dirty&&!confirm('ยังมีข้อมูลไม่บันทึก ต้องการปิดรายงานหรือไม่?'))return;document.getElementById('tech-report-modal')?.remove();item=null;report=null;meta=null;dirty=false;}
  function mount(){document.getElementById('tech-report-modal')?.remove();const el=document.createElement('div');el.id='tech-report-modal';el.className='sr-overlay';el.innerHTML='<div class="sr-dialog"><header><h2>รายงานบริการอิเล็กทรอนิกส์</h2><button type="button" id="sr-reference-toggle" aria-expanded="false" onclick="TechReports.toggleReference()">☰ รายการ / รูปหน้างาน</button><button type="button" onclick="TechReports.close()">✕ ปิด</button></header><div id="sr-progress" class="sr-progress" role="status" aria-live="polite" hidden><span></span><progress max="100" aria-label="ความคืบหน้าการโหลดและบันทึก Report"></progress></div><div id="report-message" role="status"></div><div id="report-workspace"></div></div>';document.body.append(el);}
  function reportPhotoCandidates(job,current=report){return !current||current.type==='general'?jobPhotoUrls(job):jobPhotosForSerial(job,current.fields.serial);}
  async function toggleReference(){
    const root=document.getElementById('tech-report-modal');if(!root||!item)return;
    let drawer=root.querySelector('#sr-reference');
    if(drawer){const show=drawer.hidden;drawer.hidden=!show;root.classList.toggle('sr-reference-open',show);root.querySelector('#sr-reference-toggle').setAttribute('aria-expanded',String(show));return;}
    drawer=document.createElement('aside');drawer.id='sr-reference';drawer.className='sr-reference';drawer.setAttribute('aria-label','ข้อมูลอ้างอิงจาก SalePro และรูปหน้างาน');root.append(drawer);root.classList.add('sr-reference-open');root.querySelector('#sr-reference-toggle').setAttribute('aria-expanded','true');
    const current=item;const selected=report?.equipmentSource?.id;
    const entries=(item.ds.expiries||[]).filter(e=>!selected||String(e.id)===String(selected));
    const photos=reportPhotoCandidates(item.job);
    drawer.innerHTML='<header><b>ข้อมูลอ้างอิงหน้างาน</b><button type="button" onclick="TechReports.toggleReference()">✕ ปิด</button></header><p>'+E(item.quoteTitle)+'<br>'+E(item.customer)+'</p><h3>Serial / รายละเอียดจาก SalePro</h3>'+entries.map(e=>'<article><b>'+E(e.name)+'</b><p>S/N: '+E(e.serial||'—')+'</p><div class="sr-reference-detail">'+E(e.sourceDetail||e.note||'ไม่มีรายละเอียดเพิ่มเติม')+'</div></article>').join('')+'<h3>รายการในใบเสนอราคา</h3><div id="sr-reference-items"><label>กำลังโหลดรายละเอียด...<progress aria-label="กำลังโหลดรายละเอียดรายการ"></progress></label></div><h3>รูปหน้างาน ('+photos.length+')</h3><p>กดรูปเพื่อเปิดดูขนาดใหญ่</p><div class="sr-reference-photos">'+photos.map((u,i)=>'<a href="'+E(u)+'" target="_blank" rel="noopener" data-tech-preview="image" data-preview-name="รูปหน้างาน '+(i+1)+'"><img loading="lazy" src="'+E(_driveThumb(u))+'" alt="รูปหน้างาน '+(i+1)+'"><span>รูป '+(i+1)+'</span></a>').join('')+'</div>';
    const photoGrid=drawer.querySelector('.sr-reference-photos');
    photoGrid.dataset.photoJob=String(current.job.id);
    photoGrid.addEventListener('tech-photo-change', event=>{
      if(item!==current)return;
      if(event.detail.removed&&report&&meta?.status!=='signed'&&report.photos.includes(event.detail.url)){
        report.photos=report.photos.filter(url=>url!==event.detail.url);
        markDirty();
      }
      renderReportPhotos();
      document.getElementById('sr-reference')?.remove();
      toggleReference();
    });
    if(photos.length){
      [...photoGrid.children].forEach((link,index)=>{
        const row=document.createElement('div');
        link.replaceWith(row);
        row.append(link);
        const label=document.createElement('label');
        label.innerHTML='<input type="checkbox" data-photo-index="'+index+'"> เลือกรูป '+(index+1);
        row.append(label);
      });
      const remove=document.createElement('button');
      remove.type='button';
      remove.textContent='ลบรูปที่เลือกออกจากงาน';
      photoGrid.after(remove);
      remove.onclick=async()=>{
        if(busy)return;
        const checked=[...photoGrid.querySelectorAll('input:checked')];
        const urls=checked.map(input=>photos[Number(input.dataset.photoIndex)]);
        busy=true;
        try{
          if(!await removeJobPhotos(current,urls,[remove,...photoGrid.querySelectorAll('input')]))return;
          if(report&&meta?.status!=='signed'){
            const remaining=report.photos.filter(url=>!urls.includes(url));
            if(remaining.length!==report.photos.length){report.photos=remaining;markDirty();}
            renderReportPhotos();
          }
          drawer.remove();
          toggleReference();
        }finally{busy=false;}
      };
    }
    try{const rows=await _getQuoteItems(current.q.id);if(item!==current||!drawer.isConnected)return;drawer.querySelector('#sr-reference-items').innerHTML=rows.filter(r=>!String(r.Title||'').startsWith('__')).map(r=>'<article><b>'+E(r.Title||'รายการ')+'</b><small>จำนวน '+E(r.Quantity||'—')+' '+E(r.Unit||'')+'</small><div class="sr-reference-detail">'+E(r.Description||'ไม่มีรายละเอียดเพิ่มเติม')+'</div></article>').join('')||'<p>ไม่มีรายการ</p>';}catch(e){if(drawer.isConnected)drawer.querySelector('#sr-reference-items').textContent='โหลดรายการไม่ได้ กรุณาปิดแล้วเปิด Report ใหม่';}
  }
  async function open(jobId){if(busy)return;item=allJobs.find(j=>String(j.job.id)===String(jobId));if(!item)return;report=null;meta=null;dirty=false;mount();notice('กำลังโหลดรายงาน...');busy=true;try{const data=await Promise.all([api('list'),api('configGet'),api('profilesGet')]);reports=data[0].reports||[];equipment=data[0].equipment||[];config=data[1].config||{};profiles=data[2].profiles||[];notice('');render();}catch(e){notice('ยังเปิดระบบ Report ไม่ได้: '+e.message+' · กรุณาอัปเดต Apps Script ชุด Report');}finally{busy=false;}}
  function newReport(type){if(busy)return;if(type==='service'){prepareServiceDrafts();return;}createLocalReport(type);}
  function createLocalReport(type){if(dirty&&!confirm('ละทิ้งข้อมูลที่ยังไม่บันทึกหรือไม่?'))return;parentId='';meta=null;report=DonnetReport.create(type,{customer:item.customer,site:item.q.SiteAddress||item.q.CustomerAddress,contact:item.job.contactName||item.q.ContactPerson,phone:item.job.contactPhone||item.q.CustomerTel,date:new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Bangkok',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date()),engineer:currentUser.displayName||item.job.techName},config);if(equipment.length===1)selectEquipment(equipment[0].id);report.brandingProfileId=selectedProfile;report.branding=selectedProfile?(profiles.find(p=>p.id===selectedProfile)?.branding||report.branding):report.branding;report.fields.model='';report.fields.comment=item.job.completionNote||'';dirty=true;render();}
  async function prepareServiceDrafts(){
    if(busy)return;if(dirty&&!confirm('มีข้อมูลยังไม่บันทึก ต้องการเปิดชุด Service Record หรือไม่?'))return;
    dirty=false;createLocalReport('service');busy=true;let created=0,last;const wanted=new Set();
    try{
      do{
        notice('กำลังเตรียม Draft ตาม Serial... '+created+' ฉบับ');last=await api('prepareServiceDrafts',{report});
        const added=last.created||[];created+=added.length;[...added,...(last.existing||[])].forEach(id=>wanted.add(String(id)));
        progress('สร้าง Draft แล้ว '+created+' / '+(created+Number(last.remaining||0))+' ฉบับ',created+Number(last.remaining||0)?Math.round(created/(created+Number(last.remaining||0))*100):100);
        if(Number(last.remaining)>0&&!added.length)throw Error('ระบบยังเตรียมรายงานต่อไม่ได้ กรุณาโหลดรายงานล่าสุดแล้วลองใหม่');
      }while(Number(last.remaining)>0);
      const list=await api('list');reports=list.reports||[];equipment=list.equipment||[];
      const related=reports.filter(m=>m.type==='service'&&wanted.has(String(m.id)));
      const target=related.find(m=>m.status==='draft')||related[0]||reports.find(m=>m.type==='service'&&m.status==='draft');
      if(target){
        const data=await api('get',{id:target.id});report=data.report;meta=data.meta;parentId=meta.parentId||'';dirty=false;render();
        if(created)notice('สร้าง Draft ใหม่ '+created+' ฉบับ · เก็บไว้แล้ว กลับมาแก้ต่อได้ · ยังไม่ลงนามหรือเผยแพร่');
        else if(meta.status==='draft')notice('เปิด Draft เดิมให้แก้ต่อแล้ว · ไม่มีการสร้างซ้ำ · ยังไม่ลงนามหรือเผยแพร่');
        else notice('Serial นี้มีรายงานที่ลงนามแล้ว · เปิดฉบับเดิมให้ตรวจสอบ หากต้องการแก้ไขให้กด “สร้างฉบับแก้ไข”');
      }else{
        meta=null;dirty=true;render();notice('ยังไม่มี Serial ที่ใช้สร้าง Draft อัตโนมัติได้'+(last.skipped?' · ข้าม '+last.skipped+' รายการที่ Serial ว่าง ไม่ถูกต้อง หรือซ้ำ':'')+' · กรอก Serial และรายละเอียดในแบบฟอร์มนี้แล้วกด “บันทึก Draft” · แบบฟอร์มนี้ยังไม่ได้บันทึก');
      }
    }catch(e){dirty=true;notice('เตรียม Draft ยังไม่ครบ: '+e.message+' · แบบฟอร์มยังอยู่ กดปุ่มอีกครั้งเพื่อทำต่อ ระบบจะไม่สร้างซ้ำ');}finally{busy=false;}
  }

  async function load(id){if(busy)return;if(dirty&&!confirm('ยังมีข้อมูลไม่บันทึก เปิดรายงานอื่นหรือไม่?'))return;busy=true;try{const data=await api('get',{id});meta=data.meta;report=data.report;parentId=meta.parentId||'';dirty=false;render();}catch(e){notice(e.message);}finally{busy=false;}}
  function editRevision(){if(busy)return;if(!meta||meta.status!=='signed')return;parentId=meta.id;report=JSON.parse(JSON.stringify(report));delete report.number;delete report.signedAt;delete report.signedBy;report.signature='';report.customerSignature='';meta=null;dirty=true;render();}
  function pickerLabel(value,type){if(!value)return type==='date'?'เลือกวันที่':'เลือกเวลา';if(type==='time')return value+' น.';const parts=value.split('-').map(Number);if(parts.length!==3||parts.some(n=>!Number.isFinite(n))||!/^\d{4}-\d{2}-\d{2}$/.test(value))return value;return new Intl.DateTimeFormat('th-TH',{day:'numeric',month:'long',year:'numeric'}).format(new Date(parts[0],parts[1]-1,parts[2]));}
  function input(path,label,value,type){const common=' data-report-path="'+path+'"';if(type==='date'||type==='time')return '<label class="sr-picker-field">'+E(label)+'<input'+common+' type="hidden" data-dtp="'+type+'" value="'+E(value)+'"><button type="button" class="sr-picker-button" data-picker-path="'+path+'" aria-label="'+E(label)+'"><span class="sr-picker-icon">'+(type==='date'?'▦':'◷')+'</span><span class="sr-picker-value">'+E(pickerLabel(value,type))+'</span><span aria-hidden="true">⌄</span></button></label>';return '<label>'+E(label)+(type==='textarea'?'<textarea'+common+'>'+E(value)+'</textarea>':'<input'+common+' type="'+(type||'text')+'" value="'+E(value)+'">')+'</label>';}
  function render(){const root=document.getElementById('tech-report-modal');root?.querySelector('#sr-reference')?.remove();root?.classList.remove('sr-reference-open');root?.querySelector('#sr-reference-toggle')?.setAttribute('aria-expanded','false');const host=document.getElementById('report-workspace');if(!host)return;let html='<label>ออก Report ในนามบริษัท / Partner<select id="sr-brand-profile" '+(meta?.status==='signed'?'disabled':'')+'><option value="">'+E(config.company||DonnetReport.defaults.company)+' (บริษัทหลัก)</option>'+profiles.map(p=>'<option value="'+E(p.id)+'" '+((report?report.brandingProfileId:selectedProfile)===p.id?'selected':'')+'>'+(p.customerId?'👑 ':'')+E(p.branding.company)+'</option>').join('')+'</select></label><div class="sr-toolbar"><button onclick="TechReports.newReport(\'general\')">+ General Job Sheet</button><button onclick="TechReports.newReport(\'service\')">+ Service Record (UPS / PM)</button></div><div class="sr-history">'+reports.map(m=>{const active=meta?.id===m.id,state=m.published&&Date.parse(m.expiresAt)>Date.now()?'published':m.status==='signed'?'signed':'draft',label=m.published&&Date.parse(m.expiresAt)>Date.now()?'เผยแพร่แล้ว':m.published?'หมดเวลาเปิดบน Web':m.status==='signed'?'เซ็นแล้ว · รอเผยแพร่':'Draft · ยังไม่เสร็จ';return '<button class="sr-history-item sr-state-'+state+(active?' sr-history-active':'')+'" data-load-report="'+E(m.id)+'" aria-pressed="'+active+'"><span class="sr-history-title">'+E(m.number||'DRAFT')+'</span><span>'+E(m.serial||'ไม่ระบุ Serial')+' · '+E(m.date)+'</span><span class="sr-state-label">'+E(label)+'</span>'+(active?'<span class="sr-active-label">● กำลังเปิด'+(dirty?' · มีการแก้ไขยังไม่บันทึก':'')+'</span>':'')+'</button>';}).join('')+'</div>';
    if(!report){host.innerHTML=html+'<p>เลือกประเภทรายงานใหม่ หรือเปิดฉบับที่บันทึกไว้</p>';bindHistory(host);return;}
    const locked=meta?.status==='signed';if(!locked&&Array.isArray(report.strings)){report.strings.forEach(str=>{while(str.length<44)str.push({charge:'',test:''});});}
    html+='<h3>'+E(report.number||DonnetReport.types[report.type])+'</h3><p>'+E(item.customer)+' · '+E(item.quoteTitle)+'</p>';
    html+='<div class="sr-toolbar"><button onclick="TechReports.preview(false)">Preview / พิมพ์ / PDF</button><button onclick="TechReports.preview(true)">ดูฉบับลูกค้าบน Web</button>'+(locked?'<button onclick="TechReports.editRevision()">สร้างฉบับแก้ไข</button><button onclick="TechReports.publish()">'+(meta.published&&Date.parse(meta.expiresAt)>Date.now()?'หยุดเผยแพร่':'เผยแพร่บน Web Warranty')+'</button>':'<button id="report-save" class="sr-unsaved" onclick="TechReports.save(false)">บันทึก Draft</button><button onclick="TechReports.save(true)">เซ็นยืนยันฉบับนี้</button>')+'</div>';
    if(!locked)html+='<label>ดึง Serial จาก SalePro<select id="sr-equipment"><option value="">— กำหนดเอง ไม่อัปเดต SalePro —</option>'+equipment.map(e=>'<option value="'+E(e.id)+'" '+(String(report.equipmentSource?.id)===e.id?'selected':'')+'>'+E(e.name)+' · '+E(e.serial||'ยังไม่ระบุ Serial')+'</option>').join('')+'</select></label><p>เมื่อเลือกรายการแล้ว แก้ Serial และกดบันทึก จะอัปเดตรายการเดิมใน SalePro พร้อม Timeline</p>';
    html+='<div class="sr-grid">'+fields.filter(x=>report.type==='general'||!['problem','work','status','nextDate'].includes(x[0])).map(x=>input('fields.'+x[0],x[1],report.fields[x[0]]||'',x[2])).join('')+'</div>';
    if(report.type==='general'){html+='<h3>วัสดุ / อะไหล่ที่ใช้</h3><div class="sr-table"><table><tr><th>รายการ</th><th>จำนวน</th><th>หน่วย</th><th>หมายเหตุ</th></tr>'+report.materials.map((v,i)=>'<tr>'+['name','qty','unit','note'].map(k=>'<td>'+input('materials.'+i+'.'+k,'',v[k])+'</td>').join('')+'</tr>').join('')+'</table></div>'+(!locked?'<button onclick="TechReports.addMaterial()">+ เพิ่มรายการอะไหล่</button>':'');}
    else{html+='<h3>Safety / UPS Status</h3><div class="sr-grid">'+DonnetReport.serviceFields.map(x=>'<label>'+E(x[1])+'<select data-report-path="checks.'+x[0]+'">'+['','Normal','Abnormal','N/A','Checked','Not checked'].map(v=>'<option '+(report.checks[x[0]]===v?'selected':'')+'>'+E(v)+'</option>').join('')+'</select></label>').join('')+'</div><h3>ค่าตรวจวัดไฟฟ้า / Electrical Measurements</h3>'+measurementGroups()+'<h3>Battery / Environment</h3><div class="sr-grid">'+[['brand','ยี่ห้อแบตเตอรี่'],['model','รุ่นแบตเตอรี่'],['volts','Volt'],['ah','Ah'],['quantity','Blocks / String'],['strings','จำนวน String'],['installed','วันที่ติดตั้ง'],['mode','Float / Boost'],['chargeVoltage','Charger Voltage (VDC)'],['batteryVoltage','Battery Voltage (VDC)'],['temperature','Battery Temp (°C)'],['environment','Air Condition / Ventilation / Dusty / Humid'],['upsTemp','UPS Temp (°C)'],['ambient','Ambient (°C)']].map(x=>input('battery.'+x[0],x[1],report.battery[x[0]]||'',x[0]==='installed'?'date':undefined)).join('')+'</div><h3>Backup Test</h3><div class="sr-table"><table><tr><th>Time (min)</th><th>Volt DC 1</th><th>Volt DC 2</th></tr>'+report.backup.map((v,i)=>'<tr>'+['time','v1','v2'].map(k=>'<td>'+input('backup.'+i+'.'+k,'',v[k])+'</td>').join('')+'</tr>').join('')+'</table></div><h3>Battery Readings · 2 String × 44 ลูก</h3><div class="sr-grid">'+report.strings.map((str,n)=>'<div class="sr-table"><h4>String '+(n+1)+'</h4><table><tr><th>No.</th><th>On Charge</th><th>On Test</th></tr>'+str.map((v,i)=>'<tr><td>'+(i+1)+'</td><td>'+input('strings.'+n+'.'+i+'.charge','',v.charge)+'</td><td>'+input('strings.'+n+'.'+i+'.test','',v.test)+'</td></tr>').join('')+'</table></div>').join('')+'</div>';}
    html+='<h3>รูปประกอบรายงาน</h3><div id="sr-report-photo-options"></div>';
    if(locked){html+='<p>เซ็นโดย '+E(report.signedBy)+' เมื่อ '+E(report.signedAt)+' · ฉบับนี้แก้ทับไม่ได้</p>';}
    else html+='<div class="sr-grid"><div><h3>ลายเซ็นช่าง</h3><canvas id="sr-engineer-pad" width="600" height="180"></canvas><button onclick="TechReports.clearSignature(\'signature\')">ล้างลายเซ็นช่าง</button></div><div><h3>ลายเซ็นผู้รับมอบ (ถ้ามี)</h3><canvas id="sr-customer-pad" width="600" height="180"></canvas><button onclick="TechReports.clearSignature(\'customerSignature\')">ล้างลายเซ็นผู้รับมอบ</button></div></div><p>กดเซ็นยืนยันเพื่อเก็บฉบับสมบูรณ์ การเผยแพร่เป็นอีกขั้นตอนหลังเซ็น</p>';
    host.innerHTML=html;bindHistory(host);const pick=host.querySelector('#sr-equipment');if(pick)pick.onchange=()=>{selectEquipment(pick.value);markDirty();render();};
    host.querySelectorAll('[data-report-path]').forEach(el=>{el.disabled=locked;el.oninput=()=>{const path=el.dataset.reportPath.split('.'),last=path.pop();let obj=report;path.forEach(k=>obj=obj[k]);if(el.dataset.reportPath==='fields.serial'){setReportSerial(el.value);return;}obj[last]=el.value;markDirty();};});
    renderReportPhotos();
    host.querySelectorAll('[data-picker-path]').forEach(button=>{const el=Array.from(host.querySelectorAll('[data-report-path]')).find(x=>x.dataset.reportPath===button.dataset.pickerPath);button.disabled=locked;button.onclick=()=>{if(busy||locked||!el)return;if(typeof DateTimePicker==='undefined'){notice('โหลดตัวเลือกวันที่ไม่สำเร็จ กรุณารีเฟรชหน้า');return;}DateTimePicker.open(el);};if(el){const original=el.oninput;el.oninput=()=>{original();button.querySelector('.sr-picker-value').textContent=pickerLabel(el.value,el.dataset.dtp);};}});
    if(typeof DateTimePicker!=='undefined')DateTimePicker.attachAll(host);
    if(!locked){pad('sr-engineer-pad','signature');pad('sr-customer-pad','customerSignature');const b=document.getElementById('report-save');if(b)b.className=dirty?'sr-unsaved':'sr-saved';}
  }
  function measurementGroups(){
    const groups=[{title:'INPUT · ไฟฟ้าขาเข้า',description:'ค่าที่วัดก่อนเข้า UPS',keys:['inputVoltage','inputCurrent']},{title:'OUTPUT · ไฟฟ้าขาออก',description:'ค่าที่วัดจาก UPS ไปยังอุปกรณ์',keys:['outputVoltage','outputCurrent']},{title:'LOAD & FREQUENCY · โหลดและความถี่',description:'ภาระโหลดและความถี่ของแต่ละเฟส',keys:['load','frequency']}];
    return '<div class="sr-measurement-groups">'+groups.map(g=>'<fieldset class="sr-measurement-group"><legend>'+E(g.title)+'</legend><p>'+E(g.description)+'</p><div class="sr-measurement-scroll"><table><thead><tr><th scope="col">รายการตรวจวัด</th>'+['R','S','T'].map(phase=>'<th scope="col">เฟส '+phase+'</th>').join('')+'</tr></thead><tbody>'+g.keys.map(key=>{const label=DonnetReport.values.find(x=>x[0]===key)[1];return '<tr><th scope="row">'+E(label)+'</th>'+['R','S','T'].map(phase=>'<td>'+input('measurements.'+key+phase,label+' · เฟส '+phase,report.measurements[key+phase]||'')+'</td>').join('')+'</tr>';}).join('')+'</tbody></table></div></fieldset>').join('')+'</div>';
  }
  function renderReportPhotos(){
    const area=document.getElementById('sr-report-photo-options');
    if(!area||!report)return;
    const locked=meta?.status==='signed';
    const serial=DonnetReport.serial(report.fields.serial);
    const photos=locked?report.photos:[...new Set([...reportPhotoCandidates(item.job),...report.photos])];
    area.innerHTML='<p>'+E(report.type==='general'?'รูปหน้างานทั้งหมด (ทุกกลุ่ม Serial)':serial?'Serial '+serial:'รูปทั่วไป')+'</p><div class="sr-grid">'+photos.map((url,index)=>
      '<label class="sr-photo-option"><img loading="lazy" src="'+E(_driveThumb(url))+'" alt="รูปหน้างาน '+(index+1)+'"><span><input type="checkbox" data-report-photo="'+index+'" '+(report.photos.includes(url)?'checked':'')+'> รูป '+(index+1)+'</span></label>'
    ).join('')+'</div>'+(!photos.length?'<p>ยังไม่มีรูปในกลุ่มนี้</p>':'');
    if(locked&&photos.length)area.insertAdjacentHTML('beforeend','<p>หากต้องการเอารูปออกจากฉบับที่เซ็นแล้ว ให้กดสร้างฉบับแก้ไข</p>');
    if(!locked&&photos.length)area.insertAdjacentHTML('beforeend','<p>เอาเครื่องหมายออกเพื่อนำรูปออกจาก Draft แล้วกดบันทึก</p>');
    area.querySelectorAll('[data-report-photo]').forEach(input=>{
      input.disabled=locked;
      input.onchange=()=>{
        const url=photos[Number(input.dataset.reportPhoto)];
        report.photos=report.photos.filter(photo=>photo!==url);
        if(input.checked)report.photos.push(url);
        markDirty();
      };
    });
  }
  function setReportSerial(value){
    if(DonnetReport.serial(report.fields.serial)!==DonnetReport.serial(value)){
      if(report.type==='service'){const available=jobPhotosForSerial(item.job,value);report.photos=report.photos.filter(url=>available.includes(url));}
      report.fields.serial=value;
      const drawer=document.getElementById('sr-reference');
      if(drawer&&!drawer.hidden){drawer.remove();toggleReference();}
    }
    report.fields.serial=value;
    renderReportPhotos();
    markDirty();
  }
  function selectEquipment(id){const e=equipment.find(x=>x.id===id);if(!e){delete report.equipmentSource;return;}report.equipmentSource={id:e.id,serial:e.serial};setReportSerial(e.serial||'');}
  function bindHistory(host){const brand=host.querySelector('#sr-brand-profile');if(brand)brand.onchange=()=>{if(busy||meta?.status==='signed')return;selectedProfile=brand.value;if(report){report.brandingProfileId=selectedProfile;report.branding=Object.assign({},DonnetReport.defaults,selectedProfile?profiles.find(p=>p.id===selectedProfile).branding:config);markDirty();}};host.querySelectorAll('[data-load-report]').forEach(b=>b.onclick=()=>load(b.dataset.loadReport));}
  function markDirty(){dirty=true;const active=document.querySelector('.sr-history-active .sr-active-label');if(active)active.textContent='● กำลังแก้ไข · ยังไม่บันทึก';const b=document.getElementById('report-save');if(b)b.className='sr-unsaved';}
  function pad(id,key){const canvas=document.getElementById(id);if(!canvas)return;const ctx=canvas.getContext('2d');ctx.lineWidth=2.5;ctx.lineCap='round';ctx.strokeStyle='#101828';ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height);if(DonnetReport.validate&&report[key]){const img=new Image();img.onload=()=>ctx.drawImage(img,0,0,canvas.width,canvas.height);img.src=report[key];}let drawing=false,moved=false;const point=e=>{const r=canvas.getBoundingClientRect();return [(e.clientX-r.left)*canvas.width/r.width,(e.clientY-r.top)*canvas.height/r.height];};canvas.onpointerdown=e=>{drawing=true;moved=false;canvas.setPointerCapture(e.pointerId);ctx.beginPath();ctx.moveTo(...point(e));};canvas.onpointermove=e=>{if(!drawing)return;moved=true;ctx.lineTo(...point(e));ctx.stroke();};canvas.onpointerup=canvas.onpointercancel=()=>{if(drawing&&moved){report[key]=canvas.toDataURL('image/png');markDirty();}drawing=false;};}
  function clearSignature(key){if(busy)return;if(!report||meta?.status==='signed')return;report[key]='';markDirty();render();}
  function addMaterial(){if(busy)return;if(report.materials.length>=60)return;report.materials.push({name:'',qty:'',unit:'',note:''});markDirty();render();}
  async function save(sign){if(busy||!report||meta?.status==='signed')return;try{DonnetReport.validate(report,sign);}catch(e){notice(e.message);return;}if(sign&&!confirm('เซ็นยืนยันรายงานฉบับนี้? หลังเซ็นจะต้องสร้างฉบับแก้ไขหากมีการเปลี่ยนข้อมูล'))return;busy=true;notice(sign?'กำลังเซ็นยืนยัน...':'กำลังบันทึก...');try{if(sign&&!meta){const draft=await api('save',{report,parentId});meta=draft.meta;report=draft.report;}const data=await api(sign?'sign':'save',{id:meta?.id,revision:meta?.revision,report,parentId});meta=data.meta;report=data.report;dirty=false;const list=await api('list');reports=list.reports||[];equipment=list.equipment||[];notice(sign?'เซ็นและเก็บฉบับสมบูรณ์แล้ว':'บันทึก Draft แล้ว');render();}catch(e){notice(e.message);}finally{busy=false;}}
  function publishDialog(){
    if(busy||!meta)return;document.getElementById('sr-password-panel')?.remove();
    const panel=document.createElement('div');panel.id='sr-password-panel';panel.className='sr-overlay';panel.style.zIndex='100003';panel.innerHTML='<div class="sr-password-card"><h3>เผยแพร่รายงานบน Web</h3><label>เปิดให้ลูกค้าดู / ดาวน์โหลด (วัน)<input id="sr-access-days" type="number" min="1" max="365" value="7"></label><p id="sr-access-until"></p><p>ตั้งรหัสเฉพาะรายงานนี้ ส่งให้ลูกค้าแยกจากลิงก์ ระบบจะไม่แสดงรหัสเดิมให้ดูอีก การเปลี่ยนรหัสจะทำให้รหัสเก่าใช้ไม่ได้</p><label>รหัสผ่านใหม่ (12–128 ตัวอักษร)<input id="sr-new-password" type="password" minlength="12" maxlength="128" autocomplete="new-password"></label><label><input id="sr-show-password" type="checkbox"> แสดงรหัส</label><div class="sr-toolbar"><button id="sr-generate-password">สร้างรหัสสุ่ม</button><button id="sr-copy-password">คัดลอกรหัส</button></div><p id="sr-password-message" role="status"></p><div class="sr-toolbar"><button id="sr-save-password">ยืนยันเผยแพร่บน Web</button><button id="sr-close-password">ปิด</button></div></div>';document.body.append(panel);
    const field=panel.querySelector('#sr-new-password'),message=panel.querySelector('#sr-password-message');let saving=false;const daysField=panel.querySelector('#sr-access-days');const updateUntil=()=>{const days=Number(daysField.value);panel.querySelector('#sr-access-until').textContent=Number.isInteger(days)&&days>=1&&days<=365?'เปิดได้ถึงประมาณ '+new Date(Date.now()+days*86400000).toLocaleString('th-TH'):'';};daysField.oninput=updateUntil;updateUntil();
    panel.querySelector('#sr-show-password').onchange=e=>field.type=e.target.checked?'text':'password';
    panel.querySelector('#sr-generate-password').onclick=()=>{const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';field.value=Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>alphabet[n%64]).join('');message.textContent='สร้างรหัสแล้ว กรุณาคัดลอกก่อนบันทึก';};
    panel.querySelector('#sr-copy-password').onclick=async()=>{if(!field.value)return;try{await navigator.clipboard.writeText(field.value);message.textContent='คัดลอกรหัสแล้ว';}catch{field.type='text';field.select();message.textContent='เลือกรหัสแล้ว กด Ctrl+C เพื่อคัดลอก';}};
    panel.querySelector('#sr-close-password').onclick=()=>{if(!saving)panel.remove();};
    panel.querySelector('#sr-save-password').onclick=async()=>{if(saving)return;const accessDays=Number(daysField.value);if(!Number.isInteger(accessDays)||accessDays<1||accessDays>365){message.textContent='กำหนดระยะเวลา 1–365 วัน';return;}if(field.value.length<12||field.value.length>128){message.textContent='รหัสผ่านต้องมี 12–128 ตัวอักษร';return;}saving=true;busy=true;message.textContent='กำลังตั้งรหัสและเผยแพร่รายงาน...';panel.querySelectorAll('button,input').forEach(b=>b.disabled=true);try{const sharePassword=field.value;const data=await api('publish',{id:meta.id,revision:meta.revision,password:sharePassword,accessDays});meta=data.meta;reports=reports.map(m=>m.id===meta.id?meta:m);field.value='';panel.remove();render();notice('เผยแพร่แล้ว เปิดได้ถึง '+new Date(meta.expiresAt).toLocaleString('th-TH'));showShareSummary(meta,sharePassword);}catch(e){message.textContent=e.message;}finally{saving=false;busy=false;panel.querySelectorAll('button,input').forEach(b=>b.disabled=false);}};
  }
  function showShareSummary(info,password){
    document.getElementById('sr-share-summary')?.remove();const box=document.createElement('div');box.id='sr-share-summary';box.className='sr-overlay';box.style.zIndex='100003';
    box.innerHTML='<div class="sr-password-card sr-share-card" role="dialog" aria-modal="true" aria-labelledby="sr-share-title"><h3 id="sr-share-title">เผยแพร่สำเร็จ · ข้อความพร้อมส่งลูกค้า</h3><p>ตรวจข้อความแล้วกดคัดลอก เพื่อนำไปส่งทาง LINE หรืออีเมลได้เลย</p><textarea id="sr-share-message" readonly aria-label="ข้อความส่งลูกค้า" spellcheck="false"></textarea><p class="sr-share-note">รหัสแสดงเฉพาะครั้งนี้ กรุณาคัดลอกก่อนปิด หน้าต่างนี้ไม่ส่งข้อความให้ลูกค้าอัตโนมัติ</p><div id="sr-share-feedback" role="status"></div><div class="sr-toolbar"><button id="sr-share-copy">คัดลอกข้อความทั้งหมด</button><button id="sr-share-close">ปิด</button></div></div>';
    const until=new Intl.DateTimeFormat('th-TH',{timeZone:'Asia/Bangkok',day:'numeric',month:'long',year:'numeric',hour:'2-digit',minute:'2-digit'}).format(new Date(info.expiresAt));
    const text=['Report & Warranty Checkup','', 'เปิดดูรายงานบริการและตรวจสอบประกันได้ที่','https://www.dongroups.com/warranty.html','', 'กรอก Serial Number ของเครื่อง:',info.serial||report?.fields.serial||'', '', 'รหัสผ่านสำหรับเปิดและดาวน์โหลดรายงาน:',password,'', 'กรุณาดาวน์โหลดเก็บไว้ภายใน '+info.accessDays+' วัน','เปิดได้ถึงวันที่ '+until+' น. (เวลาไทย)','หลังครบกำหนด ระบบจะปิดการเข้าถึงรายงานบนเว็บไซต์โดยอัตโนมัติ','', 'หากต้องการความช่วยเหลือ ติดต่อทีมงานได้เลยครับ'].join('\n');
    box.querySelector('#sr-share-message').value=text;document.body.append(box);
    const area=box.querySelector('#sr-share-message'),feedback=box.querySelector('#sr-share-feedback');
    box.querySelector('#sr-share-copy').onclick=async()=>{try{await navigator.clipboard.writeText(area.value);feedback.textContent='คัดลอกแล้ว พร้อมนำไปส่งลูกค้า';}catch{area.focus();area.select();feedback.textContent='เลือกข้อความแล้ว กด Ctrl+C เพื่อคัดลอก';}};
    const closeSummary=()=>{area.value='';password='';box.remove();document.removeEventListener('keydown',onKey);};const onKey=e=>{if(e.key==='Escape'){e.preventDefault();closeSummary();}};document.addEventListener('keydown',onKey);box.querySelector('#sr-share-close').onclick=closeSummary;box.querySelector('#sr-share-copy').focus();
  }
  function preview(publicView){if(!report)return;const view=publicView?DonnetReport.publicCopy(report):report;const old=document.getElementById('sr-preview');old?.remove();const el=document.createElement('div');el.id='sr-preview';el.className='sr-overlay';el.style.zIndex='100002';el.innerHTML='<div class="sr-preview"><header><b>'+E(publicView?'ตัวอย่างฉบับลูกค้าบน Web':'Preview Report')+'</b><button id="sr-print">พิมพ์ / บันทึก PDF</button><button id="sr-preview-close">✕ ปิด</button></header><iframe title="Report Preview"></iframe></div>';document.body.append(el);const frame=el.querySelector('iframe');frame.srcdoc=DonnetReport.render(view);el.querySelector('#sr-print').onclick=()=>frame.contentWindow.print();el.querySelector('#sr-preview-close').onclick=()=>el.remove();}
  async function publish(){if(busy||!meta||meta.status!=='signed')return;if(!meta.published||!(Date.parse(meta.expiresAt)>Date.now())){publishDialog();return;}if(!confirm('หยุดเผยแพร่รายงานนี้บน Web? ต้นฉบับยังอยู่ใน Tech'))return;busy=true;try{const data=await api('unpublish',{id:meta.id,revision:meta.revision});meta=data.meta;reports=reports.map(m=>m.id===meta.id?meta:m);render();notice('หยุดเผยแพร่แล้ว');}catch(e){notice(e.message);}finally{busy=false;}}
  async function settings(){if(busy)return;if(currentUser?.email!=='admin@dongroups.com'){toast('เฉพาะ Admin ที่ตั้งค่า Report ได้','error');return;}if(dirty&&!confirm('ละทิ้งข้อมูลที่ยังไม่บันทึกเพื่อเปิดตั้งค่าหรือไม่?'))return;dirty=false;mount();busy=true;notice('กำลังโหลดการตั้งค่า...');try{const data=await Promise.all([api('configGet'),api('profilesGet')]);config=Object.assign({},DonnetReport.defaults,data[0].config||{});profiles=data[1].profiles||[];editingProfile='';drawSettings();notice('');}catch(e){notice(e.message);}finally{busy=false;}}
  function drawSettings(){
    const host=document.getElementById('report-workspace'),partner=editingProfile?profiles.find(p=>p.id===editingProfile):null;
    const draft=Object.assign({},DonnetReport.defaults,partner?partner.branding:config);
    host.innerHTML='<h3>โปรไฟล์บริษัท / Partner สำหรับ Report</h3><label>เลือกโปรไฟล์<select id="sr-settings-profile"><option value="">บริษัทหลัก</option>'+profiles.map(p=>'<option value="'+E(p.id)+'" '+(p.id===editingProfile?'selected':'')+'>'+(p.customerId?'👑 ':'')+E(p.branding.company||'Partner ใหม่')+'</option>').join('')+'</select></label><button id="sr-add-partner">+ เพิ่ม Partner</button><p>เลือกบริษัทในหน้าสร้าง Report ได้ ฉบับที่เซ็นแล้วจะคงข้อมูลบริษัทเดิม</p><div class="sr-grid">'+[['company','ชื่อบริษัท / หัว Report'],['serviceTitle','ชื่อ Service Record'],['generalTitle','ชื่อ General Job Sheet'],['footer','Footer ชื่อ / ที่อยู่บริษัท'],['website','Website'],['phone','โทรศัพท์']].map(x=>input('config.'+x[0],x[1],draft[x[0]],x[0]==='footer'?'textarea':'text')).join('')+'</div><div class="sr-logo-upload"><b>Logo บริษัท / Partner</b><p>รองรับ PNG, JPG และ WebP</p><input type="file" id="report-logo" accept="image/png,image/jpeg,image/webp"><button type="button" id="sr-choose-logo">เลือก / อัปโหลด Logo</button><div class="sr-logo-preview"><img id="sr-logo-image" alt="ตัวอย่าง Logo บริษัท" hidden></div></div><div id="report-logo-status">'+(draft.logo?'มี Logo ในโปรไฟล์นี้':'ยังไม่มี Logo')+'</div><button id="sr-remove-logo">ล้าง Logo</button><button id="report-config-save">บันทึกโปรไฟล์</button>';
    host.querySelector('#sr-settings-profile').onchange=e=>{if(dirty&&!confirm('ละทิ้งการแก้ไขที่ยังไม่บันทึกหรือไม่?')){e.target.value=editingProfile;return;}editingProfile=e.target.value;dirty=false;drawSettings();};
    host.querySelector('#sr-add-partner').onclick=()=>{if(dirty&&!confirm('ละทิ้งข้อมูลที่ยังไม่บันทึกหรือไม่?'))return;editingProfile=crypto.randomUUID();profiles.push({id:editingProfile,branding:Object.assign({},DonnetReport.defaults,{company:'',footer:'',website:'',phone:'',logo:''})});dirty=true;drawSettings();};
    host.querySelectorAll('[data-report-path]').forEach(el=>el.oninput=()=>{draft[el.dataset.reportPath.split('.')[1]]=el.value;dirty=true;});
    const logoPreview=host.querySelector('#sr-logo-image');const refreshLogo=()=>{logoPreview.hidden=!draft.logo;if(draft.logo)logoPreview.src=draft.logo;else logoPreview.removeAttribute('src');};refreshLogo();host.querySelector('#sr-choose-logo').onclick=()=>host.querySelector('#report-logo').click();
    host.querySelector('#sr-remove-logo').onclick=()=>{draft.logo='';refreshLogo();dirty=true;document.getElementById('report-logo-status').textContent='ล้าง Logo แล้ว — กดบันทึก';};
    host.querySelector('#report-logo').onchange=async e=>{const file=e.target.files[0];if(!file)return;try{const img=await createImageBitmap(file),canvas=document.createElement('canvas');const scale=Math.min(1,360/img.width,180/img.height);canvas.width=Math.max(1,Math.round(img.width*scale));canvas.height=Math.max(1,Math.round(img.height*scale));canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);draft.logo=canvas.toDataURL('image/png');refreshLogo();img.close();dirty=true;document.getElementById('report-logo-status').textContent='เลือก Logo แล้ว — กดบันทึก';}catch(e){notice('เปิดไฟล์ Logo ไม่ได้');}};
    host.querySelector('#report-config-save').onclick=async()=>{if(busy)return;if(!draft.company.trim()){notice('ระบุชื่อบริษัทก่อนบันทึก');return;}busy=true;try{if(editingProfile){const data=await api('profileSave',{profileId:editingProfile,branding:draft});profiles=data.profiles||[];}else{const data=await api('configSave',{config:draft});config=data.config||draft;}dirty=false;drawSettings();notice('บันทึกโปรไฟล์แล้ว เลือกใช้งานได้ในหน้าสร้าง Report ฉบับเซ็นเดิมไม่เปลี่ยน');}catch(e){notice(e.message);}finally{busy=false;}};
  }
  return {open,close,toggleReference,newReport,load,editRevision,save,preview,publish,settings,addMaterial,clearSignature};
})();
