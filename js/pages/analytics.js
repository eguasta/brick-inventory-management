// Analytics (beta): key figures and bar charts of the collection, money, themes, decades and places.
import { num, money, signed, fmtNum, currency, addTo, sumOf, minus, moneyOf, signedOf, inCur, single, isNeg, hasOtherCur } from '../util.js';
import { state, sets, list, labelOf, owned, isSold, missingOf, paidOf, restCostOf, totalCostOf, saleOf, profitOf, estimateOf, valueSum,
  setTitle, copyKey, COMPLETE, SEALED, SOLD } from '../model.js';
import { bars } from '../ui/widgets.js';

// Groups [key, value] pairs, sums the values, keeps the biggest n and folds the rest into "Other".
function grouped(pairs, n = 8) {
  const m = new Map();
  for (const [k, v] of pairs) m.set(k, (m.get(k) || 0) + v);
  const rows = [...m.entries()].sort((a, b) => b[1] - a[1]);
  if (rows.length <= n) return rows;
  return [...rows.slice(0, n - 1), ['Other', rows.slice(n - 1).reduce((a, r) => a + r[1], 0)]];
}
const share = (a, b) => b ? Math.round(a / b * 100) + '%' : '—';
const yearOf = d => /^\d{4}/.test(String(d || '')) ? String(d).slice(0, 4) : '';

export function analyticsPage() {
  const own = owned(), all = Object.entries(sets()), soldSets = all.filter(([, s]) => isSold(s));
  const n = own.length;
  const pieces = own.reduce((a, [, s]) => a + num(s.pieces), 0);
  const different = new Set(own.map(([id, s]) => copyKey(s) || id)).size;
  const complete = own.filter(([, s]) => s.status === COMPLETE || s.status === SEALED).length;
  const withBox = own.filter(([, s]) => s.box === 'yes').length;
  const withInstr = own.filter(([, s]) => s.instructions === 'yes').length;
  const missing = own.reduce((a, [, s]) => a + missingOf(s), 0);
  const missingSets = own.filter(([, s]) => missingOf(s)).length;

  // Totals keep each currency apart (nothing is converted). Averages, percentages and charts use only the
  // amounts in the Settings currency (C).
  const C = currency();
  const cost = sumOf(...own.map(([, s]) => totalCostOf(s)));
  const ests = own.map(([id, s]) => [id, s, estimateOf(s)]);
  const valued = ests.filter(([, , e]) => e);
  const value = sumOf(...valued.map(([, , e]) => valueSum(e)));
  const valuedCost = sumOf(...valued.map(([, s]) => totalCostOf(s)));
  const gain = minus(value, valuedCost);
  const revenue = sumOf(...soldSets.map(([, s]) => saleOf(s)));
  const realised = sumOf(...soldSets.map(([, s]) => profitOf(s)));
  const restSpent = sumOf(...all.map(([, s]) => restCostOf(s)));
  const paidSets = own.filter(([, s]) => inCur(paidOf(s), C) > 0);
  const wishMax = sumOf(...Object.values(state.data.wishlist || {}).map(w => addTo({}, num(w.maxPrice), w.maxCur)));
  const mixed = [cost, value, revenue, restSpent, wishMax].some(hasOtherCur);
  const pct = valuedCost[C] && single(valuedCost)?.[0] === C && single(value)?.[0] === C ? Math.round(inCur(gain, C) / valuedCost[C] * 100) : null;

  // Money spent per year: purchases (date acquired), restorations and other costs (their own dates).
  const spend = [], inC = cur => (cur || 'EUR') === C;
  for (const [, s] of all) {
    const p = inCur(paidOf(s), C);
    if (p) spend.push([yearOf(s.acquiredDate) || 'No date', p]);
    for (const r of s.restorations || []) if (num(r.cost) && inC(r.cur)) spend.push([yearOf(r.date) || 'No date', num(r.cost)]);
    for (const c of s.costs || []) if (num(c.amount) && inC(c.cur)) spend.push([yearOf(c.date) || 'No date', num(c.amount)]);
  }
  const spendRows = grouped(spend, 99).sort((a, b) => String(a[0]).localeCompare(String(b[0])));

  const byStatus = list('status').filter(x => x.id !== SOLD).map(x => [x.label, own.filter(([, s]) => s.status === x.id).length]).filter(r => r[1]);
  const byTheme = grouped(own.map(([, s]) => [labelOf('themes', s.theme) || 'No theme', 1]));
  const byDecade = grouped(own.map(([, s]) => [/^\d{4}$/.test(String(s.year || '')) ? String(s.year).slice(0, 3) + '0s' : 'Unknown', 1]), 99)
    .sort((a, b) => String(a[0]).localeCompare(String(b[0])));
  const byPlace = grouped(own.map(([, s]) => [labelOf('locations', s.location) || 'No location', 1]));
  const topValue = valued.filter(([, , e]) => inC(e.cur)).sort((a, b) => b[2].value - a[2].value).slice(0, 5)
    .map(([id, s, e]) => [setTitle(s), e.value, '#/set/' + encodeURIComponent(id)]);
  // Gain of a set only when its value and costs are all in C.
  const topGain = ests.filter(([, s, e]) => e && inCur(totalCostOf(s), C)).map(([id, s, e]) => [id, s, single(minus(valueSum(e), totalCostOf(s)))])
    .filter(([, , g]) => g && g[0] === C && g[1] > 0).map(([id, s, g]) => [setTitle(s), g[1], '#/set/' + encodeURIComponent(id)])
    .sort((a, b) => b[1] - a[1]).slice(0, 5);

  const wish = Object.values(state.data.wishlist || {});
  const fromWish = all.filter(([, s]) => s.fromWish).length;

  const tile = (v, label, cls = '') => `<div class="stat ${cls}"><b>${v}</b><span>${label}</span></div>`;
  return `<section class="analytics">
    <div class="head"><h1>Analytics <small>(beta)</small></h1></div>
    <p class="note">Figures for the sets in your collection (sold sets only where stated). Values use your valuations or the market estimate.</p>

    <h2>Collection</h2>
    <div class="stats">
      ${tile(n, 'sets in the collection')}
      ${tile(different, 'different sets')}
      ${tile(fmtNum(pieces), 'pieces')}
      ${tile(share(complete, n), 'complete or sealed')}
      ${tile(missing, `parts missing${missingSets ? ` in ${missingSets} ${missingSets === 1 ? 'set' : 'sets'}` : ''}`, missing ? 'hot' : '')}
      ${tile(share(withBox, n), 'with box')}
      ${tile(share(withInstr, n), 'with instructions')}
      ${tile(soldSets.length, 'sold')}
    </div>

    <h2>Money</h2>
    <div class="stats">
      ${tile(moneyOf(cost), 'spent on the collection')}
      ${tile(moneyOf(value), `estimated value (${valued.length}/${n} sets)`)}
      ${tile(signedOf(gain), 'gain on valued sets', isNeg(gain) ? 'hot' : 'good')}
      ${tile(pct === null ? '—' : (pct >= 0 ? '+' : '−') + Math.abs(pct) + '%', 'return on valued sets', pct !== null && pct < 0 ? 'hot' : 'good')}
      ${tile(paidSets.length ? money(paidSets.reduce((a, [, s]) => a + inCur(paidOf(s), C), 0) / paidSets.length) : '—', 'average price paid')}
      ${tile(pieces && inCur(cost, C) ? money(inCur(cost, C) / pieces) : '—', 'cost per piece')}
      ${tile(moneyOf(restSpent), 'spent on restorations')}
      ${tile(signedOf(realised), `profit on ${soldSets.length} sold (${moneyOf(revenue)} revenue)`, isNeg(realised) ? 'hot' : 'good')}
    </div>
    ${mixed ? `<p class="note">Amounts are in more than one currency: totals show each one separately (nothing is converted); averages, percentages and charts count only the amounts in ${C}.</p>` : ''}

    <div class="acols">
      <div><h2>Spending per year <small>${C}</small></h2>${bars(spendRows, money)}
        <p class="note">Purchases by date acquired, restorations and other costs by their own date. Includes sets sold since.</p></div>
      <div><h2>Sets by status</h2>${bars(byStatus)}</div>
      <div><h2>Most valuable sets</h2>${bars(topValue, money)}</div>
      <div><h2>Biggest gains</h2>${topGain.length ? bars(topGain, signed) : '<p class="note">No valued set is worth more than it cost yet.</p>'}</div>
      <div><h2>Sets by theme</h2>${bars(byTheme)}</div>
      <div><h2>Sets by decade</h2>${bars(byDecade)}</div>
      <div><h2>Sets by storage location</h2>${bars(byPlace)}</div>
      <div><h2>Wishlist</h2>
        <div class="stats three">
          ${tile(wish.length, 'sets wanted')}
          ${tile(moneyOf(wishMax), 'total of your max prices')}
          ${tile(fromWish, 'bought from it')}
        </div></div>
    </div>
  </section>`;
}
