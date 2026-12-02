(function(root){'use strict';
function day(value){if(typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)){if(new Date(value+'T00:00:00Z').toISOString().slice(0,10)!==value)throw Error('วันที่ไม่ถูกต้อง');return value;}const d=new Date(value);if(!value||!Number.isFinite(d.getTime()))throw Error('ยังไม่มีวันกำหนด');return new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Bangkok',year:'numeric',month:'2-digit',day:'2-digit'}).format(d);}
function appEvent(event){const p=event.extendedProperties?.private;return !!(typeof p?.donnetOwner==='string'&&p.donnetOwner&&['card','task','reminder'].includes(p.donnetKind));}
function filterBoard(board,{showGoogle=true,hideApp=true}={}){const visible=c=>c.__source!=='google'||showGoogle&&(!hideApp||!c.__appGenerated);return {...board,lists:board.lists.filter(l=>showGoogle||l.id!==106),cards:board.cards.filter(visible),archivedCards:board.archivedCards.filter(visible)};}
function dueEvent(value,remind=true){const date=day(value);return {start:{dateTime:date+'T09:00:00+07:00',timeZone:'Asia/Bangkok'},end:{dateTime:date+'T09:15:00+07:00',timeZone:'Asia/Bangkok'},reminders:{useDefault:false,overrides:remind?[{method:'popup',minutes:0}]:[]}};}
const api={day,appEvent,filterBoard,dueEvent};if(typeof module==='object'&&module.exports)module.exports=api;else root.CalendarViewCore=api;
})(globalThis);
