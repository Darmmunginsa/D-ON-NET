// ============================================================
// QUOTES LIST
// ============================================================
function renderTrackerBtn(q) {
  const id = q.id;
  const histBtn = '<button class="btn btn-xs" style="background:rgba(123,130,153,0.12);border-color:rgba(123,130,153,0.25);color:var(--muted)" onclick="openSaleTrackerModal(' + "'" + id + "'" + ')"><svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 013 3L7 19l-4 1 1-4L16.5 3.5z"/></svg> ประวัติ</button>';
  if (q.Status === 'Pending') return '—';   // กำลังรออนุมัติ — ยังไม่ให้ติดตาม
  if (q.Status === 'Cancelled') return histBtn;
  if (q.Status === 'Closed') return histBtn;
  if (q.Status !== 'Approved' && q.Status !== 'Draft' && q.Status !== 'PO Received') return '—';
  const ds = parseDealStatus(q.DealStatus);
  if (ds.closed) {
    return '<button class="btn btn-xs" style="background:rgba(52,211,153,0.12);border-color:rgba(52,211,153,0.3);color:var(--green)" onclick="openSaleTrackerModal(' + "'" + id + "'" + ')"><svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="20 6 9 17 4 12"/></svg> ปิดแล้ว</button>';
  }
  return '<button class="btn btn-xs btn-warn" onclick="openSaleTrackerModal(' + "'" + id + "'" + ')"><svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg> ติดตาม</button>';
}
function canEditQuote(q) {
  if (!currentUser) return false;
  // Admin can edit all quotes
  if (userRoles.isAdmin) return true;
  // ใบที่ "แชร์" ให้ทีมช่วยกันสร้าง → ทุกคนแก้ได้
  if (_isQuoteShared(q.id)) return true;
  // Owner can edit their own quotes
  const myEmail = (currentUser.email||'').toLowerCase();
  const saleEmail = (q.SaleEmail||'').toLowerCase();
  return saleEmail === myEmail;
}
// เจ้าของใบ (หรือ Admin) — ใช้ตัดสินสิทธิ์กดปุ่มแชร์
function isQuoteOwner(q) {
  if (!currentUser) return false;
  if (userRoles.isAdmin) return true;
  return (q.SaleEmail||'').toLowerCase() === (currentUser.email||'').toLowerCase();
}
// ใบนี้ถูกแชร์ให้ทีมแก้ร่วมหรือยัง (เก็บใน Settings: QuoteShared_<id>)
function _isQuoteShared(id) {
  try { return typeof getSettingValue === 'function' && getSettingValue('QuoteShared_' + id) === '1'; } catch(e) { return false; }
}
// แชร์/ยกเลิกแชร์ใบเสนอราคา — แชร์แล้วเปลี่ยนเลขที่กลับเป็น QT เพื่อให้เป็นใบทีม
async function shareQuote(id) {
  const q = quotesData.find(x => String(x.id) === String(id));
  if (!q) return;
  if (_isQuoteShared(id)) {
    if (!confirm('ยกเลิกการแชร์ใบนี้? (เพื่อนร่วมทีมจะแก้ไม่ได้อีก)')) return;
    try { await putSettingValue('QuoteShared_' + id, '0'); toast('ยกเลิกแชร์แล้ว', 'success'); renderQuotes(); }
    catch(e) { toast('ไม่สำเร็จ: ' + e.message, 'error'); }
    return;
  }
  const newNo = q.Title || '';
  if (!confirm('แชร์ใบนี้ให้เพื่อนร่วมทีมช่วยกันสร้าง?')) return;
  try {
    toast('กำลังแชร์...', 'info');
    if (newNo && newNo !== q.Title) { await updateListItem(CONFIG.lists.quotations, id, { Title: newNo }); q.Title = newNo; }
    await putSettingValue('QuoteShared_' + id, '1');
    if (typeof logActivity === 'function') logActivity('แชร์ใบเสนอราคา', q.Title||'', 'ให้ทีมแก้ไขร่วม');
    toast('แชร์แล้ว — ทีมช่วยกันแก้ไขได้ · เลขที่: ' + (q.Title||''), 'success');
    renderQuotes();
  } catch(e) { toast('แชร์ไม่สำเร็จ: ' + e.message, 'error'); }
}

let _quoteSort = { key: 'date', dir: 'desc' };   // default: ใบล่าสุดอยู่บน
function _quoteSortCmp(a, b) {
  const s = _quoteSort; let r = 0;
  if (s.key === 'no') {
    r = String(a.Title||'').localeCompare(String(b.Title||''), 'th', { numeric: true });
  } else if (s.key === 'value') {
    r = (+a.TotalAmount||0) - (+b.TotalAmount||0);
    if (r === 0) r = (+a.id||0) - (+b.id||0);
  } else { // date
    const da = a.QuoteDate||'', db = b.QuoteDate||'';
    r = da < db ? -1 : da > db ? 1 : 0;
    if (r === 0) r = (+a.id||0) - (+b.id||0);
  }
  return s.dir === 'desc' ? -r : r;
}
function setQuoteSort(key) {
  if (_quoteSort.key === key) _quoteSort.dir = (_quoteSort.dir === 'desc' ? 'asc' : 'desc');
  else _quoteSort = { key: key, dir: 'desc' };
  renderQuotes();
}
function _updateSortIndicators() {
  ['no','date','value'].forEach(k => {
    const el = document.getElementById('qsort-' + k);
    if (el) el.textContent = (_quoteSort.key === k) ? (_quoteSort.dir === 'desc' ? ' ▼' : ' ▲') : '';
  });
}

function renderQuotes() {
  if(typeof DraftDrawer!=='undefined')DraftDrawer.render();
  renderBasketBar();
  if(typeof renderMergeRecovery==='function')renderMergeRecovery();
  if (typeof _updateSortIndicators === 'function') _updateSortIndicators();
  const sf = document.getElementById('f-status')?.value || '';
  const sq = (document.getElementById('f-search')?.value || '').toLowerCase();

  // แยก parent (ไม่มี -RV) และ revisions (-RV)
  const allFiltered = quotesData.filter(q => {
    const matchStatus = !sf || q.Status === sf;
    const matchSearch = !sq || (q.Title||'').toLowerCase().includes(sq) || (q.ClientName||'').toLowerCase().includes(sq) || (q.Tag||'').toLowerCase().includes(sq);
    return (sf==='Draft'||q.Status!=='Draft') && matchStatus && matchSearch && passBasketFilter(q);
  });

  // จัด tree (แขน ↳) เมื่อไม่ได้ค้นหา/กรองสถานะ — ยังเคารพตัวกรองตะกร้า (จัดกลุ่มภายในชุดที่กรองแล้ว)
  const useGrouping = !sf && !sq;

  let rows = '';

  if (useGrouping) {
    const pool = allFiltered;   // เคารพตัวกรองตะกร้า
    // สร้างความสัมพันธ์: (1) revision ตาม -RV ในชื่อ (2) ใบที่สร้างจากใบเก่า (duplicate) ตามพาเรนต์ที่บันทึกไว้
    const byId = {}; pool.forEach(q => byId[q.id] = q);
    const parentOf = {};
    pool.forEach(q => {
      const t = q.Title || '';
      if (/-RV\d+$/.test(t)) {
        const base = t.replace(/-RV\d+$/, '');
        const p = pool.find(x => (x.Title||'') === base);
        if (p) { parentOf[q.id] = p.id; return; }
      }
      const pid = (typeof getQuoteParent === 'function') ? getQuoteParent(q.id) : '';
      if (pid && byId[pid]) parentOf[q.id] = pid;
    });
    const childrenOf = {};
    Object.keys(parentOf).forEach(cid => { const pid = parentOf[cid]; (childrenOf[pid] = childrenOf[pid] || []).push(cid); });
    const seen = {};
    const renderNode = (q, depth) => {
      if (seen[q.id]) return; seen[q.id] = 1;
      rows += buildQuoteRow(q, depth > 0, depth);
      (childrenOf[q.id] || []).map(cid => byId[cid]).filter(Boolean)
        .sort((a,b) => (a.Title||'').localeCompare(b.Title||''))
        .forEach(c => renderNode(c, depth + 1));
    };
    pool.filter(q => !parentOf[q.id]).slice().sort(_quoteSortCmp).forEach(q => renderNode(q, 0));
  } else {
    allFiltered.slice().sort(_quoteSortCmp).forEach(q => { rows += buildQuoteRow(q, false); });
  }

  document.getElementById('quotes-body').innerHTML = rows ||
    '<tr><td colspan=10 style="text-align:center;padding:32px;color:var(--muted)">ยังไม่มีข้อมูล</td></tr>';
  if (typeof _renderMergeBar === 'function') _renderMergeBar();
}

function _projectBadgeHtml(qid) {
  try {
    if (typeof _linkedProjectForQuote !== 'function') return '';
    const p = _linkedProjectForQuote(qid);
    if (!p) return '';
    const nm = String(p.projectName || 'โครงการ');
    const short = nm.length > 16 ? nm.slice(0, 16) + '…' : nm;
    return `<span class="badge" title="สร้างจากโครงการ: ${escHtml(nm)}" style="margin-left:5px;background:rgba(245,158,11,.15);color:var(--amber);font-size:9px;white-space:nowrap">🏗 ${escHtml(short)}</span>`;
  } catch(e) { return ''; }
}

function buildQuoteRow(q, isChild, depth) {
  depth = depth || (isChild ? 1 : 0);
  const indent = depth > 0 ? `padding-left:${depth*24}px` : '';
  const prefix = depth > 0 ? '<span style="color:var(--muted);margin-right:6px;font-size:11px">↳</span>' : '';
  const childBg = depth > 0 ? 'background:rgba(255,255,255,0.015);' : '';

  return `
    <tr style="${childBg}" draggable="true" ondragstart="quoteRowDragStart(event,'${q.id}')" title="ลากไปวางที่ตะกร้าเพื่อจัดกลุ่ม">
      <td style="font-family:var(--mono);font-size:12px;font-weight:500;${indent}">${(typeof mergeCheckboxHtml==='function'?mergeCheckboxHtml(q):'')}${prefix}${q.Title||''}${basketDots(q.id)}${_projectBadgeHtml(q.id)}</td>
      <td style="font-size:13px${isChild?';color:var(--muted)':''}">${isChild ? '' : (q.ClientName||'')}</td>
      <td style="font-size:12px">${q.Tag ? `<span style="display:inline-block;color:var(--accent2);background:rgba(79,142,247,0.1);border:1px solid rgba(79,142,247,0.2);border-radius:5px;padding:2px 8px;white-space:nowrap"># ${escHtml(q.Tag)}</span>` : '<span style="color:var(--muted)">—</span>'}</td>
      <td style="font-family:var(--mono);font-size:11px;color:var(--muted)">${fmtDate(q.QuoteDate)}</td>
      <td style="font-family:var(--mono);font-size:12px">${fmt(q.TotalAmount||0)}</td>
      <td style="${isChild?'color:var(--muted)':''}">${isChild ? '' : (q.PaymentMethod||'')}</td>
      <td>${statusBadge(q.Status)}${_isQuoteShared(q.id)?'<span class="badge" style="margin-left:4px;background:rgba(52,211,153,.14);color:var(--green);font-size:9px">👥 แชร์</span>':''}</td>
      <td>${payBadge(q)}</td>
      <td class="act-cell">
        <button class="action-btn" onclick="openApproveModal('${q.id}')" title="ดูรายละเอียด">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
        </button>
        ${q.Status !== 'Approved' && q.Status !== 'Pending' && q.Status !== 'Cancelled' && q.Status !== 'Closed' && q.Status !== 'PO Received' && canEditQuote(q) ? `<button class="action-btn" style="color:var(--accent2)" onclick="editQuote('${q.id}')" title="แก้ไข">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
        </button>` : ''}
        ${QueuePlanner.buttonHtml(q)}
        <button class="action-btn" onclick="showPDFForQuote('${q.id}')" title="PDF">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>
        </button>
        <button class="action-btn" onclick="openBasketAssign('${q.id}')" title="จัดเข้าตะกร้า">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 7h18l-1.5 12.5a2 2 0 01-2 1.5h-11a2 2 0 01-2-1.5z"/><path d="M3 7l3-4h12l3 4"/><line x1="9" y1="11" x2="9" y2="17"/><line x1="15" y1="11" x2="15" y2="17"/></svg>
        </button>
        ${(q.Status === 'Closed' || q.Status === 'PO Received' || parseDealStatus(q.DealStatus).closed) ? `<button class="action-btn" style="color:var(--green)" onclick="duplicateQuote('${q.id}')" title="สร้างใหม่จากใบนี้ (ลูกค้าซื้อซ้ำ) — เลข QT ใหม่">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1"/></svg>
        </button>` : ''}
        ${q.Status === 'Cancelled' && canEditQuote(q) && !familyHasClosed(q) ? `<button class="action-btn" style="color:var(--purple)" onclick="reviseQuote('${q.id}')" title="Revise — สร้างใบแก้ไขใหม่">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
        </button>` : ''}
        ${q.Status !== 'Cancelled' && q.Status !== 'Closed' && !parseDealStatus(q.DealStatus).closed && canEditQuote(q) ? `<button class="action-btn" style="color:var(--red)" onclick="cancelQuote('${q.id}')" title="${q.Status === 'Draft' ? 'ลบ' : 'ยกเลิก'}">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>
        </button>` : ''}
        ${(typeof openRecurringModal==='function' && q.Status!=='Cancelled') ? `<button class="action-btn" style="color:${(typeof hasRecurring==='function'&&hasRecurring(q.id))?'var(--green)':'var(--muted)'}" onclick="openRecurringModal('${q.id}')" title="${(typeof hasRecurring==='function'&&hasRecurring(q.id))?'ตั้งออกซ้ำอัตโนมัติอยู่ — กดเพื่อแก้ไข':'ตั้งออกใบเสนอราคาซ้ำอัตโนมัติ (รายเดือน/รายปี)'}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="17 1 21 5 17 9"/><path d="M3 11V9a4 4 0 014-4h14"/><polyline points="7 23 3 19 7 15"/><path d="M21 13v2a4 4 0 01-4 4H3"/></svg></button>` : ''}
        ${(isQuoteOwner(q) && q.Status!=='Closed' && q.Status!=='Cancelled' && q.Status!=='PO Received') ? `<button class="action-btn" style="color:${_isQuoteShared(q.id)?'var(--green)':'var(--muted)'}" onclick="shareQuote('${q.id}')" title="${_isQuoteShared(q.id)?'แชร์อยู่ (ทีมแก้ได้) — กดเพื่อยกเลิกแชร์':'แชร์ให้ทีมช่วยกันสร้าง — เลขที่เป็น QT'}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 00-3-3.87"/><path d="M16 3.13a4 4 0 010 7.75"/></svg></button>` : ''}
      </td>
      <td>${renderTrackerBtn(q)}</td>
    </tr>`;
}


// ============================================================
// NEW QUOTE
// ============================================================
// ค่าเริ่มต้น หมายเหตุ/เงื่อนไข ต่อ user — เก็บใน Settings list (ถาวร ข้ามเครื่อง)
function getQuoteDefaults() {
  try {
    const em = currentUser?.email || '';
    const it = (typeof _settingsCache !== 'undefined' ? _settingsCache : []).find(i => i.Title === 'QuoteDefaults_' + em);
    if (it && it.Value) { const o = JSON.parse(it.Value) || {}; return { note: o.note || '', terms: o.terms || '' }; }
  } catch(e) {}
  return { note: '', terms: '' };
}
async function saveQuoteDefaults(note, terms) {
  const em = currentUser?.email || ''; if (!em) return;
  try { await saveSettingItem('QuoteDefaults_' + em, JSON.stringify({ note: note || '', terms: terms || '' })); }
  catch(e) { console.warn('save quote defaults', e.message); }
}
function initNewQuote() {
  if(document.getElementById('q-draft-name'))document.getElementById('q-draft-name').value='';
  if(document.getElementById('q-draft-group'))document.getElementById('q-draft-group').value='';
  if(typeof QuoteNetSummary!=='undefined')QuoteNetSummary.restore({});
  if(typeof LocalFirst!=='undefined')LocalFirst.reset();
  if(typeof TravelQuote!=='undefined')TravelQuote.reset();
  _dupSourceId = null;   // ใบใหม่เปล่า ไม่ผูกความสัมพันธ์
  if (typeof _mergeSourceIds !== 'undefined') _mergeSourceIds = null;   // ไม่ใช่ใบรวม
  if (typeof _nqProjectId !== 'undefined') _nqProjectId = null;
  if (typeof dismissProjectUpdate === 'function') dismissProjectUpdate();
  document.getElementById('q-date').value = new Date().toISOString().split('T')[0];
  document.getElementById('q-client').value = '';
  document.getElementById('q-contact').value = '';
  document.getElementById('q-phone').value = '';
  document.getElementById('q-email').value = '';
  document.getElementById('q-cust-address').value = '';
  document.getElementById('q-site-address').value = '';
  document.getElementById('q-cust-taxid').value = '';
  const documentType=document.getElementById('q-customer-document');if(documentType)documentType.value='full';
  const customerType=document.getElementById('q-customer-type');if(customerType)customerType.value='company';
  const pricingMode=document.getElementById('q-pricing-mode');if(pricingMode)pricingMode.value='exclusive';
  document.getElementById('q-cust-tel').value = '';
  { const _a=document.getElementById('q-client-en'); if(_a)_a.value=''; const _b=document.getElementById('q-cust-address-en'); if(_b)_b.value=''; }
  const _faxEl = document.getElementById('q-cust-fax'); if (_faxEl) _faxEl.value = '';
  const _tagEl = document.getElementById('q-tag'); if (_tagEl) _tagEl.value = '';
  fillQuoteSourceOptions('');
  document.getElementById('q-validity').value = '30 วัน';
  updateAutoDates();   // Date = วันที่ใบ, Expire = วันที่ใบ + อายุใบเสนอราคา (อัตโนมัติ)
  // โหลดข้อมูล Sale จาก AppStorage (จำไว้จากครั้งที่แล้ว)
  const _savedSale = (() => { try { return JSON.parse(AppStorage.getItem('sale_info_' + (currentUser?.email||'')) || 'null'); } catch(e) { return null; } })();
  // ลำดับความสำคัญ: SharePoint profile → AppStorage → currentUser
  document.getElementById('q-sale-name').value  = _saleProfile.name || _savedSale?.name  || currentUser?.displayName || '';
  document.getElementById('q-sale-email').value = _savedSale?.email || currentUser?.email || '';
  document.getElementById('q-sale-tel').value   = _saleProfile.tel  || _savedSale?.tel   || '';
  // เลขที่ใบ: <ตัวย่อชื่อ-สกุล Sale><NN>-<MM>-<YYYY> เช่น CC01-07-2026 (สร้างหลังได้ชื่อ Sale)
  document.getElementById('q-no').value = _nextQuoteNo(document.getElementById('q-sale-name').value);
  // ค่าเริ่มต้น หมายเหตุ/เงื่อนไข — เก็บถาวรใน SharePoint (Settings) ข้ามเครื่องได้ + fallback AppStorage
  const _defs = getQuoteDefaults();
  const _noteDef  = _defs.note  || AppStorage.getItem('note_default_'  + (currentUser?.email||'')) || '';
  const _termsDef = _defs.terms || AppStorage.getItem('terms_default_' + (currentUser?.email||'')) || '';
  document.getElementById('q-note').value = _noteDef;
  document.getElementById('q-terms').value = _termsDef || companySettings?.FooterText || 'ชำระภายใน 30 วันนับจากวันรับสินค้า';
  quoteItems = [];
  addItem(); addItem();
  if(typeof NoteTemplates!=='undefined')NoteTemplates.applyNewQuote(quoteItems);
  // ใบใหม่ — รีเซ็ตส่วนลดรวม + ขนาดฟอนต์ + คอลัมน์ + ระยะห่าง เป็นค่าเริ่มต้น
  const _gd = document.getElementById('g-disc'); if (_gd) _gd.value = 0;
  const _gdm = document.getElementById('g-disc-mode'); if (_gdm) _gdm.value = 'pct';
  applyZoneFonts(null);
  setColVisible(null);
  setRowSpacingState(null);
  // Load user's signature
  setTimeout(async () => await initQuoteSignature(), 100);
}

// ราคาทุนของรายการ — ถ้าไม่มีในใบ ดึงล่าสุดจาก Catalog (จับคู่ Part No. → ชื่อ) แล้วเซ็ตกลับให้ใช้คำนวณ/เตือนต่ำกว่าทุน
function catalogCostFor(it) {
  if (!it || typeof catalogData === 'undefined' || !catalogData) return 0;
  const ce = (typeof catExtra === 'function') ? catExtra : (() => ({}));
  let c = null;
  const pn = (it.pn || '').trim();
  if (pn) c = catalogData.find(p => ((ce(p.id).pn || p.SKU || '').trim()) === pn);
  if (!c && it.name) c = catalogData.find(p => (p.Title || '').trim() === (it.name || '').trim());
  return c ? (+ce(c.id).cost || 0) : 0;
}
// ราคาต้นทุนที่ฝ่ายจัดซื้อได้มา (PurchasePro เขียน PurchaseItemCost_<quoteId>) — จับคู่ด้วยชื่อรายการ
function getProcurementCosts(quoteId) {
  try { const it = (_settingsCache || []).find(i => i.Title === 'PurchaseItemCost_' + quoteId); return (it && it.Value) ? (JSON.parse(it.Value) || {}) : {}; }
  catch(e) { return {}; }
}
function procurementCostFor(it, quoteId) {
  if (!quoteId || !it) return 0;
  const m = getProcurementCosts(quoteId);
  const rec = m[(it.name || it.Title || '').trim().toLowerCase()];
  return rec ? (+rec.cost || 0) : 0;
}
function itemCost(it) {
  if(it.costManual===true)return Math.max(0,Number(it.cost)||0);
  // ต้นทุนจากงานจัดซื้อมาก่อน (ถ้ามี) — ราคาจริงที่ขอได้
  const pc = (typeof editingQuoteId !== 'undefined' && editingQuoteId) ? procurementCostFor(it, editingQuoteId) : 0;
  if (pc > 0) { it.cost = pc; return pc; }
  let c = +it.cost || 0;
  if (c <= 0) { const cc = catalogCostFor(it); if (cc > 0) { it.cost = cc; c = cc; } }
  return c;
}
// ราคาขายมาตรฐานจาก Catalog (สำหรับแสดงเป็นตัวเลขแนะนำในหน้าสร้างใบเสนอราคา)
function catalogPriceFor(it) {
  if (!it || typeof catalogData === 'undefined' || !catalogData) return 0;
  const ce = (typeof catExtra === 'function') ? catExtra : (() => ({}));
  let c = null;
  const pn = (it.pn || '').trim();
  if (pn) c = catalogData.find(p => ((ce(p.id).pn || p.SKU || '').trim()) === pn);
  if (!c && it.name) c = catalogData.find(p => (p.Title || '').trim() === (it.name || '').trim());
  return c ? (+c.Price || 0) : 0;
}

// Date = วันที่ใบเสนอราคา, Expire = วันที่ใบ + อายุใบเสนอราคา (อัตโนมัติ)
function updateAutoDates() {
  const dateEl = document.getElementById('q-date');
  const valEl  = document.getElementById('q-validity');
  const startEl = document.getElementById('q-start');
  const endEl   = document.getElementById('q-end');
  if (!dateEl || !startEl || !endEl) return;
  const base = dateEl.value;
  startEl.value = base || '';
  if (base) {
    const days = parseInt((valEl && valEl.value) || '30', 10) || 30;
    const d = new Date(base + 'T00:00:00');
    d.setDate(d.getDate() + days);
    const pad = n => String(n).padStart(2, '0');
    endEl.value = d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());   // local time (เลี่ยง toISOString เลื่อนวันจาก timezone)
  } else {
    endEl.value = '';
  }
}

// id ที่ไม่ซ้ำเสมอ (กัน Date.now() ชนกันเมื่อเพิ่มหลายแถวใน ms เดียว → รายการถูกเขียนทับ/หาย)
let _itemSeq = 0;
function _nextItemId() { return Date.now() * 1000 + (_itemSeq++ % 1000); }
function addItem(p = null) {
  quoteItems.push({ id: _nextItemId(), type:'item', no:'', pn: p ? (p.PartNumber||p.SKU||'') : '', name: p ? p.Title : '', desc: p ? (p.Description||'') : '', internalNotes:p?String(p.InternalNotes||''):'', catalogId:p?String(p.id||''):'', qty: p ? 1 : '', unit: p ? (p.Unit||'ชิ้น') : 'ชิ้น', price: p ? (document.getElementById('q-pricing-mode')?.value==='inclusive'&&Number.isFinite(Number(p.Price))?Math.round(Number(p.Price)*1.07*100)/100:(p.Price ?? '')) : '', disc: 0, cost: p ? (+p.Cost||0) : 0, vendorId: p ? (p.VendorId||'') : '' });
  renderItems();
}

// ── ราคา/ยอด: รองรับทั้งตัวเลข และข้อความ เช่น "Included" (ราคาเหมา) ──
function isNumeric(v) { return v !== '' && v !== null && v !== undefined && !isNaN(parseFloat(v)) && isFinite(v); }
// ตัวเลือกหน่วย (dropdown) — รวม Year/Month + หน่วยที่ใช้บ่อย และคงค่าเดิมที่พิมพ์เองไว้
function unitOptionsHTML(cur) {
  cur = (cur || '').trim();
  const base = ['', 'Year', 'Month', 'ปี', 'เดือน', 'ชิ้น', 'ชุด', 'งาน', 'ระบบ', 'ชั่วโมง'];
  if (cur && base.indexOf(cur) === -1) base.push(cur);
  return base.map(function(o){
    const lbl = o === '' ? '— หน่วย —' : o;
    return '<option value="'+escHtml(o)+'"'+(o===cur?' selected':'')+'>'+escHtml(lbl)+'</option>';
  }).join('');
}
function priceNum(it) { return isNumeric(it.price) ? parseFloat(it.price) : 0; }
// ข้อความที่แสดงในช่อง "ราคา/หน่วย"
function priceCell(it) { return isNumeric(it.price) ? fmt(priceNum(it)) : (it.price || ''); }
// ข้อความที่แสดงในช่อง "จำนวนเงิน" — ราคาเป็นข้อความ → แสดงข้อความ; จำนวนไม่ใช่ตัวเลข/ว่าง → ว่าง (ไม่คำนวณ)
function totalCell(it) { if (!isNumeric(it.price)) return it.price || ''; if (!isNumeric(it.qty)) return ''; return fmt(lineTotal(it)); }

function setGroupAlign(id, a) {
  const it = quoteItems.find(x => x.id === id);
  if (!it) return;
  it.align = a;
  const body = document.getElementById('items-body');
  if (body) body.innerHTML = '';   // บังคับ render ใหม่ (align เปลี่ยนแต่ลำดับแถวเท่าเดิม)
  renderItems();
}
function groupAlignBtns(id, cur) {
  cur = cur || 'left';
  const b = (a, label, tip) => `<button class="action-btn" onclick="setGroupAlign(${id},'${a}')" title="${tip}" style="font-size:10px;font-weight:700;padding:2px 6px;${cur===a?'color:var(--accent2);background:rgba(79,142,247,0.15)':'color:var(--muted)'}">${label}</button>`;
  return `<span style="display:inline-flex;gap:2px;flex-shrink:0">${b('left','L','ชิดซ้าย')}${b('center','C','กึ่งกลาง')}${b('right','R','ชิดขวา')}</span>`;
}
function addGroupRow() {
  quoteItems.push({ id: _nextItemId(), type:'group', title:'หัวข้อกลุ่ม', align:'left' });
  renderItems();
  // focus the new group input
  setTimeout(() => {
    const inputs = document.querySelectorAll('#items-body tr.group-row input');
    if (inputs.length) inputs[inputs.length-1].select();
  }, 50);
}

function addBlankRow() {
  quoteItems.push({ id: _nextItemId(), type:'blank' });
  renderItems();
}

function addPageBreak() {
  quoteItems.push({ id: _nextItemId(), type:'pagebreak' });
  renderItems();
}

function addNoteRow() {
  quoteItems.push({ id: _nextItemId(), type:'note', text:'' });
  renderItems();
  setTimeout(() => {
    const tas = document.querySelectorAll('#items-body tr.note-row textarea');
    if (tas.length) tas[tas.length-1].focus();
  }, 50);
}
function updateNoteText(id, val) {
  const it = quoteItems.find(i => i.id == id);
  if (it) it.text = val;
}

function removeItem(id) { quoteItems = quoteItems.filter(i => i.id != id); renderItems(); }

function updateItem(id, field, val) {
  const it = quoteItems.find(i => i.id == id);
  if (!it) return;
  it[field] = (field === 'name' || field === 'unit') ? val : +val;
  if (field !== 'name' && field !== 'unit') {
    const row = document.querySelector(`#items-body tr[data-id="${id}"]`);
    if (row) row.querySelector('.line-total').textContent = fmt(lineTotal(it));
    calcTotals();
    updateApproverBox();
  }
}

function lineTotal(it) {
  if (it.type === 'group' || it.type === 'blank' || it.type === 'pagebreak' || it.type === 'note') return 0;
  if (it.asHeader) return 0;   // รายการที่ตั้งเป็นหัวข้อกลุ่ม → ไม่คิดเงิน
  if (!isNumeric(it.price)) return 0;   // ราคาเป็นข้อความ (Included) → ไม่นับเป็นเงิน
  if (!isNumeric(it.qty)) return 0;     // จำนวนเป็นข้อความ/ว่าง → ไม่นับเป็นเงิน
  return parseFloat(it.qty) * priceNum(it) * (1 - (it.disc || 0) / 100);
}

function renderItems() {
  if(typeof LocalFirst!=='undefined')LocalFirst.editorChanged();
  const existingIds = [...document.querySelectorAll('#items-body tr[data-id]')].map(r => +r.dataset.id);
  const newIds = quoteItems.map(i => i.id);
  const needFullRender = existingIds.join(',') !== newIds.join(',');

  if (needFullRender) {
    let itemNum = 0;
    document.getElementById('items-body').innerHTML = quoteItems.map((it) => {
      const hStyle = it.rowH ? `height:${it.rowH}px;` : '';
      const actionCell = `<td style="width:54px"><div class="row-actions">
            <button class="action-btn" onclick="removeItem(${it.id})"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="13" height="13"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6M14 11v6"/></svg></button>
            <input type="number" class="row-h-input" min="0" value="${it.rowH||''}" placeholder="สูง" title="ความสูงแถว (px) — เว้นว่าง = อัตโนมัติ" onchange="setRowHeight(${it.id},this.value)">
          </div></td>`;
      if (it.type === 'group') {
        return `<tr data-id="${it.id}" class="group-row" draggable="false" style="${hStyle}"
          ondragstart="itemDragStart(event,${it.id})"
          ondragover="itemDragOver(event)"
          ondrop="itemDrop(event,${it.id})"
          ondragend="itemDragEnd(event)">
          <td class="drag-handle" draggable="true" aria-label="ลากเพื่อเรียงรายการ" style="text-align:center;cursor:grab;padding:5px 2px;width:24px;color:var(--muted)">
            <svg viewBox="0 0 10 16" fill="currentColor" width="10" height="16" style="display:block;margin:auto;opacity:0.35"><circle cx="3" cy="3" r="1.5"/><circle cx="7" cy="3" r="1.5"/><circle cx="3" cy="8" r="1.5"/><circle cx="7" cy="8" r="1.5"/><circle cx="3" cy="13" r="1.5"/><circle cx="7" cy="13" r="1.5"/></svg>
          </td>
          <td style="width:66px"></td>
          <td class="col-pn" style="width:84px"></td>
          <td style="padding:0">
            <div style="display:flex;align-items:center;gap:4px">
              <input value="${escHtml(it.title||'')}" onchange="updateGroupTitle(${it.id},this.value)" placeholder="ชื่อหัวข้อกลุ่ม..." style="flex:1;min-width:0;font-weight:600;color:var(--accent2);letter-spacing:0.02em;text-align:${it.align||'left'}">
              ${groupAlignBtns(it.id, it.align||'left')}
            </div>
          </td>
          <td class="col-qty" style="width:70px"></td>
          <td class="col-unit" style="width:70px"></td>
          <td class="col-price" style="width:110px"></td>
          <td class="col-disc" style="width:70px"></td>
          <td class="col-total"></td>
          ${actionCell}
        </tr>`;
      }
      if (it.type === 'blank') {
        const delCell = `<td style="width:54px;vertical-align:top;padding-top:4px"><button class="action-btn" onclick="removeItem(${it.id})"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="13" height="13"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6M14 11v6"/></svg></button></td>`;
        return `<tr data-id="${it.id}" class="blank-row" draggable="false"
          ondragstart="itemDragStart(event,${it.id})"
          ondragover="itemDragOver(event)"
          ondrop="itemDrop(event,${it.id})"
          ondragend="itemDragEnd(event)">
          <td class="drag-handle" draggable="true" aria-label="ลากเพื่อเรียงรายการ" style="text-align:center;cursor:grab;padding:5px 2px;width:24px;color:var(--muted)" title="ลากเพื่อเรียง">
            <svg viewBox="0 0 10 16" fill="currentColor" width="10" height="16" style="display:block;margin:auto;opacity:0.35"><circle cx="3" cy="3" r="1.5"/><circle cx="7" cy="3" r="1.5"/><circle cx="3" cy="8" r="1.5"/><circle cx="7" cy="8" r="1.5"/><circle cx="3" cy="13" r="1.5"/><circle cx="7" cy="13" r="1.5"/></svg>
          </td>
          <td colspan="8" style="padding:2px 4px">
            <div class="blank-resize" style="resize:vertical;overflow:hidden;min-height:22px;height:${(it.rowH||22)}px;border:1px dashed var(--border2);border-radius:5px;background:repeating-linear-gradient(45deg,transparent,transparent 5px,rgba(255,255,255,0.025) 5px,rgba(255,255,255,0.025) 10px);display:flex;align-items:center;justify-content:center;color:var(--muted);font-size:10px;font-style:italic;opacity:0.6" onmouseup="syncBlankH(${it.id},this)" title="ลากมุมขวาล่างเพื่อปรับความสูง">บรรทัดว่าง · ลากมุมล่างขวาเพื่อปรับความสูง</div>
          </td>
          ${delCell}
        </tr>`;
      }
      if (it.type === 'pagebreak') {
        return `<tr data-id="${it.id}" class="pagebreak-row" draggable="false"
          ondragstart="itemDragStart(event,${it.id})"
          ondragover="itemDragOver(event)"
          ondrop="itemDrop(event,${it.id})"
          ondragend="itemDragEnd(event)">
          <td class="drag-handle" draggable="true" aria-label="ลากเพื่อเรียงรายการ" style="text-align:center;cursor:grab;padding:5px 2px;width:24px;color:var(--muted)" title="ลากเพื่อเรียง">
            <svg viewBox="0 0 10 16" fill="currentColor" width="10" height="16" style="display:block;margin:auto;opacity:0.35"><circle cx="3" cy="3" r="1.5"/><circle cx="7" cy="3" r="1.5"/><circle cx="3" cy="8" r="1.5"/><circle cx="7" cy="8" r="1.5"/><circle cx="3" cy="13" r="1.5"/><circle cx="7" cy="13" r="1.5"/></svg>
          </td>
          <td colspan="8" style="text-align:center;color:var(--accent2);font-size:11px;font-weight:600;letter-spacing:0.05em;background:repeating-linear-gradient(90deg,transparent,transparent 6px,rgba(79,142,247,0.12) 6px,rgba(79,142,247,0.12) 12px)">✂ — ตัวแบ่งหน้า / ขึ้นหน้าใหม่ใน PDF — ✂</td>
          ${actionCell}
        </tr>`;
      }
      if (it.type === 'note') {
        return `<tr data-id="${it.id}" class="note-row" draggable="false" style="${hStyle}"
          ondragstart="itemDragStart(event,${it.id})"
          ondragover="itemDragOver(event)"
          ondrop="itemDrop(event,${it.id})"
          ondragend="itemDragEnd(event)">
          <td class="drag-handle" draggable="true" aria-label="ลากเพื่อเรียงรายการ" style="text-align:center;cursor:grab;padding:5px 2px;width:24px;color:var(--muted)" title="ลากเพื่อเรียง">
            <svg viewBox="0 0 10 16" fill="currentColor" width="10" height="16" style="display:block;margin:auto;opacity:0.35"><circle cx="3" cy="3" r="1.5"/><circle cx="7" cy="3" r="1.5"/><circle cx="3" cy="8" r="1.5"/><circle cx="7" cy="8" r="1.5"/><circle cx="3" cy="13" r="1.5"/><circle cx="7" cy="13" r="1.5"/></svg>
          </td>
          <td colspan="8" style="padding:3px 6px">
            <div style="display:flex;align-items:flex-start;gap:6px">
              <span style="font-size:10px;color:var(--amber);font-weight:600;white-space:nowrap;padding-top:6px">✎ หมายเหตุ</span>
              <textarea class="autogrow" oninput="autoGrow(this)" onchange="updateNoteText(${it.id},this.value)" placeholder="พิมพ์หมายเหตุ/ข้อความเพิ่มเติม..." rows="1" style="width:100%;min-height:1.6em;resize:none;overflow:hidden;color:var(--text);line-height:1.4;font-style:italic">${escHtml(it.text||'')}</textarea>
            </div>
          </td>
          ${actionCell}
        </tr>`;
      }
      if (!it.asHeader) itemNum++;   // หัวข้อกลุ่มไม่กินเลขลำดับ
      // ปุ่มสลับ "ตั้งเป็นหัวข้อกลุ่ม" (H) — ใช้เครื่องมือเพิ่มรายการเดียวกัน
      const hdrBtn = `<button class="action-btn" onclick="toggleItemHeader(${it.id})" title="${it.asHeader?'เปลี่ยนกลับเป็นรายการปกติ':'ตั้งเป็นหัวข้อกลุ่ม (ไม่คิดเงิน)'}" style="font-size:10px;font-weight:800;${it.asHeader?'color:var(--accent2)':'color:var(--muted)'}">H</button>`;
      const _catState = (it.type==='item' && !it.asHeader && typeof _itemCatalogState === 'function') ? _itemCatalogState(it) : '';
      const _catBtn = (it.type!=='item' || it.asHeader) ? '' : (_catState==='in'
        ? `<button class="action-btn" title="มีใน Catalog แล้ว" style="color:var(--green);cursor:default">✓C</button>`
        : _catState==='pending'
        ? `<button class="action-btn" title="รอพิจารณานำเข้า Catalog (ที่ PurchasePro)" style="color:var(--amber)">⏳C</button>`
        : `<button class="action-btn" onclick="sendItemToCatalogReview(${it.id})" title="ส่งรายการนี้เข้าพิจารณานำเข้า Catalog (ที่ PurchasePro)" style="color:var(--accent2);font-weight:700">+C</button>`);
      const itemAction = `<td style="width:54px"><div class="row-actions">${hdrBtn}
            ${_catBtn}
            <button class="action-btn" onclick="removeItem(${it.id})"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="13" height="13"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6M14 11v6"/></svg></button>
            <input type="number" class="row-h-input" min="0" value="${it.rowH||''}" placeholder="สูง" title="ความสูงแถว (px)" onchange="setRowHeight(${it.id},this.value)">
          </div></td>`;
      const dragTd = `<td class="drag-handle" draggable="true" aria-label="ลากเพื่อเรียงรายการ" style="text-align:center;cursor:grab;padding:5px 2px;width:24px;color:var(--muted)" title="ลากเพื่อเรียง"><svg viewBox="0 0 10 16" fill="currentColor" width="10" height="16" style="display:block;margin:auto;opacity:0.35"><circle cx="3" cy="3" r="1.5"/><circle cx="7" cy="3" r="1.5"/><circle cx="3" cy="8" r="1.5"/><circle cx="7" cy="8" r="1.5"/><circle cx="3" cy="13" r="1.5"/><circle cx="7" cy="13" r="1.5"/></svg></td>`;
      // ── รายการที่ตั้งเป็นหัวข้อกลุ่ม: โชว์เฉพาะ Description กึ่งกลาง+ตัวหนา ไม่มีตัวเลข ──
      if (it.asHeader) {
        return `<tr data-id="${it.id}" class="group-row" draggable="false" style="${hStyle}"
          ondragstart="itemDragStart(event,${it.id})" ondragover="itemDragOver(event)" ondrop="itemDrop(event,${it.id})" ondragend="itemDragEnd(event)">
          ${dragTd}
          <td style="width:66px"></td>
          <td class="col-pn" style="width:84px"></td>
          <td style="padding:0"><input value="${escHtml(it.name)}" onchange="updateItemText(${it.id},'name',this.value)" placeholder="ชื่อหัวข้อกลุ่ม..." style="width:100%;font-weight:700;color:var(--accent2);text-align:center"></td>
          <td class="col-qty" style="width:70px"></td>
          <td class="col-unit" style="width:70px"></td>
          <td class="col-price" style="width:110px"></td>
          <td class="col-disc" style="width:70px"></td>
          <td class="col-total"></td>
          ${itemAction}
        </tr>`;
      }
      return `<tr data-id="${it.id}" draggable="false" style="${hStyle}"
        ondragstart="itemDragStart(event,${it.id})"
        ondragover="itemDragOver(event)"
        ondrop="itemDrop(event,${it.id})"
        ondragend="itemDragEnd(event)">
        ${dragTd}
        <td style="width:66px;vertical-align:top;position:relative"><input value="${escHtml(it.no||'')}" maxlength="9" onchange="updateItemText(${it.id},'no',this.value)" placeholder="${itemNum}" title="หมายเลขนำหน้า — เว้นว่าง = เลขอัตโนมัติ" style="text-align:center;font-size:11px;padding:0.2em 18px 0.2em 2px">${_blankDot}</td>
        <td class="col-pn" style="width:112px;vertical-align:top;position:relative"><input value="${escHtml(it.pn||'')}" maxlength="15" onchange="updateItemText(${it.id},'pn',this.value)" placeholder="Part No." style="font-size:11px;padding-right:18px">${_blankDot}</td>
        <td>
          <input value="${escHtml(it.name)}" onchange="updateItemText(${it.id},'name',this.value)" placeholder="ชื่อรายการ..." style="min-width:160px;margin-bottom:0.25em">
          <textarea class="autogrow" oninput="autoGrow(this)" onchange="updateItemText(${it.id},'desc',this.value)" placeholder="รายละเอียดเพิ่มเติม..." rows="1" style="width:100%;min-height:1.6em;resize:none;overflow:hidden;color:var(--muted);line-height:1.35">${escHtml(it.desc||'')}</textarea>
          ${renderQuoteInternalNotes(it)}<button class="btn btn-sm" type="button" onclick="ServiceEstimator.open(${it.id})">ปรับต้นทุน / ราคาบริการ</button>
        </td>
        <td class="col-qty" style="width:70px;position:relative"><input value="${escHtml(String(it.qty ?? ''))}" placeholder="จำนวน" oninput="updateItemQtyRaw(${it.id},this.value)" style="text-align:center;padding-right:18px" title="ใส่ตัวเลข หรือข้อความ (เว้นว่างได้) — ข้อความไม่นำไปคำนวณ">${_blankDot}</td>
        <td class="col-unit" style="width:70px;position:relative"><input value="${escHtml(it.unit)}" onchange="updateItemText(${it.id},'unit',this.value)" style="padding-right:18px">${_blankDot}</td>
        <td class="col-price" style="width:110px;position:relative"><input value="${escHtml(String(it.price))}" oninput="updateItemPrice(${it.id},this.value)" placeholder="0 หรือ Included" style="text-align:right;padding-right:18px" title="ใส่ตัวเลข หรือข้อความ เช่น Included (ราคาเหมา)">${_blankDot}<label class="item-travel-lock" style="display:flex;align-items:center;gap:4px;font-size:10px;margin-top:4px" title="คงราคาขายเดิมเมื่อปรับกำไรเป้าหมาย และไม่ถัวค่าเดินทาง/ค่าน้ำมัน"><input type="checkbox" style="width:auto" onchange="toggleItemTravelLock(${it.id},this.checked)" ${it.travelExcluded?'checked':''}>🔒 ล็อกราคา / ไม่ถัวน้ำมัน</label>${(()=>{const _c=itemCost(it);const _p=catalogPriceFor(it);return `<div style="display:flex;align-items:center;gap:4px;justify-content:flex-end;margin-top:2px;line-height:1.3">${_p>0?`<span style="font-size:9px;color:var(--accent2)" title="ราคาขายมาตรฐานจาก Catalog">ขาย ${fmt(_p)}</span>`:''}<span style="font-size:9px;color:var(--muted)">ทุน</span><input class="item-cost-input" aria-label="ราคาต้นทุนต่อหน่วย" type="number" min="0" step="any" value="${it.costManual?_c:(_c>0?_c:'')}" placeholder="ระบุ" oninput="updateItemCost(${it.id},this.value)" title="ราคาต้นทุน/หน่วย — ใส่เองได้ ใช้คำนวณกำไรในหน้าผลการขาย" style="width:60px;font-size:10px;padding:1px 4px;text-align:right;border:1px solid ${_c>0?'var(--border2)':'var(--amber)'};border-radius:4px;background:${_c>0?'transparent':'rgba(245,158,11,0.10)'}"></div>`;})()}</td>
        <td class="col-disc" style="width:70px"><input type="number" value="${it.disc}" min="0" max="100" oninput="updateItemNum(${it.id},'disc',+this.value)" style="text-align:right${isBelowCost(it)?';border-color:var(--red);background:rgba(248,113,113,0.08)':''}" ${isBelowCost(it)?'title="ราคาขายหลังลด ต่ำกว่าทุน — ลดเพิ่มไม่ได้ ต้องขออนุมัติ"':''}></td>
        <td class="col-total" style="text-align:right;font-family:var(--mono);font-size:12px;white-space:nowrap;color:var(--accent2);padding-right:8px">${isBelowCost(it)?'<span title="ต่ำกว่าทุน" style="color:var(--red)">⚠ </span>':''}${totalCell(it)}</td>
        ${itemAction}
      </tr>`;
    }).join('');
    if (typeof autoGrowAll === 'function') setTimeout(function(){ autoGrowAll(document.getElementById('items-body')); }, 0);
  } else {
    quoteItems.forEach(it => {
      if (it.type === 'group' || it.type === 'blank' || it.type === 'pagebreak' || it.type === 'note') return;
      const row = document.querySelector(`#items-body tr[data-id="${it.id}"]`);
      if (row) {
        const lt = row.querySelector('.col-total');
        if (lt) lt.textContent = totalCell(it);
      }
    });
  }
  calcTotals();
  updateApproverBox();
  if(typeof TravelQuote!=='undefined')TravelQuote.refresh();
}

function updateGroupTitle(id, val) {
  const it = quoteItems.find(i => i.id == id);
  if (it) it.title = val;
}

// ── ปรับความสูงรายแถว (ใส่ค่าตัวเลข px) ──────────────────────
function setRowHeight(id, val) {
  const it = quoteItems.find(i => i.id == id);
  if (!it) return;
  let h = parseInt(val, 10);
  if (!h || h < 0) h = 0;            // 0 / ว่าง = ความสูงอัตโนมัติ
  it.rowH = h;
  const tr = document.querySelector(`#items-body tr[data-id="${id}"]`);
  if (tr) tr.style.height = h ? h + 'px' : '';
}

// บรรทัดว่าง: จับความสูงจากการลาก (resize) เก็บลง rowH อัตโนมัติ
function syncBlankH(id, el) {
  const it = quoteItems.find(i => i.id == id);
  if (it) it.rowH = Math.max(22, Math.round(el.offsetHeight));
}

// per-quote row heights (เก็บใน Settings list ตามลำดับแถว)
function getQuoteRowH(quoteId) {
  try {
    const items = _settingsCache || [];
    const it = items.find(i => i.Title === 'QuoteRowH_' + quoteId);
    if (it && it.Value) { const a = JSON.parse(it.Value); if (Array.isArray(a)) return a; }
  } catch(e) {}
  return null;
}
async function saveQuoteRowH(quoteId) {
  const value = JSON.stringify(quoteItems.map(i => i.rowH || 0));
  try {
    const items = _settingsCache || await getListItems(CONFIG.lists.settings);
    const ex = items.find(i => i.Title === 'QuoteRowH_' + quoteId);
    if (ex) { await updateListItem(CONFIG.lists.settings, ex.id, { Value: value }); ex.Value = value; }
    else {
      const c = await createListItem(CONFIG.lists.settings, { Title: 'QuoteRowH_' + quoteId, Value: value });
      if (_settingsCache) _settingsCache.push({ id: c.id, Title: 'QuoteRowH_' + quoteId, Value: value });
    }
  } catch(e) { console.warn('Save row heights failed:', e.message); }
}

// ── Font size — 4 zones ────────────────────────────────────
// zone keys: info | items | totals | notes
const ZONE_FONT_DEFAULT = { info:12, items:12, totals:13, notes:12 };
let zoneFont = { ...ZONE_FONT_DEFAULT };
// each zone: which element to set the CSS var on, and the var name
const ZONE_FONT_CFG = {
  info:   { sel:'#nq-zone-info',   varName:'--zfs-info'   },
  items:  { sel:'.items-wrap',     varName:'--items-fs'   },
  totals: { sel:'#nq-zone-totals', varName:'--zfs-totals' },
  notes:  { sel:'#nq-zone-notes',  varName:'--zfs-notes'  },
};
function setZoneFont(zone, size) {
  size = Math.min(24, Math.max(8, size));
  zoneFont[zone] = size;
  const cfg = ZONE_FONT_CFG[zone];
  if (cfg) {
    const el = document.querySelector(cfg.sel);
    if (el) el.style.setProperty(cfg.varName, size + 'px');
  }
  const slider = document.getElementById('fs-' + zone);
  if (slider && +slider.value !== size) slider.value = size;
  const label = document.getElementById('fs-' + zone + '-val');
  if (label) label.textContent = size + 'px';
}
// apply all zones to DOM (call on page open / after loading a quote)
function applyAllZoneFonts() {
  Object.keys(zoneFont).forEach(z => setZoneFont(z, zoneFont[z]));
}
// set zoneFont from a saved object (or defaults) then apply to DOM
function applyZoneFonts(fonts) {
  zoneFont = { ...ZONE_FONT_DEFAULT, ...(fonts || {}) };
  applyAllZoneFonts();
}
// read a quote's saved zone fonts from the Settings cache (null if none)
function getQuoteZoneFonts(quoteId) {
  try {
    const items = _settingsCache || [];
    const it = items.find(i => i.Title === 'ZoneFonts_' + quoteId);
    if (it && it.Value) {
      const o = JSON.parse(it.Value);
      if (o && typeof o === 'object') return { ...ZONE_FONT_DEFAULT, ...o };
    }
  } catch(e) {}
  return null;
}
// persist the current zoneFont for a specific quote (Settings list, key/value)
async function saveQuoteZoneFonts(quoteId) {
  const value = JSON.stringify(zoneFont);
  try {
    const items = _settingsCache || await getListItems(CONFIG.lists.settings);
    const existing = items.find(i => i.Title === 'ZoneFonts_' + quoteId);
    if (existing) { await updateListItem(CONFIG.lists.settings, existing.id, { Value: value }); existing.Value = value; }
    else {
      const c = await createListItem(CONFIG.lists.settings, { Title: 'ZoneFonts_' + quoteId, Value: value });
      if (_settingsCache) _settingsCache.push({ id: c.id, Title: 'ZoneFonts_' + quoteId, Value: value });
    }
  } catch(e) { console.warn('Save zone fonts failed:', e.message); }
}
// backward-compat alias (older callers)
function changeItemsFont(size) { setZoneFont('items', size); }

// ── Floating draggable toolbar (New Quote) ──────────────────
let _nqFabInit = false, _nqFabDrag = null;
function initNqFab() {
  const fab = document.getElementById('nq-fab');
  const body = document.getElementById('nq-fab-body');
  const tools = document.getElementById('nq-tools');
  if (!fab || !body) return;
  if (!_nqFabInit && tools) {
    body.appendChild(tools);                 // ย้ายปุ่มทั้งหมดเข้าวิดเจ็ต (ครั้งเดียว)
    try {
      const p = JSON.parse(AppStorage.getItem('nqfab_pos') || 'null');
      if (p && p.left) { fab.style.left = p.left; fab.style.top = p.top; fab.style.right = 'auto'; }
      else { fab.style.left = Math.max(8, window.innerWidth - fab.offsetWidth - 24) + 'px'; fab.style.top = '130px'; fab.style.right = 'auto'; }
    } catch(e) {}
    if (AppStorage.getItem('nqfab_collapsed') === '1') {
      fab.classList.add('collapsed');
      const b = fab.querySelector('#nq-fab-head button'); if (b) b.textContent = '▸';
    }
    _nqFabInit = true;
  }
}
function toggleNqFab(e) {
  if (e) e.stopPropagation();
  const fab = document.getElementById('nq-fab');
  fab.classList.toggle('collapsed');
  const b = fab.querySelector('#nq-fab-head button');
  if (b) b.textContent = fab.classList.contains('collapsed') ? '▸' : '▾';
  try { AppStorage.setItem('nqfab_collapsed', fab.classList.contains('collapsed') ? '1' : '0'); } catch(e) {}
}
function nqFabDragStart(e) {
  if (e.target.closest('button')) return;     // กดปุ่มย่อ ไม่ใช่ลาก
  const fab = document.getElementById('nq-fab');
  _nqFabDrag = { sx:e.clientX, sy:e.clientY, ox:fab.offsetLeft, oy:fab.offsetTop };
  document.getElementById('nq-fab-head').style.cursor = 'grabbing';
  window.addEventListener('pointermove', nqFabDragMove);
  window.addEventListener('pointerup', nqFabDragEnd);
  e.preventDefault();
}
function nqFabDragMove(e) {
  if (!_nqFabDrag) return;
  const fab = document.getElementById('nq-fab');
  let left = _nqFabDrag.ox + (e.clientX - _nqFabDrag.sx);
  let top  = _nqFabDrag.oy + (e.clientY - _nqFabDrag.sy);
  left = Math.max(4, Math.min(window.innerWidth - fab.offsetWidth - 4, left));
  top  = Math.max(4, Math.min(window.innerHeight - 40, top));
  fab.style.left = left + 'px'; fab.style.top = top + 'px'; fab.style.right = 'auto';
}
function nqFabDragEnd() {
  if (!_nqFabDrag) return;
  const fab = document.getElementById('nq-fab');
  document.getElementById('nq-fab-head').style.cursor = 'grab';
  try { AppStorage.setItem('nqfab_pos', JSON.stringify({ left:fab.style.left, top:fab.style.top })); } catch(e) {}
  window.removeEventListener('pointermove', nqFabDragMove);
  window.removeEventListener('pointerup', nqFabDragEnd);
  _nqFabDrag = null;
}

// ── ระยะห่างแถว (per-quote: ช่องไฟ + ระยะบรรทัด) ───────────────
const ROW_SPACING_DEFAULT = { pad:4, lineH:1.35 };
let rowSpacing = { ...ROW_SPACING_DEFAULT };
function toggleSpacingPanel(e) {
  e.stopPropagation();
  document.getElementById('spacing-panel').classList.toggle('open');
}
function setRowSpacing(key, val) {
  rowSpacing[key] = (key === 'lineH') ? (+val || 1.35) : (parseInt(val,10) || 0);
  applyRowSpacing();
}
function applyRowSpacing() {
  const tbl = document.querySelector('.items-table');
  if (tbl) {
    tbl.style.setProperty('--row-pad', rowSpacing.pad + 'px');
    tbl.style.setProperty('--row-lh', rowSpacing.lineH);
  }
  const ps = document.getElementById('sp-pad'), pv = document.getElementById('sp-pad-val');
  if (ps) ps.value = rowSpacing.pad; if (pv) pv.textContent = rowSpacing.pad + 'px';
  const ls = document.getElementById('sp-lh'), lv = document.getElementById('sp-lh-val');
  if (ls) ls.value = Math.round(rowSpacing.lineH * 100); if (lv) lv.textContent = rowSpacing.lineH.toFixed(2);
}
function setRowSpacingState(s) {
  rowSpacing = { ...ROW_SPACING_DEFAULT, ...(s || {}) };
  applyRowSpacing();
}
function getQuoteSpacing(quoteId) {
  try {
    const items = _settingsCache || [];
    const it = items.find(i => i.Title === 'QuoteSpacing_' + quoteId);
    if (it && it.Value) { const o = JSON.parse(it.Value); if (o && typeof o === 'object') return o; }
  } catch(e) {}
  return null;
}
async function saveQuoteSpacing(quoteId) {
  const value = JSON.stringify(rowSpacing);
  try {
    const items = _settingsCache || await getListItems(CONFIG.lists.settings);
    const ex = items.find(i => i.Title === 'QuoteSpacing_' + quoteId);
    if (ex) { await updateListItem(CONFIG.lists.settings, ex.id, { Value: value }); ex.Value = value; }
    else {
      const c = await createListItem(CONFIG.lists.settings, { Title: 'QuoteSpacing_' + quoteId, Value: value });
      if (_settingsCache) _settingsCache.push({ id: c.id, Title: 'QuoteSpacing_' + quoteId, Value: value });
    }
  } catch(e) { console.warn('Save spacing failed:', e.message); }
}

// ── อายุใบเสนอราคา (per-quote, เก็บใน Settings list เลี่ยงปัญหา column) ──
function getQuoteValidity(quoteId) {
  try {
    const items = _settingsCache || [];
    const it = items.find(i => i.Title === 'QuoteValidity_' + quoteId);
    return it && it.Value ? it.Value : '';
  } catch(e) { return ''; }
}
// ── ชื่อ/ที่อยู่ EN รายใบเสนอราคา (override ทะเบียนลูกค้า) — เก็บใน Settings ต่อ quote id ──
function getQuoteDocEN(quoteId) {
  try {
    const items = _settingsCache || [];
    const it = items.find(i => i.Title === 'QuoteDocEN_' + quoteId);
    return it && it.Value ? (JSON.parse(it.Value) || {}) : {};
  } catch(e) { return {}; }
}
async function saveQuoteDocEN(quoteId, nameEN, addrEN) {
  try {
    const val = JSON.stringify({ nameEN: (nameEN||'').trim(), addrEN: (addrEN||'').trim() });
    const items = _settingsCache || await getListItems(CONFIG.lists.settings);
    const ex = items.find(i => i.Title === 'QuoteDocEN_' + quoteId);
    if (ex) { await updateListItem(CONFIG.lists.settings, ex.id, { Value: val }); ex.Value = val; }
    else {
      const c = await createListItem(CONFIG.lists.settings, { Title: 'QuoteDocEN_' + quoteId, Value: val });
      if (_settingsCache) _settingsCache.push({ id: c.id, Title: 'QuoteDocEN_' + quoteId, Value: val });
    }
  } catch(e) { console.warn('Save QuoteDocEN failed:', e.message); }
}
async function saveQuoteValidity(quoteId, val) {
  try {
    const items = _settingsCache || await getListItems(CONFIG.lists.settings);
    const ex = items.find(i => i.Title === 'QuoteValidity_' + quoteId);
    if (ex) { await updateListItem(CONFIG.lists.settings, ex.id, { Value: val }); ex.Value = val; }
    else {
      const c = await createListItem(CONFIG.lists.settings, { Title: 'QuoteValidity_' + quoteId, Value: val });
      if (_settingsCache) _settingsCache.push({ id: c.id, Title: 'QuoteValidity_' + quoteId, Value: val });
    }
  } catch(e) { console.warn('Save validity failed:', e.message); }
}

// ── Tag / ชื่อ Project (per-quote, เก็บใน Settings list เลี่ยงปัญหา column) ──
function getQuoteTag(quoteId) {
  try {
    const it = (_settingsCache || []).find(i => i.Title === 'QuoteTag_' + quoteId);
    return it && it.Value ? it.Value : '';
  } catch(e) { return ''; }
}
async function saveQuoteTag(quoteId, val) {
  try {
    const items = _settingsCache || await getListItems(CONFIG.lists.settings);
    const ex = items.find(i => i.Title === 'QuoteTag_' + quoteId);
    if (ex) { await updateListItem(CONFIG.lists.settings, ex.id, { Value: val }); ex.Value = val; }
    else {
      const c = await createListItem(CONFIG.lists.settings, { Title: 'QuoteTag_' + quoteId, Value: val });
      if (_settingsCache) _settingsCache.push({ id: c.id, Title: 'QuoteTag_' + quoteId, Value: val });
    }
  } catch(e) { console.warn('Save tag failed:', e.message); }
}

// ── Fax ลูกค้า (per-quote, เก็บใน Settings list เลี่ยง column) ──
function getQuoteFax(quoteId) {
  try { const it = (_settingsCache || []).find(i => i.Title === 'QuoteFax_' + quoteId); return it && it.Value ? it.Value : ''; } catch(e) { return ''; }
}
async function saveQuoteFax(quoteId, val) {
  try {
    const items = _settingsCache || await getListItems(CONFIG.lists.settings);
    const ex = items.find(i => i.Title === 'QuoteFax_' + quoteId);
    if (ex) { await updateListItem(CONFIG.lists.settings, ex.id, { Value: val }); ex.Value = val; }
    else { const c = await createListItem(CONFIG.lists.settings, { Title: 'QuoteFax_' + quoteId, Value: val }); if (_settingsCache) _settingsCache.push({ id: c.id, Title: 'QuoteFax_' + quoteId, Value: val }); }
  } catch(e) { console.warn('Save fax failed:', e.message); }
}

// ── ช่องทางที่มา / Inquiry source (per-quote, เก็บใน Settings list) ──
const QUOTE_SOURCES = ['โทรศัพท์','อีเมล','Line','หน้าร้าน / Walk-in','ลูกค้าเดิม','แนะนำต่อ','เว็บไซต์','อื่นๆ'];
function fillQuoteSourceOptions(val) {
  const sel = document.getElementById('q-source'); if (!sel) return;
  sel.innerHTML = '<option value="">— ไม่ระบุ —</option>' + QUOTE_SOURCES.map(s => `<option${val===s?' selected':''}>${s}</option>`).join('');
  sel.value = val || '';
}
function getQuoteSource(quoteId) {
  try { const it = (_settingsCache || []).find(i => i.Title === 'QuoteSource_' + quoteId); return it && it.Value ? it.Value : ''; } catch(e) { return ''; }
}
async function saveQuoteSource(quoteId, val) {
  try {
    const items = _settingsCache || await getListItems(CONFIG.lists.settings);
    const ex = items.find(i => i.Title === 'QuoteSource_' + quoteId);
    if (ex) { await updateListItem(CONFIG.lists.settings, ex.id, { Value: val }); ex.Value = val; }
    else {
      const c = await createListItem(CONFIG.lists.settings, { Title: 'QuoteSource_' + quoteId, Value: val });
      if (_settingsCache) _settingsCache.push({ id: c.id, Title: 'QuoteSource_' + quoteId, Value: val });
    }
  } catch(e) { console.warn('Save source failed:', e.message); }
}

// ── ส่วนลดรวม (per-quote: mode % หรือ ฿ + ค่า) ───────────────
function getQuoteDisc(quoteId) {
  try {
    const items = _settingsCache || [];
    const it = items.find(i => i.Title === 'QuoteDisc_' + quoteId);
    if (it && it.Value) { const o = JSON.parse(it.Value); if (o && typeof o === 'object') return o; }
  } catch(e) {}
  return null;
}
async function saveQuoteDisc(quoteId) {
  const value = JSON.stringify({
    mode: document.getElementById('g-disc-mode')?.value || 'pct',
    value: +(document.getElementById('g-disc').value) || 0
  });
  try {
    const items = _settingsCache || await getListItems(CONFIG.lists.settings);
    const ex = items.find(i => i.Title === 'QuoteDisc_' + quoteId);
    if (ex) { await updateListItem(CONFIG.lists.settings, ex.id, { Value: value }); ex.Value = value; }
    else {
      const c = await createListItem(CONFIG.lists.settings, { Title: 'QuoteDisc_' + quoteId, Value: value });
      if (_settingsCache) _settingsCache.push({ id: c.id, Title: 'QuoteDisc_' + quoteId, Value: value });
    }
  } catch(e) { console.warn('Save disc failed:', e.message); }
}

// ── Part No. + ราคาดิบรายชิ้น (per-quote, เก็บใน Settings — เลี่ยงเพิ่ม column) ──
function getQuoteItemExtra(quoteId) {
  try {
    const items = _settingsCache || [];
    const it = items.find(i => i.Title === 'QuoteItemExtra_' + quoteId);
    if (it && it.Value) { const a = JSON.parse(it.Value); if (Array.isArray(a)) return a; }
  } catch(e) {}
  return null;
}
async function saveQuoteItemExtra(quoteId, arr) {
  const value = JSON.stringify(arr || []);
  try {
    const items = _settingsCache || await getListItems(CONFIG.lists.settings);
    const ex = items.find(i => i.Title === 'QuoteItemExtra_' + quoteId);
    if (ex) { await updateListItem(CONFIG.lists.settings, ex.id, { Value: value }); ex.Value = value; }
    else {
      const c = await createListItem(CONFIG.lists.settings, { Title: 'QuoteItemExtra_' + quoteId, Value: value });
      if (_settingsCache) _settingsCache.push({ id: c.id, Title: 'QuoteItemExtra_' + quoteId, Value: value });
    }
  } catch(e) { console.warn('Save item extra failed:', e.message); }
}

// ── ความสัมพันธ์ "สร้างใหม่จากใบเก่า" (duplicate) — เก็บพาเรนต์ไว้ใน Settings ───
let _dupSourceId = null;   // id ใบต้นทางตอนกด "สร้างใหม่จากใบนี้" (ใช้ตอนบันทึกใบใหม่)
function getQuoteParent(quoteId) {
  try {
    const it = (_settingsCache || []).find(i => i.Title === 'QuoteParent_' + quoteId);
    return it && it.Value ? it.Value : '';
  } catch(e) { return ''; }
}
async function saveQuoteParent(quoteId, parentId) {
  const value = String(parentId || '');
  try {
    const items = _settingsCache || await getListItems(CONFIG.lists.settings);
    const ex = items.find(i => i.Title === 'QuoteParent_' + quoteId);
    if (ex) { await updateListItem(CONFIG.lists.settings, ex.id, { Value: value }); ex.Value = value; }
    else {
      const c = await createListItem(CONFIG.lists.settings, { Title: 'QuoteParent_' + quoteId, Value: value });
      if (_settingsCache) _settingsCache.push({ id: c.id, Title: 'QuoteParent_' + quoteId, Value: value });
    }
  } catch(e) { console.warn('Save quote parent failed:', e.message); }
}

// ── Column toggle ──────────────────────────────────────────
function toggleColPanel(e) {
  e.stopPropagation();
  const p = document.getElementById('col-toggle-panel');
  p.classList.toggle('open');
}
document.addEventListener('click', () => {
  const p = document.getElementById('col-toggle-panel');
  if (p) p.classList.remove('open');
  const sp = document.getElementById('spacing-panel');
  if (sp) sp.classList.remove('open');
});
// สถานะการแสดง/ซ่อน คอลัมน์ (รายใบ)
let colVisible = { pn:false, qty:true, unit:true, price:true, disc:false, total:true };   // ค่าเริ่มต้นคอลัมน์
let colLines = true;   // #7 เส้นแบ่งคอลัมน์แนวตั้งใน PDF (รายใบ) — เปิดเป็นค่าเริ่มต้น
let pricePeriod = '';   // '' | 'month' | 'year' — งวดของราคาต่อหน่วย (หัวคอลัมน์ราคา)
function setPricePeriod(v) { pricePeriod = v || ''; }
function toggleColLines(on) { colLines = !!on; }
function toggleCol(col, visible) {
  colVisible[col] = visible;
  const tbl = document.querySelector('.items-table');
  if (tbl) tbl.classList.toggle('hide-col-' + col, !visible);
}
// apply state to editor table + sync checkboxes (call on page open / load)
function applyColVisibility() {
  const tbl = document.querySelector('.items-table');
  Object.keys(colVisible).forEach(col => {
    if (tbl) tbl.classList.toggle('hide-col-' + col, !colVisible[col]);
    const cb = document.getElementById('colcb-' + col);
    if (cb) cb.checked = colVisible[col];
  });
  const cbL = document.getElementById('colcb-lines'); if (cbL) cbL.checked = colLines;
  const ppSel = document.getElementById('price-period-sel'); if (ppSel) ppSel.value = pricePeriod;
}
function setColVisible(state) {
  const st = state || {};
  // ค่าเริ่มต้น (ใบใหม่): เส้นแบ่งคอลัมน์เปิด — ถ้าใบเดิมเคยบันทึก __lines ไว้ใช้ค่านั้น
  colLines = (st.__lines !== undefined) ? !!st.__lines : true;
  pricePeriod = st.__pricePeriod || '';
  const { __lines, __pricePeriod, ...cols } = st;
  // default: จำนวน/หน่วย/ราคาต่อหน่วย/รวม เปิด · Part No./ส่วนลด% ปิด (ใบเดิมที่บันทึกค่าไว้จะ override)
  colVisible = { pn:false, qty:true, unit:true, price:true, disc:false, total:true, ...cols };
  applyColVisibility();
}
// per-quote persistence (Settings list)
function getQuoteCols(quoteId) {
  try {
    const items = _settingsCache || [];
    const it = items.find(i => i.Title === 'QuoteCols_' + quoteId);
    if (it && it.Value) { const o = JSON.parse(it.Value); if (o && typeof o === 'object') return o; }
  } catch(e) {}
  return null;
}
async function saveQuoteCols(quoteId) {
  const value = JSON.stringify({ ...colVisible, __lines: colLines, __pricePeriod: pricePeriod });
  try {
    const items = _settingsCache || await getListItems(CONFIG.lists.settings);
    const ex = items.find(i => i.Title === 'QuoteCols_' + quoteId);
    if (ex) { await updateListItem(CONFIG.lists.settings, ex.id, { Value: value }); ex.Value = value; }
    else {
      const c = await createListItem(CONFIG.lists.settings, { Title: 'QuoteCols_' + quoteId, Value: value });
      if (_settingsCache) _settingsCache.push({ id: c.id, Title: 'QuoteCols_' + quoteId, Value: value });
    }
  } catch(e) { console.warn('Save cols failed:', e.message); }
}

function updateItemText(id, field, val) {
  const it = quoteItems.find(i => i.id == id);
  if (it) it[field] = val;
}

function updateItemNum(id, field, val) {
  const it = quoteItems.find(i => i.id == id);
  if (!it) return;
  it[field] = val;
  const row = document.querySelector(`#items-body tr[data-id="${id}"]`);
  if (row) { const lt = row.querySelector('.col-total'); if (lt) lt.textContent = totalCell(it); }
  calcTotals();
  updateApproverBox();
}

// สลับรายการเป็น "หัวข้อกลุ่ม" (ไม่คิดเงิน โชว์เฉพาะ Description กึ่งกลาง+ตัวหนา) แล้ว render ใหม่ทั้งตาราง
function toggleItemHeader(id) {
  const it = quoteItems.find(i => i.id == id);
  if (!it) return;
  it.asHeader = !it.asHeader;
  document.getElementById('items-body').innerHTML = '';   // บังคับ render โครงใหม่
  renderItems();
  calcTotals();
  updateApproverBox();
}

// ปุ่มกลมเล็ก ๆ ในแต่ละช่อง → ล้างให้ว่าง (ใส่ช่องว่าง 1 ตัว แทนการเคาะ space เอง)
const _blankDot = '<button type="button" title="ล้างให้ว่าง" onclick="blankCell(this)" style="position:absolute;top:4px;right:3px;width:15px;height:15px;border-radius:50%;border:none;background:var(--surface2,#334155);color:var(--muted);font-size:10px;line-height:15px;text-align:center;cursor:pointer;opacity:.55;padding:0;z-index:2" onmouseover="this.style.opacity=1" onmouseout="this.style.opacity=.55">×</button>';
function blankCell(btn) {
  const td = btn.closest('td'); if (!td) return;
  const inp = td.querySelector('input,textarea,select'); if (!inp) return;
  inp.value = ' ';                                   // ช่องว่าง = แสดงว่างในเอกสาร (เหมือนกด space)
  inp.dispatchEvent(new Event('input', { bubbles: true }));
  inp.dispatchEvent(new Event('change', { bubbles: true }));
}
// จำนวน: เก็บค่าดิบ (ตัวเลข หรือข้อความ เช่น "-", "ตามจริง") แล้วอัปเดตยอด
function updateItemQtyRaw(id, val) {
  const it = quoteItems.find(i => i.id == id);
  if (!it) return;
  if(String(it.qty??'')!==String(val)&&typeof TravelQuote!=='undefined')TravelQuote.quantityChanged(id);
  it.qty = val;
  const row = document.querySelector(`#items-body tr[data-id="${id}"]`);
  if (row) { const lt = row.querySelector('.col-total'); if (lt) lt.textContent = totalCell(it); }
  calcTotals();
  updateApproverBox();
}
// ราคา: เก็บค่าดิบ (ตัวเลข หรือข้อความ เช่น Included) แล้วอัปเดตยอด
function updateItemPrice(id, val) {
  const it = quoteItems.find(i => i.id == id);
  if (!it) return;
  if(String(it.price??'')!==String(val)&&typeof TravelQuote!=='undefined')TravelQuote.priceChanged(id);
  it.price = val;
  const row = document.querySelector(`#items-body tr[data-id="${id}"]`);
  if (row) { const lt = row.querySelector('.col-total'); if (lt) lt.textContent = totalCell(it); }
  calcTotals();
  updateApproverBox();
}

// ต้นทุน/หน่วย: กรอกเองรายรายการ (ใบที่ไม่มีต้นทุนจากจัดซื้อ/Catalog) → ใช้คำนวณกำไร
function toggleItemTravelLock(id,locked){const it=quoteItems.find(i=>i.id==id);if(!it)return;if(typeof TravelQuote!=='undefined')TravelQuote.quantityChanged(id,'การล็อกถัวค่าน้ำมัน');it.travelExcluded=!!locked;renderItems();}
function updateItemCost(id, val) {
  const it = quoteItems.find(i => i.id == id);
  if (!it) return;
  const cost=Number(val);
  if(val!==''&&(!Number.isFinite(cost)||cost<0))return;
  it.cost=val===''?0:cost;
  it.costManual=true;
  calcTotals();
  updateApproverBox();
}


// ส่วนลดรวม: คิดเป็น % หรือจำนวนเงินบาทตาม g-disc-mode
function globalDiscAmt(sub) {
  const v = +(document.getElementById('g-disc').value) || 0;
  const mode = document.getElementById('g-disc-mode')?.value || 'pct';
  return mode === 'amt' ? Math.min(v, sub) : sub * Math.min(v, 100) / 100;
}
function calcTotals() {
  const sub = quoteItems.reduce((a, i) => a + lineTotal(i), 0);
  const discAmt = globalDiscAmt(sub);
  const after = Math.round((sub - discAmt)*100)/100;
  const inclusive=document.getElementById('q-pricing-mode')?.value==='inclusive';
  const base=inclusive?Math.round(after/1.07*100)/100:after;
  const vat = inclusive?Math.round((after-base)*100)/100:Math.round(after*0.07*100)/100;
  const grand = inclusive?Math.round(after*100)/100:Math.round((after+vat)*100)/100;
  document.getElementById('t-sub').textContent = fmt(sub);
  document.getElementById('t-disc').textContent = fmt(discAmt);
  document.getElementById('t-after').textContent = fmt(after);
  document.getElementById('t-vat').textContent = fmt(vat);
  const vatLabel=document.getElementById('t-vat-label');if(vatLabel)vatLabel.textContent=inclusive?'VAT 7% ที่รวมในราคา':'VAT 7%';
  document.getElementById('t-grand').textContent = fmt(grand);
  if (typeof renderBelowCostBanner === 'function') renderBelowCostBanner();
  return { sub, discAmt, after, vat, grand, base };
}
// Update approver box whenever totals change
function calcTotalsAndApprover() {
  const t = calcTotals();
  updateApproverBox();
  return t;
}
document.getElementById('g-disc')?.addEventListener('input', calcTotals);

// ============================================================
// EDIT QUOTE
// ============================================================
async function editQuote(id) {
  if(typeof LocalFirst!=='undefined')LocalFirst.reset();
  const q = quotesData.find(x => x.id === id);
  if (q && q.Status === 'Pending') { toast('ใบนี้กำลังรออนุมัติ — แก้ไข/ส่งซ้ำไม่ได้ (ดูตัวอย่าง PDF ได้)', 'error'); return; }
  if (!q) return;
  if (q.Status === 'Cancelled') { toast('ใบเสนอราคานี้ถูกยกเลิกแล้ว — เก็บเป็นประวัติเท่านั้น', 'error'); return; }
  if (!canEditQuote(q)) { toast('คุณไม่มีสิทธิ์แก้ไขใบเสนอราคานี้', 'error'); return; }
  if (typeof _mergeSourceIds !== 'undefined') _mergeSourceIds = null;   // แก้ใบเดิม ไม่ใช่ใบรวม
  editingQuoteId = id;

  // Load quote items from SharePoint
  toast('กำลังโหลดข้อมูล...', 'info');
  try {
    const allItems = await getListItems(CONFIG.lists.quoteItems);
    const items = allItems.filter(i => String(i.QuoteID) === String(id));
    const rowHs = getQuoteRowH(id) || [];
    const extra = getQuoteItemExtra(id) || [];
    quoteItems = items.map((it, idx) => {
      const rh = +rowHs[idx] || 0;
      const ex = extra[idx] || {};
      if ((it.Title||'').startsWith('__GROUP__:')) {
        return { id: Date.now() + idx, type:'group', title: it.Title.slice(10), align: ex.align||'left', spId: it.id, rowH: rh };
      }
      if (it.Title === '__BLANK__') {
        return { id: Date.now() + idx, type:'blank', spId: it.id, rowH: rh };
      }
      if (it.Title === '__PAGEBREAK__') {
        return { id: Date.now() + idx, type:'pagebreak', spId: it.id };
      }
      if (it.Title === '__NOTE__') {
        return { id: Date.now() + idx, type:'note', text: it.Description || '', spId: it.id };
      }
      return {
        id: Date.now() + idx, type:'item', spId: it.id,
        no: ex.no || '', pn: ex.pn || '',
        name: it.Title || '', desc: it.Description || '', internalNotes:String(ex.internalNotes||''), catalogId:String(ex.catalogId||''),
        qty: (ex.qtyRaw !== undefined && ex.qtyRaw !== '') ? ex.qtyRaw : (it.Quantity != null ? it.Quantity : ''), unit: it.Unit || 'ชิ้น',
        // ราคา: ใช้ค่าดิบจาก extra ถ้ามี (รองรับข้อความ Included) ไม่งั้น fallback เป็นตัวเลขจาก column
        price: (ex.price !== undefined && ex.price !== '') ? ex.price : (it.UnitPrice || 0),
        disc: it.DiscountPct || 0, rowH: rh, cost: +ex.cost||0, costManual:ex.costManual===true, serviceEstimate:ex.serviceEstimate||null, vendorId: ex.vendorId||'', asHeader: !!ex.asHeader, travel: ex.travel||null, travelExcluded:ex.travelExcluded===true
      };
    });
  } catch(e) {
    quoteItems = [];
  }

  if (quoteItems.length === 0) { addItem(); addItem(); }

  // Go to newquote page first (editingQuoteId already set, so initNewQuote will be skipped)
  showPage('newquote', null);

  // Fill form fields AFTER page is shown
  setTimeout(() => {
    const _set = (id, val) => { const el = document.getElementById(id); if (el) el.value = val || ''; };

    // ข้อมูลใบเสนอราคา
    _set('q-no',      q.Title);
    _set('q-draft-name',q.DraftName||'');
    _set('q-draft-group',q.DraftGroup||'');
    if(typeof QuoteNetSummary!=='undefined')QuoteNetSummary.restore(q.NetEstimate||{});
    _set('q-date',    (q.QuoteDate||'').split('T')[0] || new Date().toISOString().split('T')[0]);

    // ข้อมูลลูกค้า
    _set('q-client',        q.ClientName);
    _set('q-customer-type',q.CustomerType||'company');_set('q-customer-document',q.CustomerDocumentType||'full');_set('q-pricing-mode',q.PricingMode||'exclusive');
    _set('q-contact',       q.ContactPerson);
    _set('q-phone',         q.Phone);
    _set('q-email',         q.Email);
    _set('q-cust-address',  q.CustomerAddress||q.CustomerAddress);
    _set('q-site-address',q.SiteAddress||'');
    _set('q-cust-taxid',    q.CustomerTaxID||q.CustomerTaxID);
    _set('q-cust-tel',      q.CustomerTel||q.CustomerTel);
    _set('q-cust-fax',      getQuoteFax(id));
    { const _en = getQuoteDocEN(id); _set('q-client-en', _en.nameEN); _set('q-cust-address-en', _en.addrEN); }

    // การชำระและสัญญา
    _set('q-payment', q.PaymentMethod || 'เงินสด');

    // อายุใบเสนอราคา (โหลดจาก Settings รายใบ) — default 30 วัน
    const _val = getQuoteValidity(id);
    _set('q-validity', _val || '30 วัน');
    _set('q-tag', q.Tag || getQuoteTag(id) || '');
    fillQuoteSourceOptions(getQuoteSource(id));
    // Date / Expire คำนวณอัตโนมัติจากวันที่ใบ + อายุใบเสนอราคา
    updateAutoDates();

    // ข้อมูล Sale
    _set('q-sale-name',  q.SaleName);
    _set('q-sale-tel',   q.SaleTel);
    _set('q-sale-email', q.SaleEmail);

    // หมายเหตุ & เงื่อนไข
    _set('q-note',  q.Note);
    _set('q-terms', q.Terms);

    // ส่วนลดรวม — โหลด mode+ค่าที่บันทึกรายใบ (ถ้าไม่มี ใช้ DiscountPct แบบ % เดิม)
    const discEl = document.getElementById('g-disc');
    const discModeEl = document.getElementById('g-disc-mode');
    const savedDisc = getQuoteDisc(id);
    if (savedDisc) {
      if (discEl) discEl.value = savedDisc.value || 0;
      if (discModeEl) discModeEl.value = savedDisc.mode === 'amt' ? 'amt' : 'pct';
    } else {
      if (discEl) discEl.value = q.DiscountPct || 0;
      if (discModeEl) discModeEl.value = 'pct';
    }

    // Show edit banner
    const editBanner = document.getElementById('edit-banner');
    if (editBanner) {
      editBanner.style.display = 'flex';
      editBanner.querySelector('.edit-quote-no').textContent = q.Title || '';
    }

    // Force full re-render of items
    document.getElementById('items-body').innerHTML = '';
    renderItems();
    if (typeof renderProjectUpdateBanner === 'function') renderProjectUpdateBanner();
    updateApproverBox();
    // โหลดขนาดฟอนต์ + คอลัมน์ + ระยะห่างของใบนี้ (รายใบ) — ถ้าไม่เคยตั้งใช้ค่าเริ่มต้น
    applyZoneFonts(getQuoteZoneFonts(id));
    setColVisible(getQuoteCols(id));
    setRowSpacingState(getQuoteSpacing(id));
    // โหลดลายเซ็นมาแสดงในฟอร์มด้วย (เดิมโผล่แค่ใน PDF)
    initQuoteSignature();
    toast('โหลดข้อมูลสำเร็จ — แก้ไขได้เลย', 'success');
  }, 50);
}

// ============================================================
// ตะกร้า (Baskets) — จัดกลุ่มใบเสนอราคาหน้า Home (เก็บใน Settings JSON)
//   QuoteBaskets    = [{id,name,color}]
//   QuoteBasketMap  = { quoteId: [basketId,...] }  (1 ใบอยู่หลายตะกร้าได้)
// ============================================================
let _baskets = null, _basketMap = null, _activeBasket = '__none__', _basketView = '', _assignQuoteId = null;  // _basketView = โฟลเดอร์ที่กำลังเปิดดู (''=ราก)
const BASKET_COLORS = ['#4f8ef7','#34d399','#fbbf24','#f87171','#a78bfa','#f472b6','#22d3ee','#fb923c'];
// ตะกร้าเป็นของแต่ละคน (per-profile) — ผูก key กับอีเมลผู้ใช้
function _bkUser() { return ((currentUser && currentUser.email) || 'anon').trim().toLowerCase(); }
function _bkKey(base) { return base + '_' + _bkUser(); }
function loadBaskets() {
  // อ่านของผู้ใช้ปัจจุบัน ถ้ายังไม่มี ลอง fallback ค่ารวมเดิม (ของเก่าก่อนแยก profile)
  try { _baskets = JSON.parse(BasketPersistence.load(_bkKey('QuoteBaskets'),getSettingValue(_bkKey('QuoteBaskets')),getSettingValue('QuoteBaskets') || '[]')) || []; } catch(e) { _baskets = []; }
  try { _basketMap = JSON.parse(BasketPersistence.load(_bkKey('QuoteBasketMap'),getSettingValue(_bkKey('QuoteBasketMap')),getSettingValue('QuoteBasketMap') || '{}')) || {}; } catch(e) { _basketMap = {}; }
}
function getBaskets()   { if (_baskets === null)   loadBaskets(); return _baskets; }
function getBasketMap() { if (_basketMap === null) loadBaskets(); return _basketMap; }
function quoteBaskets(qid) { return getBasketMap()[String(qid)] || []; }
function basketById(bid) { return getBaskets().find(b => b.id === bid); }
async function saveBaskets()   { await BasketPersistence.save(_bkKey('QuoteBaskets'), JSON.stringify(getBaskets()),saveSettingItem); }
async function saveBasketMap() { await BasketPersistence.save(_bkKey('QuoteBasketMap'), JSON.stringify(getBasketMap()),saveSettingItem); }
// ── tree helpers (sub-ตะกร้าไม่จำกัดชั้น) ──
function basketChildren(pid) { return getBaskets().filter(b => (b.parentId||'') === (pid||'')); }
function basketDescendants(bid) { const out = [bid]; basketChildren(bid).forEach(c => out.push(...basketDescendants(c.id))); return out; }
function basketAncestors(bid) { const out = []; let b = basketById(bid); while (b && b.parentId) { b = basketById(b.parentId); if (b) out.unshift(b); } return out; }
function basketHasChildren(bid) { return basketChildren(bid).length > 0; }
function basketRollupCount(bid) {
  const set = new Set(basketDescendants(bid)), map = getBasketMap();
  const live = new Set(quotesData.map(q => String(q.id)));
  return Object.keys(map).filter(qid => live.has(qid) && (map[qid]||[]).some(x => set.has(x))).length;
}

function renderBasketBar() {
  const bar = document.getElementById('basket-bar'); if (!bar) return;
  const map = getBasketMap();
  const uncat = quotesData.filter(q => !(map[String(q.id)]||[]).length).length;
  const chipBtn = (onclick, label, color, on, extra) =>
    `<button onclick="${onclick}" ${extra||''} style="display:inline-flex;align-items:center;gap:5px;padding:5px 12px;border-radius:16px;border:1px solid ${on?(color||'var(--accent)'):'var(--border2)'};background:${on?(color?color+'22':'rgba(79,142,247,0.12)'):'var(--surface2)'};color:${on?(color||'var(--accent2)'):'var(--muted)'};font-size:12px;font-family:var(--font);cursor:pointer;font-weight:${on?600:400}">${label}</button>`;
  // โฟลเดอร์ตะกร้า = เป้ารับการลากใบมาวาง (drop)
  const folderChip = b => chipBtn(`openBasket('${b.id}')`,
    `<span style="width:9px;height:9px;border-radius:50%;background:${b.color};display:inline-block"></span> ${escHtml(b.name)} <span style="opacity:.6">${basketRollupCount(b.id)}</span>${basketHasChildren(b.id)?' <span style="opacity:.5">▸</span>':''}`,
    b.color, _activeBasket === b.id,
    `ondragover="allowBasketDrop(event,this)" ondragleave="clearBasketDrop(this)" ondrop="dropQuoteToBasket(event,'${b.id}',this)"`);
  // breadcrumb (โฟลเดอร์ที่กำลังอยู่)
  let crumbs = `<span onclick="gotoBasketView('')" style="cursor:pointer;color:${_basketView?'var(--accent2)':'var(--text)'}">🏠 หน้าหลัก</span>`;
  basketAncestors(_basketView).concat(_basketView?[basketById(_basketView)]:[]).filter(Boolean).forEach((b,i,arr) => {
    const last = i === arr.length-1;
    crumbs += ` <span style="color:var(--muted)">›</span> <span onclick="gotoBasketView('${b.id}')" style="cursor:pointer;color:${last?'var(--text)':'var(--accent2)'};font-weight:${last?600:400}">${escHtml(b.name)}</span>`;
  });
  // chips ของระดับปัจจุบัน
  let chips = '';
  if (_basketView === '') {
    chips += chipBtn(`setBasketFilter('__none__')`, `📥 ยังไม่จัด <span style="opacity:.6">${uncat}</span>`, null, _activeBasket==='__none__');
    basketChildren('').forEach(b => chips += folderChip(b));
    chips += chipBtn(`setBasketFilter('')`, `ทั้งหมด <span style="opacity:.6">${quotesData.length}</span>`, null, _activeBasket==='');
  } else {
    const kids = basketChildren(_basketView);
    kids.forEach(b => chips += folderChip(b));
    if (!kids.length) chips += `<span style="font-size:11px;color:var(--muted);padding:5px 4px">— ไม่มีตะกร้าย่อย —</span>`;
    chips += chipBtn(`addSubBasket('${_basketView}')`, '＋ ตะกร้าย่อย', null, false);
  }
  chips += `<button onclick="openBasketManage()" style="padding:5px 12px;border-radius:16px;border:1px dashed var(--border2);background:none;color:var(--muted);font-size:12px;font-family:var(--font);cursor:pointer">⚙ จัดการตะกร้า</button>`;
  bar.innerHTML = `<div style="font-size:12px;margin-bottom:8px">${crumbs}</div><div style="display:flex;flex-wrap:wrap;gap:7px;align-items:center">${chips}</div>`;
}

// ── ลากใบเสนอราคาจากตารางไปวางที่ตะกร้า ──
let _dragQuoteId = null;
function quoteRowDragStart(e, qid) {
  _dragQuoteId = qid;
  try { e.dataTransfer.setData('text/plain', qid); e.dataTransfer.effectAllowed = 'copy'; } catch(_) {}
}
function allowBasketDrop(e, el) {
  e.preventDefault();
  try { e.dataTransfer.dropEffect = 'copy'; } catch(_) {}
  if (el) el.style.outline = '2px dashed var(--accent)';
}
function clearBasketDrop(el) { if (el) el.style.outline = ''; }
async function dropQuoteToBasket(e, bid, el) {
  e.preventDefault();
  clearBasketDrop(el);
  const qid = _dragQuoteId || (e.dataTransfer && e.dataTransfer.getData('text/plain'));
  _dragQuoteId = null;
  if (!qid) return;
  const map = getBasketMap();
  const arr = map[String(qid)] || (map[String(qid)] = []);
  if (arr.includes(bid)) { const b0 = basketById(bid); toast('ใบนี้อยู่ตะกร้า "' + (b0?b0.name:'') + '" แล้ว', 'info'); return; }
  arr.push(bid);
  try { await saveBasketMap(); } catch(err) { toast('ยังบันทึกตะกร้าขึ้นระบบไม่ได้ เก็บรอส่งซ้ำบนเครื่องนี้แล้ว: '+err.message,'error');return; }
  renderBasketBar(); renderQuotes();
  const b = basketById(bid);
  toast('จัดเข้าตะกร้า "' + (b?b.name:'') + '" แล้ว', 'success');
}
function openBasket(bid) { _basketView = bid; _activeBasket = bid; renderBasketBar(); renderQuotes(); }        // เข้าโฟลเดอร์ + กรองซับทรี
function gotoBasketView(id) { _basketView = id; _activeBasket = id === '' ? '__none__' : id; renderBasketBar(); renderQuotes(); }
function setBasketFilter(v) { _activeBasket = v; if (v === '' || v === '__none__') _basketView = ''; renderBasketBar(); renderQuotes(); }
async function addSubBasket(pid) {
  const name = (prompt('ชื่อตะกร้าย่อย:') || '').trim(); if (!name) return;
  const baskets = getBaskets();
  baskets.push({ id: 'bk' + Date.now(), name, color: BASKET_COLORS[baskets.length % BASKET_COLORS.length], parentId: pid || '' });
  try { await saveBaskets(); } catch(e) { toast('บันทึกไม่สำเร็จ: '+e.message, 'error'); return; }
  renderBasketBar(); if (document.getElementById('basket-manage-modal')?.classList.contains('open')) renderBasketManage();
}
function passBasketFilter(q) {
  if (!_activeBasket) return true;
  const bs = quoteBaskets(q.id);
  if (_activeBasket === '__none__') return bs.length === 0;
  const set = new Set(basketDescendants(_activeBasket));   // รวมตะกร้าย่อยทั้งหมด
  return bs.some(x => set.has(x));
}
// จุดสีแสดงตะกร้าที่ใบนี้สังกัด (ใช้ในคอลัมน์เลขที่)
function basketDots(qid) {
  const bs = quoteBaskets(qid).map(basketById).filter(Boolean);
  if (!bs.length) return '';
  return ' ' + bs.map(b => `<span title="${escHtml(b.name)}" style="width:8px;height:8px;border-radius:50%;background:${b.color};display:inline-block;margin-left:2px;vertical-align:middle"></span>`).join('');
}

// ── ติดใบเข้าตะกร้า (assign modal) ──
function openBasketAssign(qid) {
  _assignQuoteId = String(qid);
  const q = quotesData.find(x => String(x.id) === _assignQuoteId);
  const ql = document.getElementById('ba-quote'); if (ql) ql.textContent = (q?.Title||'') + ' — ' + (q?.ClientName||'');
  renderBasketAssign();
  openModal('basket-assign-modal');
}
function _assignTreeRows(pid, depth, mine) {
  return basketChildren(pid).map(b => {
    const on = mine.includes(b.id);
    const row = `<label style="display:flex;align-items:center;gap:9px;padding:6px 10px;margin-left:${depth*18}px;border:1px solid ${on?b.color:'var(--border2)'};border-radius:8px;cursor:pointer;background:${on?b.color+'1a':'transparent'}">
      <input type="checkbox" ${on?'checked':''} onchange="toggleQuoteBasket('${b.id}')" style="width:auto">
      <span style="width:10px;height:10px;border-radius:50%;background:${b.color};display:inline-block"></span>
      <span style="font-size:13px">${escHtml(b.name)}</span></label>`;
    return row + _assignTreeRows(b.id, depth+1, mine);
  }).join('');
}
function renderBasketAssign() {
  const list = document.getElementById('ba-list'); if (!list) return;
  const mine = quoteBaskets(_assignQuoteId);
  const rows = _assignTreeRows('', 0, mine);
  list.innerHTML = rows || '<div style="font-size:12px;color:var(--muted);text-align:center;padding:8px">ยังไม่มีตะกร้า — สร้างด้านล่างได้เลย</div>';
}
async function toggleQuoteBasket(bid) {
  const map = getBasketMap(), key = _assignQuoteId;
  const arr = map[key] || [];
  const i = arr.indexOf(bid);
  if (i >= 0) arr.splice(i, 1); else arr.push(bid);
  if (arr.length) map[key] = arr; else delete map[key];
  renderBasketAssign(); renderBasketBar(); renderQuotes();
  try { await saveBasketMap(); } catch(e) { toast('บันทึกไม่สำเร็จ: '+e.message, 'error'); }
}
async function basketCreateInline(fromManage) {
  const inp = document.getElementById(fromManage ? 'bm-new' : 'ba-new');
  const name = (inp?.value || '').trim();
  if (!name) { toast('ใส่ชื่อตะกร้าก่อน', 'error'); return; }
  const baskets = getBaskets();
  const color = BASKET_COLORS[baskets.length % BASKET_COLORS.length];
  const b = { id: 'bk' + Date.now(), name, color, parentId: '' };   // สร้างที่ราก
  baskets.push(b);
  if (inp) inp.value = '';
  try { await saveBaskets(); } catch(e) { toast('บันทึกไม่สำเร็จ: '+e.message, 'error'); return; }
  if (fromManage) renderBasketManage(); else renderBasketAssign();
  renderBasketBar();
}

// ── จัดการตะกร้า (manage modal) ──
function openBasketManage() { renderBasketManage(); openModal('basket-manage-modal'); }
function _manageTreeRows(pid, depth) {
  return basketChildren(pid).map(b => {
    const row = `<div style="display:flex;align-items:center;gap:8px;padding:7px 10px;margin-left:${depth*18}px;border:1px solid var(--border2);border-radius:8px">
      <input type="color" value="${b.color}" onchange="basketSetColor('${b.id}',this.value)" style="width:28px;height:28px;padding:1px;border:none;background:none;cursor:pointer">
      <input value="${escHtml(b.name)}" onchange="basketRename('${b.id}',this.value)" style="flex:1;background:var(--surface2);border:1px solid var(--border2);border-radius:6px;padding:6px 9px;font-size:13px;color:var(--text);font-family:var(--font)">
      <span style="font-size:11px;color:var(--muted);white-space:nowrap">${basketRollupCount(b.id)} ใบ</span>
      <button class="btn btn-sm" onclick="addSubBasket('${b.id}')" title="เพิ่มตะกร้าย่อย">＋ ย่อย</button>
      <button class="btn btn-sm btn-danger" onclick="basketDelete('${b.id}')" title="ลบตะกร้า">✕</button>
    </div>`;
    return row + _manageTreeRows(b.id, depth+1);
  }).join('');
}
function renderBasketManage() {
  const list = document.getElementById('bm-list'); if (!list) return;
  const rows = _manageTreeRows('', 0);
  list.innerHTML = rows || '<div style="font-size:12px;color:var(--muted);text-align:center;padding:8px">ยังไม่มีตะกร้า</div>';
}
async function basketRename(bid, name) { const b = basketById(bid); if (!b) return; b.name = (name||'').trim() || b.name; try { await saveBaskets(); } catch(e){toast('ยังบันทึกชื่อตะกร้าขึ้นระบบไม่ได้ เก็บรอส่งซ้ำบนเครื่องนี้แล้ว: '+e.message,'error');} renderBasketBar(); }
async function basketSetColor(bid, color) { const b = basketById(bid); if (!b) return; b.color = color; try { await saveBaskets(); } catch(e){toast('ยังบันทึกสีตะกร้าขึ้นระบบไม่ได้ เก็บรอส่งซ้ำบนเครื่องนี้แล้ว: '+e.message,'error');} renderBasketBar(); renderBasketManage(); }
async function basketDelete(bid) {
  const b = basketById(bid); if (!b) return;
  const hasKids = basketHasChildren(bid);
  if (!confirm('ลบตะกร้า "' + b.name + '"?' + (hasKids ? '\nตะกร้าย่อยจะถูกเลื่อนขึ้นไปอยู่ระดับบน' : '') + '\nใบเสนอราคาไม่ถูกลบ แค่เอาออกจากตะกร้านี้')) return;
  const parent = b.parentId || '';
  getBaskets().forEach(x => { if ((x.parentId||'') === bid) x.parentId = parent; });   // เลื่อนลูกขึ้นบน
  _baskets = getBaskets().filter(x => x.id !== bid);
  const map = getBasketMap();
  Object.keys(map).forEach(qid => { const a = map[qid].filter(x => x !== bid); if (a.length) map[qid] = a; else delete map[qid]; });
  if (_activeBasket === bid) { _activeBasket = parent || '__none__'; }
  if (_basketView === bid) { _basketView = parent; }
  try { await saveBaskets(); await saveBasketMap(); } catch(e) { toast('บันทึกไม่สำเร็จ: '+e.message, 'error'); }
  renderBasketManage(); renderBasketBar(); renderQuotes();
}

// ============================================================
// DUPLICATE — สร้างใบเสนอราคาใหม่จากใบเก่า (ลูกค้าซื้อซ้ำ) เลข QT ใหม่
// ============================================================
// ตัวย่อจากชื่อ-สกุล Sale (อักษรแรกของ 2 คำแรก) เช่น "Chalida Chinnakornphan" → "CC"
function _saleInitials(name) {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return 'XX';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}
// เลขที่ใบ: <initials><NN>-<MM>-<YYYY> — NN รันต่อเดือน (2 หลัก), ไม่นับ -RV
function _nextQuoteNo(saleName) {
  return ''; // Assigned atomically by Apps Script only after approval.
}

async function duplicateQuote(id) {
  if(typeof TravelQuote!=='undefined')TravelQuote.reset();
  const q = quotesData.find(x => x.id === id);
  if (!q) return;
  const newNo = _nextQuoteNo(q.SaleName || currentUser?.displayName || '');
  if (!confirm('สร้าง Draft ใหม่ (ออกเลขหลังอนุมัติ) ' + newNo + '\nจากเนื้อหาของ ' + (q.Title||'') + ' (ลูกค้า: ' + (q.ClientName||'-') + ')?\n\nแก้ไขข้อมูลก่อนส่งอนุมัติได้')) return;

  toast('กำลังคัดลอกข้อมูล...', 'info');
  _dupSourceId = id;   // ★ จำใบต้นทางไว้ผูกความสัมพันธ์ตอนบันทึกใบใหม่
  if (typeof _mergeSourceIds !== 'undefined') _mergeSourceIds = null;   // ไม่ใช่ใบรวม
  // โหลดรายการจากใบเดิม (เหมือน editQuote แต่ไม่ผูก spId เพราะจะสร้างใหม่)
  try {
    const allItems = await getListItems(CONFIG.lists.quoteItems);
    const items = allItems.filter(i => String(i.QuoteID) === String(id));
    const rowHs = getQuoteRowH(id) || [];
    const extra = getQuoteItemExtra(id) || [];
    quoteItems = items.map((it, idx) => {
      const rh = +rowHs[idx] || 0;
      const ex = extra[idx] || {};
      if ((it.Title||'').startsWith('__GROUP__:')) return { id: Date.now()+idx, type:'group', title: it.Title.slice(10), align: ex.align||'left', rowH: rh };
      if (it.Title === '__BLANK__')     return { id: Date.now()+idx, type:'blank', rowH: rh };
      if (it.Title === '__PAGEBREAK__') return { id: Date.now()+idx, type:'pagebreak' };
      if (it.Title === '__NOTE__')      return { id: Date.now()+idx, type:'note', text: it.Description || '' };
      return {
        id: Date.now()+idx, type:'item',
        no: ex.no || '', pn: ex.pn || '', name: it.Title || '', desc: it.Description || '', internalNotes:String(ex.internalNotes||''), catalogId:String(ex.catalogId||''),
        qty: (ex.qtyRaw !== undefined && ex.qtyRaw !== '') ? ex.qtyRaw : (it.Quantity != null ? it.Quantity : ''), unit: it.Unit || 'ชิ้น',
        price: ex.travel ? ex.travel.basePrice : ((ex.price !== undefined && ex.price !== '') ? ex.price : (it.UnitPrice || 0)),
        disc: it.DiscountPct || 0, rowH: rh, cost: +ex.cost||0, costManual:ex.costManual===true, serviceEstimate:ex.serviceEstimate||null, vendorId: ex.vendorId||'', asHeader: !!ex.asHeader, travelExcluded:ex.travelExcluded===true
      };
    });
  } catch(e) { quoteItems = []; }
  if (quoteItems.length === 0) { addItem(); addItem(); }

  // คง editingQuoteId = id ไว้ก่อน เพื่อให้ showPage ไม่เรียก initNewQuote (ซึ่งจะล้าง quoteItems)
  editingQuoteId = id;
  showPage('newquote', null);

  setTimeout(() => {
    editingQuoteId = null;   // ★ เคลียร์ → ตอนกดบันทึกจะสร้างใบใหม่ ไม่ทับใบเดิม
    const _set = (eid, val) => { const el = document.getElementById(eid); if (el) el.value = val || ''; };
    _set('q-no',    newNo);                                        // ★ เลขใหม่
    _set('q-date',  new Date().toISOString().split('T')[0]);        // วันที่วันนี้
    _set('q-client',       q.ClientName);
    _set('q-customer-type',q.CustomerType||'company');_set('q-customer-document',q.CustomerDocumentType||'full');_set('q-pricing-mode',q.PricingMode||'exclusive');
    _set('q-contact',      q.ContactPerson);
    _set('q-phone',        q.Phone);
    _set('q-email',        q.Email);
    _set('q-cust-address', q.CustomerAddress);
    _set('q-site-address',q.SiteAddress||'');
    _set('q-cust-taxid',   q.CustomerTaxID);
    _set('q-cust-tel',     q.CustomerTel);
    _set('q-cust-fax',     getQuoteFax(id));
    { const _en = getQuoteDocEN(id); _set('q-client-en', _en.nameEN); _set('q-cust-address-en', _en.addrEN); }
    _set('q-payment',      q.PaymentMethod || 'เงินสด');
    _set('q-validity',     getQuoteValidity(id) || '30 วัน');
    _set('q-tag',          q.Tag || getQuoteTag(id) || '');
    fillQuoteSourceOptions(getQuoteSource(id));
    updateAutoDates();
    _set('q-sale-name',  q.SaleName || currentUser?.displayName || '');
    _set('q-sale-tel',   q.SaleTel);
    _set('q-sale-email', q.SaleEmail || currentUser?.email || '');
    _set('q-note',  q.Note);
    _set('q-terms', q.Terms);

    const discEl = document.getElementById('g-disc');
    const discModeEl = document.getElementById('g-disc-mode');
    const savedDisc = getQuoteDisc(id);
    if (savedDisc) {
      if (discEl) discEl.value = savedDisc.value || 0;
      if (discModeEl) discModeEl.value = savedDisc.mode === 'amt' ? 'amt' : 'pct';
    } else {
      if (discEl) discEl.value = q.DiscountPct || 0;
      if (discModeEl) discModeEl.value = 'pct';
    }

    // ใบใหม่ — ไม่โชว์ edit-banner
    const editBanner = document.getElementById('edit-banner');
    if (editBanner) editBanner.style.display = 'none';

    document.getElementById('items-body').innerHTML = '';
    renderItems();
    updateApproverBox();
    applyZoneFonts(getQuoteZoneFonts(id));
    setColVisible(getQuoteCols(id));
    setRowSpacingState(getQuoteSpacing(id));
    initQuoteSignature();
    toast('คัดลอกเป็น ' + newNo + ' แล้ว — ตรวจสอบแล้วกดบันทึกได้เลย', 'success');
  }, 60);
}

// ============================================================
// SAVE QUOTE → SharePoint
// ============================================================
function cancelEdit() {
  editingQuoteId = null;
  const editBanner = document.getElementById('edit-banner');
  if (editBanner) editBanner.style.display = 'none';
  initNewQuote();
}

let _quoteSaveBusy=false;
async function saveQuote(status,options={}){
  if(_quoteSaveBusy)return;_quoteSaveBusy=true;
  try{
    if(typeof NoteTemplates!=='undefined')await NoteTemplates.waitDefaults();
    if((status!=='Draft'||options.online)&&typeof ensureStartupData==='function')await ensureStartupData();
    if(status==='Draft'&&!options.online&&!editingQuoteId&&typeof LocalFirst!=='undefined'&&LocalFirst.ready())return await LocalFirst.save(true);
    if((status==='Pending'||status==='Approved'||options.online)&&typeof LocalFirst!=='undefined'&&LocalFirst.activeId())await LocalFirst.beforeSubmit();
    const id=await _saveQuoteImpl(status);
    if(id&&(status==='Pending'||status==='Approved'||options.online)&&typeof LocalFirst!=='undefined'&&LocalFirst.activeId())await LocalFirst.submitted(id);
    return id;
  }catch(e){toast(e.message,'error');}finally{_quoteSaveBusy=false;}
}
async function saveQuoteEditorSettings(quoteId,itemExtra){
 const actor=currentUser?.email,value=id=>document.getElementById(id)?.value||'',total=calcTotals(),cost=(quoteItems||[]).reduce((sum,it)=>it?.type==='item'?sum+(Number(it.cost)||0)*(parseFloat(it.qty)||0):sum,0),entries={};
 const put=(prefix,v)=>entries[prefix+'_'+quoteId]=v;
 put('QuoteItemExtra',JSON.stringify(itemExtra));put('QuoteMargin',JSON.stringify({cost:Math.round(cost*100)/100,sell:Math.round((total.base??total.after??0)*100)/100}));
 put('ZoneFonts',JSON.stringify(zoneFont));put('QuoteValidity',value('q-validity'));put('QuoteTag',value('q-tag').trim());put('QuoteSource',value('q-source'));put('QuoteFax',value('q-cust-fax'));put('QuoteDocEN',JSON.stringify({nameEN:value('q-client-en').trim(),addrEN:value('q-cust-address-en').trim()}));put('QuoteDisc',JSON.stringify({mode:value('g-disc-mode')||'pct',value:Number(value('g-disc'))||0}));put('QuoteCols',JSON.stringify({...colVisible,__lines:colLines,__pricePeriod:typeof pricePeriod==='undefined'?'':pricePeriod}));put('QuoteRowH',JSON.stringify(quoteItems.map(it=>it.rowH||0)));put('QuoteSpacing',JSON.stringify(rowSpacing));
 const rows=await getListItems(CONFIG.lists.settings),assertActor=()=>{if(currentUser?.email!==actor)throw Error('บัญชีเปลี่ยนก่อนบันทึกค่าประกอบ กรุณาตรวจใบเสนอราคา');};assertActor();
 const result=await QuoteSettingsSave.save({entries,existing:rows,create:async fields=>{assertActor();return createListItem(CONFIG.lists.settings,fields);},update:async(id,fields)=>{assertActor();return updateListItem(CONFIG.lists.settings,id,fields);}});assertActor();
 _settingsCache=[...(_settingsCache||[]).filter(row=>row._srcList&&row._srcList!==CONFIG.lists.settings),...result.rows.map(row=>({...row,_srcList:CONFIG.lists.settings}))];
 if(result.failures.length)throw Error('ค่าประกอบใบเสนอราคาบันทึกไม่ครบ '+result.failures.length+' รายการ กรุณากดบันทึกอีกครั้ง');return result;
}
async function _saveQuoteImpl(status) {
  if (!currentUser) { toast('กรุณา Login ก่อน', 'error'); return; }
  if(typeof TravelQuote!=='undefined'){try{TravelQuote.validate();}catch(e){toast(e.message,'error');return;}}
  const t = calcTotals();
  const fields = {
    Title: document.getElementById('q-no').value,
    CustomerType:document.getElementById('q-customer-type')?.value||'company',
    CustomerDocumentType:document.getElementById('q-customer-document')?.value||'full',
    PricingMode:document.getElementById('q-pricing-mode')?.value||'exclusive',
    DraftName:(document.getElementById('q-draft-name')?.value||'').trim(),
    DraftGroup:(document.getElementById('q-draft-group')?.value||'').trim(),
    NetEstimate:typeof QuoteNetSummary!=='undefined'?JSON.stringify(QuoteNetSummary.values()):'',
    ...(typeof LocalFirst!=='undefined'&&LocalFirst.activeId()?{LocalDraftId:LocalFirst.activeId()}:{}),
    ClientName: document.getElementById('q-client').value || '(ไม่ระบุ)',
    ContactPerson: document.getElementById('q-contact').value,
    Phone: document.getElementById('q-phone').value,
    Email: document.getElementById('q-email').value,
    QuoteDate: document.getElementById('q-date').value,
    PaymentMethod: document.getElementById('q-payment').value,
    SubTotal: t.sub,
    // เก็บเป็น %-เทียบเท่าเสมอ (โหมด ฿ จะถูกแปลงเป็น %) เพื่อให้ PDF/การคำนวณเดิมถูกต้อง
    DiscountPct: t.sub > 0 ? +(t.discAmt / t.sub * 100).toFixed(8) : 0,
    TotalAmount: t.grand,
    Status: status,
    ApproverEmail: (getApproverForAmount(t.grand)||{}).approverEmail||'',
    ApproverName: (getApproverForAmount(t.grand)||{}).approverName||'',
    Note: document.getElementById('q-note').value,
    Terms: document.getElementById('q-terms').value,
    SaleName: document.getElementById('q-sale-name').value||'',
    SaleTel: document.getElementById('q-sale-tel').value||'',
    SaleEmail: document.getElementById('q-sale-email').value||'',
    CustomerAddress: document.getElementById('q-cust-address').value||'',
    SiteAddress: document.getElementById('q-site-address').value||'',
    CustomerTaxID: document.getElementById('q-cust-taxid').value||'',
    CustomerTel: document.getElementById('q-cust-tel').value||'',
    ContractStartDate: document.getElementById('q-start').value||null,
    ContractEndDate: document.getElementById('q-end').value||null
  };
  if(typeof quoteCustomerTax==='function'){const tax=quoteCustomerTax(fields.CustomerTaxID);if(/^\d{13}$/.test(tax))fields.CustomerTaxID=tax;}
  const customerExtras={fax:document.getElementById('q-cust-fax')?.value||'',nameEN:document.getElementById('q-client-en')?.value||'',addrEN:document.getElementById('q-cust-address-en')?.value||''};
  // บันทึกข้อมูล Sale ลง AppStorage เพื่อใช้ครั้งต่อไป
  try { AppStorage.setItem('sale_info_' + (currentUser?.email||''), JSON.stringify({
    name:  document.getElementById('q-sale-name').value||'',
    tel:   document.getElementById('q-sale-tel').value||'',
    email: document.getElementById('q-sale-email').value||''
  })); } catch(e) {}
  // จำ หมายเหตุ/เงื่อนไข เป็นค่าเริ่มต้นของ user → ใบถัดไปดึงมาอัตโนมัติ (Settings = ถาวร/ข้ามเครื่อง + AppStorage = cache)
  try {
    const _em = currentUser?.email || '';
    const _n = document.getElementById('q-note').value || '';
    const _t = document.getElementById('q-terms').value || '';
    AppStorage.setItem('note_default_' + _em, _n);
    AppStorage.setItem('terms_default_' + _em, _t);
    saveQuoteDefaults(_n, _t);   // เก็บถาวรใน SharePoint (async, ไม่บล็อก)
  } catch(e) {}

  try {
    toast('กำลังบันทึก...', 'info');
    let quoteId;
    if (editingQuoteId) {
      // UPDATE existing quote
      try {
        await updateListItem(CONFIG.lists.quotations, editingQuoteId, fields);
        quoteId = editingQuoteId;
      } catch(e) {
        // ใบเดิมไม่พบใน SharePoint (ถูกลบ/cache ค้าง) → สร้างใหม่แทน ไม่ให้ save พังทั้งใบ
        if (/itemNotFound|404|not found/i.test(e.message || '')) {
          const created = await createListItem(CONFIG.lists.quotations, fields);
          quoteId = created.id;
          // ลบอ้างอิงใบเดิมออกจาก cache
          const _i = quotesData.findIndex(x => String(x.id) === String(editingQuoteId));
          if (_i >= 0) quotesData.splice(_i, 1);
          editingQuoteId = null;
          toast('ไม่พบใบเดิม — สร้างใบใหม่ให้แทน', 'info');
        } else { throw e; }
      }
      // Delete old line items and re-create (bulk delete by QuoteID)
      await deleteWhere(CONFIG.lists.quoteItems, 'QuoteID', quoteId);
    } else {
      // CREATE new quote
      const created = await createListItem(CONFIG.lists.quotations, fields);
      if(created._localDraftReused)throw Error('Draft นี้ถูกส่งจากอีกแท็บแล้ว กรุณากด Sync และตรวจใบรออนุมัติ');
      quoteId = created.id;
      // ผูกความสัมพันธ์ถ้าใบนี้มาจาก "สร้างใหม่จากใบเก่า"
      if (_dupSourceId) { try { await saveQuoteParent(quoteId, _dupSourceId); } catch(e) {} _dupSourceId = null; }
    }
    if(status==='Approved'&&!fields.Title){const saved=(await getListItems(CONFIG.lists.quotations)).find(q=>String(q.id)===String(quoteId));if(!saved?.Title)throw Error('ยังไม่ได้รับเลขใบเสนอราคาจากฐานข้อมูล');fields.Title=saved.Title;document.getElementById('q-no').value=saved.Title;}
    editingQuoteId=quoteId;
    // ผูกใบเสนอราคาเข้ากับโครงการ (ถ้าดึงรายการมาจาก Project)
    if (typeof _nqProjectId !== 'undefined' && _nqProjectId && typeof linkQuoteToProject === 'function') {
      try { await linkQuoteToProject(_nqProjectId, quoteId); } catch(e) {}
      _nqProjectId = null;
    }
    // Save line items — รวมเป็นชุดเดียวแล้วเขียนทีเดียว (batch) เพื่อลด round-trip (เร็วขึ้นมากบน Google Sheet)
    const itemExtra = [];
    const _rows = [];
    for (const it of quoteItems) {
      if (it.type === 'group') {
        _rows.push({ Title: '__GROUP__:' + (it.title||''), QuoteID: quoteId, Quantity: 0, Unit: '', UnitPrice: 0, DiscountPct: 0, LineTotal: 0, Description: '__GROUP__' });
        itemExtra.push({ align: it.align||'left' });
      } else if (it.type === 'blank') {
        _rows.push({ Title: '__BLANK__', QuoteID: quoteId, Quantity: 0, Unit: '', UnitPrice: 0, DiscountPct: 0, LineTotal: 0, Description: '__BLANK__' });
        itemExtra.push({});
      } else if (it.type === 'pagebreak') {
        _rows.push({ Title: '__PAGEBREAK__', QuoteID: quoteId, Quantity: 0, Unit: '', UnitPrice: 0, DiscountPct: 0, LineTotal: 0, Description: '__PAGEBREAK__' });
        itemExtra.push({});
      } else if (it.type === 'note') {
        _rows.push({ Title: '__NOTE__', QuoteID: quoteId, Quantity: 0, Unit: '', UnitPrice: 0, DiscountPct: 0, LineTotal: 0, Description: it.text||'' });
        itemExtra.push({});
      } else {
        if (!it.name) continue;
        _rows.push({ Title: it.name, QuoteID: quoteId, Quantity: isNumeric(it.qty) ? parseFloat(it.qty) : 0,
          Unit: it.unit, UnitPrice: priceNum(it), DiscountPct: it.disc, LineTotal: lineTotal(it), Description: it.desc||'' });
        itemExtra.push({ no: it.no||'', pn: it.pn||'', price: String(it.price ?? ''), qtyRaw: String(it.qty ?? ''), cost: +it.cost||0, costManual:it.costManual===true, serviceEstimate:it.serviceEstimate||null, vendorId: it.vendorId||'', internalNotes:String(it.internalNotes||''),catalogId:String(it.catalogId||''), asHeader: !!it.asHeader, travel: it.travel||null, travelExcluded:it.travelExcluded===true });
      }
    }
    if (_rows.length) {
      if (typeof createListItemsBulk === 'function') await createListItemsBulk(CONFIG.lists.quoteItems, _rows);
      else { for (const r of _rows) await createListItem(CONFIG.lists.quoteItems, r); }   // fallback
    }
    const _tagVal = (document.getElementById('q-tag')?.value || '').trim();
    if(typeof QuoteSettingsSave!=='undefined')await saveQuoteEditorSettings(quoteId,itemExtra);
    else {
    await saveQuoteItemExtra(quoteId, itemExtra);
    // snapshot กำไร/ต้นทุน (ใช้กับ margin% เงื่อนไขอนุมัติ + Sale Result)
    try {
      let _totCost = 0;
      (quoteItems||[]).forEach(it => { if (it && it.type === 'item') { const qn = parseFloat(it.qty); _totCost += (+it.cost||0) * (isNaN(qn)?0:qn); } });
      const _tt = calcTotals();
      await putSettingValue('QuoteMargin_' + quoteId, JSON.stringify({ cost: Math.round(_totCost*100)/100, sell: Math.round((_tt.base??_tt.after??0)*100)/100 }));
    } catch(e) { console.warn('save margin:', e.message); }
    // บันทึกขนาดฟอนต์ 4 zone + อายุใบเสนอราคา ของใบนี้ (รายใบ)
    await saveQuoteZoneFonts(quoteId);
    await saveQuoteValidity(quoteId, document.getElementById('q-validity').value || '');
    const _tagVal = (document.getElementById('q-tag')?.value || '').trim();
    await saveQuoteTag(quoteId, _tagVal);
    await saveQuoteSource(quoteId, document.getElementById('q-source')?.value || '');
    await saveQuoteFax(quoteId, document.getElementById('q-cust-fax')?.value || '');
    await saveQuoteDocEN(quoteId, document.getElementById('q-client-en')?.value || '', document.getElementById('q-cust-address-en')?.value || '');
    await saveQuoteDisc(quoteId);
    await saveQuoteCols(quoteId);
    await saveQuoteRowH(quoteId);
    await saveQuoteSpacing(quoteId);
    }
    // อัปเดต local cache แทน syncAll ทั้งก้อน
    const savedId = quoteId;
    _lastSavedQuoteId = savedId;
    const existIdx = quotesData.findIndex(x => x.id === savedId);
    const fullObj = { ...fields, Tag: _tagVal, id: savedId, ID: savedId, CreatedBy: currentUser?.email||'', CreatedAt: new Date().toISOString(), UpdatedAt: new Date().toISOString() };
    if (existIdx >= 0) { quotesData[existIdx] = { ...quotesData[existIdx], ...fields, Tag: _tagVal, UpdatedAt: new Date().toISOString() }; }
    else { quotesData.push(fullObj); }
    renderDash(); renderQuotes(); renderApprove(); updateBadge();
    // เพิ่มลูกค้าเข้า CRM อัตโนมัติ ถ้ายังไม่มี (ไม่ทับข้อมูลเดิม)
    let customerSyncMessage='';
    if(typeof autoAddCustomerFromQuote==='function'){
      try{const result=await autoAddCustomerFromQuote(fields,customerExtras.fax,customerExtras,{allowMissingTax:status==='Approved'||fields.CustomerType==='individual'});customerSyncMessage=result?.message||'';}
      catch(e){customerSyncMessage='ใบเสนอราคาบันทึกแล้ว แต่ยังเพิ่ม CRM ไม่สำเร็จ: '+e.message;}
    }
    const customerSyncStatus=document.getElementById('quote-customer-sync-status');
    if(customerSyncStatus)customerSyncStatus.textContent=customerSyncMessage;
    editingQuoteId = null;
    const editBanner = document.getElementById('edit-banner');
    if (editBanner) editBanner.style.display = 'none';
    toast(`บันทึก ${fields.Title||'Draft (ยังไม่มีเลข)'} สำเร็จ${status==='Pending'?' — ส่งอนุมัติแล้ว':''}`, 'success');
    if (typeof logActivity === 'function') logActivity(existIdx >= 0 ? 'แก้ไขใบเสนอราคา' : 'สร้างใบเสนอราคา', fields.Title, (existIdx>=0?'แก้ไข':'สร้าง') + ' มูลค่า ' + (Number(fields.TotalAmount)||0).toLocaleString() + ' บาท' + (status==='Pending'?' · ส่งอนุมัติ':''), { value: Number(fields.TotalAmount)||0, status: status });
    // ส่ง Email แจ้ง Approver เมื่อส่งอนุมัติ
    if (status === 'Pending') {
      const newQ = quotesData.find(x => x.id === quoteId) || { ...fields, id: quoteId };
      let att = null;
      try {
        if (typeof currentQuotePDFAttachment === 'function') att = await currentQuotePDFAttachment();
      } catch(e) { console.warn('สร้าง PDF แนบเมลไม่สำเร็จ (ส่งเมลแบบไม่มีไฟล์แนบแทน):', e.message); }
      try{
        toast('กำลังส่งอีเมลแจ้งผู้อนุมัติ…','info');
        await sendApprovalRequestEmail(newQ, att);
        showApprovalMailStatus(newQ, true);
      }catch(error){
        showApprovalMailStatus(newQ, false, error.message);
      }
    }
    // ★ ถ้าใบนี้มาจากการ "รวมใบ" → ลบใบต้นทางทั้งหมดถาวร (ไม่ให้ไปคิดซ้ำที่ผลการขาย)
    if (typeof _mergeSourceIds !== 'undefined' && _mergeSourceIds && _mergeSourceIds.length && typeof finalizeMerge === 'function') {
      try { await finalizeMerge(savedId); } catch(e) { toast('ใบรวมบันทึกแล้ว แต่ยังล้างต้นฉบับไม่ครบ: '+e.message,'error'); }
    }
    showPage('quotes', null);
    if(status==='Draft'&&typeof DraftDrawer!=='undefined')DraftDrawer.open(false);
    return savedId;
  } catch(e) {
    toast('บันทึกไม่สำเร็จ: ' + e.message, 'error');
  }
}


// Internal catalog knowledge is an editor-only snapshot, never a customer description.
function quoteInternalNotesText(item){
  const rows=typeof catalogData!=='undefined'?catalogData:[],norm=v=>String(v||'').trim().toUpperCase();
  let matches=item?.catalogId?rows.filter(p=>String(p.id)===String(item.catalogId)):[];
  if(!matches.length&&!item?.catalogId&&item?.pn)matches=rows.filter(p=>norm(p.PartNumber||p.SKU||'')===norm(item.pn));
  if(!matches.length&&!item?.catalogId&&item?.name)matches=rows.filter(p=>norm(p.Title)===norm(item.name));
  if(matches.length===1&&Object.prototype.hasOwnProperty.call(matches[0],'InternalNotes'))return String(matches[0].InternalNotes||'');
  return String(item?.internalNotes||'');
}
function renderQuoteInternalNotes(item){const text=quoteInternalNotesText(item);return text?'<div class="quote-internal-notes" aria-label="ข้อมูลเชิงลึกภายใน อ่านอย่างเดียว"><span class="quote-internal-label">ข้อมูลเชิงลึก · ภายใน</span><div>'+escHtml(text)+'</div></div>':'';}
