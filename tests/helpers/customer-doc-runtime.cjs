const fs=require('node:fs'),vm=require('node:vm');
module.exports=function runtime(){
 const tables={Settings:[{id:'company',Title:'CompanyExtra',Value:JSON.stringify({DocNoFormat:'IV{BB}-{NNN}'})},{id:'deal-q',Title:'DealStatus_q',Value:JSON.stringify({custPOs:[{poNumber:'PO1'}]})},{id:'deal-b',Title:'DealStatus_b',Value:JSON.stringify({custPOs:[{poNumber:'PO2'}]})}],Quotations:[{id:'q',Title:'JK01',ClientName:'Customer A',SaleEmail:'sale@example.com',Status:'Approved'},{id:'b',Title:'JK02',ClientName:'Customer B',SaleEmail:'other@example.com',Status:'Approved'}],CustomerDocuments:[],SalesTaxInvoices:[],Payments:[],Company:[]};
 let next=0,held=false,writes=0,fail=false;
 const context=vm.createContext({console,Date,Number,JSON,LockService:{getScriptLock:()=>({waitLock(){if(held)throw Error('Nested lock');held=true;},releaseLock(){held=false;}})},Utilities:{formatDate:()=> '2026-12-20'},_uuid:()=> 'id-'+(++next),listRows:table=>JSON.parse(JSON.stringify(tables[table]||[])),stockWrite(table,id,fields){if(!held)throw Error('Mutation outside lock');if(fail){fail=false;throw Error('Simulated sheet write failure');}const rows=tables[table]||(tables[table]=[]),index=rows.findIndex(r=>r.id===id),row={id,...fields};if(index<0)rows.push(row);else rows[index]=row;writes++;}});
 vm.runInContext(fs.readFileSync('salepro/apps-script/CustomerDocuments.gs','utf8'),context);
 vm.runInContext(fs.readFileSync('salepro/apps-script/CustomerReceipts.gs','utf8'),context);
 const request=(op,values={})=>context.customerDocumentHandle({op,quoteId:'q',kind:'tax',date:'2026-12-20',requestId:'request-'+(++next),_actor:{email:'sale@example.com'},...values});
 return {tables,context,request,plan:(values={})=>request('plan',values).plan,issue:(values={})=>{const plan=request('plan',values).plan;return request('issue',{...values,expected:plan.expected});},writes:()=>writes,failNext:()=>fail=true};
};
