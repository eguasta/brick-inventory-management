// Analytics (beta): key figures and bar charts of the collection, money, themes, decades and places.
import { num, money, signed } from '../util.js';
import { state, sets, list, labelOf, owned, isSold, missingOf, paidOf, restCostOf, totalCostOf, profitOf, estimateOf,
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

  const cost = own.reduce((a, [, s]) => a + totalCostOf(s), 0);
  const ests = own.map(([id, s]) => [id, s, estimateOf(s)]);
  const valued = ests.filter(([, , e]) => e);
  const value = valued.reduce((a, [, , e]) => a + e.value, 0);
  const valuedCost = valued.reduce((a, [, s]) => a + totalCostOf(s), 0);
  const gain = value - valuedCost;
  const revenue = soldSets.reduce((a, [, s]) => a + num(s.salePrice), 0);
  const realised = soldSets.reduce((a, [, s]) => a + profitOf(s), 0);
  const restSpent = all.reduce((a, [, s]) => a + restCostOf(s), 0);
  const paidSets = own.filter(([, s]) => paidOf(s) > 0);

  // Money spent per year: purchases (date acquired), restorations and other costs (their own dates).
  const spend = [];
  for (const [, s] of all) {
    if (paidOf(s)) spend.push([yearOf(s.acquiredDate) || 'No date', paidOf(s)]);
    for (const r of s.restorations || []) if (num(r.cost)) spend.push([yearOf(r.date) || 'No date', num(r.cost)]);
    for (const c of s.costs || []) if (num(c.amount)) spend.push([yearOf(c.date) || 'No date', num(c.amount)]);
  }
  const spendRows = grouped(spend, 99).sort((a, b) => String(a[0]).localeCompare(String(b[0])));

  const byStatus = list('status').filter(x => x.id !== SOLD).map(x => [x.label, own.filter(([, s]) => s.status === x.id).length]).filter(r => r[1]);
  const byTheme = grouped(own.map(([, s]) => [labelOf('themes', s.theme) || 'No theme', 1]));
  const byDecade = grouped(own.map(([, s]) => [/^\d{4}$/.test(String(s.year || '')) ? String(s.year).slice(0, 3) + '0s' : 'Unknown', 1]), 99)
    .sort((a, b) => String(a[0]).localeCompare(String(b[0])));
  const byPlace = grouped(own.map(([, s]) => [labelOf('locations', s.location) || 'No location', 1]));
  const topValue = valued.sort((a, b) => b[2].value - a[2].value).slice(0, 5).map(([id, s, e]) => [setTitle(s), e.value, '#/set/' + encodeURIComponent(id)]);
  const topGain = ests.filter(([, s, e]) => e && totalCostOf(s)).map(([id, s, e]) => [setTitle(s), e.value - totalCostOf(s), '#/set/' + encodeURIComponent(id)])
    .filter(r => r[2] && r[1] > 0).sort((a, b) => b[1] - a[1]).slice(0, 5);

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
      ${tile(pieces.toLocaleString(), 'pieces')}
      ${tile(share(complete, n), 'complete or sealed')}
      ${tile(missing, `parts missing${missingSets ? ` in ${missingSets} ${missingSets === 1 ? 'set' : 'sets'}` : ''}`, missing ? 'hot' : '')}
      ${tile(share(withBox, n), 'with box')}
      ${tile(share(withInstr, n), 'with instructions')}
      ${tile(soldSets.length, 'sold')}
    </div>

    <h2>Money</h2>
    <div class="stats">
      ${tile(money(cost), 'spent on the collection')}
      ${tile(money(value), `estimated value (${valued.length}/${n} sets)`)}
      ${tile(signed(gain), 'gain on valued sets', gain >= 0 ? 'good' : 'hot')}
      ${tile(valuedCost ? (gain >= 0 ? '+' : '−') + Math.abs(Math.round(gain / valuedCost * 100)) + '%' : '—', 'return on valued sets', gain >= 0 ? 'good' : 'hot')}
      ${tile(paidSets.length ? money(paidSets.reduce((a, [, s]) => a + paidOf(s), 0) / paidSets.length) : '—', 'average price paid')}
      ${tile(pieces && cost ? money(cost / pieces).replace(/(\.\d\d)\d*/, '$1') : '—', 'cost per piece')}
      ${tile(money(restSpent), 'spent on restorations')}
      ${tile(signed(realised), `profit on ${soldSets.length} sold (${money(revenue)} revenue)`, realised >= 0 ? 'good' : 'hot')}
    </div>

    <div class="acols">
      <div><h2>Spending per year</h2>${bars(spendRows, money)}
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
          ${tile(money(wish.reduce((a, w) => a + num(w.maxPrice), 0)), 'total of your max prices')}
          ${tile(fromWish, 'bought from it')}
        </div></div>
    </div>
  </section>`;
}
