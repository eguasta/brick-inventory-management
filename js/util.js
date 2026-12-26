// Small helpers with no knowledge of the app: text, numbers, dates, ids.

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
// A readable id from a label, made unique with a short random tail: "Shelf A" -> "shelf-a-k3f9".
export const newId = label => (String(label).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 24) || 'item') + '-' + Math.random().toString(36).slice(2, 6);

/* ---- numbers ---- */
// The decimal separator chosen in Settings (comma by default): used to read what the user types and to show numbers.
let DEC = ',';
export const setDecimal = d => { DEC = d === '.' ? '.' : ','; };
// The collection currency, an ISO 4217 code (Settings). Amounts are stored as plain numbers in this currency.
export const CURRENCIES = [['EUR', 'Euro'], ['USD', 'US dollar'], ['GBP', 'Pound sterling'], ['CHF', 'Swiss franc'], ['SEK', 'Swedish krona'],
  ['NOK', 'Norwegian krone'], ['DKK', 'Danish krone'], ['PLN', 'Polish złoty'], ['CZK', 'Czech koruna'], ['HUF', 'Hungarian forint'],
  ['CAD', 'Canadian dollar'], ['AUD', 'Australian dollar'], ['NZD', 'New Zealand dollar'], ['JPY', 'Japanese yen']];
let CUR = 'EUR';
export const setCurrency = c => { CUR = CURRENCIES.some(x => x[0] === c) ? c : 'EUR'; };
export const currency = () => CUR;
// Decimal separator and currency together, from settings.format.
export const setFormat = f => { setDecimal(f?.decimal); setCurrency(f?.currency); };
export const decimalSep = () => DEC;
const LOCALE = () => DEC === ',' ? 'de-DE' : 'en-IE';    // 1.234,50 € or €1,234.50
export const numberHint = () => DEC === ',' ? 'Use a comma for decimals, e.g. 12,50 or 1.234,50' : 'Use a point for decimals, e.g. 12.50 or 1,234.50';
// Strict reading of a number typed by the user, with the chosen separator. Empty: null. Wrong format: NaN.
// Thousands separators are accepted only in groups of three ("1.234,50" with the comma; "1,234.50" with the point).
export function parseInput(v) {
  const t = String(v ?? '').trim().replace(/\s/g, '');
  if (!t) return null;
  const re = DEC === ',' ? /^-?(\d+|\d{1,3}(\.\d{3})+)(,\d+)?$/ : /^-?(\d+|\d{1,3}(,\d{3})+)(\.\d+)?$/;
  if (!re.test(t)) return NaN;
  const g = DEC === ',' ? '.' : ',';
  return parseFloat(t.split(g).join('').replace(',', '.'));
}
export const isBadNum = v => Number.isNaN(v);
// A stored number as it is shown in an input field (no thousands separator): 1234.5 -> "1234,5".
export const numInput = n => n === null || n === undefined || n === '' || Number.isNaN(+n) ? '' : String(+n).replace('.', DEC);
export const fmtNum = n => Number(n || 0).toLocaleString(LOCALE(), { maximumFractionDigits: 2 });

// Stored numbers from older files: "7,50" and "7.50" are both 7.5; anything else is 0.
export const num = v => { const n = parseFloat(String(v ?? '').replace(',', '.')); return isNaN(n) ? 0 : n; };
// The same, but empty stays empty (null), so "no price" and "price 0" stay different.
export const numOrNull = v => { if (v === null || v === undefined || String(v).trim() === '') return null; const n = parseFloat(String(v).replace(',', '.')); return isNaN(n) ? null : n; };
export const money = n => (n || n === 0) && !isNaN(n) ? Number(n).toLocaleString(LOCALE(), { style: 'currency', currency: CUR }) : '';
// The currency sign for field labels: €, $, £, CHF, …
export const curSign = () => new Intl.NumberFormat(LOCALE(), { style: 'currency', currency: CUR }).formatToParts(0).find(p => p.type === 'currency')?.value || CUR;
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
