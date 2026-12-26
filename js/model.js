// The collection's rules, independent of the screens: statuses, copies, costs, catalog details, history.
import * as store from './store.js';
import * as val from './value.js';
import * as cat from './catalog.js';
import { uid, today, num, newId } from './util.js';

export const { state } = store;
export const sets = () => state.data.sets;
export const list = k => state.data.lists[k] || [];
export const labelOf = (k, id) => list(k).find(x => x.id === id)?.label || '';
export const settings = () => state.data.settings;
// Market prices, only if prices.json is in the collection currency (after a change, until the next weekly update).
export const pricesData = () => { const p = store.prices.data; return p && (p.currency || 'EUR') === (settings()?.format?.currency || 'EUR') ? p : null; };

// Status ids with built-in rules (they keep working if the status is renamed in Settings).
export const SEALED = 'sealed', SOLD = 'sold', FOR_SALE = 'for-sale';
export const COMPLETE = 'complete', INCOMPLETE = 'incomplete', RESTORING = 'restoring', TO_CHECK = 'to-check';
export const UNPAID = val.UNPAID;                  // acquisitions without a purchase price
export const REQUIRED = ['status', 'location', 'acquisition'];   // chosen when a set is created

export const isSealed = s => s.status === SEALED;
export const isSold = s => s.status === SOLD;
export const owned = () => Object.entries(sets()).filter(([, s]) => !isSold(s));   // the collection: everything not sold
export const missingOf = s => isSealed(s) || isSold(s) ? 0 : (s.missing || []).reduce((a, p) => a + Math.max(0, (+p.need || 0) - (+p.have || 0)), 0);
// Costs, sale and profit are sums by currency ({ EUR: 120 }): see value.js and the sum helpers in util.js.
export const { paidOf, restCostOf, extraCostOf, totalCostOf, saleOf, profitOf, valueSum } = val;
export const { setAmount, syncMoves } = store;
export const estimateOf = s => val.estimate(s, pricesData(), settings(), missingOf(s));
export const setTitle = s => [s.number, s.name].filter(Boolean).join(' · ') || 'Untitled set';
export const byNumber = (a, b) => String(a.number || '').localeCompare(String(b.number || ''), undefined, { numeric: true });

/* ---- copies of the same set: each copy is its own record, numbered by creation ---- */
export const copyKey = s => (s.catalogNum || String(s.number || '').trim()).toLowerCase();
export function copiesOf(s) {
  const k = copyKey(s); if (!k) return [];
  return Object.entries(sets()).filter(([, x]) => !isSold(x) && copyKey(x) === k).sort((a, b) => (a[1].created || 0) - (b[1].created || 0));
}
export function copyLabel(id, s) {
  if (isSold(s)) return '';
  const c = copiesOf(s); if (c.length < 2) return '';
  return `Copy ${c.findIndex(([i]) => i === id) + 1} of ${c.length}`;
}

/* ---- catalog details ---- */
// The id of a theme by its name; a theme that is not in the list yet is added.
export function themeIdFor(label) {
  if (!label) return '';
  const l = list('themes'), hit = l.find(x => x.label.toLowerCase() === label.toLowerCase());
  if (hit) return hit.id;
  const id = newId(label);
  l.push({ id, label }); state.data.listsUpdated = Date.now();
  return id;
}
// Copies a catalog row into a set. overwrite = false fills only the empty fields.
export function applyCatalog(s, row, overwrite) {
  const [main, sub] = cat.themePath(row[3]);
  const set = (k, v) => { if (overwrite || !s[k]) s[k] = v; };
  s.catalogNum = row[0];
  set('number', row[0].replace(/-1$/, ''));
  set('name', row[1]);
  set('year', row[2] ? String(row[2]) : '');
  set('theme', themeIdFor(main));
  s.subtheme = sub;
  s.pieces = row[4] || null;
  s.img = cat.imageUrl(row);
}
// The catalog row for a set number ("6080" or "6080-1"), if the catalog is loaded.
export const catalogRow = number => { const n = String(number || '').trim(); return n ? cat.catalog()?.byNum.get(/-\d+$/.test(n) ? n : n + '-1') : null; };

/* ---- history of movements ---- */
// Each entry: { id, date: 'YYYY-MM-DD', at: timestamp, type: 'in' | 'status' | 'move' | 'out', from, to, note },
// plus amount and cur (ISO 4217) on "in" (purchase price) and "out" (sale price) when there is one.
export function logMove(s, type, from = '', to = '', note = '', date = today()) {
  (s.history ||= []).push({ id: uid(), date: date || today(), at: Date.now(), type, from: from || '', to: to || '', note: note || '' });
  if (type === 'in' || type === 'out') store.syncMoves(s);
}

/* ---- what the "Parts & work" tab shows for each status ---- */
// 'edit' (lists and forms), 'history' (closed, read only), 'start' (a button to start a restoration), 'none'.
// Statuses added in Settings get everything.
export function workMode(s) {
  const m = missingOf(s), hasRest = (s.restorations || []).length > 0;
  switch (s.status) {
    case SEALED: return { parts: 'none', rest: 'none' };
    case SOLD: return { parts: 'none', rest: 'history' };
    case COMPLETE: return { parts: 'history', rest: 'history' };
    case FOR_SALE: return { parts: m ? 'edit' : 'history', rest: 'history' };
    case RESTORING: return { parts: 'edit', rest: 'edit' };
    case INCOMPLETE: return { parts: 'edit', rest: hasRest ? 'edit' : 'start' };
    case TO_CHECK: return { parts: 'edit', rest: 'start' };
    default: return { parts: 'edit', rest: 'edit' };
  }
}

// A set added with only its number (nothing else recorded yet).
export const isBare = s => !s.name && !s.catalogNum && !s.location && !s.acquisition
  && !(s.missing || []).length && !(s.restorations || []).length && !(s.costs || []).length;
