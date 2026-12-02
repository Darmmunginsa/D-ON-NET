(function(root){'use strict';
const pad=n=>String(n).padStart(2,'0'),date=s=>new Date(s.slice(0,10)+'T00:00:00Z');
function dayAdd(s,n){const d=date(s);d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);}
function days(a,b){return Math.round((date(b)-date(a))/86400000);}
function shift(value,n){return value?dayAdd(value,n)+value.slice(10):'';}
function minutes(value,n){const d=new Date(value+':00Z');d.setUTCMinutes(d.getUTCMinutes()+n);return d.toISOString().slice(0,16);}
function period(selected,mode){const d=date(selected);if(mode==='month'){const first=selected.slice(0,7)+'-01',count=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,0)).getUTCDate();return {start:first,count};}return {start:dayAdd(selected,-((d.getUTCDay()+6)%7)),count:7};}
function entries(records,cards,email,scope='mine'){
 const activeBoards=new Set(records.filter(r=>{try{const m=JSON.parse(r.value.clientboard?.Brief||'null');return m?.kind==='personal-board-v1'&&m.state==='active';}catch{return false;}}).map(r=>r.id));
 const personal=records.filter(r=>!r.value.clientboard?.Config&&!r.value.clientboard?.Archived&&(()=>{try{const m=JSON.parse(r.value.clientboard?.Brief||'null');return m?.kind!=='board-card-v1'||activeBoards.has(m.boardId);}catch{return true;}})()&&!(()=>{try{return JSON.parse(r.value.clientboard?.Brief||'null')?.kind&&['source-plan-v1','personal-board-v1'].includes(JSON.parse(r.value.clientboard.Brief).kind);}catch{return false;}})()).map(r=>({...r.value,id:'personal:'+r.id,record:r,source:'personal',editable:true,allDay:(()=>{try{const d=JSON.parse(r.value.clientboard?.DateFields||'null');return !!(d&&d.nativeStart===r.value.start&&d.nativeEnd===r.value.end&&d.allDay);}catch{return false;}})()}));if(scope==='personal')return personal;
 const work=[];for(const c of cards){if(c.lane==='archived')continue;const sale=String(c.q.SaleEmail||'').toLowerCase()===email;
  c.jobs.forEach(j=>{if(j.status==='cancelled'||(!sale&&scope!=='all'&&String(j.techEmail||'').toLowerCase()!==email))return;const start=String(j.scheduledAt||'').slice(0,16),duration=Number(j.durationMinutes);work.push({id:'company:'+c.id+':'+j.id,source:'company',editable:false,kind:'task',title:c.title+' · '+c.customer,start,end:start&&duration>0?minutes(start,duration):'',status:j.status==='completed'?'done':j.status==='inprogress'?'doing':'todo',note:j.note||j.materials||'',quoteId:c.id,owner:j.techName||j.techEmail||'',checklist:[]});});
  if((sale||scope==='all')&&!c.jobs.length&&c.next)work.push({id:'company:queue:'+c.id,source:'company',editable:false,kind:'task',title:c.title+' · นัดหน้างาน',start:c.next.slice(0,16),end:'',status:'todo',quoteId:c.id,owner:c.q.SaleName||'',checklist:[]});
  const due=c.ds.paymentDueDate||c.q.PaymentDueDate;if((sale||scope==='all')&&due&&c.outstanding>0)work.push({id:'company:payment:'+c.id,source:'company',editable:false,kind:'task',title:c.title+' · ติดตามรับชำระ',start:String(due).slice(0,10)+'T00:00',end:'',allDay:true,status:'todo',quoteId:c.id,checklist:[]});
 }return [...personal,...work];
}
function conflicts(entries){const active=entries.filter(e=>e.start&&!e.allDay&&e.status!=='done'),ids=new Set();for(let i=0;i<active.length;i++)for(let j=i+1;j<active.length;j++){const a=active[i],b=active[j];if((a.end&&b.end?a.start<b.end&&b.start<a.end:a.start===b.start)){ids.add(a.id);ids.add(b.id);}}return ids;}
function lastDay(e){return e.end&&e.end>e.start&&e.end.endsWith('T00:00')?dayAdd(e.end,-1):(e.end||e.start||'').slice(0,10);}
function onDay(e,day){return !!e.start&&e.start.slice(0,10)<=day&&lastDay(e)>=day;}
function moved(value,delta,edge='move'){const next={...value};if(edge!=='end')next.start=shift(value.start,delta);if(edge!=='start')next.end=shift(value.end,delta);if(!next.start||!next.end||next.end<=next.start)throw Error('เวลาสิ้นสุดต้องหลังเวลาเริ่ม');return next;}
const api={dayAdd,days,shift,minutes,period,entries,conflicts,onDay,lastDay,moved,pad};if(typeof module==='object'&&module.exports)module.exports=api;else root.PlannerCore=api;
})(globalThis);
