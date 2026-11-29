(function(root){'use strict';
const normalize=value=>String(value??'').normalize('NFKC').trim().toLowerCase();
function filter(jobs,status='all',search=''){const words=normalize(search).split(/\s+/).filter(Boolean);return jobs.filter(item=>(status==='all'||item.job.status===status)&&words.every(word=>normalize([item.quoteTitle,item.customer,item.job.contactName,item.job.contactPhone,item.job.materials,item.job.note,item.q?.SiteAddress,item.q?.CustomerAddress].join(' ')).includes(word)));}
function counts(jobs){const result={all:jobs.length,assigned:0,accepted:0,inprogress:0,completed:0};for(const item of jobs)if(item.job.status in result&&item.job.status!=='all')result[item.job.status]++;return result;}
function escape(value){return String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
const api={filter,counts,escape};if(typeof module==='object'&&module.exports)module.exports=api;else root.TechDashboard=api;
})(globalThis);
