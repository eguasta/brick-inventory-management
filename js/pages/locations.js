// Storage: the collection grouped by storage location, with filters and foldable locations.
import * as store from '../store.js';
import { esc, newId } from '../util.js';
import { state, list, labelOf, owned, byNumber } from '../model.js';
import { $, render } from '../ui/core.js';
import { viewToggle, collection } from '../ui/widgets.js';

// Filters of this page (separate from the ones of My sets).
const lf = { q: '', status: '', theme: '', box: '', instructions: '' };
// Locations that are folded, remembered on this device.
const CLOSED_KEY = 'bim.closedLocs';
const closed = (() => { try { return new Set(JSON.parse(localStorage.getItem(CLOSED_KEY) || '[]')); } catch { return new Set(); } })();
const saveClosed = () => { try { localStorage.setItem(CLOSED_KEY, JSON.stringify([...closed])); } catch {} };
const NONE = '__none';

const fsel = (key, listKey, all) => `<select id="lflt-${key}" data-lflt="${key}" aria-label="${all}"><option value="">${all}</option>
  ${list(listKey).map(x => `<option value="${esc(x.id)}"${lf[key] === x.id ? ' selected' : ''}>${esc(x.label)}</option>`).join('')}</select>`;

export function locationsPage() {
  const all = owned(), known = id => list('locations').some(l => l.id === id), q = lf.q.trim().toLowerCase();
  const anyFilter = Object.values(lf).some(Boolean);
  const shown = all.filter(([, s]) =>
    (!lf.status || s.status === lf.status) && (!lf.theme || s.theme === lf.theme) &&
    (!lf.box || s.box === lf.box) && (!lf.instructions || s.instructions === lf.instructions) &&
    (!q || [s.invId, s.number, s.catalogNum, s.name, labelOf('themes', s.theme), s.subtheme, s.notes].join(' ').toLowerCase().includes(q)));
  const groups = [...list('locations').map(l => [l.id, l.label]), [NONE, 'No location']]
    .map(([lid, name]) => [lid, name, shown.filter(([, s]) => lid === NONE ? !s.location || !known(s.location) : s.location === lid).sort((a, b) => byNumber(a[1], b[1]))])
    .filter(([lid, , rows]) => rows.length || (!anyFilter && lid !== NONE));
  return `<section>
    <div class="head"><h1>Storage <small>${shown.length}${shown.length !== all.length ? ' of ' + all.length : ''} ${all.length === 1 ? 'set' : 'sets'}</small></h1>${viewToggle()}</div>
    <div class="filters">
      <input id="lflt-q" type="search" data-lflt="q" placeholder="Search SET-id, number, name, theme, notes" value="${esc(lf.q)}" aria-label="Search">
      ${fsel('status', 'status', 'Any status')}${fsel('theme', 'themes', 'Any theme')}${fsel('box', 'box', 'Box: any')}${fsel('instructions', 'instructions', 'Instructions: any')}
      ${anyFilter ? '<button id="lflt-clear">Clear filters</button>' : ''}
    </div>
    <div class="row2 locbar"><button id="loc-open-all">Open all</button><button id="loc-close-all">Close all</button></div>
    ${!list('locations').length ? '<p class="note">Add the places where you keep your sets, then choose one in each set.</p>' : ''}
    ${anyFilter && !groups.length ? '<p class="empty">No sets match these filters.</p>' : ''}
    ${groups.map(([lid, name, rows]) => `<details class="loc" id="loc-${esc(lid)}" data-loc="${esc(lid)}"${closed.has(lid) ? '' : ' open'}>
      <summary><h2>${esc(name)} <small>${rows.length} ${rows.length === 1 ? 'set' : 'sets'}</small></h2></summary>
      ${rows.length ? collection(rows, { meta: s => [labelOf('themes', s.theme), s.year, labelOf('status', s.status)] }) : '<p class="note">Empty.</p>'}</details>`).join('')}
    <form class="addbox inline" id="add-loc"><label>New storage location<input id="loc-new" placeholder="e.g. Shelf A, drawer 3"></label><button class="pri">Add</button></form>
    <p class="note">Rename, reorder or delete locations in <a href="#/settings">Settings</a>.</p>
  </section>`;
}

const allLocIds = () => [...list('locations').map(l => l.id), NONE];

export const on = {
  submit(f) {
    if (f.id !== 'add-loc') return false;
    const v = $('#loc-new').value.trim(); if (!v) return true;
    state.data.lists.locations.push({ id: newId(v), label: v }); store.listsChanged(); render(); $('#loc-new')?.focus();
    return true;
  },
  input(t) {
    if (t.dataset.lflt !== 'q') return false;
    lf.q = t.value; const pos = t.selectionStart; render();
    const el = $('#lflt-q'); el.focus(); el.setSelectionRange(pos, pos);
    return true;
  },
  change(t) {
    if (!t.dataset.lflt || t.dataset.lflt === 'q') return false;
    lf[t.dataset.lflt] = t.value; render(); return true;
  },
  click(b) {
    if (b.id === 'lflt-clear') { Object.keys(lf).forEach(k => (lf[k] = '')); render(); return true; }
    if (b.id === 'loc-open-all') { closed.clear(); saveClosed(); render(); return true; }
    if (b.id === 'loc-close-all') { allLocIds().forEach(id => closed.add(id)); saveClosed(); render(); return true; }
    return false;
  },
  // Remembers which locations are folded.
  toggle(e) {
    const lid = e.dataset?.loc; if (lid === undefined) return false;
    e.open ? closed.delete(lid) : closed.add(lid); saveClosed(); return true;
  },
};
