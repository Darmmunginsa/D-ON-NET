(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.CatalogCache=api;})(typeof globalThis!=='undefined'?globalThis:this,function(){
 'use strict';
 function create(options){
  let account='',generation=0,version=0,store=null,initializing=null,task=null,rows=[],extra={},at='',hasData=false,error='',diskError='',phase='idle',timer=null;
  const clone=value=>JSON.parse(JSON.stringify(value)),email=()=>String(options.actor()||'').trim().toLowerCase(),mine=(who,run)=>who===email()&&who===account&&run===generation;
  const online=()=>options.online?options.online():typeof navigator==='undefined'||navigator.onLine!==false;
  function publish(){options.status?.({phase,hasData,at,error,diskError,count:rows.length});}
  function apply(){options.apply(clone(rows),clone(extra));}
  function valid(data){return data&&Array.isArray(data.rows)&&data.extra&&typeof data.extra==='object'&&!Array.isArray(data.extra);}
  function reset(){generation++;version++;account='';store=null;initializing=null;task=null;rows=[];extra={};at='';hasData=false;error='';diskError='';phase='idle';if(timer!==null){clearInterval(timer);timer=null;}apply();publish();}
  async function initialize(){
   const who=email();if(!who)return false;if(who===account&&initializing)return initializing;if(who===account)return true;
   const seed=options.seed?.();reset();account=who;const run=generation;phase='loading';publish();
   const promise=(async()=>{try{const opened=await options.storage(options.namespace+'|'+who);if(!mine(who,run))return false;store=opened;const cached=await opened.get('catalog');if(!mine(who,run))return false;if(cached){if(!valid(cached))throw Error('สำเนา Catalog ไม่สมบูรณ์');rows=cached.rows;extra=cached.extra;at=cached.at||'';hasData=true;apply();}else if(valid(seed)&&seed.rows.length){rows=clone(seed.rows);extra=clone(seed.extra);hasData=true;apply();}}catch(e){if(mine(who,run))diskError=e.message;}
    if(!mine(who,run))return false;phase=hasData?'cached':'empty';publish();
    if(options.active)timer=setInterval(()=>{if(email()===account&&options.active()&&online())refresh();},60000);
    return true;
   })();initializing=promise;try{return await promise;}finally{if(initializing===promise)initializing=null;}
  }
  function ticket(){return {account:email(),generation,version};}
  function loading(){phase='syncing';error='';publish();}
  function failed(e){phase=online()?'error':'offline';error=e?.message||String(e);publish();}
  async function accept(data,expected){
   if(!valid(data))throw Error('ข้อมูล Catalog จากระบบกลางไม่ครบ');
   const who=email(),run=generation;if(!who||who!==account)return false;
   if(expected&&(expected.account!==who||expected.generation!==run||expected.version!==version))return false;
   version++;rows=clone(data.rows);extra=clone(data.extra);at=new Date().toISOString();hasData=true;error='';phase='fresh';apply();publish();
   const target=store;if(target)try{await target.put('catalog',{schema:1,rows:clone(rows),extra:clone(extra),at});if(mine(who,run))diskError='';}catch(e){if(mine(who,run))diskError=e.message;}
   if(mine(who,run))publish();return true;
  }
  async function refresh(settings={}){
   await initialize();if(!email()||email()!==account)return false;
   if(!online()){failed(Error('ไม่มีการเชื่อมต่ออินเทอร์เน็ต'));if(settings.strict)throw Error('ต้องออนไลน์เพื่อยืนยันข้อมูล Catalog ล่าสุด');return false;}
   if(task){const result=await task;if(settings.strict&&!result)throw Error(error||'โหลด Catalog ไม่สำเร็จ');return result;}
   const who=account,run=generation,expected=ticket();loading();
   const pending=(async()=>{try{const data=await options.fetch();if(!mine(who,run))return false;return await accept(data,expected);}catch(e){if(mine(who,run))failed(e);return false;}})();task=pending;
   try{const result=await pending;if(settings.strict&&!result)throw Error(error||'ข้อมูล Catalog เปลี่ยนระหว่างโหลด กรุณาลองใหม่');return result;}finally{if(task===pending)task=null;}
  }
  async function open(){if(!await initialize()||email()!==account)return false;apply();publish();refresh();return hasData;}
  return {initialize,open,refresh,accept,reset,ticket,current:expected=>!!expected&&expected.account===email()&&email()===account&&expected.generation===generation&&expected.version===version,loading,failed,state:()=>({phase,hasData,at,error,diskError,count:rows.length})};
 }
 function showStatus(document,state){
  const nodes=[document.getElementById('catalog-local-status'),...(document.querySelectorAll?document.querySelectorAll('[data-catalog-local-status]'):[])].filter(Boolean);if(!nodes.length)return;
  const date=state.at?new Date(state.at).toLocaleString('th-TH'):'';
  const labels={idle:'Catalog ยังไม่โหลด',loading:'กำลังเปิด Catalog ในเครื่อง…',empty:'ยังไม่มีสำเนา Catalog ในเครื่อง',cached:'ข้อมูลในเครื่อง',syncing:state.hasData?'กำลัง Sync · แสดงข้อมูลในเครื่อง':'กำลังโหลด Catalog ล่าสุด…',fresh:'อัปเดตจากระบบกลางแล้ว',offline:state.hasData?'ออฟไลน์ · แสดงข้อมูลในเครื่อง':'ออฟไลน์ · ยังไม่มีสำเนา Catalog',error:state.hasData?'Sync ไม่สำเร็จ · แสดงข้อมูลเดิม':'โหลด Catalog ไม่สำเร็จ'};
  for(const node of nodes){node.textContent=(labels[state.phase]||labels.idle)+(state.hasData?' · '+state.count+' รายการ':'')+(date?' · ล่าสุด '+date:'')+(state.diskError?' · เก็บสำเนาในเครื่องไม่ได้':'');
  node.title=[state.error,state.diskError].filter(Boolean).join(' · ');
  node.style.color=['error','offline'].includes(state.phase)?'var(--amber,#d97706)':state.phase==='fresh'?'var(--green,#059669)':'var(--muted,#64748b)';}
 }
 return {create,showStatus};
});
