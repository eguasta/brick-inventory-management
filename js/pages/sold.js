// Sold: sets that left the collection with their profit, and sets for sale.
import { esc, num, money, fmtDate, moneyOf, signedOf, sumOf, isNeg } from '../util.js';
import { sets, isSold, profitOf, saleOf, totalCostOf, byNumber, FOR_SALE } from '../model.js';
import { ui, render } from '../ui/core.js';
import { viewToggle, collection } from '../ui/widgets.js';

export function soldPage() {
  const all = Object.entries(sets());
  const sold = all.filter(([, s]) => isSold(s));
  const forSale = all.filter(([, s]) => s.status === FOR_SALE).sort((a, b) => byNumber(a[1], b[1]));
  const years = [...new Set(sold.map(([, s]) => String(s.saleDate || '').slice(0, 4)).filter(Boolean))].sort().reverse();
  const rows = sold.filter(([, s]) => !ui.soldYear || String(s.saleDate || '').startsWith(ui.soldYear))
    .sort((a, b) => String(b[1].saleDate || '').localeCompare(String(a[1].saleDate || '')));
  const revenue = sumOf(...rows.map(([, s]) => saleOf(s)));
  const profit = sumOf(...rows.map(([, s]) => profitOf(s)));
  return `<section>
    <div class="head"><h1>Sold</h1><span class="row2">
      ${years.length ? `<select id="sold-year" aria-label="Year"><option value="">All years</option>${years.map(y => `<option${y === ui.soldYear ? ' selected' : ''}>${y}</option>`).join('')}</select>` : ''}${viewToggle()}</span></div>
    <div class="stats three">
      <div class="stat"><b>${rows.length}</b><span>sets sold</span></div>
      <div class="stat"><b>${moneyOf(revenue)}</b><span>revenue</span></div>
      <div class="stat ${isNeg(profit) ? 'hot' : 'good'}"><b>${signedOf(profit)}</b><span>profit</span></div>
    </div>
    ${rows.length ? collection(rows, {
        meta: s => [s.saleDate ? 'Sold ' + fmtDate(s.saleDate) : 'Sale date not set', s.soldTo],
        right: (id, s) => { const p = profitOf(s); return `<span class="money"><b>${money(num(s.salePrice), s.saleCur)}</b><span class="${isNeg(p) ? 'neg' : 'pos'}">${signedOf(p)}</span></span>`; } })
      : '<p class="note">No sets sold yet. Set a set’s status to Sold to record the sale.</p>'}
    <h2>For sale <small>${forSale.length || ''}</small></h2>
    ${forSale.length ? collection(forSale, {
        meta: s => ['Cost so far ' + moneyOf(totalCostOf(s))],
        right: (id, s) => `<span class="money"><b>${num(s.askingPrice) ? esc(money(num(s.askingPrice), s.askingCur)) : '—'}</b><span class="meta">asking</span></span>` })
      : '<p class="note">Nothing for sale. Use the “For sale” status for sets you are selling.</p>'}
  </section>`;
}

export const on = {
  change(t) {
    if (t.id !== 'sold-year') return false;
    ui.soldYear = t.value; render(); return true;
  },
};
