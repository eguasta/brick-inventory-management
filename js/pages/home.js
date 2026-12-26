// Home: key numbers, shortcuts to every section, recently updated sets, notes and news.
import { esc, moneyOf, signedOf, sumOf, isEmptySum } from '../util.js';
import { state, sets, list, owned, isSold, missingOf, totalCostOf, estimateOf, valueSum, profitOf, FOR_SALE } from '../model.js';
import { setRow } from '../ui/widgets.js';
import { notesPreview } from './notes.js';

export function home() {
  const all = owned().map(([, s]) => s);
  const n = id => all.filter(s => s.status === id).length;
  const missing = all.reduce((a, s) => a + missingOf(s), 0);
  const restoring = n('restoring');
  const spent = sumOf(...all.map(totalCostOf));
  const worth = sumOf(...all.map(s => valueSum(estimateOf(s))));
  const wish = Object.keys(state.data.wishlist || {}).length;
  const sold = Object.values(sets()).filter(isSold);
  const recent = Object.entries(sets()).sort((a, b) => (b[1].updated || 0) - (a[1].updated || 0)).slice(0, 5);
  const stats = [
    [all.length, 'sets'], [n('complete') + n('sealed'), 'complete'], [restoring, 'in restoration'],
    [missing, 'missing parts', missing > 0], [moneyOf(spent), 'spent'], [isEmptySum(worth) ? '—' : moneyOf(worth), 'estimated value'],
  ];
  const tiles = [
    // Same order as the menu; the last field marks the Storage / Sold / Value group.
    ['#/wishlist', 'Wishlist', wish ? `${wish} ${wish === 1 ? 'set' : 'sets'} wanted` : 'Sets to buy', 'i-star'],
    ['#/sets', 'My sets', `${all.length} in the collection`, 'i-sets'],
    ['#/restorations', 'Restorations', restoring ? `${restoring} in progress` : 'None in progress', 'i-tools'],
    ['#/parts', 'Parts to find', missing ? `${missing} missing` : 'Nothing missing', 'i-parts'],
    ['#/locations', 'Storage', `${list('locations').length} locations`, 'i-pin', 1],
    ['#/sold', 'Sold', sold.length ? `${sold.length} sold · ${signedOf(sumOf(...sold.map(profitOf)))}` : n(FOR_SALE) ? `${n(FOR_SALE)} for sale` : 'Nothing sold', 'i-tag', 1],
    ['#/value', 'Value', !isEmptySum(worth) ? moneyOf(worth) + ' estimated' : 'Costs and prices', 'i-chart', 1],
  ];
  return `<section class="dash">
    <h1>Your collection</h1>
    <div class="stats">${stats.map(([v, l, hot]) => `<div class="stat${hot ? ' hot' : ''}"><b>${esc(v)}</b><span>${l}</span></div>`).join('')}</div>
    <div class="tiles">
      <a class="tile add" href="#/add"><svg><use href="#i-plus"/></svg><b>Add a set</b><span>From the catalog</span></a>
      ${tiles.map(([h, t, sub, ic, grp]) => `<a class="tile${grp ? ' grp' : ''}" href="${h}"><svg><use href="#${ic}"/></svg><b>${t}</b><span>${esc(sub)}</span></a>`).join('')}
    </div>
  </section>
  <div class="dash2">
    <div class="main-col">
      <h2>Recently updated</h2>
      ${recent.length ? `<div class="rows">${recent.map(([id, s]) => setRow(id, s)).join('')}</div>`
        : `<p class="empty">${state.loaded ? 'No sets yet. Add your first one.' : 'Loading…'}</p>`}
      ${notesPreview()}
    </div>
    <aside class="news">
      <h2>News</h2>
      <p class="note">The news feed is not configured yet. We will choose the sources together.</p>
    </aside>
  </div>`;
}

