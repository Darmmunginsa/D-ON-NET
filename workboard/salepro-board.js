(function(root){'use strict';
const lists=['ติดตั้ง','นัดชำระเงิน','หมดอายุ','PM / MA','นัดหมาย','Google ส่วนตัว','รวมงานเสร็จแล้ว'].map((Title,i)=>({id:101+i,Title,Order:i*1000}));
const groups={install:101,payment:102,expiry:103,service:104,personal:105,google:106};
const text=v=>String(v??''),cancelled=v=>/^(cancelled|canceled|rejected|lost)$/i.test(text(v));
function collect(data,cards,calendar){
 const live=cards.filter(c=>!cancelled(c.q.Status)),quotes=live.map(c=>({...c.q,id:c.id,PaidAmount:c.settled}));
 const contracts=(data.contracts||[]).map(r=>{const v=JSON.parse(r.Value||'{}');if(!v||typeof v!=='object'||Array.isArray(v))throw Error('ข้อมูลสัญญาไม่ถูกต้อง');return {...v,spId:r.id};});
 const result=calendar.collect(quotes,contracts,data.settings||[]);if(result.problems.length)throw Error(result.problems.join(' · '));
 const events=result.events,known=new Set(events.map(e=>e.id));
 for(const c of live){const base={quoteId:c.id,client:c.customer,ref:c.title,owner:c.q.SaleName||c.q.SaleEmail,source:'quote'};
  c.jobs.forEach((j,i)=>{const id='job:'+c.id+':'+(j.id??i);if(cancelled(j.status)||known.has(id))return;events.push({...base,id,type:'install',title:j.note||'งานติดตั้ง / งานช่าง',date:'',time:'',done:j.status==='completed',status:j.status,detail:j.materials||'',owner:j.techName||j.techEmail||base.owner});});
  const due=c.q.PaymentDueDate||c.ds.paymentDueDate;
  if(due&&c.total>0&&c.outstanding<=.009)events.push({...base,id:'pay:'+c.id,type:'payment',title:'รับชำระครบแล้ว',date:calendar.date(due),time:'',done:true});
  (c.ds.expiries||[]).forEach((e,i)=>{if(e?.renewed)events.push({...base,id:'expiry:'+c.id+':'+(e.id??i),type:'expiry',title:text(e.type)+' '+text(e.name),date:calendar.date(e.expiryDate),time:'',done:true,detail:text(e.serial)});});
 }
 const quoteIds=new Set(live.map(c=>text(c.id)));
 for(const c of contracts){const linked=Array.isArray(c.quoteId)?c.quoteId.map(text):text(c.quoteId).split(',').map(s=>s.trim()).filter(Boolean);if(cancelled(c.status)||(linked.length&&!linked.some(id=>quoteIds.has(id))))continue;const plan=c.serviceAgreement||{};(plan.visits||[]).forEach((v,i)=>{const id='service:'+c.spId+':'+(v?.id??i);if(!v||cancelled(v.status)||known.has(id))return;events.push({id,type:'service',source:'contract',contractId:c.spId,client:c.party,ref:c.contractNo||c.name,title:(plan.type||'PM / MA')+' · '+text(c.name),date:'',time:'',detail:v.note||'',owner:v.team||c.coordinator,done:v.status==='completed'});});}
 for(const r of data.settings||[]){if(!text(r.Title).startsWith('PersonalEvent_v1_'))continue;const v=JSON.parse(r.Value||'{}');if(cancelled(v.status))continue;const date=calendar.date(v.date);if(!date)throw Error('วันที่นัดหมายไม่ถูกต้อง');events.push({id:'appointment:'+r.id,type:'personal',source:'appointment',date,time:/^\d{2}:\d{2}$/.test(v.time||'')?v.time:'',title:v.title||'นัดหมาย',detail:v.note||'',owner:v.ownerName||v.owner||'',done:v.status==='completed',durationMinutes:v.durationMinutes});}
 return events.sort((a,b)=>(text(a.date)+text(a.time)).localeCompare(text(b.date)+text(b.time))||a.id.localeCompare(b.id));
}
function project(events,records,email,model,google=[]){
 const all=events.concat(google),ids=new Map(),used=new Set();for(const e of [...all].sort((a,b)=>a.id.localeCompare(b.id))){let n=2166136261;for(const c of e.id)n=Math.imul(n^c.charCodeAt(0),16777619);n=1200000000+(n>>>0)%700000000;while(used.has(n))n++;used.add(n);ids.set(e.id,n);}
 const source=all.map((e,i)=>{const start=e.start|| (e.date?e.date+'T'+(e.time||'00:00')+':00+07:00':null),duration=Number(e.durationMinutes),end=e.end||(start?(e.time?duration>0?new Date(Date.parse(start)+duration*60000).toISOString():start:e.date+'T23:59:00+07:00'):null);return {id:ids.get(e.id),Title:[e.ref,e.client,e.title].filter(Boolean).join(' · '),ListID:e.done?107:groups[e.type]||105,Order:i*1000,StartDate:start,DueDate:end,Status:e.done?'Done':e.status==='inprogress'?'In Progress':'To do',Priority:'Medium',PlanNote:[e.detail,e.amount!=null?'คงค้าง '+Number(e.amount).toLocaleString('th-TH')+' บาท':'',!start?'ยังไม่กำหนดวัน':''].filter(Boolean).join('\n'),Description:'ต้นทาง: '+(e.type==='google'?'Google Calendar':e.source==='contract'?'สัญญา PM / MA':'SalePro')+' · '+(e.owner||''),Members:e.owner||'',Checklist:'[]',Flow:'{}',__source:e.source,__eventId:e.id,__quoteId:e.quoteId||'',__url:(()=>{try{const u=new URL(e.url);return u.protocol==='https:'&&['www.google.com','calendar.google.com'].includes(u.hostname)?u.href:'https://calendar.google.com/';}catch{return 'https://calendar.google.com/';}})(),IsArchived:false};});
 const personal=model.cards(records,email).map(c=>({...c,ListID:c.Status==='Done'||c.Status==='Closed'?107:105}));
 return {title:'SalePro',lists:structuredClone(lists),cards:source.concat(personal.filter(c=>!c.IsArchived)),archivedCards:personal.filter(c=>c.IsArchived)};
}
const api={lists,collect,project};if(typeof module==='object'&&module.exports)module.exports=api;else root.SaleProBoard=api;
})(globalThis);
