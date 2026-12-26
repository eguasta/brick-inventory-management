// My sets: the collection with search and filters.
import { esc } from '../util.js';
import { state, sets, list, labelOf, owned, missingOf, byNumber, copyKey, SOLD } from '../model.js';
import { $, filters, render } from '../ui/core.js';
import { viewToggle, collection } from '../ui/widgets.js';

function filterSelect(key, listKey, all) {
  return `<select id="flt-${key}" data-flt="${key}" aria-label="${all}"><option value="">${all}</option>
    ${list(listKey).map(x => `<option value="${esc(x.id)}"${filters[key] === x.id ? ' selected' : ''}>${esc(x.label)}</option>`).join('')}
    ${key === 'location' ? `<option value="__none"${filters.location === '__none' ? ' selected' : ''}>No location</option>` : ''}</select>`;
}

export function setsPage() {
  const f = filters, q = f.q.trim().toLowerCase();
  const all = f.status === SOLD ? Object.entries(sets()) : owned();
  const rows = all.filter(([, s]) =>
    (!f.status || s.status === f.status) &&
    (!f.location || (f.location === '__none' ? !s.location : s.location === f.location)) &&
    (!f.box || s.box === f.box) && (!f.instructions || s.instructions === f.instructions) &&
    (!f.theme || s.theme === f.theme) &&
    (!q || [s.invId, s.number, s.catalogNum, s.name, labelOf('themes', s.theme), s.subtheme, s.notes].join(' ').toLowerCase().includes(q))
  ).sort((a, b) => byNumber(a[1], b[1]));
  const anyFilter = Object.values(f).some(Boolean);
  const missText = (id, s) => { const m = missingOf(s); return (s.missing || []).length ? `<span class="miss${m ? '' : ' ok'}">${m ? m + ' missing' : 'All parts found'}</span>` : ''; };
  const distinct = new Set(all.map(([id, s]) => copyKey(s) || id)).size;
  return `<section>
    <div class="head"><h1>My sets <small>${rows.length}${rows.length !== all.length ? ' of ' + all.length : ''}${!anyFilter && distinct < all.length ? ` (${distinct} different)` : ''}</small></h1>
      <span class="row2">${viewToggle()}<a class="btn pri" href="#/add">+ Add a set</a></span></div>
    <div class="filters">
      <input id="flt-q" type="search" data-flt="q" placeholder="Search SET-id, number, name, theme, notes" value="${esc(f.q)}" aria-label="Search">
      ${filterSelect('status', 'status', 'Any status')}${filterSelect('location', 'locations', 'Any location')}
      ${filterSelect('theme', 'themes', 'Any theme')}${filterSelect('box', 'box', 'Box: any')}${filterSelect('instructions', 'instructions', 'Instructions: any')}
      ${anyFilter ? '<button id="flt-clear">Clear filters</button>' : ''}
    </div>
    ${!all.length ? `<p class="empty">${state.loaded ? 'No sets yet. Press “Add a set” to create the first one.' : 'Loading…'}</p>`
      : !rows.length ? '<p class="empty">No sets match these filters.</p>'
      : collection(rows, { meta: s => [labelOf('themes', s.theme), s.year, labelOf('locations', s.location), s.box === 'yes' && 'Box', s.instructions === 'yes' && 'Instructions'], sub: missText, links: true })}
  </section>`;
}

export const on = {
  input(t) {
    if (t.dataset.flt !== 'q') return false;
    filters.q = t.value; const pos = t.selectionStart; render();
    const el = $('#flt-q'); el.focus(); el.setSelectionRange(pos, pos);
    return true;
  },
  change(t) {
    if (!t.dataset.flt || t.dataset.flt === 'q') return false;
    filters[t.dataset.flt] = t.value; render(); return true;
  },
  click(b) {
    if (b.id !== 'flt-clear') return false;
    Object.keys(filters).forEach(k => (filters[k] = '')); render(); return true;
  },
};
