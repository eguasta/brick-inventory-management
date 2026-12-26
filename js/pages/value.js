// Value: what the collection cost and what it is worth; "Enter values" to type your own valuations.
import * as store from '../store.js';
import { esc, money, parseInput, numInput, moneyOf, signedOf, sumOf, minus, inCur, isNeg } from '../util.js';
import { sets, labelOf, owned, totalCostOf, estimateOf, valueSum, byNumber, copyLabel, setAmount } from '../model.js';
import { ui, render } from '../ui/core.js';
import { photoBox, setLinks, viewToggle, collection, priceStatusNote, curSelect, curNextTo } from '../ui/widgets.js';

const SORTS = [['value', 'Highest value'], ['gain', 'Biggest gain'], ['loss', 'Biggest loss'], ['cost', 'Highest cost'], ['number', 'Set number']];
// Sums by currency are sorted by their part in the Settings currency.
const sorters = { value: (a, b) => b.v - a.v, gain: (a, b) => inCur(b.g) - inCur(a.g), loss: (a, b) => inCur(a.g) - inCur(b.g),
  cost: (a, b) => inCur(b.c) - inCur(a.c), number: (a, b) => byNumber(a.s, b.s) };

export function valuePage() {
  const rows = owned().map(([id, s]) => { const e = estimateOf(s), c = totalCostOf(s); return { id, s, e, c, v: e?.value || 0, g: e ? minus(valueSum(e), c) : {} }; });
  const valued = rows.filter(r => r.e);
  const cost = sumOf(...rows.map(r => r.c)), worth = sumOf(...valued.map(r => valueSum(r.e)));
  const diff = minus(worth, sumOf(...valued.map(r => r.c)));
  // While entering values the order stays by set number, so rows do not jump around.
  rows.sort(ui.valueEdit ? (a, b) => byNumber(a.s, b.s) : (a, b) => (!!b.e - !!a.e) || sorters[ui.valueSort](a, b));
  const by = new Map(rows.map(r => [r.id, r]));
  return `<section>
    <div class="head"><h1>Value</h1><span class="row2">
      ${ui.valueEdit ? '' : `<select id="val-sort" aria-label="Sort">${SORTS.map(([k, l]) => `<option value="${k}"${k === ui.valueSort ? ' selected' : ''}>${l}</option>`).join('')}</select>${viewToggle()}`}
      <button id="val-edit" class="${ui.valueEdit ? 'pri' : ''}">${ui.valueEdit ? 'Done' : 'Enter values'}</button></span></div>
    <div class="stats">
      <div class="stat"><b>${moneyOf(cost)}</b><span>total cost</span></div>
      <div class="stat"><b>${moneyOf(worth)}</b><span>estimated value</span></div>
      <div class="stat ${isNeg(diff) ? 'hot' : 'good'}"><b>${signedOf(diff)}</b><span>value − cost of valued sets</span></div>
      <div class="stat"><b>${valued.length}/${rows.length}</b><span>sets valued</span></div>
    </div>
    <p class="note">${priceStatusNote()}</p>
    ${!rows.length ? '<p class="empty">No sets in the collection yet.</p>'
    : ui.valueEdit ? `<p class="note">Open BrickLink for each set, look at the price guide (last 6 months sales or current offers) and type your value. Leave empty to use the automatic estimate. Values are saved as you go.</p>
    <div class="setlist mvlist">${rows.map(({ id, s, e }) => `<div class="mvrow">
      ${photoBox(s, 'thumb')}
      <span class="mvt"><b>${esc(s.number || '')} ${esc(s.name || '')}</b><small>${esc([s.invId, labelOf('status', s.status), copyLabel(id, s)].filter(Boolean).join(' · '))}</small></span>
      ${setLinks(s) || '<span></span>'}
      <span class="unit"><input data-mv="${esc(id)}" inputmode="decimal" aria-label="Value of ${esc(s.number || s.name || 'set')}" value="${esc(numInput(s.manualValue))}" placeholder="${e && !e.manual ? Math.round(e.value) : ''}">${curSelect(s.valueCur || (e && !e.manual ? e.cur : ''), `data-mvc="${esc(id)}"`)}</span>
    </div>`).join('')}</div>`
    : collection(rows.map(r => [r.id, r.s]), {
        meta: (s, id) => { const r = by.get(id); return ['Cost ' + moneyOf(r.c), r.e ? (r.e.manual ? 'your valuation' : r.e.retail ? 'retail price' : 'market estimate') : 'no estimate']; },
        right: id => { const { e, g } = by.get(id); return `<span class="money"><b>${e ? money(e.value, e.cur) : '—'}</b>${e ? `<span class="${isNeg(g) ? 'neg' : 'pos'}">${signedOf(g)}</span>` : ''}</span>`; } })}
  </section>`;
}

export const on = {
  change(t) {
    if (t.id === 'val-sort') { ui.valueSort = t.value; render(); return true; }
    if (t.dataset.mvc) { const s = sets()[t.dataset.mvc]; if (s) { s.valueCur = t.value; store.changed(t.dataset.mvc); } return true; }
    if (t.dataset.mv) { const s = sets()[t.dataset.mv]; if (s) { setAmount(s, 'manualValue', parseInput(t.value), curNextTo(t)); store.changed(t.dataset.mv); } return true; }
    return false;
  },
  click(b) {
    if (b.id !== 'val-edit') return false;
    ui.valueEdit = !ui.valueEdit; render(); return true;
  },
};
