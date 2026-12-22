(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.ServiceEstimateCore=api;})(typeof globalThis!=='undefined'?globalThis:this,function(){
 'use strict';
 const eligible=p=>p&&(p.ServiceComponent===true||p.ServiceComponent==='true'||p.ServiceComponent===1||p.ServiceComponent==='1');
 function number(value,label){if(value==null||String(value).trim()===''||!Number.isFinite(Number(value))||Number(value)<0)throw Error('ตรวจ '+label);return Number(value);}
 function calculate(input){
  if(!Array.isArray(input.parts)||!input.parts.length)throw Error('เลือกส่วนประกอบอย่างน้อยหนึ่งรายการ');
  let materials=0;const parts=input.parts.map(p=>{const qty=number(p.qty,'จำนวนส่วนประกอบ'),cost=number(p.cost,'ต้นทุนต่อหน่วย');if(qty<=0)throw Error('จำนวนส่วนประกอบต้องมากกว่า 0');const total=Math.round(qty*cost*100)/100;materials+=total;return {...p,qty,cost,total};});
  const labor=number(input.labor,'ค่าแรง'),expense=number(input.expense,'ค่าใช้จ่ายเพิ่มเติม'),cost=Math.round((materials+labor+expense)*100)/100,value=number(input.target,'กำไรหรือราคาขาย');
  let sale;if(input.method==='markup')sale=cost*(1+value/100);else if(input.method==='margin'){if(value>=100)throw Error('กำไรต่อราคาขายต้องน้อยกว่า 100%');sale=cost/(1-value/100);}else if(input.method==='price'||input.method==='keep')sale=value;else throw Error('เลือกวิธีคำนวณ');
  if(!Number.isFinite(sale)||sale>1e12||cost>1e12)throw Error('ยอดคำนวณสูงเกินกำหนด');if(input.method!=='keep')sale=Math.ceil(sale-1e-9);if(sale<=0)throw Error('ราคาขายต้องมากกว่า 0');
  return {parts,materials:Math.round(materials*100)/100,labor,expense,cost,sale,profit:Math.round((sale-cost)*100)/100,margin:sale?(sale-cost)/sale*100:0,method:input.method,target:value};
 }
 return {eligible,calculate};
});
