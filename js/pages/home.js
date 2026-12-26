// Home: key numbers, shortcuts to every section, recently updated sets, notes and news.
import * as store from '../store.js';
import { esc, uid, money, signed, whenText } from '../util.js';
import { state, sets, list, owned, isSold, missingOf, totalCostOf, estimateOf, profitOf, FOR_SALE } from '../model.js';
import { $, ui, render } from '../ui/core.js';
import { setRow } from '../ui/widgets.js';

export function home() {
  const all = owned().map(([, s]) => s);
  const n = id => all.filter(s => s.status === id).length;
  const missing = all.reduce((a, s) => a + missingOf(s), 0);
  const restoring = n('restoring');
  const spent = all.reduce((a, s) => a + totalCostOf(s), 0);
  const worth = all.reduce((a, s) => a + (estimateOf(s)?.value || 0), 0);
  const wish = Object.keys(state.data.wishlist || {}).length;
  const sold = Object.values(sets()).filter(isSold);
  const recent = Object.entries(sets()).sort((a, b) => (b[1].updated || 0) - (a[1].updated || 0)).slice(0, 5);
  const stats = [
    [all.length, 'sets'], [n('complete') + n('sealed'), 'complete'], [restoring, 'in restoration'],
    [missing, 'missing parts', missing > 0], [money(spent) || money(0), 'spent'], [worth ? money(worth) : '—', 'estimated value'],
  ];
  const tiles = [
    // Same order as the menu; the last field marks the Storage / Sold / Value group.
    ['#/wishlist', 'Wishlist', wish ? `${wish} ${wish === 1 ? 'set' : 'sets'} wanted` : 'Sets to buy', 'i-star'],
    ['#/sets', 'My sets', `${all.length} in the collection`, 'i-sets'],
    ['#/restorations', 'Restorations', restoring ? `${restoring} in progress` : 'None in progress', 'i-tools'],
    ['#/parts', 'Parts to find', missing ? `${missing} missing` : 'Nothing missing', 'i-parts'],
    ['#/locations', 'Storage', `${list('locations').length} locations`, 'i-pin', 1],
    ['#/sold', 'Sold', sold.length ? `${sold.length} sold · ${signed(sold.reduce((a, s) => a + profitOf(s), 0))}` : n(FOR_SALE) ? `${n(FOR_SALE)} for sale` : 'Nothing sold', 'i-tag', 1],
    ['#/value', 'Value', worth ? money(worth) + ' estimated' : 'Costs and prices', 'i-chart', 1],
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
      ${notesBlock()}
    </div>
    <aside class="news">
      <h2>News</h2>
      <p class="note">The news feed is not configured yet. We will choose the sources together.</p>
    </aside>
  </div>`;
}

/* ---- notes ---- */
function notesBlock() {
  const all = Object.entries(state.data.notes || {});
  const open = all.filter(([, n]) => !n.done).sort((a, b) => (b[1].created || 0) - (a[1].created || 0));
  const done = all.filter(([, n]) => n.done).sort((a, b) => (b[1].updated || 0) - (a[1].updated || 0));
  const row = ([id, n]) => `<div class="noteitem${n.done ? ' done' : ''}">
    <input type="checkbox" id="nd-${esc(id)}" data-note-done="${esc(id)}"${n.done ? ' checked' : ''} aria-label="Done">
    <span class="ntext"><input id="nt-${esc(id)}" data-note-text="${esc(id)}" value="${esc(n.text)}" aria-label="Note">
    <span class="meta">${n.created ? whenText(new Date(n.created).toISOString()) : ''}</span></span>
    <button class="x" data-note-del="${esc(id)}" aria-label="Delete note">✕</button></div>`;
  return `<section class="notes" id="notes">
    <h2>Notes <small>${open.length ? open.length + ' open' : ''}</small></h2>
    <form class="addbox inline" id="add-note"><label>New note<input id="note-new" placeholder="e.g. Look for grey 2×4 bricks at the fair"></label><button class="pri">Add</button></form>
    ${open.map(row).join('') || '<p class="note">No open notes.</p>'}
    ${done.length ? `<button id="toggle-done" class="linkbtn">${ui.showDoneNotes ? 'Hide' : 'Show'} done (${done.length})</button>${ui.showDoneNotes ? done.map(row).join('') : ''}` : ''}
  </section>`;
}

export const on = {
  click(b) {
    if (b.id === 'toggle-done') { ui.showDoneNotes = !ui.showDoneNotes; render(); return true; }
    if (b.dataset.noteDel) { delete state.data.notes[b.dataset.noteDel]; state.data.deleted[b.dataset.noteDel] = Date.now(); store.changed(); return true; }
    return false;
  },
  change(t) {
    if (t.dataset.noteDone) {
      const n = state.data.notes[t.dataset.noteDone];
      if (n) { n.done = t.checked; store.changed(t.dataset.noteDone); }
      return true;
    }
    if (t.dataset.noteText) {
      const n = state.data.notes[t.dataset.noteText], v = t.value.trim();
      if (n && v && v !== n.text) { n.text = v; store.changed(t.dataset.noteText); } else if (n) t.value = n.text;
      return true;
    }
    return false;
  },
  submit(f) {
    if (f.id !== 'add-note') return false;
    const v = $('#note-new').value.trim(); if (!v) return true;
    const nid = uid();
    (state.data.notes ||= {})[nid] = { text: v, done: false, created: Date.now() };
    store.changed(nid); $('#note-new')?.focus(); return true;
  },
};
