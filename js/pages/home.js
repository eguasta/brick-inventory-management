// Home: key numbers, shortcuts to every section, recently updated sets, notes, and the News / New sets panel.
import { esc, moneyOf, signedOf, sumOf, isEmptySum, fmtDate } from '../util.js';
import * as cat from '../catalog.js';
import { ui, render, run } from '../ui/core.js';
import { addWish } from './wishlist.js';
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
      <div class="tabs" role="tablist">${[['news', 'News'], ['new', 'New sets']].map(([k, l]) => `<button role="tab" data-ntab="${k}" aria-selected="${ui.newsTab === k}">${l}</button>`).join('')}</div>
      ${ui.newsTab === 'new' ? newSetsHtml() : '<p class="note">The news feed is not configured yet. We will choose the sources together.</p>'}
    </aside>
  </div>`;
}


/* ---- New sets ---- */
// Catalog sets from NEW_FROM_YEAR on (with parts), with a theme filter. Sets that appeared in the catalog
// in the last NEW_DAYS days come first, marked New. Tapping + Wishlist adds the set to the wishlist.
export const NEW_FROM_YEAR = 2026;
const NEW_DAYS = 120, SHOWN = 8;
function newSetsHtml() {
  const c = cat.catalog(), fs = cat.firstSeen();
  if (!c || !fs) return `<p class="note">${ui.newErr ? esc(ui.newErr) : 'Loading the catalog…'}</p>`;
  const cut = new Date(Date.now() - NEW_DAYS * 864e5).toISOString().slice(0, 10);
  const all = c.sets.filter(r => r[2] >= NEW_FROM_YEAR && r[4] > 0)
    .map(r => { const seen = fs.first[r[0]] || ''; return { r, theme: cat.themePath(r[3])[0], seen: seen >= cut ? seen : '' }; });
  const themes = [...new Set(all.map(x => x.theme).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  const rows = (ui.newTheme ? all.filter(x => x.theme === ui.newTheme) : all)
    .sort((a, b) => b.seen.localeCompare(a.seen) || b.r[2] - a.r[2] || b.r[0].localeCompare(a.r[0], undefined, { numeric: true }));
  const wished = new Set(Object.values(state.data.wishlist || {}).map(w => w.catalogNum));
  const have = new Set(owned().map(([, s]) => s.catalogNum).filter(Boolean));
  const nNew = rows.filter(x => x.seen).length;
  const row = ({ r, theme, seen }) => { const img = cat.imageUrl(r); return `<div class="nrow">
      <span class="thumb">${img ? `<img src="${esc(img)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : `<span class="ph-num">${esc(r[0])}</span>`}</span>
      <span><b>${esc(r[0].replace(/-1$/, ''))} ${esc(r[1])}</b><span class="meta">${[theme, r[4] + ' pieces', r[2]].filter(Boolean).map(esc).join(' · ')}${seen ? ` · <span class="tag good">New</span> in the catalog since ${esc(fmtDate(seen))}` : ''}</span></span>
      ${have.has(r[0]) ? '<span class="tag soft">Owned</span>' : wished.has(r[0]) ? '<span class="tag soft">★ Wishlist</span>' : `<button class="small" data-newwish="${esc(r[0])}">+ Wishlist</button>`}</div>`; };
  return `<label class="nflt">Theme<select id="new-theme"><option value="">All themes (${all.length})</option>
      ${themes.map(t => `<option${t === ui.newTheme ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select></label>
    <p class="note">${rows.length} sets from ${NEW_FROM_YEAR} on${nNew ? `, ${nNew} new in the last ${NEW_DAYS} days first` : ''}. New sets are spotted when they appear in the catalog (checked on the 1st of every month${fs.since ? ', since ' + esc(fmtDate(fs.since)) : ''}).</p>
    ${rows.length ? `<div class="rows">${rows.slice(0, SHOWN).map(row).join('')}</div>` : '<p class="empty">No sets for this theme.</p>'}
    ${rows.length > SHOWN ? `<details class="fold"><summary>Show ${rows.length - SHOWN} more</summary><div class="rows">${rows.slice(SHOWN).map(row).join('')}</div></details>` : ''}`;
}

// Loads what the New sets tab needs, then draws the page again.
export function prepareNewSets() {
  if (ui.newsTab !== 'new' || (cat.catalog() && cat.firstSeen())) return;
  Promise.all([cat.loadCatalog(), cat.loadFirstSeen()]).then(() => render(), e => { ui.newErr = e.message || 'The catalog is not available.'; render(); });
}

export const on = {
  click(b) {
    if (b.dataset.ntab) { ui.newsTab = b.dataset.ntab; try { localStorage.setItem('bim.newsTab', ui.newsTab); } catch {} render(); return true; }
    if (b.dataset.newwish) return run(() => addWish(b.dataset.newwish));
    return false;
  },
  change(t) {
    if (t.id !== 'new-theme') return false;
    ui.newTheme = t.value; render(); return true;
  },
};
