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
 // A finished sale without a field visit is still a finished job. Keep it visible,
 // but never manufacture a completion date from its quotation/creation date.
 for(const c of live.filter(c=>c.lane==='done')){const dates=[c.ds.closedAt,c.ds.completedAt,...c.jobs.filter(j=>j.status==='completed').flatMap(j=>[j.completedAt,j.finishedAt,j.scheduledAt])].filter(Boolean).map(v=>calendar.date(v)).filter(Boolean).sort();for(let i=events.length-1;i>=0;i--)if(events[i].quoteId===c.id&&events[i].done)events.splice(i,1);events.push({id:'finished:'+c.id,type:'finished',source:'quote',quoteId:c.id,ref:c.title,client:c.customer,title:'งานขายเสร็จแล้ว',date:dates.at(-1)||'',time:'',done:true,detail:dates.length?'':'งานปิดแล้ว · ยังไม่มีวันจบงานที่บันทึกไว้'});}
 const quoteIds=new Set(live.map(c=>text(c.id)));
 for(const c of contracts){const linked=Array.isArray(c.quoteId)?c.quoteId.map(text):text(c.quoteId).split(',').map(s=>s.trim()).filter(Boolean);if(cancelled(c.status)||(linked.length&&!linked.some(id=>quoteIds.has(id))))continue;const plan=c.serviceAgreement||{};(plan.visits||[]).forEach((v,i)=>{const id='service:'+c.spId+':'+(v?.id??i);if(!v||cancelled(v.status)||known.has(id))return;events.push({id,type:'service',source:'contract',contractId:c.spId,client:c.party,ref:c.contractNo||c.name,title:(plan.type||'PM / MA')+' · '+text(c.name),date:'',time:'',detail:v.note||'',owner:v.team||c.coordinator,done:v.status==='completed'});});}
 for(const r of data.settings||[]){if(!text(r.Title).startsWith('PersonalEvent_v1_'))continue;const v=JSON.parse(r.Value||'{}');if(cancelled(v.status))continue;const date=calendar.date(v.date);if(!date)throw Error('วันที่นัดหมายไม่ถูกต้อง');events.push({id:'appointment:'+r.id,type:'personal',source:'appointment',date,time:/^\d{2}:\d{2}$/.test(v.time||'')?v.time:'',title:v.title||'นัดหมาย',detail:v.note||'',owner:v.ownerName||v.owner||'',done:v.status==='completed',durationMinutes:v.durationMinutes});}
 for(const e of events){let target=null,raw=null;
  const c=live.find(c=>c.id===e.quoteId);
  if(e.id.startsWith('job:')&&c){const i=c.jobs.findIndex((j,i)=>e.id==='job:'+c.id+':'+(j.id??i));raw=c.jobs[i];target={kind:'job',quoteId:c.id,index:i};}
  else if(e.id.startsWith('pay:')&&c){raw={due:c.q.PaymentDueDate||c.ds.paymentDueDate||''};target={kind:'payment',quoteId:c.id};}
  else if(e.id.startsWith('expiry:')&&c){const i=(c.ds.expiries||[]).findIndex((v,i)=>e.id==='expiry:'+c.id+':'+(v.id??i));raw=c.ds.expiries[i];target={kind:'expiry',quoteId:c.id,index:i};}
  else if(e.id.startsWith('queue:')){const r=(data.settings||[]).find(r=>e.id==='queue:'+r.id);if(r){raw=JSON.parse(r.Value);target={kind:'queue',id:r.id};}}
  else if(e.source==='appointment'){const r=(data.settings||[]).find(r=>e.id==='appointment:'+r.id);raw=JSON.parse(r.Value);target={kind:'appointment',id:r.id};}
  else if(e.id.startsWith('service:')){const contract=contracts.find(c=>text(c.spId)===text(e.contractId));const i=(contract?.serviceAgreement?.visits||[]).findIndex((v,i)=>e.id==='service:'+contract.spId+':'+(v.id??i));raw=contract?.serviceAgreement?.visits[i];target={kind:'service',id:contract?.spId,index:i};}
  if(raw&&target&&!e.done){e.target={...target,expected:JSON.stringify(raw)};e.end=raw.timelineEnd?raw.timelineEnd+':00+07:00':null;}
 }
 return events.sort((a,b)=>(text(a.date)+text(a.time)).localeCompare(text(b.date)+text(b.time))||a.id.localeCompare(b.id));
}
function project(events,records,email,model,google=[]){
 const linked=typeof LinkedPlan!=='undefined'?LinkedPlan:typeof module==='object'?require('./linked-plan.js'):null,plans=records.filter(r=>linked?.meta(r)),available=new Set(events.concat(google).map(e=>e.id)),orphans=plans.filter(r=>!available.has(linked.meta(r).eventId)),all=events.concat(google,...orphans.map(r=>{const m=linked.meta(r);return {id:m.eventId,type:'personal',source:m.source,title:m.sourceTitle,done:m.group===107,__orphan:true};})),ids=new Map(),used=new Set();for(const e of [...all].sort((a,b)=>a.id.localeCompare(b.id))){let n=2166136261;for(const c of e.id)n=Math.imul(n^c.charCodeAt(0),16777619);n=1200000000+(n>>>0)%700000000;while(used.has(n))n++;used.add(n);ids.set(e.id,n);}
 const source=all.map((e,i)=>{const start=e.start|| (e.date?e.date+'T'+(e.time||'00:00')+':00+07:00':null),duration=Number(e.durationMinutes),end=e.end||(start?(e.time?duration>0?new Date(Date.parse(start)+duration*60000).toISOString():start:e.date+'T23:59:00+07:00'):null);return {id:ids.get(e.id),Title:[e.ref,e.client,e.title].filter(Boolean).join(' · '),ListID:e.done?107:groups[e.type]||105,Order:i*1000,StartDate:start,DueDate:end,Status:e.done?'Done':e.status==='inprogress'?'In Progress':'To do',Priority:'Medium',PlanNote:[e.detail,e.amount!=null?'คงค้าง '+Number(e.amount).toLocaleString('th-TH')+' บาท':'',!start?'ยังไม่กำหนดวัน':''].filter(Boolean).join('\n'),Description:'ต้นทาง: '+(e.type==='google'?'Google Calendar':e.source==='contract'?'สัญญา PM / MA':'SalePro')+' · '+(e.owner||''),Members:e.owner||'',Checklist:'[]',Flow:'{}',__target:e.target||null,__source:e.source,__eventId:e.id,__quoteId:e.quoteId||'',__url:(()=>{try{const u=new URL(e.url);return u.protocol==='https:'&&['www.google.com','calendar.google.com'].includes(u.hostname)?u.href:'https://calendar.google.com/';}catch{return 'https://calendar.google.com/';}})(),IsArchived:false};});
 const merged=source.map(c=>{const r=plans.find(r=>linked.meta(r).eventId===c.__eventId);if(r){const m=linked.meta(r);if(orphans.includes(r)){const own=model.cards([r],email)[0];c={...c,Title:own.Title,StartDate:own.StartDate,DueDate:own.DueDate,Status:own.Status,ListID:m.group,__sourceMissing:true,__quoteId:m.quoteId,__sourceStatus:m.sourceStatus};}return linked.merge(c,r,email,model);}return {...c,Status:'To do',__privateId:'linked:'+c.__eventId,__revision:0,__linkedPlan:true,__sourceStatus:c.Status};});
 const personal=model.cards(records.filter(r=>!linked?.meta(r)),email).map(c=>({...c,ListID:c.Status==='Done'||c.Status==='Closed'?107:105}));
 const numbers=new Map(model.cards(records,email).map(c=>{const r=records.find(r=>r.id===c.__privateId),m=linked?.meta(r);return [c.id,m?ids.get(m.eventId):personal.find(p=>p.__privateId===r.id)?.id];}));for(const c of merged.concat(personal))if(c.LinkedCards)c.LinkedCards=String(c.LinkedCards).split(',').map(Number).map(n=>numbers.get(n)||n).join(',');
 return {title:'SalePro',lists:structuredClone(lists),cards:merged.filter(c=>!c.IsArchived).concat(personal.filter(c=>!c.IsArchived)),archivedCards:merged.filter(c=>c.IsArchived).concat(personal.filter(c=>c.IsArchived))};
}
const api={lists,collect,project};if(typeof module==='object'&&module.exports)module.exports=api;else root.SaleProBoard=api;
})(globalThis);
