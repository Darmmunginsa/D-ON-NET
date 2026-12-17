const QuoteNetSummary=(()=>{
 'use strict';
 const page=document.getElementById('page-newquote');if(!page)return {};
 const $=id=>document.getElementById(id),money=n=>Number(n).toLocaleString('th-TH',{minimumFractionDigits:2,maximumFractionDigits:2}),round=n=>Math.round(n*100)/100;
 const defaults={'qn-cost-mode':'exclusive','qn-purchase-vat':'0','qn-credit':'0','qn-expense':'0','qn-wht-rate':'3','qn-wht-base':'','qn-income-tax-rate':'0','qn-sale-mode':'auto','qn-sale-price':'','qn-profit-type':'amount','qn-profit-target':'0','qn-profit-basis':'before','qn-calc-method':'grand','qn-grand-target':'','qn-subtotal-target':'','qn-grand-edited':'0','qn-subtotal-edited':'0'};
 const fields=Object.keys(defaults);let opened=false,busy=false,timer,drag=null,breakdownOpen=false;
 const toggle=document.createElement('button');toggle.type='button';toggle.className='btn btn-sm';toggle.textContent='สรุปกำไร / เงินคงเหลือ';toggle.setAttribute('aria-expanded','false');toggle.setAttribute('aria-controls','quote-net-panel');
 (document.querySelector('.quote-live-controls')||$('nq-tools')||page).appendChild(toggle);
 const panel=document.createElement('aside');panel.id='quote-net-panel';panel.hidden=true;panel.setAttribute('aria-label','วางแผนราคาและกำไร');
 panel.innerHTML=`<header><div><strong>วางแผนราคาและกำไร</strong><small>ลากหัวหน้าต่างเพื่อย้าย · ใช้ภายในบริษัท</small></div><button type="button" class="btn btn-sm" id="qn-close" aria-label="ปิดสรุป">✕</button></header>
 <div class="qn-body"><p id="qn-context"></p><div class="qn-current"><span>ยอดในใบเสนอราคาปัจจุบัน</span><strong id="qn-current-grand"></strong><small id="qn-current-sub"></small></div>
 <section class="qn-section"><h4>1. ตั้งเป้าหมายที่ต้องการ</h4><label class="qn-full">คำนวณจาก<select id="qn-calc-method"><option value="profit">กำไรที่ต้องการ</option><option value="grand" selected>ยอดสุทธิรวม VAT · Grand Total</option><option value="subtotal">ยอดรวมก่อนส่วนลด · Sub Total</option></select></label>
 <div id="qn-profit-fields" class="qn-settings" hidden><label>ต้องการกำไรแบบไหน<select id="qn-profit-basis"><option value="before">ก่อนภาษีเงินได้บริษัท</option><option value="after">สุทธิหลังภาษีเงินได้บริษัท</option></select></label><label>กำหนดกำไรเป็น<select id="qn-profit-type"><option value="amount">จำนวนเงิน (บาท)</option><option value="margin">% ของยอดขายก่อน VAT</option></select></label><label class="qn-full">กำไรที่ต้องการ<input id="qn-profit-target" type="number" min="0" step="0.01" value="0"><small>กำไรหลังภาษีใช้อัตรากันภาษีบริษัทในส่วนที่ 2</small></label></div>
 <div id="qn-grand-fields"><label class="qn-full">ต้องการเรียกเก็บลูกค้ารวมเท่าไร (บาท)<input id="qn-grand-target" type="number" min="0" step="0.01" placeholder="ยอดรวม VAT และหักส่วนลดแล้ว"><small>รวม VAT และหักส่วนลดแล้ว · ปัดขึ้นเป็นบาทเต็ม</small></label></div>
 <div id="qn-subtotal-fields" hidden><label class="qn-full">ยอดรวมรายการก่อนหักส่วนลดรวม (บาท)<input id="qn-subtotal-target" type="number" min="0" step="0.01"><small id="qn-subtotal-hint"></small></label></div>
 <div class="qn-mode-actions"><button type="button" class="btn btn-sm" id="qn-profit-calculate">คำนวณราคา</button><button type="button" class="btn btn-sm" id="qn-reset">ใช้ราคาในใบเสนอราคา</button></div><p id="qn-profit-message" role="status"></p>
 <input id="qn-grand-edited" type="hidden" value="0"><input id="qn-subtotal-edited" type="hidden" value="0"><input id="qn-sale-mode" type="hidden" value="auto"><input id="qn-sale-price" type="hidden"><span id="qn-sale-label" hidden></span><small id="qn-sale-current" hidden></small></section>
 <details class="qn-section qn-costs"><summary>2. ต้นทุน ค่าใช้จ่าย และภาษี</summary><p id="qn-cost-summary" class="qn-note"></p><div class="qn-settings">
 <label>ต้นทุนในรายการเป็นราคา<select id="qn-cost-mode"><option value="exclusive">ก่อน VAT ซื้อ</option><option value="inclusive">รวม VAT ซื้อแล้ว</option></select></label><label>VAT ซื้อที่คาดว่าจะจ่าย (บาท)<input id="qn-purchase-vat" type="number" min="0" step="0.01" value="0"></label><label>VAT ซื้อที่ใช้เครดิตได้ (บาท)<input id="qn-credit" type="number" min="0" step="0.01" value="0"></label><label>ค่าใช้จ่ายอื่น รวมจ่ายจริง (บาท)<input id="qn-expense" type="number" min="0" step="0.01" value="0"></label><label>ลูกค้าหัก ณ ที่จ่าย (%)<input id="qn-wht-rate" type="number" min="0" max="100" step="0.01" value="3"></label><label>ฐานหัก ณ ที่จ่าย ก่อน VAT (บาท)<input id="qn-wht-base" type="number" min="0" step="0.01"><small>เว้นว่าง = ใช้ยอดขายก่อน VAT ทั้งใบ</small></label><label>กันภาษีเงินได้บริษัท (%)<input id="qn-income-tax-rate" type="number" min="0" max="100" step="0.01" value="0"><small>คิดจากกำไรที่เป็นบวก แล้วหักเครดิต ณ ที่จ่าย</small></label></div></details>
 <section class="qn-section"><h4>3. ดูผลลัพธ์หลังคำนวณ</h4><p id="qn-warning" role="status"></p><div id="qn-result" aria-live="polite"></div></section>
 <p class="qn-note">ปรับราคาเฉพาะรายการไม่ล็อกตามสัดส่วนเดิม รายการล็อกคงราคาเดิม หากปัดยอดรวม VAT แล้ว ยอด Sub Total และกำไรอาจเพิ่มเล็กน้อย<br>VAT ซื้อเริ่มที่ 0 ให้ระบุตามเอกสาร · ภาษีเงินได้เป็นเงินกันสำรองตาม % ที่ตั้ง ไม่ใช่ยอดยื่นภาษีประจำปี</p></div>
 <footer class="qn-apply"><button type="button" class="btn btn-primary" id="qn-sale-apply">นำราคานี้ไปใช้ในใบเสนอราคา</button><small id="qn-sale-message" role="status">ทดลองได้ก่อน ยังไม่เปลี่ยนใบเสนอราคา</small></footer>`;
 page.appendChild(panel);
 const handle=panel.querySelector('header');handle.title='ลากเพื่อย้ายหน้าต่าง';
 function fitPosition(x,y){const r=panel.getBoundingClientRect();panel.style.left=Math.max(4,Math.min(x,innerWidth-r.width-4))+'px';panel.style.top=Math.max(4,Math.min(y,innerHeight-r.height-4))+'px';panel.style.right='auto';}
 function keepVisible(){if(opened){const r=panel.getBoundingClientRect();fitPosition(r.left,r.top);}}
 function stopDrag(){drag=null;handle.classList.remove('is-dragging');}
 handle.addEventListener('pointerdown',e=>{if(e.button!==0||e.target.closest('button,input,select,textarea,a'))return;const r=panel.getBoundingClientRect();drag={id:e.pointerId,x:e.clientX,y:e.clientY,left:r.left,top:r.top};try{handle.setPointerCapture(e.pointerId);}catch{}handle.classList.add('is-dragging');e.preventDefault();});
 handle.addEventListener('pointermove',e=>{if(drag&&e.pointerId===drag.id)fitPosition(drag.left+e.clientX-drag.x,drag.top+e.clientY-drag.y);});
 for(const type of ['pointerup','pointercancel','lostpointercapture'])handle.addEventListener(type,e=>{if(drag&&e.pointerId===drag.id)stopDrag();});window.addEventListener('resize',keepVisible);
 function setOpen(on){opened=on;panel.hidden=!on;toggle.setAttribute('aria-expanded',String(on));if(on){refresh();keepVisible();}else stopDrag();}
 toggle.onclick=()=>setOpen(!opened);$('qn-close').onclick=()=>{setOpen(false);toggle.focus();};
 function values(){return Object.fromEntries(fields.map(id=>[id,$(id).value]));}
 function restore(data){let v={};try{v=typeof data==='string'?JSON.parse(data):data||{};}catch{}if(!v||typeof v!=='object')v={};for(const id of fields)$(id).value=v[id]??defaults[id];$('qn-profit-message').textContent='';$('qn-sale-message').textContent='ทดลองได้ก่อน ยังไม่เปลี่ยนใบเสนอราคา';showMethod();schedule();}
 function showMethod(){for(const method of ['profit','grand','subtotal'])$('qn-'+method+'-fields').hidden=$('qn-calc-method').value!==method;}
 function config(){return {discountValue:Number($('g-disc')?.value)||0,discountMode:$('g-disc-mode')?.value||'pct',inclusive:$('q-pricing-mode')?.value==='inclusive'};}
 function costs(){const items=quoteItems.filter(i=>!['group','blank','pagebreak','note'].includes(i.type)&&!i.asHeader),cost=items.reduce((sum,i)=>sum+Math.max(0,Number(i.qty)||0)*itemCost(i),0),purchaseVAT=Number($('qn-purchase-vat').value),credit=Number($('qn-credit').value),expense=Number($('qn-expense').value),incomeTaxRate=Number($('qn-income-tax-rate').value),costInclusive=$('qn-cost-mode').value==='inclusive';if(![cost,purchaseVAT,credit,expense,incomeTaxRate].every(v=>Number.isFinite(v)&&v>=0)||credit>purchaseVAT||(costInclusive&&purchaseVAT>cost)||incomeTaxRate>100)throw Error('ตรวจต้นทุน VAT ซื้อ เครดิต ค่าใช้จ่าย และอัตราภาษี (0–100%)');return {cost,purchaseVAT,credit,expense,incomeTaxRate,costInclusive,missing:items.filter(i=>i.name&&!(itemCost(i)>0)&&!(i.costManual===true&&Number(i.cost)===0)).length};}
 function quoteTotals(items=quoteItems){const sub=round(items.reduce((sum,i)=>sum+lineTotal(i),0)),after=QuoteNetCore.salesTotal(items,config().discountValue,config().discountMode);return totalFromAfter(sub,after);}
 function totalFromAfter(sub,after){const base=config().inclusive?round(after/1.07):after,vat=config().inclusive?round(after-base):round(after*.07);return {sub,after,base,vat,grand:config().inclusive?after:round(after+vat)};}
 function proposal(){const input=config(),method=$('qn-calc-method').value;let value;
  if(method==='profit'){const c=costs();value=QuoteNetCore.saleForProfit({...c,target:$('qn-profit-target').value,targetType:$('qn-profit-type').value,profitBasis:$('qn-profit-basis').value,inclusive:input.inclusive});$('qn-sale-price').value=value.toFixed(2);}
  else if(method==='grand')value=$('qn-grand-target').value;
  else value=$('qn-subtotal-target').value;
  return QuoteNetCore.pricingCondition(quoteItems,{...input,method,value});
 }
 function calculateTarget(method){if(method)$('qn-calc-method').value=method;const selected=$('qn-calc-method').value;if(selected==='grand'||selected==='subtotal')$('qn-'+selected+'-edited').value='1';showMethod();$('qn-sale-mode').value='manual';$('qn-sale-message').textContent='ทดลองราคาอยู่ · กดนำราคาไปใช้เมื่อต้องการเปลี่ยนใบเสนอราคา';refresh();}
 for(const id of ['qn-profit-target','qn-profit-type','qn-profit-basis'])$(id).addEventListener(id==='qn-profit-target'?'input':'change',()=>calculateTarget('profit'));
 $('qn-grand-target').addEventListener('input',()=>calculateTarget('grand'));$('qn-subtotal-target').addEventListener('input',()=>calculateTarget('subtotal'));
 $('qn-calc-method').addEventListener('change',()=>calculateTarget());$('qn-profit-calculate').onclick=()=>calculateTarget();
 $('qn-sale-price').addEventListener('input',()=>{const n=Number($('qn-sale-price').value);$('qn-grand-target').value=totalFromAfter(0,n).grand;calculateTarget('grand');});
 $('qn-reset').onclick=()=>{$('qn-grand-edited').value='0';$('qn-subtotal-edited').value='0';$('qn-sale-mode').value='auto';$('qn-profit-message').textContent='';$('qn-sale-message').textContent='กลับมาใช้ราคาในใบเสนอราคาแล้ว';refresh();};
 $('qn-sale-apply').onclick=()=>{try{const next=proposal();quoteItems=next;$('qn-sale-mode').value='auto';renderItems();calcTotals();if(typeof updateApproverBox==='function')updateApproverBox();if(typeof LocalFirst!=='undefined')LocalFirst.editorChanged();$('qn-sale-message').textContent='ใช้ราคาใหม่แล้ว · บันทึก Draft เพื่อเก็บการเปลี่ยนแปลง';$('qn-profit-message').textContent='';refresh();}catch(e){$('qn-sale-message').textContent=e.message;}};
 function row(label,value){const div=document.createElement('div');div.className='qn-row';const name=document.createElement('span'),amount=document.createElement('b');name.textContent=label;amount.textContent=money(value);div.append(name,amount);return div;}
 function resultBox(label,value,primary=false){const box=document.createElement('div');box.className='qn-total'+(primary?' qn-primary':'')+(value<0?' is-negative':'');const name=document.createElement('span'),amount=document.createElement('strong');name.textContent=label;amount.textContent=money(value)+' บาท';box.append(name,amount);return box;}
 function refresh(){if(!opened||busy)return;busy=true;try{
  showMethod();const actual=quoteTotals(),manual=$('qn-sale-mode').value==='manual';let t=actual,c,error='',priceError='';
  // Migrate older manual-price snapshots once, never refill an input the user has edited.
  if(manual&&$('qn-calc-method').value==='grand'&&$('qn-grand-target').value===''&&$('qn-grand-edited').value!=='1'&&$('qn-sale-price').value!==''){$('qn-grand-target').value=totalFromAfter(0,Number($('qn-sale-price').value)).grand;$('qn-grand-edited').value='1';}
  const seed=(id,value)=>{if(document.activeElement!==$(id)&&$(id).value!==value)$(id).value=value;};
  $('qn-current-grand').textContent=money(actual.grand)+' บาท';$('qn-current-sub').textContent='Sub Total '+money(actual.sub)+' · ส่วนลด '+money(actual.sub-actual.after)+' บาท';
  $('qn-subtotal-hint').textContent='หลังส่วนลดรายรายการ ก่อนส่วนลดรวม · ราคาที่กรอก'+(config().inclusive?'รวม VAT แล้ว':'ยังไม่รวม VAT');
  if(!manual){if($('qn-grand-edited').value!=='1')seed('qn-grand-target',actual.grand.toFixed(2));if($('qn-subtotal-edited').value!=='1')seed('qn-subtotal-target',actual.sub.toFixed(2));$('qn-sale-price').value=actual.after.toFixed(2);}
  try{c=costs();}catch(e){error=e.message;}
  if(manual)try{t=quoteTotals(proposal());}catch(e){priceError=e.message;}
  const rate=Number($('qn-wht-rate').value),whtBase=$('qn-wht-base').value===''?t.base:Number($('qn-wht-base').value);
  if(!Number.isFinite(rate)||rate<0||rate>100||!Number.isFinite(whtBase)||whtBase<0||whtBase>t.base)error='ตรวจอัตราหัก ณ ที่จ่าย (0–100%) และฐานหักที่ไม่เกินยอดขายก่อน VAT';
  const warnings=[error,priceError];if(c?.missing)warnings.push('มี '+c.missing+' รายการยังไม่ระบุต้นทุน กำไรอาจสูงกว่าจริง');
  $('qn-warning').textContent=warnings.filter(Boolean).join(' · ');$('qn-profit-message').textContent=priceError;
  $('qn-context').textContent=($('q-client')?.value||'ยังไม่ระบุลูกค้า')+(manual?' · ทดลองราคา':' · ใช้ราคาในใบเสนอราคา');
  $('qn-cost-summary').textContent=c?'ต้นทุนจากรายการ '+money(c.cost)+' บาท · แก้ต้นทุนรายรายการได้ในใบเสนอราคา':'';
  $('qn-wht-base').placeholder=money(t.base);$('qn-sale-current').textContent=money(actual.after);$('qn-sale-label').textContent=config().inclusive?'ยอดขายหลังส่วนลด รวม VAT':'ยอดขายหลังส่วนลด ก่อน VAT';
  $('qn-sale-apply').disabled=!manual||!!error||!!priceError;if(error||priceError)$('qn-sale-message').textContent=error||priceError;
  const host=$('qn-result'),previousDetail=host.querySelector('.qn-breakdown');if(previousDetail)breakdownOpen=previousDetail.open;host.replaceChildren();if(!c||error||priceError){const hint=document.createElement('p');hint.className='qn-note';hint.textContent='ตรวจข้อมูลด้านบนก่อนดูผลคำนวณ';host.append(hint);return;}
  const r=QuoteNetCore.calculate({...c,base:t.base,vat:t.vat,grand:t.grand,whtRate:rate,whtBase});
  host.append(resultBox('ยอดสุทธิรวม VAT · Grand Total',r.grand,true),resultBox('กำไรสุทธิหลังภาษีเงินได้บริษัท',r.profitAfterTax),resultBox('เงินคงเหลือหลังกันภาษีทั้งหมด',r.cashAfterTaxReserve));
  const detail=document.createElement('details');detail.className='qn-breakdown';detail.open=breakdownOpen;detail.addEventListener('toggle',()=>{if(detail.isConnected)breakdownOpen=detail.open;});const summary=document.createElement('summary');summary.textContent='ดูรายละเอียดรายได้ ต้นทุน และภาษี';detail.append(summary);
  for(const [label,value]of [['ยอดรวมก่อนส่วนลด · Sub Total',t.sub],['ส่วนลดรวม',-(t.sub-t.after)],['ยอดขายก่อน VAT',r.base],['VAT ขาย',r.vat],['ลูกค้าหัก ณ ที่จ่าย',-r.wht],['รับเงินจากลูกค้าจริง',r.received],['ต้นทุนรวม VAT ซื้อ',-r.purchaseCash],['ค่าใช้จ่ายอื่น',-r.expense],['VAT ซื้อใช้เครดิตได้',r.credit],['VAT ขาย − VAT ซื้อใช้เครดิตได้',r.vatBalance],['กันเงินนำส่ง VAT',-r.vatPayable],['กำไรก่อนภาษีเงินได้',r.profit],['ภาษีเงินได้ประมาณการ ('+money(r.incomeTaxRate)+'%)',r.incomeTax],['เครดิต ณ ที่จ่ายที่นำมาหักเงินกันภาษี',Math.min(r.wht,r.incomeTax)],['กันภาษีเงินได้เพิ่ม',-r.incomeTaxReserve],['เงินเหลือก่อนกันภาษีเงินได้',r.cash]])detail.append(row(label,value));
  host.append(detail);const note=document.createElement('p');note.className='qn-note';note.textContent='กำไรก่อนภาษี '+money(r.margin)+'% ของยอดขายก่อน VAT'+(r.vatCarry?' · เครดิต VAT เหลือ '+money(r.vatCarry)+' บาท ยังไม่ใช่เงินสดรับคืน':'');host.append(note);
 }finally{busy=false;}}
 function schedule(){clearTimeout(timer);if(opened)timer=setTimeout(refresh,80);}
 for(const type of ['input','change'])page.addEventListener(type,schedule);
 page.addEventListener('click',event=>{if(!event.target.closest('#quote-net-panel'))schedule();});
 for(const name of ['calcTotals','renderItems']){const original=window[name];if(typeof original==='function')window[name]=function(...args){const result=original.apply(this,args);if(!busy)schedule();return result;};}
 new MutationObserver(()=>{if(!page.classList.contains('active'))setOpen(false);}).observe(page,{attributes:true,attributeFilter:['class']});document.addEventListener('keydown',e=>{if(e.key==='Escape'&&opened){setOpen(false);toggle.focus();}});
 return {refresh:schedule,restore,values};
})();
