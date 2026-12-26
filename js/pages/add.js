// Adding sets: catalog search, the "new set" dialog, adding several sets by number,
// and filling in details from the catalog for sets that have only a number.
import * as store from '../store.js';
import * as cat from '../catalog.js';
import { esc, uid, today, newId } from '../util.js';
import { state, sets, list, labelOf, isSold, owned, setTitle, applyCatalog, catalogRow, logMove, isBare,
  SEALED, SOLD, INCOMPLETE, TO_CHECK } from '../model.js';
import { $, ui, route, toast, ask, run } from '../ui/core.js';

/* ---- catalog search (Add a set, Add to the wishlist) ---- */
export function prepareCatalog() {
  if (cat.catalog() || ui.catError) return;
  const onPage = () => ['add', 'wishadd'].includes(route().name);
  cat.loadCatalog().then(() => { if (onPage()) renderCatalogResults(); })
    .catch(e => { ui.catError = e.message; if (onPage()) renderCatalogResults(); });
}
export const catalogSearchBox = () => `<input id="cat-q" type="search" placeholder="Set number or name, e.g. 6080 or castle" value="${esc(ui.catQuery)}" aria-label="Search the catalog" autocomplete="off">
    <div id="cat-res" class="catres"></div>`;
export function renderCatalogResults() {
  const box = $('#cat-res'); if (!box) return;
  if (ui.catError) { box.innerHTML = `<p class="err">${esc(ui.catError)}</p>`; return; }
  if (!cat.catalog()) { box.innerHTML = '<p class="note">Loading the catalog…</p>'; return; }
  const q = ui.catQuery.trim();
  if (!q) { box.innerHTML = `<p class="note">${cat.catalog().sets.length.toLocaleString()} sets in the catalog. Start typing to search.</p>`; return; }
  const res = cat.search(q);
  const have = new Map();
  for (const s of Object.values(sets())) if (s.catalogNum && !isSold(s)) have.set(s.catalogNum, (have.get(s.catalogNum) || 0) + 1);
  const wanted = new Set(Object.values(state.data.wishlist || {}).map(w => w.catalogNum));
  box.innerHTML = res.length ? res.map(r => {
    const [main] = cat.themePath(r[3]), img = cat.imageUrl(r);
    return `<button class="catrow" data-cat="${esc(r[0])}">
      <span class="thumb">${img ? `<img src="${esc(img)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : `<span class="ph-num">${esc(r[0])}</span>`}</span>
      <span><b>${esc(r[0])} · ${esc(r[1])}</b><span class="meta">${[r[2], main, r[4] ? r[4] + ' pieces' : ''].filter(Boolean).map(esc).join(' · ')}</span></span>
      ${have.has(r[0]) ? `<span class="tag soft">In collection${have.get(r[0]) > 1 ? ' ×' + have.get(r[0]) : ''}</span>` : wanted.has(r[0]) ? '<span class="tag soft">On wishlist</span>' : ''}</button>`;
  }).join('') : '<p class="note">No sets found.</p>';
}

// #/add, or #/add/<set id> to link an existing set to the catalog.
export function addPage(linkTo) {
  const target = linkTo && sets()[linkTo];
  if (target && !ui.catQuery) ui.catQuery = target.number || target.name || '';
  return `<section class="addpage">
    <div class="head">${target ? `<a class="back" href="#/set/${encodeURIComponent(linkTo)}">← ${esc(setTitle(target))}</a>` : ''}
      <h1>${target ? 'Find this set in the catalog' : 'Add a set'}</h1></div>
    ${catalogSearchBox()}
    ${target ? '' : '<p class="note">Not in the catalog (a MOC or a very rare set)? <button id="add-manual" class="linkbtn">Add it manually</button></p>'}
    ${target ? '' : '<p class="note">Have a list of set numbers? <a href="#/import">Add several sets at once</a></p>'}
    <p class="note">Set catalog by <a href="https://rebrickable.com" target="_blank" rel="noopener">Rebrickable</a>, updated weekly.</p>
  </section>`;
}

/* ---- the "new set" dialog: fields that must be chosen when a set is created ---- */
export async function askNewSet(title, pre = {}) {
  const opts = (k, skip = []) => list(k).filter(x => !skip.includes(x.id)).map(x => `<option value="${esc(x.id)}"${pre[k] === x.id ? ' selected' : ''}>${esc(x.label)}</option>`).join('');
  const d = await ask({ title, ok: 'Add set',
    body: `<p class="note">Choose these before adding the set.</p>
      <label>Collection status<select id="ns-status" required><option value="">Choose…</option>${opts('status', [SOLD])}</select></label>
      <label>Storage location<select id="ns-loc" required><option value="">Choose…</option>${opts('locations')}<option value="__new">+ New location…</option></select></label>
      <label id="ns-newloc-l" hidden>Name of the new location<input id="ns-newloc" placeholder="e.g. Shelf A"></label>
      <label>How acquired<select id="ns-acq" required><option value="">Choose…</option>${opts('acquisition')}</select></label>
      <label>Date acquired <span class="meta">(leave empty if you do not remember)</span><input id="ns-date" type="date" value="${esc(pre.acquiredDate ?? today())}"></label>`,
    onOpen: d => {
      const sel = $('#ns-loc', d), lab = $('#ns-newloc-l', d), inp = $('#ns-newloc', d);
      const sync = () => { const on = sel.value === '__new'; lab.hidden = !on; inp.required = on; if (on) inp.focus(); };
      sel.onchange = sync;
      if (!list('locations').length) { sel.value = '__new'; sync(); }
      $('#ns-status', d).focus();
    } });
  if (!d) return null;
  let loc = $('#ns-loc', d).value;
  if (loc === '__new') {
    const label = $('#ns-newloc', d).value.trim();
    loc = newId(label);
    state.data.lists.locations.push({ id: loc, label }); state.data.listsUpdated = Date.now();
  }
  const s = { status: $('#ns-status', d).value, location: loc, acquisition: $('#ns-acq', d).value, acquiredDate: $('#ns-date', d).value, missing: [], restorations: [], created: Date.now() };
  logMove(s, 'in', '', '', labelOf('acquisition', s.acquisition), s.acquiredDate || today());
  if (s.status === SEALED) Object.assign(s, { box: 'yes', instructions: 'yes', stickers: 'unapplied' });
  return s;
}
async function addManually() {
  const base = await askNewSet('Add a set manually'); if (!base) return;
  const id = uid();
  sets()[id] = { number: '', name: '', ...base };
  store.changed(id);
  location.hash = '#/set/' + id;
  setTimeout(() => $('#f-number')?.focus(), 30);
}

/* ---- several sets at once: #/import, or #/import/76972,60400,... with the list ---- */
const parseNumbers = txt => [...String(txt).matchAll(/\b(\d{3,7}(?:-\d{1,2})?)\b/g)].map(m => m[1]);
const inCollection = n => owned().some(([, s]) => s.number === n.replace(/-1$/, '') || s.catalogNum === n || s.catalogNum === n + '-1');
export function importPage(arg) {
  const pre = parseNumbers(arg || '').join('\n');
  return `<section>
    <div class="head"><a class="back" href="#/add">← Add a set</a><h1>Add several sets</h1></div>
    <p class="note">One set number per line (or separated by commas or spaces). Each becomes a set with its number and the status below. Name, year, theme, pieces and picture are filled in from the catalog when the number is found; complete the rest later.</p>
    <div class="cols"><div class="col">
      <label>Set numbers<textarea id="imp-list" rows="10" placeholder="76972&#10;60400&#10;21336">${esc(pre)}</textarea></label>
    </div><div class="col">
      <label>Collection status<select id="imp-status">${list('status').filter(x => x.id !== SOLD).map(x => `<option value="${esc(x.id)}"${x.id === TO_CHECK ? ' selected' : ''}>${esc(x.label)}</option>`).join('')}</select></label>
      <label>Date acquired <span class="meta">(optional, the same for all)</span><input id="imp-date" type="date"></label>
      <label class="chk"><input type="checkbox" id="imp-skip" checked> Skip numbers already in the collection</label>
      <button id="imp-go" class="pri">Add the sets</button>
    </div></div>
  </section>`;
}
async function importSets() {
  const nums = [...new Set(parseNumbers($('#imp-list').value))];
  const skip = $('#imp-skip').checked, status = $('#imp-status').value;
  const todo = skip ? nums.filter(n => !inCollection(n)) : nums;
  if (!todo.length) { toast(nums.length ? 'All these sets are already in the collection' : 'No set numbers found'); return; }
  if (!await ask({ title: `Add ${todo.length} ${todo.length === 1 ? 'set' : 'sets'}?`, ok: 'Add',
    body: `<p>${todo.map(esc).join(', ')}</p><p class="note">Status: ${esc(labelOf('status', status))}${nums.length > todo.length ? ` · ${nums.length - todo.length} skipped (already in the collection)` : ''}</p>` })) return;
  const t = Date.now(), date = $('#imp-date').value;
  todo.forEach((n, i) => {
    const s = sets()[uid()] = { number: n.replace(/-1$/, ''), name: '', status, acquiredDate: date, missing: [], restorations: [], created: t + i, updated: t };
    logMove(s, 'in', '', '', 'imported', date || today());
  });
  store.changed();
  location.hash = '#/sets'; toast(`${todo.length} ${todo.length === 1 ? 'set' : 'sets'} added`);
  fillFromCatalog();
}

/* ---- details from the catalog ---- */
// Sets that need checking, or that have only a number, get name, year, theme, pieces and picture by set number.
// Only empty fields are filled. Bare sets from an earlier import (number only, status Incomplete) move to Needs checking.
const fillTried = new Set();
let filling = false;
export async function fillFromCatalog() {
  if (filling || !state.loaded) return;
  const todo = Object.entries(sets()).filter(([id, s]) => !isSold(s) && s.number && !s.catalogNum && !fillTried.has(id) && (!s.name || s.status === TO_CHECK));
  if (!todo.length) return;
  filling = true;
  try { await cat.loadCatalog(); } catch { filling = false; return; }
  let n = 0;
  const now = Date.now();
  for (const [id, s] of todo) {
    fillTried.add(id);
    const bare = isBare(s);
    if (bare && s.status === INCOMPLETE && list('status').some(x => x.id === TO_CHECK)) { s.status = TO_CHECK; s.updated = now; }
    const row = catalogRow(s.number);
    if (row) { applyCatalog(s, row, false); s.updated = now; n++; }
    else if (bare) s.updated = now;
  }
  filling = false;
  if (todo.some(([, s]) => s.updated === now)) store.changed();
  if (n) toast(`Details filled in from the catalog for ${n} ${n === 1 ? 'set' : 'sets'}`);
}

export const on = {
  input(t) {
    if (t.id !== 'cat-q') return false;
    ui.catQuery = t.value; renderCatalogResults(); return true;
  },
  click(b) {
    if (b.id === 'add-manual') return run(addManually);
    if (b.id === 'imp-go') return run(importSets);
    if (b.dataset.cat && route().name === 'add') return run(() => fromCatalog(b.dataset.cat));
    return false;
  },
};
async function fromCatalog(num) {
      const row = cat.catalog()?.byNum.get(num); if (!row) return;
      const linkTo = route().arg;
      if (linkTo && sets()[linkTo]) {
        applyCatalog(sets()[linkTo], row, false); store.changed(linkTo);
        location.hash = '#/set/' + encodeURIComponent(linkTo); toast('Linked to ' + row[0]); return;
      }
      const base = await askNewSet(`Add ${row[0]} ${row[1]}`); if (!base) return;
      const nid = uid();
      sets()[nid] = base;
      applyCatalog(sets()[nid], row, true);
      store.changed(nid); ui.catQuery = '';
      location.hash = '#/set/' + encodeURIComponent(nid); toast('Added ' + row[0] + ' ' + row[1]);
}
