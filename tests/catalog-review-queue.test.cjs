const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),Queue=require('../shared/catalog-review-queue.js');
function runtime(){
 const tables={Settings:[],Procurement:[],Catalog:[]},writes=[],errors=[],nodes={};let seq=0,failDecision=false;
 const read=async list=>structuredClone(tables[list]||[]),create=async(list,fields)=>{if(failDecision&&String(fields.Title).startsWith('CatalogReview_')&&JSON.parse(fields.Value).status==='approved'){failDecision=false;throw Error('Decision interrupted');}const row={...fields,id:'row-'+(++seq)};tables[list].push(row);writes.push({list,fields});return row;},update=async(list,id,fields)=>{if(failDecision&&String(fields.Title).startsWith('CatalogReview_')&&JSON.parse(fields.Value).status==='approved'){failDecision=false;throw Error('Decision interrupted');}Object.assign(tables[list].find(row=>row.id===id),fields);writes.push({list,fields});};
 function client(kind,{cache=false}={}){const memory=new Map(),cacheModule=require('../shared/catalog-cache.js');const c=vm.createContext({console,Date,CatalogCache:cache?{...cacheModule,create:options=>cacheModule.create({...options,active:undefined,online:()=>true})}:undefined,LocalFirstIDB:{open:async namespace=>({get:async key=>memory.get(namespace+'|'+key),put:async(key,value)=>memory.set(namespace+'|'+key,structuredClone(value))})},CatalogReviewQueue:Queue,CatalogPolicy:require('../shared/catalog-policy.js'),CONFIG:{lists:{settings:'Settings',procurement:'Procurement',catalog:'Catalog'}},_settingsCache:[],quoteItems:[{id:1,type:'item',name:'New UPS',unit:'เครื่อง',price:1500,cost:700,pn:'PN-UPS',desc:'UPS details'}],catalogData:[],currentUser:{email:kind+'@example.com',displayName:kind},editingQuoteId:'q1',vendorsData:[],getListItems:read,createListItem:create,updateListItem:update,document:{addEventListener(){},querySelectorAll:()=>[],getElementById:id=>nodes[id]||(nodes[id]={innerHTML:'',textContent:'',style:{},value:id==='q-no'?'JK1':id==='q-client'?'Customer':''})},isNumeric:value=>Number.isFinite(Number(value)),toast:(message,type)=>{if(type==='error')errors.push(message);},confirm:()=>true,esc:value=>String(value),escHtml:value=>String(value??''),fmt:value=>String(value),CatalogBaskets:{toolbar(){},control:()=>'',filter:rows=>rows},getVendorById:()=>null,renderItems(){},showPage(){}});
 c.putSetting=async(key,value)=>{const old=tables.Procurement.find(row=>row.Title===key);const row=old?(await update('Procurement',old.id,{Value:value}),old):await create('Procurement',{Title:key,Value:value});c._settingsCache=c._settingsCache.filter(r=>r.Title!==key).concat({...row,_srcList:'Procurement'});};
 vm.runInContext(fs.readFileSync(kind==='sale'?'salepro/js/pages/catalog.js':'purchasepro/js/manage.js','utf8'),c);c.catalogLocal=vm.runInContext('CatalogLocal',c);return c;
 }
 return {tables,writes,errors,nodes,client,failDecision:()=>failDecision=true};
}
const pending=(id,name)=>({id,name,price:100,cost:50,byEmail:'legacy@example.com'}),legacy=items=>({id:'legacy',Title:'CatalogPending',Value:JSON.stringify(items)});
test('both legacy queues survive shadowing and same IDs appear only once',()=>{const a=pending('old','Old request'),b=pending('new','Latest request');assert.deepEqual(Queue.merge([legacy([a,b])],[legacy([a])]).map(i=>i.id),['old','new']);assert.equal(Queue.merge([legacy([b])],[legacy([a])]).length,2);});
test('Sale sends into a per-request row; buyer opens an already-loaded Catalog and sees it',async()=>{const r=runtime(),sale=r.client('sale'),buyer=r.client('purchase');await buyer.loadCatalogAndRender();assert.match(r.nodes['cat-pending-card'].innerHTML,/ไม่มีคำขอ/);await sale.sendItemToCatalogReview(1);assert.equal(r.tables.Settings.length,1);assert.match(r.tables.Settings[0].Title,/^CatalogReview_CP/);await buyer.showPage('catalog');await new Promise(resolve=>setImmediate(resolve));assert.match(r.nodes['cat-pending-card'].innerHTML,/New UPS/);assert.match(r.nodes['cat-pending-card'].innerHTML,/sale/);assert.match(r.nodes['cat-pending-navcount'].innerHTML,/>1</);assert.equal(r.errors.length,0);});
test('separate sales with stale local caches never overwrite other requests',async()=>{const r=runtime(),a=r.client('sale'),b=r.client('sale');b.quoteItems[0].name='Other UPS';await Promise.all([a.sendItemToCatalogReview(1),b.sendItemToCatalogReview(1)]);const buyer=r.client('purchase');const items=await buyer.loadCatalogPending();assert.equal(items.length,2);assert.deepEqual(new Set(items.map(p=>p.name)),new Set(['New UPS','Other UPS']));});
test('buyer imports metadata, records decision, and old legacy copies cannot resurrect an approved request',async()=>{const r=runtime(),p={...pending('legacy-id','Legacy UPS'),pn:'PN-1',unit:'เครื่อง',desc:'Specs'};r.tables.Settings.push(legacy([p]));r.tables.Procurement.push(legacy([p]));const buyer=r.client('purchase');await buyer.approveCatalogPending(p.id);assert.equal(r.tables.Catalog.length,1);assert.equal(r.tables.Catalog[0].CatalogReviewID,p.id);assert.equal(r.tables.Catalog[0].Description,'Specs');assert.equal((await buyer.loadCatalogPending()).length,0);assert.equal(JSON.parse(r.tables.Settings.find(row=>row.Title==='CatalogReview_'+p.id).Value).status,'approved');await buyer.approveCatalogPending(p.id);assert.equal(r.tables.Catalog.length,1);assert.equal(JSON.parse(r.tables.Settings[0].Value).length,1,'legacy source is retained');assert.deepEqual(r.errors,[]);});
test('rejection is shared with Sale and never creates a product',async()=>{const r=runtime(),sale=r.client('sale'),buyer=r.client('purchase');await sale.sendItemToCatalogReview(1);const p=(await buyer.loadCatalogPending())[0];await buyer.rejectCatalogPending(p.id);assert.equal(r.tables.Catalog.length,0);const later=r.client('sale');later._settingsCache=r.tables.Settings;assert.equal(later._getCatalogPending().length,0);});
test('retry after product creation but failed decision reuses the linked product',async()=>{const r=runtime(),sale=r.client('sale'),buyer=r.client('purchase');await sale.sendItemToCatalogReview(1);const p=(await buyer.loadCatalogPending())[0];r.failDecision();await buyer.approveCatalogPending(p.id);assert.equal(r.tables.Catalog.length,1);assert.equal((await buyer.loadCatalogPending()).length,1);await buyer.approveCatalogPending(p.id);assert.equal(r.tables.Catalog.length,1);assert.equal((await buyer.loadCatalogPending()).length,0);});
test('malformed or failed queue reads show an error, not a falsely empty queue',async()=>{const r=runtime();r.tables.Settings.push({Title:'CatalogPending',Value:'invalid'});const buyer=r.client('purchase');await buyer.loadCatalogAndRender();assert.match(r.nodes['cat-pending-card'].textContent,/โหลดคิว Catalog ไม่สำเร็จ/);assert.equal(r.errors.length,1);assert.equal(r.tables.Catalog.length,0);});
test('both apps load the same queue module before their queue UI scripts',()=>{for(const [app,file] of [['salepro','js/pages/catalog.js'],['purchasepro','js/manage.js']]){const html=fs.readFileSync(app+'/index.html','utf8');assert.ok(html.indexOf('shared/catalog-review-queue.js')<html.indexOf(file));}});

function attachSaleSync(sale){
 Object.assign(sale.CONFIG.lists,{quotations:'Quotations',company:'Company'});
 Object.assign(sale,{userRoles:{isAdmin:false,isApprover:false},BasketPersistence:{idle:async()=>{},retry:async()=>{}},_bkKey:key=>key,loadBaskets(){},loadApprovalTiers:async()=>{},loadUserRoles:async()=>{},renderDash(){},renderQuotes(){},renderApprove(){},renderPayment(){},updateBadge(){},checkFollowUpsDue:async()=>{}});
 vm.runInContext(fs.readFileSync('salepro/js/sync.js','utf8'),sale);
}
test('full handoff: Sale submits, Purchase imports, Sale Sync renders the product and reviewed legacy requests never return',async()=>{
 const r=runtime(),sale=r.client('sale'),buyer=r.client('purchase');attachSaleSync(sale);
 await sale.sendItemToCatalogReview(1);
 const request=(await buyer.loadCatalogPending())[0];
 assert.equal(request.name,'New UPS');
 // Deliberately leave stale copies behind in both old stores.
 r.tables.Settings.push(legacy([request]));r.tables.Procurement.push(legacy([request]));
 await buyer.loadCatalogAndRender();assert.match(r.nodes['cat-pending-card'].innerHTML,/New UPS/);
 await buyer.approveCatalogPending(request.id);
 const product=r.tables.Catalog[0];assert.equal(r.tables.Catalog.length,1);assert.equal(product.CatalogReviewID,request.id);
 for(let cycle=0;cycle<3;cycle++){
   assert.equal(await sale.syncAll(),true);
   assert.match(r.nodes['cat-grid'].innerHTML,/New UPS/);assert.match(r.nodes['cat-grid'].innerHTML,/PN-UPS/);
   assert.match(r.nodes['cat-grid'].innerHTML,/1500/);assert.match(r.nodes['cat-grid'].innerHTML,/700/);
   assert.equal(sale.catalogData[0].Description,'UPS details');assert.equal(sale.catalogData[0].Unit,'เครื่อง');
   assert.equal(sale._itemCatalogState(sale.quoteItems[0]),'in');
   assert.equal(sale._getCatalogPending().length,0);
   await buyer.loadCatalogAndRender();assert.match(r.nodes['cat-pending-card'].innerHTML,/ไม่มีคำขอ/);
   assert.equal((await buyer.loadCatalogPending()).length,0);
 }
 const before=r.tables.Settings.length;await sale.sendItemToCatalogReview(1);assert.equal(r.tables.Settings.length,before);
 const reopenedBuyer=r.client('purchase');assert.equal((await reopenedBuyer.loadCatalogPending()).length,0);
 assert.equal(r.tables.Catalog.length,1);assert.deepEqual(r.errors,[]);
});
test('importing one request leaves the other pending and visible after Sale Sync',async()=>{
 const r=runtime(),first=r.client('sale'),second=r.client('sale'),buyer=r.client('purchase');second.quoteItems[0].name='Other UPS';
 await first.sendItemToCatalogReview(1);await second.sendItemToCatalogReview(1);const requests=await buyer.loadCatalogPending();
 await buyer.approveCatalogPending(requests.find(p=>p.name==='New UPS').id);attachSaleSync(first);assert.equal(await first.syncAll(),true);
 assert.deepEqual(Array.from(first._getCatalogPending(),p=>p.name),['Other UPS']);assert.equal(r.tables.Catalog.length,1);assert.deepEqual(r.errors,[]);
});

test('real cache adapters keep the Sale-to-buyer import handoff working through background refresh',async()=>{
 const r=runtime(),sale=r.client('sale',{cache:true}),buyer=r.client('purchase',{cache:true});
 await sale.catalogLocal.initialize();await sale.catalogLocal.refresh();await sale.sendItemToCatalogReview(1);
 const request=(await buyer.loadCatalogPending())[0];await buyer.approveCatalogPending(request.id);await buyer.catalogLocal.refresh();
 assert.equal(r.tables.Catalog.length,1);assert.equal((await buyer.loadCatalogPending()).length,0);
 await sale.catalogLocal.open();await sale.catalogLocal.refresh();
 assert.match(r.nodes['cat-grid'].innerHTML,/New UPS/);assert.match(r.nodes['cat-grid'].innerHTML,/PN-UPS/);assert.match(r.nodes['cat-grid'].innerHTML,/700/);
 assert.equal(sale._itemCatalogState(sale.quoteItems[0]),'in');assert.equal(sale.catalogLocal.state().phase,'fresh');
 assert.equal((await buyer.loadCatalogPending()).length,0);assert.deepEqual(r.errors,[]);sale.catalogLocal.reset();buyer.catalogLocal.reset();
});
test('a delayed full Sale Sync cannot replace newer Catalog rows or costs from background refresh',async()=>{
 const r=runtime(),sale=r.client('sale',{cache:true});attachSaleSync(sale);await sale.catalogLocal.initialize();
 let release;sale.getListItemsMulti=()=>new Promise(resolve=>release=resolve);const fullSync=sale.syncAll();await new Promise(resolve=>setImmediate(resolve));
 await sale.catalogLocal.accept({rows:[{id:'latest',Title:'Newest product',Price:2000,Unit:'เครื่อง'}],extra:{latest:{cost:1200,pn:'NEW-PN'}}});
 release({Catalog:[{id:'old',Title:'Old product',Price:10}],Quotations:[],Settings:[],Procurement:[{Title:'CatalogExtra',Value:JSON.stringify({old:{cost:1}})}],Company:[]});
 assert.equal(await fullSync,true);assert.equal(sale.catalogData[0].id,'latest');assert.equal(sale.catExtra('latest').cost,1200);assert.match(r.nodes['cat-grid'].innerHTML,/Newest product/);assert.doesNotMatch(r.nodes['cat-grid'].innerHTML,/Old product/);assert.deepEqual(r.errors,[]);sale.catalogLocal.reset();
});
