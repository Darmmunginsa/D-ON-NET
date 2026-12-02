(function(root){'use strict';
function record(records,boards){return records.find(r=>boards.isBoard(r)&&boards.meta(r).systemExtension===true);}
function value(lists,boards){return boards.boardValue({kind:'personal-board-v1',systemExtension:true,title:'คอลัมน์เพิ่มเติม SalePro',description:'คอลัมน์ส่วนตัวใน Board ระบบ',color:'#0079bf',state:'active',favorite:false,lists:structuredClone(lists)});}
function configure(row,op,args,records,boards,linked){const id=args?.[0];if(['rename','remove','reorder'].includes(op)&&id<1001)throw Error('คอลัมน์ระบบแก้ชื่อ ย้าย หรือลบไม่ได้');if(op==='remove'&&records.some(r=>linked.meta(r)?.group===id))throw Error('ย้ายแผนออกก่อน รวมรายการที่เก็บถาวร');return boards.configure(row,op,args,records);}
const api={record,value,configure};if(typeof module==='object'&&module.exports)module.exports=api;else root.SystemColumns=api;
})(globalThis);
