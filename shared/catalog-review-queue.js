(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.CatalogReviewQueue=api;})(typeof globalThis!=='undefined'?globalThis:this,function(){
 'use strict';
 const prefix='CatalogReview_';
 function related(row){return row.Title==='CatalogPending'||String(row.Title||'').startsWith(prefix);}
 function parse(row){try{return JSON.parse(row.Value||'null');}catch(_){throw Error('ข้อมูลคิว Catalog ไม่ถูกต้อง กรุณาตรวจ '+row.Title);}}
 function merge(settings,procurement){
  const byId=new Map();
  // Old submissions may exist in both lists. Sale's Settings copy wins an identical ID.
  for(const rows of [procurement,settings])for(const row of rows||[])if(row.Title==='CatalogPending'){
   const values=parse(row);if(values!==null&&!Array.isArray(values))throw Error('รูปแบบ CatalogPending ไม่ถูกต้อง');
   for(const item of values||[])if(item&&item.id)byId.set(String(item.id),{...item,status:'pending'});
  }
  // Per-request decisions override legacy copies so reviewed rows cannot reappear.
  for(const rows of [procurement,settings])for(const row of rows||[])if(String(row.Title||'').startsWith(prefix)){
   const item=parse(row);if(!item||!item.id||row.Title!==prefix+item.id||!['pending','approved','rejected'].includes(item.status))throw Error('รายการคิว Catalog ไม่สมบูรณ์');
   byId.set(String(item.id),item);
  }
  return [...byId.values()].filter(item=>item.status==='pending');
 }
 async function read(options){const [settings,procurement]=await Promise.all([options.read(options.settings),options.read(options.procurement)]);return {settings,procurement,items:merge(settings,procurement)};}
 async function write(options,item){
  if(!item?.id||!item.name||!['pending','approved','rejected'].includes(item.status))throw Error('คำขอ Catalog ไม่สมบูรณ์');
  const title=prefix+item.id,rows=await options.read(options.settings),existing=rows.find(row=>row.Title===title),fields={Title:title,Value:JSON.stringify(item)};
  if(existing){await options.update(options.settings,existing.id,fields);return {...existing,...fields,_srcList:options.settings};}
  const saved=await options.create(options.settings,fields);return {...saved,...fields,_srcList:options.settings};
 }
 function cached(cache,settings,procurement){return merge((cache||[]).filter(row=>row._srcList!==procurement),(cache||[]).filter(row=>row._srcList===procurement));}
 function replace(cache,snapshot,settings,procurement){return [...(cache||[]).filter(row=>!related(row)),...snapshot.procurement.filter(related).map(row=>({...row,_srcList:procurement})),...snapshot.settings.filter(related).map(row=>({...row,_srcList:settings}))];}
 function remember(cache,row){return [...(cache||[]).filter(old=>!(old.Title===row.Title&&old._srcList===row._srcList)),row];}
 return {merge,read,write,cached,replace,remember};
});
