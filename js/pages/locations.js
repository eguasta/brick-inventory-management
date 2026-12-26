// Storage: the collection grouped by storage location.
import * as store from '../store.js';
import { esc, newId } from '../util.js';
import { state, list, labelOf, owned, byNumber } from '../model.js';
import { $, render } from '../ui/core.js';
import { viewToggle, collection } from '../ui/widgets.js';

export function locationsPage() {
  const all = owned(), known = id => list('locations').some(l => l.id === id);
  const groups = [...list('locations').map(l => [l.id, l.label]), ['', 'No location']]
    .map(([lid, name]) => [lid, name, all.filter(([, s]) => (s.location || '') === lid || (!lid && s.location && !known(s.location))).sort((a, b) => byNumber(a[1], b[1]))])
    .filter(([lid, , rows]) => lid || rows.length);
  return `<section>
    <div class="head"><h1>Storage</h1>${viewToggle()}</div>
    <form class="addbox inline" id="add-loc"><label>New storage location<input id="loc-new" placeholder="e.g. Shelf A, drawer 3"></label><button class="pri">Add</button></form>
    ${!list('locations').length ? '<p class="note">Add the places where you keep your sets, then choose one in each set.</p>' : ''}
    ${groups.map(([lid, name, rows]) => `<div class="loc"><h2>${esc(name)} <small>${rows.length} ${rows.length === 1 ? 'set' : 'sets'}</small></h2>
      ${rows.length ? collection(rows, { meta: s => [labelOf('themes', s.theme), s.year] }) : '<p class="note">Empty.</p>'}</div>`).join('')}
    <p class="note">Rename, reorder or delete locations in <a href="#/settings">Settings</a>.</p>
  </section>`;
}

export const on = {
  submit(f) {
    if (f.id !== 'add-loc') return false;
    const v = $('#loc-new').value.trim(); if (!v) return true;
    state.data.lists.locations.push({ id: newId(v), label: v }); store.listsChanged(); render(); $('#loc-new')?.focus();
    return true;
  },
};
