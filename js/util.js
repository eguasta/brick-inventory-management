// Small helpers with no knowledge of the app: text, numbers, dates, ids.

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
// A readable id from a label, made unique with a short random tail: "Shelf A" -> "shelf-a-k3f9".
export const newId = label => (String(label).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 24) || 'item') + '-' + Math.random().toString(36).slice(2, 6);

// Numbers typed by the user: "7,50" and "7.50" are both 7.5; anything else is 0.
export const num = v => { const n = parseFloat(String(v ?? '').replace(',', '.')); return isNaN(n) ? 0 : n; };
// The same, but empty stays empty (null), so "no price" and "price 0" stay different.
export const numOrNull = v => { if (v === null || v === undefined || String(v).trim() === '') return null; const n = parseFloat(String(v).replace(',', '.')); return isNaN(n) ? null : n; };
export const money = n => (n || n === 0) && !isNaN(n) ? Number(n).toLocaleString(undefined, { style: 'currency', currency: 'EUR' }) : '';
export const signed = n => (n > 0 ? '+' : n < 0 ? '−' : '') + money(Math.abs(n));

export const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
export const fmtDate = s => { const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(s || ''); return m ? new Date(+m[1], m[2] - 1, +m[3]).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : esc(s); };
export const hhmm = d => d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
// "today 15:42", "yesterday 09:10" or "3 Dec 2026 09:10".
export function whenText(iso) {
  const d = new Date(iso); if (isNaN(d)) return '';
  const day = x => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((day(new Date()) - day(d)) / 864e5);
  return (diff === 0 ? 'today' : diff === 1 ? 'yesterday' : d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })) + ' ' + hhmm(d);
}
