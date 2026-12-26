import { CONFIG } from './config.js';
import * as dbx from './dropbox.js';
import * as store from './store.js';
import * as cat from './catalog.js';
import { RELEASES, LICENSE_NAME, LICENSE_TEXT } from './about.js';
import * as val from './value.js';
import { applyLook, THEMES, FONTS } from './look.js';

const { state } = store;
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const fmtDate = s => { const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(s || ''); return m ? new Date(+m[1], m[2] - 1, +m[3]).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : esc(s); };
const money = n => (n || n === 0) && !isNaN(n) ? Number(n).toLocaleString(undefined, { style: 'currency', currency: 'EUR' }) : '';
const num = v => { const n = parseFloat(String(v ?? '').replace(',', '.')); return isNaN(n) ? 0 : n; };

const view = $('#view');
const sets = () => state.data.sets;
const list = k => state.data.lists[k] || [];
const labelOf = (k, id) => list(k).find(x => x.id === id)?.label || '';
// Status ids with built-in rules (they keep working if the status is renamed).
const SEALED = 'sealed', SOLD = 'sold', FOR_SALE = 'for-sale';
const COMPLETE = 'complete', INCOMPLETE = 'incomplete', RESTORING = 'restoring', TO_CHECK = 'to-check';
const UNPAID = ['gift', 'inherited', 'found'];                 // acquisitions without a purchase price
const isSealed = s => s.status === SEALED;
const isSold = s => s.status === SOLD;
const owned = () => Object.entries(sets()).filter(([, s]) => !isSold(s));   // the collection: everything not sold
const { paidOf, restCostOf, extraCostOf, totalCostOf } = val;
const profitOf = s => num(s.salePrice) - totalCostOf(s);
const settings = () => state.data.settings;
const pricesData = () => store.prices.data;
const estimateOf = s => val.estimate(s, pricesData(), settings(), missingOf(s));
const signed = n => (n > 0 ? '+' : n < 0 ? '−' : '') + money(Math.abs(n));
const missingOf = s => isSealed(s) || isSold(s) ? 0 : (s.missing || []).reduce((a, p) => a + Math.max(0, (+p.need || 0) - (+p.have || 0)), 0);
const setTitle = s => [s.number, s.name].filter(Boolean).join(' · ') || 'Untitled set';
const byNumber = (a, b) => String(a.number || '').localeCompare(String(b.number || ''), undefined, { numeric: true });

function toast(t) {
  const e = $('#toast'); e.textContent = t; e.hidden = false;
  clearTimeout(toast.t); toast.t = setTimeout(() => (e.hidden = true), 3500);
}

function statusTag(id) {
  const it = list('status').find(x => x.id === id);
  if (!it) return '';
  const c = /^#[0-9a-f]{6}$/i.test(it.color || '') ? it.color : '#7a7d86';
  const [r, g, b] = [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
  const ink = (r * 299 + g * 587 + b * 114) / 1000 > 150 ? '#1b1b1f' : '#fff';
  return `<span class="tag" style="background:${c};color:${ink}">${esc(it.label)}</span>`;
}

const safeImg = u => /^https:\/\/cdn\.rebrickable\.com\//.test(u || '') ? u : '';
const photoBox = (s, cls = 'ph') => `<div class="${cls}${!s.photo && safeImg(s.img) ? ' cat' : ''}">${s.photo
  ? `<img data-photo="${esc(s.photo)}" alt="Photo of set ${esc(s.number)}">`
  : safeImg(s.img) ? `<img src="${esc(s.img)}" alt="Set ${esc(s.number)}" loading="lazy" referrerpolicy="no-referrer">`
  : `<span class="ph-num">${esc(s.number || '?')}</span>`}</div>`;

function hydratePhotos() {
  view.querySelectorAll('img[data-photo]:not([src])').forEach(img => {
    store.photoURL(img.dataset.photo).then(u => { img.src = u; })
      .catch(() => { const s = document.createElement('span'); s.className = 'ph-num small'; s.textContent = 'Photo not available'; img.replaceWith(s); });
  });
}

// A catalog image that fails to load is replaced by the set number.
view.addEventListener('error', e => {
  const img = e.target;
  if (img.tagName !== 'IMG' || img.dataset.photo) return;
  const s = document.createElement('span'); s.className = 'ph-num small'; s.textContent = '';
  img.replaceWith(s);
}, true);

/* ================= routing ================= */
function route() {
  const [name, arg] = location.hash.replace(/^#\/?/, '').split('/');
  return { name: name || 'home', arg: arg ? decodeURIComponent(arg) : '' };
}
const ui = { q: '', status: '', location: '', box: '', instructions: '', theme: '' };
let connectError = '';
let pendingRender = false;

const typing = () => { const a = document.activeElement; return a && view.contains(a) && (a.tagName === 'TEXTAREA' || (a.tagName === 'INPUT' && !/^(button|submit|checkbox|radio|file|color)$/.test(a.type))); };

function render() {
  pendingRender = false;
  const active = document.activeElement?.id;
  const r = route();
  const navName = { set: 'sets', import: 'sets', wishadd: 'wishlist', wish: 'wishlist' }[r.name] || r.name;
  document.querySelectorAll('#nav a').forEach(a => a.setAttribute('aria-current', a.dataset.r === navName ? 'page' : 'false'));
  $('#gear').setAttribute('aria-current', r.name === 'settings' ? 'page' : 'false');
  if (!dbx.isLinked()) { $('#nav').hidden = true; $('#gear').hidden = true; view.innerHTML = connectPage(); return; }
  $('#nav').hidden = false; $('#gear').hidden = false;
  const pages = { home, about: aboutPage, add: addPage, import: importPage, wishadd: wishAddPage, sets: setsPage, set: setPage, parts: partsPage, restorations: restorationsPage,
    locations: locationsPage, sold: soldPage, value: valuePage, analytics: analyticsPage, wishlist: wishlistPage, wish: wishPage, settings: settingsPage };
  view.innerHTML = (pages[r.name] || home)(r.arg);
  hydratePhotos();
  if (r.name === 'add' || r.name === 'wishadd') { renderCatalogResults(); prepareCatalog(); if (!active) $('#cat-q')?.focus(); }
  if (r.name === 'settings') loadAccount();
  if (active) { const el = document.getElementById(active); if (el) el.focus({ preventScroll: true }); }
}
function rerender() { if (typing()) pendingRender = true; else render(); }
view.addEventListener('focusout', () => setTimeout(() => { if (pendingRender && !typing()) render(); }, 0));
addEventListener('hashchange', () => { render(); scrollTo(0, 0); });

/* ================= sync status and clock ================= */
function renderSync() {
  const e = $('#sync');
  const t = { loading: 'Syncing…', saving: 'Saving…', pending: 'Unsaved changes', saved: 'Saved to Dropbox', offline: 'Offline — changes kept on this device', error: state.msg, idle: '' }[state.sync] ?? '';
  e.textContent = dbx.isLinked() ? t : '';
  e.className = 'sync ' + state.sync;
  e.title = state.msg || '';
  renderClock();
}
const hhmm = d => d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
function whenText(iso) {
  const d = new Date(iso); if (isNaN(d)) return '';
  const day = x => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((day(new Date()) - day(d)) / 864e5);
  return (diff === 0 ? 'today' : diff === 1 ? 'yesterday' : d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })) + ' ' + hhmm(d);
}
function renderClock() {
  const now = new Date();
  $('#now').textContent = now.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) + ' · ' + hhmm(now);
  $('#dbx-time').textContent = !dbx.isLinked() ? '' : state.modified ? 'Dropbox updated ' + whenText(state.modified) : 'Dropbox: not saved yet';
}
setInterval(renderClock, 20000);

/* ================= connect ================= */
function connectPage() {
  const needKey = !dbx.appKey();
  return `<section class="hero">
    <h1>Brick Inventory Management</h1>
    <p class="lead">Keep track of your sets, missing parts, restorations and where everything is stored. Your data lives in your own Dropbox, in <b>Apps/…/inventory.json</b>.</p>
    ${connectError ? `<p class="err">${esc(connectError)}</p>` : ''}
    ${needKey ? `<form id="keyform" class="card f1">
      <h2>Set up Dropbox</h2>
      <p>Paste the <b>App key</b> of your Dropbox app. You only need to do this once per device, until it is saved in the app's configuration.</p>
      <label>Dropbox App key<input id="appkey" autocomplete="off" autocapitalize="off" spellcheck="false" required></label>
      <p class="note">The redirect URI to register in the Dropbox app is:<br><code>${esc(dbx.getRedirectUri())}</code></p>
      <button class="pri">Save key</button></form>`
    : `<button class="pri big" id="link">Link Dropbox</button>
       <p class="note">You will sign in on Dropbox and allow access to the app's own folder only.</p>`}
  </section>`;
}

/* ================= home / dashboard ================= */
function home() {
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

/* ---- notes (home) ---- */
let showDoneNotes = false;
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
    ${done.length ? `<button id="toggle-done" class="linkbtn">${showDoneNotes ? 'Hide' : 'Show'} done (${done.length})</button>${showDoneNotes ? done.map(row).join('') : ''}` : ''}
  </section>`;
}

/* ---- add a set: catalog search ---- */
let catQuery = '', catError = '';
function prepareCatalog() {
  if (cat.catalog() || catError) return;
  const onPage = () => ['add', 'wishadd'].includes(route().name);
  cat.loadCatalog().then(() => { if (onPage()) renderCatalogResults(); })
    .catch(e => { catError = e.message; if (onPage()) renderCatalogResults(); });
}
function wishAddPage() {
  return `<section class="addpage">
    <div class="head"><a class="back" href="#/wishlist">← Wishlist</a><h1>Add to the wishlist</h1></div>
    <input id="cat-q" type="search" placeholder="Set number or name, e.g. 6080 or castle" value="${esc(catQuery)}" aria-label="Search the catalog" autocomplete="off">
    <div id="cat-res" class="catres"></div>
    <p class="note">Prices for new wishlist sets are fetched in the next weekly price update.</p>
  </section>`;
}
function addPage(linkTo) {
  const target = linkTo && sets()[linkTo];
  if (target && !catQuery) catQuery = target.number || target.name || '';
  return `<section class="addpage">
    <div class="head">${target ? `<a class="back" href="#/set/${encodeURIComponent(linkTo)}">← ${esc(setTitle(target))}</a>` : ''}
      <h1>${target ? 'Find this set in the catalog' : 'Add a set'}</h1></div>
    <input id="cat-q" type="search" placeholder="Set number or name, e.g. 6080 or castle" value="${esc(catQuery)}" aria-label="Search the catalog" autocomplete="off">
    <div id="cat-res" class="catres"></div>
    ${target ? '' : '<p class="note">Not in the catalog (a MOC or a very rare set)? <button id="add-manual" class="linkbtn">Add it manually</button></p>'}
    ${target ? '' : '<p class="note">Have a list of set numbers? <a href="#/import">Add several sets at once</a></p>'}
    <p class="note">Set catalog by <a href="https://rebrickable.com" target="_blank" rel="noopener">Rebrickable</a>, updated weekly.</p>
  </section>`;
}
function renderCatalogResults() {
  const box = $('#cat-res'); if (!box) return;
  if (catError) { box.innerHTML = `<p class="err">${esc(catError)}</p>`; return; }
  if (!cat.catalog()) { box.innerHTML = '<p class="note">Loading the catalog…</p>'; return; }
  const q = catQuery.trim();
  if (!q) { box.innerHTML = `<p class="note">${cat.catalog().sets.length.toLocaleString()} sets in the catalog. Start typing to search.</p>`; return; }
  const res = cat.search(q);
  const owned = new Map();
  for (const s of Object.values(sets())) if (s.catalogNum && !isSold(s)) owned.set(s.catalogNum, (owned.get(s.catalogNum) || 0) + 1);
  const wanted = new Set(Object.values(state.data.wishlist || {}).map(w => w.catalogNum));
  box.innerHTML = res.length ? res.map(r => {
    const [main] = cat.themePath(r[3]), img = cat.imageUrl(r);
    return `<button class="catrow" data-cat="${esc(r[0])}">
      <span class="thumb">${img ? `<img src="${esc(img)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : `<span class="ph-num">${esc(r[0])}</span>`}</span>
      <span><b>${esc(r[0])} · ${esc(r[1])}</b><span class="meta">${[r[2], main, r[4] ? r[4] + ' pieces' : ''].filter(Boolean).map(esc).join(' · ')}</span></span>
      ${owned.has(r[0]) ? `<span class="tag soft">In collection${owned.get(r[0]) > 1 ? ' ×' + owned.get(r[0]) : ''}</span>` : wanted.has(r[0]) ? '<span class="tag soft">On wishlist</span>' : ''}</button>`;
  }).join('') : '<p class="note">No sets found.</p>';
}
function themeIdFor(label) {
  if (!label) return '';
  const l = list('themes'), hit = l.find(x => x.label.toLowerCase() === label.toLowerCase());
  if (hit) return hit.id;
  const id = newId(label);
  l.push({ id, label }); state.data.listsUpdated = Date.now();
  return id;
}
function applyCatalog(s, row, overwrite) {
  const [main, sub] = cat.themePath(row[3]);
  const set = (k, v) => { if (overwrite || !s[k]) s[k] = v; };
  s.catalogNum = row[0];
  set('number', row[0].replace(/-1$/, ''));
  set('name', row[1]);
  set('year', row[2] ? String(row[2]) : '');
  set('theme', themeIdFor(main));
  s.subtheme = sub;
  s.pieces = row[4] || '';
  s.img = cat.imageUrl(row);
}
const setRow = (id, s) => `<a class="srow" href="#/set/${encodeURIComponent(id)}">${photoBox(s, 'thumb')}
  <span><b>${esc(setTitle(s))}</b><span class="meta">${[labelOf('themes', s.theme), s.year].filter(Boolean).map(esc).join(' · ')}</span></span>
  ${statusTag(s.status)}</a>`;

/* ================= sets list ================= */
function filterSelect(key, listKey, all) {
  return `<select id="flt-${key}" data-flt="${key}" aria-label="${all}"><option value="">${all}</option>
    ${list(listKey).map(x => `<option value="${esc(x.id)}"${ui[key] === x.id ? ' selected' : ''}>${esc(x.label)}</option>`).join('')}
    ${key === 'location' ? `<option value="__none"${ui.location === '__none' ? ' selected' : ''}>No location</option>` : ''}</select>`;
}
// List or grid, chosen in any section and remembered on this device.
let setsView = (() => { try { return localStorage.getItem('bim.setsView') === 'grid' ? 'grid' : 'list'; } catch { return 'list'; } })();
const viewToggle = () => `<span class="seg" role="group" aria-label="View">
  <button data-view="list" aria-pressed="${setsView === 'list'}" title="List">☰ List</button><button data-view="grid" aria-pressed="${setsView === 'grid'}" title="Grid">▦ Grid</button></span>`;

// Copies of the same set: each copy is its own record (own condition, costs, parts); they are numbered by creation.
const copyKey = s => (s.catalogNum || String(s.number || '').trim()).toLowerCase();
function copiesOf(s) {
  const k = copyKey(s); if (!k) return [];
  return Object.entries(sets()).filter(([, x]) => !isSold(x) && copyKey(x) === k).sort((a, b) => (a[1].created || 0) - (b[1].created || 0));
}
function copyLabel(id, s) {
  if (isSold(s)) return '';
  const c = copiesOf(s); if (c.length < 2) return '';
  return `Copy ${c.findIndex(([i]) => i === id) + 1} of ${c.length}`;
}

// A collection of sets shown as list rows or grid cards.
// o.href(id, s), o.meta(s, id): plain-text parts joined by " · ", o.sub(id, s): extra html line, o.right(id, s): html on the right / bottom.
function collection(items, o = {}) {
  const href = o.href || (id => '#/set/' + encodeURIComponent(id));
  const meta = (id, s) => [...(o.meta ? o.meta(s, id) : [labelOf('themes', s.theme), s.year, labelOf('locations', s.location)]), o.copies === false ? '' : copyLabel(id, s)].filter(Boolean).map(esc).join(' · ');
  const right = o.right || ((id, s) => statusTag(s.status));
  const sub = o.links ? (id, s) => (o.sub ? o.sub(id, s) : '') + setLinks(s, true) : o.sub || (() => '');
  if (setsView === 'grid') return `<div class="grid">${items.map(([id, s]) => `<a class="card set" href="${href(id, s)}">
      ${photoBox(s)}
      <span class="in"><span class="num">${esc(s.number || 'No number')}</span><b class="nm">${esc(s.name || 'Untitled')}</b>
      <span class="meta">${meta(id, s) || '&nbsp;'}</span>${sub(id, s)}<span class="tags">${right(id, s)}</span></span></a>`).join('')}</div>`;
  return `<div class="rows setlist">${items.map(([id, s]) => `<a class="srow" href="${href(id, s)}">${photoBox(s, 'thumb')}
      <span><b>${esc(setTitle(s))}</b><span class="meta">${meta(id, s)}</span>${sub(id, s)}</span>
      ${right(id, s)}</a>`).join('')}</div>`;
}

function setsPage() {
  const q = ui.q.trim().toLowerCase();
  const all = ui.status === SOLD ? Object.entries(sets()) : owned();
  const rows = all.filter(([, s]) =>
    (!ui.status || s.status === ui.status) &&
    (!ui.location || (ui.location === '__none' ? !s.location : s.location === ui.location)) &&
    (!ui.box || s.box === ui.box) && (!ui.instructions || s.instructions === ui.instructions) &&
    (!ui.theme || s.theme === ui.theme) &&
    (!q || [s.number, s.catalogNum, s.name, labelOf('themes', s.theme), s.subtheme, s.notes].join(' ').toLowerCase().includes(q))
  ).sort((a, b) => byNumber(a[1], b[1]));
  const anyFilter = ui.q || ui.status || ui.location || ui.box || ui.instructions || ui.theme;
  const missText = (id, s) => { const m = missingOf(s); return (s.missing || []).length ? `<span class="miss${m ? '' : ' ok'}">${m ? m + ' missing' : 'All parts found'}</span>` : ''; };
  const distinct = new Set(all.map(([, s]) => copyKey(s) || Math.random())).size;
  return `<section>
    <div class="head"><h1>My sets <small>${rows.length}${rows.length !== all.length ? ' of ' + all.length : ''}${!anyFilter && distinct < all.length ? ` (${distinct} different)` : ''}</small></h1>
      <span class="row2">${viewToggle()}<a class="btn pri" href="#/add">+ Add a set</a></span></div>
    <div class="filters">
      <input id="flt-q" type="search" data-flt="q" placeholder="Search number, name, theme, notes" value="${esc(ui.q)}" aria-label="Search">
      ${filterSelect('status', 'status', 'Any status')}${filterSelect('location', 'locations', 'Any location')}
      ${filterSelect('theme', 'themes', 'Any theme')}${filterSelect('box', 'box', 'Box: any')}${filterSelect('instructions', 'instructions', 'Instructions: any')}
      ${anyFilter ? '<button id="flt-clear">Clear filters</button>' : ''}
    </div>
    ${!all.length ? `<p class="empty">${state.loaded ? 'No sets yet. Press “Add a set” to create the first one.' : 'Loading…'}</p>`
      : !rows.length ? '<p class="empty">No sets match these filters.</p>'
      : collection(rows, { meta: s => [labelOf('themes', s.theme), s.year, labelOf('locations', s.location), s.box === 'yes' && 'Box', s.instructions === 'yes' && 'Instructions'], sub: missText, links: true })}
  </section>`;
}

/* ================= set detail ================= */
function pick(field, listKey, text, s) {
  const v = s[field] || '';
  if (REQUIRED.includes(field) && !v) text += ' <span class="req">required</span>';
  const known = list(listKey).some(x => x.id === v);
  return `<label>${text}<select id="f-${field}" data-f="${field}"><option value="">—</option>
    ${list(listKey).map(x => `<option value="${esc(x.id)}"${x.id === v ? ' selected' : ''}>${esc(x.label)}</option>`).join('')}
    ${v && !known ? `<option value="${esc(v)}" selected>(removed item)</option>` : ''}</select></label>`;
}
const text = (field, label, s, extra = '') => `<label>${label}<input id="f-${field}" data-f="${field}" value="${esc(s[field])}" ${extra}></label>`;

const fixed = (label, value) => `<label>${label}<input value="${esc(value)}" disabled></label>`;
const dateField = (field, label, s) => `<label>${label}<input type="date" id="f-${field}" data-f="${field}" value="${esc(s[field])}"></label>`;

/* ---- costs, market prices and valuation ---- */
const REGIONS = [['europe', 'Europe'], ['eu', 'European Union'], ['north_america', 'North America'], ['asia', 'Asia'], ['oceania', 'Oceania'], ['', 'Whole world']];
const pricesWhen = () => pricesData()?.updated ? whenText(pricesData().updated) : '';
const blLink = s => `https://www.bricklink.com/v2/catalog/catalogitem.page?S=${encodeURIComponent(val.blNumber(s))}#T=P`;
// Links to the set and part pages on BrickLink and Brickset.
const bsLink = s => `https://brickset.com/sets/${encodeURIComponent(val.blNumber(s))}`;
const blPart = code => `https://www.bricklink.com/v2/catalog/catalogitem.page?P=${encodeURIComponent(code)}`;
const bsPart = code => `https://brickset.com/parts?query=${encodeURIComponent(code)}`;
const extA = (href, label) => `<a class="ext" href="${href}" target="_blank" rel="noopener">${label}</a>`;
// Rows that are links already cannot hold another <a>: these spans open the page instead.
const extS = (href, label) => `<span class="ext" role="link" tabindex="0" data-ext="${href}">${label}</span>`;
const setLinks = (s, nested) => val.blNumber(s) ? `<span class="extl">${(nested ? extS : extA)(blLink(s), 'BrickLink')}${(nested ? extS : extA)(bsLink(s), 'Brickset')}</span>` : '';
const partLinks = code => code ? `<span class="extl">${extA(blPart(code), 'BrickLink')}${extA(bsPart(code), 'Brickset')}</span>` : '<span></span>';
const range = g => !g || !(g.lots || g.qty) ? '<span class="meta">—</span>'
  : `<b>${money(g.qavg || g.avg)}</b><span class="meta">${money(g.min)} – ${money(g.max)}</span>`;
function marketTable(s) {
  const e = val.priceEntry(pricesData(), s);
  if (!val.blNumber(s)) return '<p class="note">Add the set number to get market prices.</p>';
  if (!e) return `<p class="note">No market prices yet. ${pricesData() ? 'They are fetched in the next weekly update (Mondays).' : 'The price updater is not set up yet (Settings → Prices).'}</p>`;
  if (e.error && !e.stock) return `<p class="note">BrickLink has no price guide for ${esc(val.blNumber(s))}.</p>`;
  const rrp = val.retailOf(e);
  return `<table class="mkt">
    <tr><th></th><th>For sale now<span class="meta">avg · min – max</span></th><th>Sold, last 6 months<span class="meta">avg · min – max</span></th></tr>
    ${[['N', 'New'], ['U', 'Used']].map(([c, l]) => `<tr><th>${l}</th>
      <td>${range(e.stock?.[c])}${e.stock?.[c]?.lots ? `<span class="meta">${e.stock[c].lots} for sale</span>` : ''}</td>
      <td>${range(e.sold?.[c])}${e.sold?.[c]?.qty ? `<span class="meta">${e.sold[c].qty} sold</span>` : ''}</td></tr>`).join('')}
  </table>
  <p class="note">BrickLink price guide${pricesData()?.region ? ' · ' + esc(REGIONS.find(r => r[0] === pricesData().region)?.[1] || pricesData().region) : ''}${pricesWhen() ? ' · updated ' + esc(pricesWhen()) : ''}${rrp ? ' · original retail price ' + money(rrp) : ''}
    · <a href="${blLink(s)}" target="_blank" rel="noopener">Open on BrickLink</a></p>`;
}
function costBlock(s) {
  const extra = [...(s.costs || [])].sort((a, b) => String(b.date).localeCompare(String(a.date)));
  return `<h2>Costs <small>${money(totalCostOf(s))} in total</small></h2>
    <table class="pl">
      <tr><td>Purchase price${UNPAID.includes(s.acquisition) ? ' (' + esc(labelOf('acquisition', s.acquisition)) + ')' : ''}</td><td>${money(paidOf(s))}</td></tr>
      <tr><td>Restorations</td><td>${money(restCostOf(s))}</td></tr>
      ${extra.map(c => `<tr><td>${esc(labelOf('costTypes', c.type) || 'Cost')}${c.date ? ' · ' + fmtDate(c.date) : ''}${c.note ? '<span class="meta">' + esc(c.note) + '</span>' : ''}</td>
        <td>${money(num(c.amount))} <button class="x small" data-cost-del="${esc(c.id)}" aria-label="Delete cost">✕</button></td></tr>`).join('')}
      <tr class="sum"><td>Total cost</td><td>${money(totalCostOf(s))}</td></tr>
    </table>
    <form class="addbox" id="add-cost">
      <div class="f3"><label>Cost<select id="c-type">${list('costTypes').map(x => `<option value="${esc(x.id)}">${esc(x.label)}</option>`).join('')}</select></label>
      <label>Amount (€)<input id="c-amount" inputmode="decimal" required></label>
      <label>Date<input id="c-date" type="date" value="${today()}"></label></div>
      <label>Note<input id="c-note" placeholder="e.g. 12 parts from BrickLink"></label>
      <button class="pri">Add cost</button>
    </form>`;
}
function valueBlock(s) {
  const est = estimateOf(s), cost = totalCostOf(s);
  const gain = est ? est.value - cost : 0;
  return `<h2>Value</h2>
    ${marketTable(s)}
    ${est ? `<table class="pl">
      ${est.manual ? '' : `<tr><td>Market price <span class="meta">${esc(est.how)}</span></td><td>${money(est.base)}</td></tr>
        ${est.adjust.map(([l, p]) => `<tr><td>${esc(l)}</td><td class="neg">−${esc(String(p).replace('.', ','))}%</td></tr>`).join('')}`}
      <tr class="sum"><td>Estimated value${est.manual ? ' <span class="meta">your own valuation</span>' : ''}</td><td>${money(est.value)}</td></tr>
      ${cost ? `<tr><td>Compared with what it cost</td><td class="${gain >= 0 ? 'pos' : 'neg'}">${signed(gain)}</td></tr>` : ''}
    </table>` : '<p class="note">No estimate yet: there are no market prices for this set. You can enter your own valuation.</p>'}
    <div class="f2">${text('manualValue', 'My valuation (€, replaces the estimate)', s, 'inputmode="decimal" placeholder="Leave empty to use the estimate"')}<span></span></div>
    <p class="note">How the estimate works: the used market price (new if sealed), lowered for a missing box or instructions, the parts condition and missing parts. Adjust the percentages in <a href="#/settings">Settings</a>.</p>`;
}

// What the "Parts & work" tab shows for each status:
// 'edit' (full lists and forms), 'history' (closed, read only), 'start' (a button to start a restoration), 'none'.
// Statuses added in Settings get everything, as before.
function workMode(s) {
  const m = missingOf(s), hasRest = (s.restorations || []).length > 0;
  switch (s.status) {
    case SEALED: return { parts: 'none', rest: 'none' };
    case SOLD: return { parts: 'none', rest: 'history' };
    case COMPLETE: return { parts: 'history', rest: 'history' };
    case FOR_SALE: return { parts: m ? 'edit' : 'history', rest: 'history' };
    case RESTORING: return { parts: 'edit', rest: 'edit' };
    case INCOMPLETE: return { parts: 'edit', rest: hasRest ? 'edit' : 'start' };
    case TO_CHECK: return { parts: 'edit', rest: 'start' };
    default: return { parts: 'edit', rest: 'edit' };
  }
}

// The open tab of the set page: remembered between sets, "Parts & work" first for a set in restoration.
let setTab = { id: null, tab: null };
const SET_TABS = [['condition', 'Condition'], ['work', 'Parts & work'], ['money', 'Money'], ['details', 'Details']];

function setPage(id) {
  const s = sets()[id];
  if (!s) return `<p class="empty">${state.loaded ? 'This set does not exist (it may have been deleted).' : 'Loading…'}</p><p><a href="#/sets">Back to my sets</a></p>`;
  const sealed = isSealed(s), sold = isSold(s), forSale = s.status === FOR_SALE;
  const parts = s.missing || [], m = missingOf(s);
  const rest = [...(s.restorations || [])].sort((a, b) => String(b.date).localeCompare(String(a.date)));
  const restCost = restCostOf(s);
  const profit = profitOf(s);
  const wm = workMode(s);

  /* ---- parts & work ---- */
  const partRow = (p, edit) => { const done = (+p.have || 0) >= (+p.need || 0); return `<div class="prow${done ? ' done' : ''}">
          <span class="pn"><b>${esc(p.code || '—')}</b> ${esc(p.color)}${p.desc ? ' — ' + esc(p.desc) : ''}${p.code ? '<br>' + partLinks(p.code) : ''}</span>
          <span class="qty">${edit ? `<button id="pm-${esc(p.id)}" data-part="${esc(p.id)}" data-d="-1" aria-label="One fewer found">−</button>` : ''}
          <span>${+p.have || 0}/${+p.need || 0}</span>
          ${edit ? `<button id="pp-${esc(p.id)}" data-part="${esc(p.id)}" data-d="1" aria-label="One more found">+</button>
          <button class="x" data-part-del="${esc(p.id)}" aria-label="Delete row">✕</button>` : ''}</span></div>`; };
  const restRow = (r, edit) => `<div class="rlog"><span><b>${esc(labelOf('restoreTypes', r.type) || 'Work')}</b> · ${fmtDate(r.date)}${r.cost ? ' · ' + money(num(r.cost)) : ''}${r.note ? '<br>' + esc(r.note) : ''}</span>
          ${edit ? `<button class="x" data-rest-del="${esc(r.id)}" aria-label="Delete entry">✕</button>` : ''}</div>`;

  const partsEdit = `
        <h2>Missing parts <small>${parts.length ? (m ? m + ' to find' : 'all found') : ''}</small></h2>
        ${parts.map(p => partRow(p, true)).join('') || '<p class="note">No missing parts recorded.</p>'}
        <form class="addbox" id="add-part">
          <div class="f3"><label>Part number<input id="p-code" placeholder="e.g. 3001" autocapitalize="off"></label>
          <label>Colour<input id="p-color" placeholder="e.g. Red"></label>
          <label>Qty<input id="p-need" type="number" min="1" value="1" inputmode="numeric"></label></div>
          <label>Description (optional)<input id="p-desc" placeholder="e.g. Brick 2×4"></label>
          <button class="pri">Add missing part</button>
        </form>
        <p class="note">Use + and − to record how many you have found; the row is crossed out when complete.</p>`;
  const restEdit = `
        <h2>Restoration log <small>${restCost ? money(restCost) + ' spent' : ''}</small></h2>
        ${rest.map(r => restRow(r, true)).join('') || '<p class="note">No work recorded yet.</p>'}
        <form class="addbox" id="add-rest">
          <div class="f3"><label>Work<select id="r-type">${list('restoreTypes').map(x => `<option value="${esc(x.id)}">${esc(x.label)}</option>`).join('')}</select></label>
          <label>Date<input id="r-date" type="date" value="${today()}"></label>
          <label>Cost (€)<input id="r-cost" inputmode="decimal"></label></div>
          <label>Note<input id="r-note" placeholder="e.g. Washed in lukewarm water, air dried"></label>
          <button class="pri">Add to log</button>
        </form>`;
  const restStart = `
        <h2>Restoration</h2>
        <p class="note">No restoration in progress.</p>
        <button id="start-rest">Start a restoration</button>`;
  // Closed, read-only history of what is not in use for this status.
  const histParts = wm.parts === 'history' && parts.length, histRest = (wm.rest === 'history' || wm.rest === 'start') && rest.length;
  const found = parts.reduce((a, p) => a + Math.min(+p.have || 0, +p.need || 0), 0);
  const history = histParts || histRest ? `
        <details class="hist"><summary>History: ${[histRest && `${rest.length} restoration ${rest.length === 1 ? 'entry' : 'entries'}${restCost ? ' (' + money(restCost) + ')' : ''}`,
          histParts && `${found} ${found === 1 ? 'part' : 'parts'} found`].filter(Boolean).join(', ')}</summary>
          ${histRest ? `<h3>Restoration log</h3>${rest.map(r => restRow(r, false)).join('')}` : ''}
          ${histParts ? `<h3>Missing parts</h3>${parts.map(p => partRow(p, false)).join('')}` : ''}
          <p class="note">Kept for reference. Change the status to edit them again.</p>
        </details>` : '';
  const workHtml = (wm.parts === 'edit' ? partsEdit : '') + (wm.rest === 'edit' ? restEdit : wm.rest === 'start' ? restStart : '') + history;

  /* ---- money ---- */
  const saleBlock = sold ? `
        <h2>Sale</h2>
        <div class="f2">${text('salePrice', 'Sale price (€)', s, 'inputmode="decimal"')}${dateField('saleDate', 'Sale date', s)}</div>
        ${text('soldTo', 'Sold to / where', s, 'placeholder="e.g. eBay, a friend"')}
        <table class="pl">
          <tr><td>Total cost <span class="meta">purchase, restorations and other costs (below)</span></td><td>${money(totalCostOf(s))}</td></tr>
          <tr><td>Sale price</td><td>${money(num(s.salePrice))}</td></tr>
          <tr class="sum"><td>Profit</td><td class="${profit >= 0 ? 'pos' : 'neg'}">${signed(profit)}</td></tr>
        </table>`
    : forSale ? `
        <h2>For sale</h2>
        <div class="f2">${text('askingPrice', 'Asking price (€)', s, 'inputmode="decimal"')}<label>Cost so far<input value="${esc(money(totalCostOf(s)))}" disabled></label></div>` : '';
  const moneyHtml = `<div class="cols">
      <div class="col">
        ${saleBlock}
        <h2>Acquisition</h2>
        ${s.fromWish ? `<p class="fromwish">★ From your wishlist${s.fromWish.added ? ' · added ' + fmtDate(s.fromWish.added) : ''}${num(s.fromWish.maxPrice) ? ' · max price ' + money(num(s.fromWish.maxPrice)) : ''}${wishDiff(s)}</p>` : ''}
        <div class="f2">${pick('acquisition', 'acquisition', 'How acquired', s)}${UNPAID.includes(s.acquisition) ? fixed('Price paid', 'None') : text('price', 'Price paid (€)', s, 'inputmode="decimal"')}</div>
        <div class="f2">${text('acquiredFrom', 'From / where', s, 'placeholder="Shop, fair, or who gave it"')}${dateField('acquiredDate', 'Date acquired', s)}</div>
        ${costBlock(s)}
      </div>
      <div class="col">${sold ? '' : valueBlock(s)}</div>
    </div>`;

  /* ---- condition ---- */
  const conditionHtml = `<div class="cols">
      <div class="col">
        <h2>Condition</h2>
        <div class="f2">${sealed ? fixed('Physical state', 'Sealed in box') : pick('physical', 'physical', 'Physical state', s)}${sealed ? fixed('Parts condition', 'New, in bags') : pick('condition', 'condition', 'Parts condition', s)}</div>
        <div class="f2">${sealed ? fixed('Stickers', labelOf('stickers', 'unapplied') || 'Not applied') : pick('stickers', 'stickers', 'Stickers', s)}<span></span></div>
        <h2>Box &amp; instructions</h2>
        <div class="f2">${sealed ? fixed('Box', labelOf('box', 'yes') || 'Yes') : pick('box', 'box', 'Box', s)}${pick('boxCond', 'paperCondition', 'Box condition', s)}</div>
        <div class="f2">${sealed ? fixed('Instructions', labelOf('instructions', 'yes') || 'Yes') : pick('instructions', 'instructions', 'Instructions', s)}${sealed ? fixed('Instructions condition', 'Inside the box') : pick('instrCond', 'paperCondition', 'Instructions condition', s)}</div>
        ${sealed ? '<p class="note">Some fields are fixed because the set is sealed.</p>' : ''}
      </div>
      <div class="col">
        <h2>Notes</h2>
        <textarea id="f-notes" data-f="notes" rows="8" aria-label="Notes">${esc(s.notes)}</textarea>
      </div>
    </div>`;

  /* ---- details ---- */
  const detailsHtml = `<div class="cols">
      <div class="col">
        ${photoBox(s, 'ph big')}
        <div class="row2"><label class="filebtn">${s.photo ? 'Change photo' : 'Add photo'}<input type="file" id="f-photo" accept="image/*"></label>
        ${s.photo ? '<button id="photo-del">Remove photo</button>' : ''}</div>
      </div>
      <div class="col">
        <h2>Set</h2>
        <p class="catinfo">${s.catalogNum
          ? `Catalog: <a href="https://rebrickable.com/sets/${encodeURIComponent(s.catalogNum)}/" target="_blank" rel="noopener">${esc(s.catalogNum)} on Rebrickable</a>${s.subtheme ? ` · Subtheme: ${esc(s.subtheme)}` : ''}`
          : 'Not linked to the catalog.'}
          <a href="#/add/${encodeURIComponent(id)}">${s.catalogNum ? 'Change' : 'Find in catalog'}</a></p>
        <div class="f2">${text('number', 'Set number', s, 'inputmode="numeric" placeholder="e.g. 6080"')}${text('year', 'Year', s, 'inputmode="numeric"')}</div>
        ${text('name', 'Name', s)}
        <div class="f2">${text('pieces', 'Pieces', s, 'inputmode="numeric"')}${pick('theme', 'themes', 'Theme', s)}</div>
        ${(() => {
          const c = sold ? [] : copiesOf(s);
          const others = c.filter(([i]) => i !== id);
          return `<div class="copies">${c.length > 1 ? `<b>${esc(copyLabel(id, s))}</b> · Other ${others.length === 1 ? 'copy' : 'copies'}:
            ${others.map(([i, x]) => `<a href="#/set/${encodeURIComponent(i)}">${esc(copyLabel(i, x))}${x.status ? ' (' + esc(labelOf('status', x.status)) + ')' : ''}</a>`).join(', ')}` : ''}
            ${copyKey(s) ? '<button id="add-copy" class="linkbtn">+ Add another copy of this set</button>' : ''}</div>`;
        })()}
        ${historyBlock(s)}
        <div class="danger"><button class="x" id="set-del">Delete this set</button></div>
      </div>
    </div>`;

  /* ---- tabs ---- */
  const tabs = SET_TABS.filter(([k]) => k !== 'work' || workHtml);
  if (setTab.id !== id) setTab = { id, tab: s.status === RESTORING && workHtml ? 'work' : localStorage.getItem('bim.setTab') || 'condition' };
  if (!tabs.some(([k]) => k === setTab.tab)) setTab.tab = 'condition';
  const body = { condition: conditionHtml, work: workHtml, money: moneyHtml, details: detailsHtml }[setTab.tab];

  /* ---- summary ---- */
  const est = sold ? null : estimateOf(s);
  const facts = sold
    ? [`Sold ${s.saleDate ? fmtDate(s.saleDate) : ''} for ${money(num(s.salePrice))}`, `<span class="${profit >= 0 ? 'pos' : 'neg'}">${signed(profit)}</span>`]
    : [s.acquiredDate ? `In collection since ${fmtDate(s.acquiredDate)}` : '', `Cost ${money(totalCostOf(s))}`, est ? `Value ${money(est.value)}` : 'No valuation',
       m ? `<span class="neg">${m} ${m === 1 ? 'part' : 'parts'} missing</span>` : '',
       s.status === RESTORING && rest.length ? `${rest.length} restoration ${rest.length === 1 ? 'entry' : 'entries'}` : '',
       forSale && num(s.askingPrice) ? `Asking ${money(num(s.askingPrice))}` : ''];

  return `<section class="detail" data-set="${esc(id)}">
    <div class="sticktop">
      <div class="head sticky"><a href="${sold ? '#/sold' : '#/sets'}" class="back">← <span>${sold ? 'Sold' : 'My sets'}</span></a><h1>${esc(setTitle(s))}</h1>${copyLabel(id, s) ? `<span class="tag soft">${esc(copyLabel(id, s))}</span>` : ''}${statusTag(s.status)}</div>
      <div class="tabs" role="tablist">${tabs.map(([k, l]) => `<button role="tab" data-tab="${k}" aria-selected="${k === setTab.tab}">${l}${k === 'work' && m ? ` <span class="badge">${m}</span>` : ''}</button>`).join('')}</div>
    </div>
    <div class="sumcard">
      ${photoBox(s, 'ph sum')}
      <div class="sumf">
        <div class="f2">${pick('status', 'status', 'Collection status', s)}${sold ? '<span></span>' : pick('location', 'locations', 'Storage location', s)}</div>
        <p class="sumline">${facts.filter(Boolean).join(' · ')}</p>
        ${val.blNumber(s) ? `<p class="extrow">Open on ${setLinks(s)}${s.catalogNum ? extA(`https://rebrickable.com/sets/${encodeURIComponent(s.catalogNum)}/`, 'Rebrickable') : ''}</p>` : ''}
      </div>
    </div>
    <div class="tabbody" role="tabpanel">${body}</div>
    <p class="note">Changes are saved automatically.</p>
  </section>`;
}

/* ================= sold ================= */
let soldYear = '';
function soldPage() {
  const all = Object.entries(sets());
  const sold = all.filter(([, s]) => isSold(s));
  const forSale = all.filter(([, s]) => s.status === FOR_SALE).sort((a, b) => byNumber(a[1], b[1]));
  const years = [...new Set(sold.map(([, s]) => String(s.saleDate || '').slice(0, 4)).filter(Boolean))].sort().reverse();
  const rows = sold.filter(([, s]) => !soldYear || String(s.saleDate || '').startsWith(soldYear))
    .sort((a, b) => String(b[1].saleDate || '').localeCompare(String(a[1].saleDate || '')));
  const revenue = rows.reduce((a, [, s]) => a + num(s.salePrice), 0);
  const profit = rows.reduce((a, [, s]) => a + profitOf(s), 0);
  return `<section>
    <div class="head"><h1>Sold</h1><span class="row2">
      ${years.length ? `<select id="sold-year" aria-label="Year"><option value="">All years</option>${years.map(y => `<option${y === soldYear ? ' selected' : ''}>${y}</option>`).join('')}</select>` : ''}${viewToggle()}</span></div>
    <div class="stats three">
      <div class="stat"><b>${rows.length}</b><span>sets sold</span></div>
      <div class="stat"><b>${money(revenue)}</b><span>revenue</span></div>
      <div class="stat ${profit >= 0 ? 'good' : 'hot'}"><b>${signed(profit)}</b><span>profit</span></div>
    </div>
    ${rows.length ? collection(rows, {
        meta: s => [s.saleDate ? 'Sold ' + fmtDate(s.saleDate) : 'Sale date not set', s.soldTo],
        right: (id, s) => { const p = profitOf(s); return `<span class="money"><b>${money(num(s.salePrice))}</b><span class="${p >= 0 ? 'pos' : 'neg'}">${signed(p)}</span></span>`; } })
      : '<p class="note">No sets sold yet. Set a set’s status to Sold to record the sale.</p>'}
    <h2>For sale <small>${forSale.length || ''}</small></h2>
    ${forSale.length ? collection(forSale, {
        meta: s => ['Cost so far ' + money(totalCostOf(s))],
        right: (id, s) => `<span class="money"><b>${s.askingPrice ? esc(money(num(s.askingPrice))) : '—'}</b><span class="meta">asking</span></span>` })
      : '<p class="note">Nothing for sale. Use the “For sale” status for sets you are selling.</p>'}
  </section>`;
}

/* ================= value ================= */
let valueSort = 'value';
let valueEdit = false;
function priceStatusNote() {
  return pricesData() ? `Market prices updated ${esc(pricesWhen())}.`
    : 'Market prices are not set up yet: see <a href="#/settings">Settings → Prices</a>. Until then only your own valuations are used.';
}
function valuePage() {
  const rows = owned().map(([id, s]) => { const e = estimateOf(s), c = totalCostOf(s); return { id, s, e, c, v: e?.value || 0, g: e ? e.value - c : 0 }; });
  const valued = rows.filter(r => r.e);
  const cost = rows.reduce((a, r) => a + r.c, 0), worth = valued.reduce((a, r) => a + r.v, 0);
  const costValued = valued.reduce((a, r) => a + r.c, 0);
  const sorters = { value: (a, b) => b.v - a.v, gain: (a, b) => b.g - a.g, loss: (a, b) => a.g - b.g, cost: (a, b) => b.c - a.c, number: (a, b) => byNumber(a.s, b.s) };
  // While entering values the order stays by set number, so rows do not jump around.
  rows.sort(valueEdit ? (a, b) => byNumber(a.s, b.s) : (a, b) => (!!b.e - !!a.e) || sorters[valueSort](a, b));
  return `<section>
    <div class="head"><h1>Value</h1><span class="row2">
      ${valueEdit ? '' : `<select id="val-sort" aria-label="Sort">${[['value', 'Highest value'], ['gain', 'Biggest gain'], ['loss', 'Biggest loss'], ['cost', 'Highest cost'], ['number', 'Set number']]
        .map(([k, l]) => `<option value="${k}"${k === valueSort ? ' selected' : ''}>${l}</option>`).join('')}</select>${viewToggle()}`}
      <button id="val-edit" class="${valueEdit ? 'pri' : ''}">${valueEdit ? 'Done' : 'Enter values'}</button></span></div>
    <div class="stats">
      <div class="stat"><b>${money(cost)}</b><span>total cost</span></div>
      <div class="stat"><b>${money(worth)}</b><span>estimated value</span></div>
      <div class="stat ${worth - costValued >= 0 ? 'good' : 'hot'}"><b>${signed(worth - costValued)}</b><span>value − cost of valued sets</span></div>
      <div class="stat"><b>${valued.length}/${rows.length}</b><span>sets valued</span></div>
    </div>
    <p class="note">${priceStatusNote()}</p>
    ${valueEdit && rows.length ? `<p class="note">Open BrickLink for each set, look at the price guide (last 6 months sales or current offers) and type your value. Leave empty to use the automatic estimate. Values are saved as you go.</p>
    <div class="setlist mvlist">${rows.map(({ id, s, e }) => `<div class="mvrow">
      <span class="thumb">${s.image ? `<img src="${esc(s.image)}" alt="" loading="lazy">` : ''}</span>
      <span class="mvt"><b>${esc(s.number || '')} ${esc(s.name || '')}</b><small>${esc([labelOf('status', s.status), copyLabel(id, s)].filter(Boolean).join(' · '))}</small></span>
      ${setLinks(s) || '<span></span>'}
      <span class="unit"><input data-mv="${id}" inputmode="decimal" aria-label="Value of ${esc(s.number || s.name || 'set')}" value="${esc(s.manualValue ?? '')}" placeholder="${e && !e.manual ? Math.round(e.value) : '€'}"></span>
    </div>`).join('')}</div>`
    : rows.length ? (() => { const by = new Map(rows.map(r => [r.id, r])); return collection(rows.map(r => [r.id, r.s]), {
        meta: (s, id) => { const r = by.get(id); return ['Cost ' + money(r.c), r.e ? (r.e.manual ? 'your valuation' : r.e.retail ? 'retail price' : 'market estimate') : 'no estimate']; },
        right: id => { const { e, g } = by.get(id); return `<span class="money"><b>${e ? money(e.value) : '—'}</b>${e ? `<span class="${g >= 0 ? 'pos' : 'neg'}">${signed(g)}</span>` : ''}</span>`; } }); })()
      : '<p class="empty">No sets in the collection yet.</p>'}
  </section>`;
}

/* ================= analytics (beta) ================= */
// A horizontal bar list: one measure, one colour, values written next to each bar.
function bars(rows, fmt = v => String(v)) {
  const max = Math.max(...rows.map(r => r[1]), 0);
  if (!rows.length || !max) return '<p class="note">No data yet.</p>';
  return `<div class="bars">${rows.map(([label, v, href]) => {
    const w = Math.max(v > 0 ? 1.5 : 0, v / max * 100);
    const lab = href ? `<a href="${href}">${esc(label)}</a>` : esc(label);
    return `<div class="bar" title="${esc(label)}: ${esc(fmt(v))}"><span class="bl">${lab}</span>
      <span class="bt"><span class="bf" style="width:${w.toFixed(1)}%"></span></span><span class="bv">${esc(fmt(v))}</span></div>`;
  }).join('')}</div>`;
}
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

function analyticsPage() {
  const own = owned(), all = Object.entries(sets()), soldSets = all.filter(([, s]) => isSold(s));
  const n = own.length;
  const pieces = own.reduce((a, [, s]) => a + (parseInt(s.pieces) || 0), 0);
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
  const byDecade = grouped(own.map(([, s]) => [/^\d{4}$/.test(s.year || '') ? s.year.slice(0, 3) + '0s' : 'Unknown', 1]), 99)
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
          ${tile(money(wish.reduce((a, w) => a + num(w.offer), 0)), 'offered prices')}
          ${tile(fromWish, 'bought from it')}
        </div></div>
    </div>
  </section>`;
}

/* ================= wishlist ================= */
function wishlistPage() {
  const items = Object.entries(state.data.wishlist || {}).sort((a, b) => (b[1].created || 0) - (a[1].created || 0));
  return `<section>
    <div class="head"><h1>Wishlist <small>${items.length || ''}</small></h1><span class="row2">${viewToggle()}<a class="btn pri" href="#/wishadd">+ Add a set</a></span></div>
    <p class="note">Sets you want to buy. Open one to enter the price you are offered and compare it with the market. ${priceStatusNote()}</p>
    ${items.length ? collection(items, {
        href: id => '#/wish/' + encodeURIComponent(id), copies: false,
        meta: w => [w.year, w.theme, w.cond === 'N' ? 'New' : 'Used', num(w.offer) ? 'offered ' + money(num(w.offer)) : '', ownedCount(w) ? `you own ${ownedCount(w)}` : ''],
        right: (id, w) => wishVerdict(w) })
      : '<p class="empty">The wishlist is empty.</p>'}
    ${(() => {
      const bought = Object.entries(sets()).filter(([, s]) => s.fromWish)
        .sort((a, b) => String(b[1].acquiredDate || '').localeCompare(String(a[1].acquiredDate || '')));
      if (!bought.length) return '';
      const paid = bought.reduce((a, [, s]) => a + paidOf(s), 0);
      return `<h2>Bought from the wishlist <small>${bought.length} · ${money(paid)} paid</small></h2>
      ${collection(bought, { copies: false,
        meta: s => [s.acquiredDate ? 'bought ' + fmtDate(s.acquiredDate) : '', UNPAID.includes(s.acquisition) ? labelOf('acquisition', s.acquisition) : 'paid ' + money(paidOf(s)), num(s.fromWish.maxPrice) ? 'max ' + money(num(s.fromWish.maxPrice)) : '', isSold(s) ? 'since sold' : ''],
        right: (id, s) => statusTag(s.status) })}`;
    })()}
  </section>`;
}
// Paid compared with the maximum price set on the wishlist.
function wishDiff(s) {
  const max = num(s.fromWish?.maxPrice); if (!max || UNPAID.includes(s.acquisition) || !num(s.price)) return '';
  const d = paidOf(s) - max;
  return d <= 0 ? ` · <span class="pos">${money(-d)} under your max</span>` : ` · <span class="neg">${money(d)} over your max</span>`;
}
const ownedCount = w => Object.values(sets()).filter(s => !isSold(s) && copyKey(s) === copyKey(w)).length;
function wishVerdict(w) {
  const cmp = val.versusMarket(w.offer, val.priceEntry(pricesData(), w), w.cond === 'N' ? 'N' : 'U');
  return cmp ? `<span class="tag ${cmp.pct <= 0 ? 'good' : 'bad'}">${cmp.pct <= 0 ? '−' : '+'}${Math.abs(Math.round(cmp.pct))}% vs market</span>` : '';
}
function wishPage(id) {
  const w = state.data.wishlist?.[id];
  if (!w) return `<p class="empty">${state.loaded ? 'This wishlist item does not exist.' : 'Loading…'}</p><p><a href="#/wishlist">Back to the wishlist</a></p>`;
  return `<section>
    <div class="head sticky"><a href="#/wishlist" class="back">← <span>Wishlist</span></a><h1>${esc(setTitle(w))}</h1>${wishVerdict(w)}</div>
    ${wishCard(id, w)}
  </section>`;
}
function wishCard(id, w) {
  const cond = w.cond === 'N' ? 'N' : 'U';
  const e = val.priceEntry(pricesData(), w);
  const cmp = val.versusMarket(w.offer, e, cond);
  const base = val.marketBase(e, cond);
  const stock = e?.stock?.[cond];
  const over = num(w.maxPrice) && num(w.offer) > num(w.maxPrice);
  const f = (k, label, extra = '') => `<label>${label}<input id="w-${k}-${esc(id)}" data-w="${k}" data-id="${esc(id)}" value="${esc(w[k])}" ${extra}></label>`;
  return `<div class="card wish">
    <div class="wtop">${photoBox(w, 'thumb')}
      <span><b>${esc(setTitle(w))}</b><span class="meta">${[w.year, w.theme, w.pieces ? w.pieces + ' pieces' : ''].filter(Boolean).map(esc).join(' · ')}
        · <a href="${blLink(w)}" target="_blank" rel="noopener">BrickLink</a></span></span>
      ${cmp ? `<span class="tag ${cmp.pct <= 0 ? 'good' : 'bad'}">${cmp.pct <= 0 ? '−' : '+'}${Math.abs(Math.round(cmp.pct))}% vs market</span>` : ''}</div>
    <p class="wmkt">${base ? `Market (${cond === 'N' ? 'new' : 'used'}): <b>${money(base.price)}</b> <span class="meta">${esc(base.how)}</span>` : '<span class="meta">No market prices yet for this set.</span>'}
      ${stock?.lots ? `<span class="meta">For sale now: ${money(stock.min)} – ${money(stock.max)}</span>` : ''}</p>
    <div class="f4">
      <label>Condition<select id="w-cond-${esc(id)}" data-w="cond" data-id="${esc(id)}"><option value="U"${cond === 'U' ? ' selected' : ''}>Used</option><option value="N"${cond === 'N' ? ' selected' : ''}>New / sealed</option></select></label>
      ${f('offer', 'Price offered (€)', 'inputmode="decimal"')}${f('maxPrice', 'Max I would pay (€)', 'inputmode="decimal"')}${f('seller', 'Seller / where', 'placeholder="e.g. fair, Vinted"')}
    </div>
    ${over ? '<p class="err">The offer is above your maximum.</p>' : ''}
    ${ownedCount(w) ? `<p class="note">You already own ${ownedCount(w)} ${ownedCount(w) === 1 ? 'copy' : 'copies'} of this set.</p>` : ''}
    ${f('note', 'Note')}
    <div class="row2"><button class="pri" data-wish-buy="${esc(id)}">Bought it</button><button class="x" data-wish-del="${esc(id)}">Remove</button></div>
  </div>`;
}

/* ================= parts to find ================= */
function shopping() {
  const map = new Map();
  for (const [id, s] of Object.entries(sets())) for (const p of (isSealed(s) || isSold(s) ? [] : s.missing || [])) {
    const q = (+p.need || 0) - (+p.have || 0); if (q <= 0) continue;
    const k = (p.code || '').trim().toLowerCase() + '|' + (p.color || '').trim().toLowerCase();
    const e = map.get(k) || { code: p.code, color: p.color, desc: p.desc, q: 0, sets: [] };
    e.q += q; e.desc ||= p.desc; e.sets.push([id, s.number || s.name || 'Untitled']); map.set(k, e);
  }
  return [...map.values()].sort((a, b) => String(a.code || '').localeCompare(String(b.code || ''), undefined, { numeric: true }));
}
function partsPage() {
  const l = shopping(), total = l.reduce((a, e) => a + e.q, 0);
  return `<section>
    <div class="head"><h1>Parts to find <small>${total ? total + ' pieces, ' + l.length + ' different' : ''}</small></h1>${l.length ? '<button id="copy-parts">Copy list</button>' : ''}</div>
    ${l.length ? `<p class="note">Identical parts needed by different sets are added together.</p>
      <div class="plist">${l.map(e => `<div class="prow shop"><span class="q">${e.q}×</span>
      <span class="pn"><b>${esc(e.code || 'No number')}</b> ${esc(e.color)}${e.desc ? ' — ' + esc(e.desc) : ''}<br>
      <span class="meta">For: ${e.sets.map(([id, n]) => `<a href="#/set/${encodeURIComponent(id)}">${esc(n)}</a>`).join(', ')}</span></span>
      ${partLinks(e.code)}</div>`).join('')}</div>`
    : '<p class="empty">Nothing to find. Missing parts you record in a set appear here.</p>'}
  </section>`;
}

/* ================= restorations ================= */
function restorationsPage() {
  const ongoing = Object.entries(sets()).filter(([, s]) => s.status === 'restoring').sort((a, b) => byNumber(a[1], b[1]));
  const log = Object.entries(sets()).flatMap(([id, s]) => (s.restorations || []).map(r => ({ ...r, setId: id, set: s })))
    .sort((a, b) => String(b.date).localeCompare(String(a.date)));
  const cost = log.reduce((a, r) => a + num(r.cost), 0);
  const restLabel = labelOf('status', 'restoring') || 'In restoration';
  return `<section>
    <div class="head"><h1>Restorations</h1>${viewToggle()}</div>
    <h2>${esc(restLabel)} <small>${ongoing.length}</small></h2>
    ${ongoing.length ? collection(ongoing, { links: true })
      : `<p class="note">No set has the status “${esc(restLabel)}”.</p>`}
    <h2>All work <small>${log.length ? log.length + ' entries' + (cost ? ', ' + money(cost) : '') : ''}</small></h2>
    ${log.length ? log.slice(0, 100).map(r => `<div class="rlog"><span><b>${esc(labelOf('restoreTypes', r.type) || 'Work')}</b> · ${fmtDate(r.date)}${r.cost ? ' · ' + money(num(r.cost)) : ''}
      <br><a href="#/set/${encodeURIComponent(r.setId)}">${esc(setTitle(r.set))}</a>${r.note ? ' — ' + esc(r.note) : ''}${setLinks(r.set)}</span></div>`).join('')
      : '<p class="note">Work you add to a set’s restoration log appears here.</p>'}
  </section>`;
}

/* ================= storage locations ================= */
function locationsPage() {
  const all = owned();
  const groups = [...list('locations').map(l => [l.id, l.label]), ['', 'No location']]
    .map(([lid, name]) => [lid, name, all.filter(([, s]) => (s.location || '') === lid || (!lid && s.location && !list('locations').some(l => l.id === s.location))).sort((a, b) => byNumber(a[1], b[1]))])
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

/* ================= settings ================= */
function usage(listKey, id) {
  if (listKey === 'restoreTypes') return Object.values(sets()).reduce((a, s) => a + (s.restorations || []).filter(r => r.type === id).length, 0);
  if (listKey === 'costTypes') return Object.values(sets()).reduce((a, s) => a + (s.costs || []).filter(r => r.type === id).length, 0);
  const f = store.LIST_FIELDS[listKey] || [];
  return Object.values(sets()).filter(s => f.some(k => s[k] === id)).length;
}
// How the editable lists are grouped in Settings.
const LIST_GROUPS = [
  ['Status', ['status', 'physical', 'condition']],
  ['Box & instructions', ['box', 'instructions', 'paperCondition', 'stickers']],
  ['Acquisition', ['acquisition']],
  ['Storage', ['locations']],
  ['Restoration', ['restoreTypes']],
  ['Costs', ['costTypes']],
  ['Catalog', ['themes']],
];
const getPath = p => p.split('.').reduce((o, k) => o?.[k], settings());
function setPath(p, v) {
  const ks = p.split('.'), last = ks.pop();
  ks.reduce((o, k) => (o[k] ??= {}), settings())[last] = v;
}
const sel = (path, options, label) => `<label>${label}<select id="st-${path.replace(/\./g, '-')}" data-st="${path}">
  ${options.map(([v, l]) => `<option value="${esc(v)}"${String(getPath(path) ?? '') === v ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></label>`;
const pct = (path, label, unit = '%') => `<label>${label}<span class="unit"><input id="st-${path.replace(/\./g, '-')}" data-st="${path}" data-num="1" inputmode="decimal" value="${esc(getPath(path))}"><span>${unit}</span></span></label>`;
const ACTIONS_URL = () => CONFIG.repoUrl + '/actions/workflows/prices.yml';

function settingsPage() {
  const look = settings().look, p = pricesData();
  const nPriced = p?.sets ? Object.keys(p.sets).length : 0;
  return `<section class="settings">
    <div class="head"><h1>Settings</h1></div>
    <div class="setcols"><div class="setcol">
    <h2>Dropbox</h2>
    <div class="card f1">
      <p id="acct">Linked to Dropbox.</p>
      <p class="note">Data file: <code>Dropbox/Apps/&lt;your app folder&gt;/inventory.json</code>, photos in <code>/photos</code>, market prices in <code>/prices.json</code>.</p>
      <div class="row2"><button id="sync-now">Sync now</button><button class="x" id="unlink">Unlink this device</button></div>
    </div>

    <h2>Appearance</h2>
    <div class="card">
      <div class="themes">${Object.entries(THEMES).map(([k, t]) => `<button class="themebtn${look.theme === k ? ' on' : ''}" data-theme-pick="${k}" aria-pressed="${look.theme === k}">
        <span class="sw" style="background:${t.header};border-color:${t.accent}"><i style="background:${t.accent}"></i></span>${esc(t.label)}</button>`).join('')}</div>
      <div class="f4">
        <label>Accent colour<span class="row2 tight"><input type="color" id="st-look-accent" data-st="look.accent" value="${esc(look.accent || THEMES[look.theme]?.accent || '#d01012')}">
          ${look.accent ? '<button id="accent-reset" class="linkbtn">Use the theme colour</button>' : ''}</span></label>
        ${sel('look.font', Object.entries(FONTS).map(([k, f]) => [k, f.label]), 'Font')}
        ${sel('look.size', [['small', 'Small'], ['normal', 'Normal'], ['large', 'Large']], 'Text size')}
        ${sel('look.mode', [['auto', 'Automatic (like the device)'], ['light', 'Light'], ['dark', 'Dark']], 'Light or dark')}
      </div>
      <p class="note">The same look is used on all your devices.</p>
    </div>

    <h2>Prices</h2>
    <div class="card f1">
      <p>${p ? `Market prices for <b>${nPriced}</b> ${nPriced === 1 ? 'set' : 'sets'}, updated <b>${esc(pricesWhen())}</b>.` : 'The price updater has not written any prices yet.'}</p>
      <div class="f4">
        ${sel('prices.region', REGIONS, 'Market (where sales happen)')}
        ${sel('prices.vat', [['Y', 'Including VAT'], ['N', 'Excluding VAT']], 'Prices')}
      </div>
      <p class="note">Every Monday a GitHub Action reads your set numbers (collection and wishlist) from Dropbox, gets the BrickLink price guide and Brickset retail prices, and writes <code>prices.json</code> to your Dropbox. Prices stay private.</p>
      <div class="row2"><button id="updater-token">Create a Dropbox token for the price updater</button>
        <a class="btn" href="${esc(ACTIONS_URL())}" target="_blank" rel="noopener">Run the update now (GitHub)</a>
        <button id="prices-reload">Reload prices</button></div>
    </div>

    <h2>About</h2>
    <p>${esc(CONFIG.appName)} — version ${esc(CONFIG.version)} · <a href="#/about">Release notes and licence</a></p>
    </div><div class="setcol">
    <h2>Valuation rules</h2>
    <div class="card">
      <p class="note">The estimate starts from the used market price (new for sealed sets) and is lowered by these percentages.</p>
      <div class="f4 pctgrid">
        ${pct('valuation.noBox', 'No box')}${pct('valuation.boxFront', 'Box front only')}${pct('valuation.boxDamaged', 'Box damaged')}
        ${pct('valuation.noInstr', 'No paper instructions')}${pct('valuation.instrCopy', 'Instructions are a copy')}${pct('valuation.instrDamaged', 'Instructions damaged')}
        ${pct('valuation.missingWeight', 'Weight of missing parts', '×')}${pct('valuation.maxMissing', 'Max for missing parts')}
      </div>
      <p class="note">Missing parts: the share of missing pieces times the weight (with weight 2, 5% of the pieces missing lowers the value by 10%).</p>
      <h3 class="lgroup">Parts condition</h3>
      <div class="f4 pctgrid">${list('condition').map(c => pct('valuation.condition.' + c.id, c.label)).join('')}</div>
    </div>

    <h2>Lists</h2>
    <p class="note">Rename, reorder, add or delete the choices used in your sets. Renaming updates every set automatically.</p>
    ${LIST_GROUPS.map(([g, keys]) => `<h3 class="lgroup">${g}</h3>${store.LIST_DEFS.filter(d => keys.includes(d.key)).map(d => `<details class="card lst" id="lst-${d.key}"${openLists.has(d.key) ? ' open' : ''}>
      <summary><b>${esc(d.label)}</b> <span class="meta">${list(d.key).length} ${list(d.key).length === 1 ? 'item' : 'items'}</span></summary>
      ${list(d.key).map((x, i, a) => `<div class="li">
        ${d.colors ? `<input type="color" id="c-${d.key}-${esc(x.id)}" data-li-color="${d.key}" data-id="${esc(x.id)}" value="${esc(x.color || '#7a7d86')}" aria-label="Colour of ${esc(x.label)}">` : ''}
        <input id="n-${d.key}-${esc(x.id)}" data-li-name="${d.key}" data-id="${esc(x.id)}" value="${esc(x.label)}" aria-label="Name">
        <button id="u-${d.key}-${esc(x.id)}" data-li-move="${d.key}" data-id="${esc(x.id)}" data-d="-1" aria-label="Move up"${i ? '' : ' disabled'}>↑</button>
        <button id="d-${d.key}-${esc(x.id)}" data-li-move="${d.key}" data-id="${esc(x.id)}" data-d="1" aria-label="Move down"${i < a.length - 1 ? '' : ' disabled'}>↓</button>
        <button class="x" data-li-del="${d.key}" data-id="${esc(x.id)}" aria-label="Delete ${esc(x.label)}">✕</button></div>`).join('') || '<p class="note">No items yet.</p>'}
      <form class="li add" data-li-add="${d.key}"><input id="a-${d.key}" placeholder="New item" aria-label="New item for ${esc(d.label)}"><button class="pri">Add</button></form>
    </details>`).join('')}`).join('')}
    </div></div>
  </section>`;
}

/* ================= about ================= */
function aboutPage() {
  const ext = (h, t) => `<a href="${h}" target="_blank" rel="noopener">${t}</a>`;
  return `<section class="about">
    <div class="head"><h1>About</h1></div>
    <dl>
      <dt>App</dt><dd>${esc(CONFIG.appName)}</dd>
      <dt>Version</dt><dd>${esc(CONFIG.version)}</dd>
      <dt>Licence</dt><dd>${esc(LICENSE_NAME)} — free and open source</dd>
      <dt>Source code</dt><dd>${ext(esc(CONFIG.repoUrl), 'GitHub repository')}</dd>
      <dt>Your data</dt><dd>Only in your own Dropbox (<code>inventory.json</code>, <code>photos/</code> and <code>prices.json</code>). If you set up the price updater, it reads your set numbers from there to fetch prices.</dd>
    </dl>
    <h2>Release notes</h2>
    ${RELEASES.map(r => `<div class="rel"><h3>${r.unreleased ? 'Not released yet' : 'Version ' + esc(r.version)} <small class="meta" style="display:inline">${esc(r.date)}</small></h3>
      <ul>${r.notes.map(n => `<li>${esc(n)}</li>`).join('')}</ul></div>`).join('')}
    <h2>Credits</h2>
    <ul>
      <li>Set catalog and set images: ${ext('https://rebrickable.com', 'Rebrickable')}${cat.catalog() ? ' (catalog updated ' + esc(cat.catalog().updated) + ')' : ''}</li>
      <li>Market prices: ${ext('https://www.bricklink.com', 'BrickLink')} price guide; retail prices: ${ext('https://brickset.com', 'Brickset')}</li>
      <li>Storage: ${ext('https://www.dropbox.com', 'Dropbox')} API</li>
      <li>Fonts from ${ext('https://fonts.google.com', 'Google Fonts')}: Rubik (default), Nunito, Lora, JetBrains Mono — all under the SIL Open Font License 1.1</li>
      <li>Prices and catalog data belong to their sources and are used under their terms; they are fetched for your personal use only</li>
    </ul>
    <p class="note">LEGO® is a trademark of the LEGO Group, which does not sponsor, authorise or endorse this app.</p>
    <h2>Licence</h2>
    <pre class="lic">${esc(LICENSE_TEXT)}</pre>
  </section>`;
}
const openLists = new Set();
async function loadAccount() {
  try { const a = await dbx.account(); const e = $('#acct'); if (e) e.textContent = `Linked to Dropbox as ${a.name?.display_name || ''} (${a.email || ''}).`; } catch {}
}

/* ================= dialog ================= */
function ask({ title, body, ok = 'OK', danger = false, onOpen }) {
  return new Promise(res => {
    const d = $('#dlg');
    d.innerHTML = `<form method="dialog"><h2>${esc(title)}</h2>${body}<div class="row2 end"><button type="button" id="dlg-cancel">Cancel</button><button value="ok" class="pri${danger ? ' danger-btn' : ''}">${esc(ok)}</button></div></form>`;
    d.onclose = () => res(d.returnValue === 'ok' ? d : null);
    d.returnValue = ''; d.showModal();
    $('#dlg-cancel').onclick = () => d.close('cancel');
    onOpen?.(d);
  });
}

// Status changes with built-in rules: sealed fixes box/instructions/stickers, sold asks for the sale.
async function changeStatus(id, s, sel) {
  const v = sel.value, prev = s.status || '';
  if (v === SEALED) {
    const np = (s.missing || []).length, nr = (s.restorations || []).length;
    if (np || nr) {
      const what = [np && `${np} missing ${np === 1 ? 'part' : 'parts'}`, nr && `${nr} restoration ${nr === 1 ? 'entry' : 'entries'}`].filter(Boolean).join(' and ');
      const d = await ask({ title: 'Mark as sealed?', ok: 'Mark as sealed',
        body: `<p>This set has ${what} recorded. A sealed set does not use them.</p>
          <label class="chk"><input type="checkbox" id="drop-extra"> Delete them (otherwise they are kept, hidden)</label>` });
      if (!d) { sel.value = prev; return; }
      if ($('#drop-extra', d).checked) { s.missing = []; s.restorations = []; }
    }
    s.box = 'yes'; s.instructions = 'yes'; s.stickers = 'unapplied';
  }
  if (v === COMPLETE && missingOf(s)) {
    const n = missingOf(s);
    const d = await ask({ title: 'Mark as complete?', ok: 'Mark them as found',
      body: `<p>${n} ${n === 1 ? 'part is' : 'parts are'} still missing.</p><p>Mark ${n === 1 ? 'it' : 'them'} as found and the set as complete, or cancel to keep the current status.</p>` });
    if (!d) { sel.value = prev; return; }
    for (const p of s.missing || []) p.have = +p.need || 0;
  }
  if (v === SOLD) {
    const d = await ask({ title: 'Record the sale', ok: 'Mark as sold',
      body: `<p>The set leaves the collection and moves to Sold.</p>
        <label>Sale price (€)<input id="sd-price" inputmode="decimal" value="${esc(s.salePrice || s.askingPrice || '')}"></label>
        <label>Sale date<input id="sd-date" type="date" value="${esc(s.saleDate || today())}"></label>
        <label>Sold to / where<input id="sd-to" value="${esc(s.soldTo || '')}" placeholder="e.g. eBay, a friend"></label>` });
    if (!d) { sel.value = prev; return; }
    s.salePrice = $('#sd-price', d).value.trim(); s.saleDate = $('#sd-date', d).value; s.soldTo = $('#sd-to', d).value.trim();
  }
  s.status = v;
  if (v === SOLD) logMove(s, 'out', '', '', num(s.salePrice) ? 'for ' + money(num(s.salePrice)) + (s.soldTo ? ' to ' + s.soldTo : '') : s.soldTo, s.saleDate || today());
  else if (prev !== v) logMove(s, 'status', prev, v);
  store.changed(id);
  if (v === SOLD) toast('Moved to Sold');
}
// Offers to move the set to another status after an action; returns true if it did.
async function suggestStatus(id, s, to, title, text) {
  if (!list('status').some(x => x.id === to) || s.status === to) return false;
  const label = labelOf('status', to);
  if (!await ask({ title, ok: 'Set to ' + label, body: `<p>${text}</p>` })) return false;
  logMove(s, 'status', s.status, to); s.status = to; store.changed(id); toast('Status: ' + label); return true;
}
/* ---- history of movements: in, status changes, moves, out ---- */
// Each entry: { id, date: 'YYYY-MM-DD', at: timestamp, type: 'in' | 'status' | 'move' | 'out', from, to, note }.
function logMove(s, type, from = '', to = '', note = '', date = today()) {
  (s.history ||= []).push({ id: uid(), date: date || today(), at: Date.now(), type, from: from || '', to: to || '', note: note || '' });
}
function historyText(h) {
  if (h.type === 'in') return 'Added to the collection' + (h.note ? ` (${esc(h.note)})` : '');
  if (h.type === 'out') return 'Sold' + (h.note ? ` · ${esc(h.note)}` : '');
  if (h.type === 'move') return `Moved: ${esc(labelOf('locations', h.from) || 'no location')} → ${esc(labelOf('locations', h.to) || 'no location')}`;
  return `Status: ${esc(labelOf('status', h.from) || '—')} → ${esc(labelOf('status', h.to) || '—')}`;
}
function historyBlock(s) {
  const h = [...(s.history || [])].sort((a, b) => String(b.date).localeCompare(String(a.date)) || (b.at || 0) - (a.at || 0));
  return `<h2>History</h2>
    ${h.length ? `<div class="timeline">${h.map(x => `<div class="tl">
      <input type="date" data-hist="${esc(x.id)}" value="${esc(x.date)}" aria-label="Date">
      <span>${historyText(x)}</span>
      <button class="x small" data-hist-del="${esc(x.id)}" aria-label="Delete entry">✕</button></div>`).join('')}</div>`
      : '<p class="note">No movements recorded yet.</p>'}
    <p class="note">Recorded automatically: when the set enters the collection, changes of status and storage location, and the sale. Correct a date or delete an entry made by mistake.</p>`;
}
/* ================= actions ================= */
// Fields that must be chosen when a set is created.
const REQUIRED = ['status', 'location', 'acquisition'];
async function askNewSet(title, pre = {}) {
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
// Adds many sets at once from a list of set numbers (only the number and the status; details are filled in later).
// The list can come in the address: #/import/76972,60400,...
const parseNumbers = txt => [...String(txt).matchAll(/\b(\d{3,7}(?:-\d{1,2})?)\b/g)].map(m => m[1]);
const inCollection = num => owned().some(([, s]) => s.number === num.replace(/-1$/, '') || s.catalogNum === num || s.catalogNum === num + '-1');
function importPage(arg) {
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
      <p class="note" id="imp-count"></p>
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
  const t = Date.now();
  const date = $('#imp-date').value;
  todo.forEach((n, i) => {
    const s = sets()[uid()] = { number: n.replace(/-1$/, ''), name: '', status, acquiredDate: date, missing: [], restorations: [], created: t + i, updated: t };
    logMove(s, 'in', '', '', 'imported', date || today());
  });
  store.changed();
  location.hash = '#/sets'; toast(`${todo.length} ${todo.length === 1 ? 'set' : 'sets'} added`);
  fillFromCatalog();
}

// Sets that need checking, or that have only a number, get their details from the catalog by set number.
// Only empty fields are filled. Bare sets from an earlier import (number only, status Incomplete,
// nothing else recorded) are moved to Needs checking.
const isBare = s => !s.name && !s.catalogNum && !s.location && !s.acquisition && !(s.missing || []).length && !(s.restorations || []).length && !(s.costs || []).length;
const fillTried = new Set();
let filling = false;
async function fillFromCatalog() {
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
    const num = String(s.number).trim(), row = cat.catalog()?.byNum.get(/-\d+$/.test(num) ? num : num + '-1');
    if (row) { applyCatalog(s, row, false); s.updated = now; n++; }
    else if (bare) s.updated = now;
  }
  filling = false;
  if (todo.some(([, s]) => s.updated === now)) store.changed();
  if (n) toast(`Details filled in from the catalog for ${n} ${n === 1 ? 'set' : 'sets'}`);
}

async function addSet() {
  const base = await askNewSet('Add a set manually'); if (!base) return;
  const id = uid();
  sets()[id] = { number: '', name: '', ...base };
  store.changed(id);
  location.hash = '#/set/' + id;
  setTimeout(() => $('#f-number')?.focus(), 30);
}
const currentSetId = () => view.querySelector('[data-set]')?.dataset.set;
const newId = label => (String(label).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 24) || 'item') + '-' + Math.random().toString(36).slice(2, 6);

view.addEventListener('input', e => {
  if (e.target.id === 'cat-q') { catQuery = e.target.value; renderCatalogResults(); return; }
  const f = e.target.dataset.flt;
  if (f === 'q') { ui.q = e.target.value; const pos = e.target.selectionStart; render(); const el = $('#flt-q'); el.focus(); el.setSelectionRange(pos, pos); }
});

view.addEventListener('change', async e => {
  const t = e.target;
  if (t.dataset.flt && t.dataset.flt !== 'q') { ui[t.dataset.flt] = t.value; render(); return; }
  const id = currentSetId(), s = id && sets()[id];
  if (t.id === 'sold-year') { soldYear = t.value; render(); return; }
  if (t.id === 'val-sort') { valueSort = t.value; render(); return; }
  if (t.dataset.mv) { const x = sets()[t.dataset.mv]; if (x) { x.manualValue = t.value.trim().replace(',', '.'); store.changed(t.dataset.mv); } return; }
  if (t.dataset.st) {
    const path = t.dataset.st;
    let v = t.value.trim();
    if (t.dataset.num) { v = num(v); t.value = v; }
    setPath(path, v); store.settingsChanged();
    if (path.startsWith('look.')) applyLook(settings().look);
    return;
  }
  if (t.dataset.w) {
    const w = state.data.wishlist[t.dataset.id];
    if (w) { w[t.dataset.w] = t.value.trim(); store.changed(t.dataset.id); }
    return;
  }
  if (s && t.dataset.f === 'status') { await changeStatus(id, s, t); return; }
  if (s && t.dataset.f === 'location' && t.value !== (s.location || '')) logMove(s, 'move', s.location, t.value);
  if (s && t.dataset.f) { s[t.dataset.f] = t.value.trim(); store.changed(id); return; }
  if (s && t.dataset.hist) { const h = (s.history || []).find(x => x.id === t.dataset.hist); if (h && t.value) { h.date = t.value; if (h.type === "in") s.acquiredDate = t.value; if (h.type === "out") s.saleDate = t.value; store.changed(id); } return; }
  if (s && t.id === 'f-photo' && t.files[0]) {
    t.disabled = true; toast('Uploading photo…');
    try {
      const old = s.photo; s.photo = await store.uploadPhoto(id, t.files[0]); store.changed(id);
      if (old) store.deletePhoto(old);
      toast('Photo saved');
    } catch (err) { toast(err.message || 'Photo upload failed'); t.disabled = false; }
    return;
  }
  if (t.dataset.noteDone) {
    const n = state.data.notes[t.dataset.noteDone];
    if (n) { n.done = t.checked; store.changed(t.dataset.noteDone); }
    return;
  }
  if (t.dataset.noteText) {
    const n = state.data.notes[t.dataset.noteText], v = t.value.trim();
    if (n && v && v !== n.text) { n.text = v; store.changed(t.dataset.noteText); } else if (n) t.value = n.text;
    return;
  }
  if (t.dataset.liName) {
    const it = list(t.dataset.liName).find(x => x.id === t.dataset.id), v = t.value.trim();
    if (it && v && v !== it.label) { it.label = v; store.listsChanged(); } else if (it) t.value = it.label;
    return;
  }
  if (t.dataset.liColor) {
    const it = list(t.dataset.liColor).find(x => x.id === t.dataset.id);
    if (it) { it.color = t.value; store.listsChanged(); }
  }
});

view.addEventListener('toggle', e => {
  const k = e.target.id?.startsWith('lst-') && e.target.id.slice(4);
  if (k) e.target.open ? openLists.add(k) : openLists.delete(k);
}, true);

// Links inside rows that are links themselves.
view.addEventListener('click', e => {
  const x = e.target.closest('[data-ext]'); if (!x) return;
  e.preventDefault(); e.stopPropagation(); open(x.dataset.ext, '_blank', 'noopener');
}, true);
view.addEventListener('keydown', e => {
  const x = e.target.closest?.('[data-ext]'); if (!x || e.key !== 'Enter') return;
  e.preventDefault(); e.stopPropagation(); open(x.dataset.ext, '_blank', 'noopener');
}, true);
view.addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b) return;
  const id = currentSetId(), s = id && sets()[id];
  if (b.id === 'add-manual') return addSet();
  if (b.id === 'imp-go') return importSets();
  if (b.id === 'val-edit') { valueEdit = !valueEdit; render(); return; }
  if (b.dataset.cat && route().name === 'wishadd') {
    const row = cat.catalog()?.byNum.get(b.dataset.cat); if (!row) return;
    const have = Object.entries(state.data.wishlist).find(([, w]) => w.catalogNum === row[0]);
    if (have) { location.hash = '#/wishlist'; toast(row[0] + ' is already on the wishlist'); return; }
    const wid = uid(), [main] = cat.themePath(row[3]);
    state.data.wishlist[wid] = { catalogNum: row[0], number: row[0].replace(/-1$/, ''), name: row[1], year: row[2] ? String(row[2]) : '',
      theme: main || '', pieces: row[4] || '', img: cat.imageUrl(row), cond: 'U', offer: '', maxPrice: '', seller: '', note: '', created: Date.now() };
    store.changed(wid); catQuery = '';
    location.hash = '#/wishlist'; toast('Added to the wishlist'); return;
  }
  if (b.dataset.cat) {
    const row = cat.catalog()?.byNum.get(b.dataset.cat); if (!row) return;
    const linkTo = route().arg;
    if (linkTo && sets()[linkTo]) { applyCatalog(sets()[linkTo], row, false); store.changed(linkTo); location.hash = '#/set/' + encodeURIComponent(linkTo); toast('Linked to ' + row[0]); return; }
    const base = await askNewSet(`Add ${row[0]} ${row[1]}`); if (!base) return;
    const nid = uid();
    sets()[nid] = base;
    applyCatalog(sets()[nid], row, true);
    store.changed(nid); catQuery = '';
    location.hash = '#/set/' + encodeURIComponent(nid); toast('Added ' + row[0] + ' ' + row[1]);
    return;
  }
  if (b.id === 'toggle-done') { showDoneNotes = !showDoneNotes; render(); return; }
  if (b.dataset.view) { setsView = b.dataset.view; try { localStorage.setItem('bim.setsView', setsView); } catch {} render(); return; }
  if (b.dataset.themePick) { settings().look.theme = b.dataset.themePick; settings().look.accent = ''; store.settingsChanged(); applyLook(settings().look); return; }
  if (b.id === 'accent-reset') { settings().look.accent = ''; store.settingsChanged(); applyLook(settings().look); return; }
  if (b.id === 'prices-reload') { await store.loadPrices(true); toast(pricesData() ? 'Prices loaded' : 'No prices.json on Dropbox yet'); render(); return; }
  if (b.id === 'updater-token') {
    if (!await ask({ title: 'Token for the price updater', ok: 'Continue to Dropbox',
      body: `<p>The weekly price update needs its own access to the app folder in your Dropbox.</p>
        <p>You will approve access on Dropbox as usual. Back here, the app shows a token: you save it as a secret in the GitHub repository. This device stays linked as before.</p>` })) return;
    try { await dbx.link('updater'); } catch (err) { toast(err.message); }
    return;
  }
  if (s && b.id === 'add-copy') {
    const base = await askNewSet(`Add another copy of ${setTitle(s)}`); if (!base) return;
    const nid = uid();
    const keep = ['number', 'catalogNum', 'name', 'year', 'theme', 'subtheme', 'pieces', 'img'];
    sets()[nid] = { ...Object.fromEntries(keep.filter(k => s[k] !== undefined).map(k => [k, s[k]])), ...base };
    store.changed(nid);
    location.hash = '#/set/' + encodeURIComponent(nid); toast('New copy added'); return;
  }
  if (s && b.dataset.costDel) { s.costs = (s.costs || []).filter(x => x.id !== b.dataset.costDel); store.changed(id); return; }
  if (b.dataset.wishDel) {
    const w = state.data.wishlist[b.dataset.wishDel]; if (!w) return;
    if (!await ask({ title: 'Remove from the wishlist?', body: `<p><b>${esc(setTitle(w))}</b></p>`, ok: 'Remove', danger: true })) return;
    delete state.data.wishlist[b.dataset.wishDel]; state.data.deleted[b.dataset.wishDel] = Date.now(); store.changed();
    if (route().name === 'wish') location.hash = '#/wishlist';
    return;
  }
  if (b.dataset.wishBuy) {
    const wid = b.dataset.wishBuy, w = state.data.wishlist[wid]; if (!w) return;
    const base = await askNewSet(`Add ${setTitle(w)} to the collection`, { acquisition: 'bought', status: w.cond === 'N' ? SEALED : '' }); if (!base) return;
    const nid = uid(), row = cat.catalog()?.byNum.get(w.catalogNum);
    const s2 = sets()[nid] = { ...base, price: base.acquisition === 'bought' ? w.offer : '', acquiredFrom: w.seller, notes: w.note,
      // Kept so the wishlist can show its history and the set where it came from.
      fromWish: { added: w.created ? new Date(w.created).toISOString().slice(0, 10) : '', cond: w.cond || '', maxPrice: w.maxPrice || '', offer: w.offer || '' } };
    if (row) applyCatalog(s2, row, true);
    else Object.assign(s2, { catalogNum: w.catalogNum, number: w.number, name: w.name, year: w.year, pieces: w.pieces, img: w.img, theme: themeIdFor(w.theme) });
    delete state.data.wishlist[wid]; state.data.deleted[wid] = Date.now();
    store.changed(nid);
    location.hash = '#/set/' + encodeURIComponent(nid); toast('Moved to your collection'); return;
  }
  if (b.dataset.noteDel) { delete state.data.notes[b.dataset.noteDel]; state.data.deleted[b.dataset.noteDel] = Date.now(); store.changed(); return; }
  if (b.id === 'link') { try { await dbx.link(); } catch (err) { connectError = err.message; render(); } return; }
  if (b.id === 'flt-clear') { Object.keys(ui).forEach(k => (ui[k] = '')); render(); return; }
  if (b.id === 'copy-parts') {
    const txt = shopping().map(p => `${p.q}x ${p.code || ''} ${p.color || ''}${p.desc ? ' - ' + p.desc : ''} (${p.sets.map(x => x[1]).join(', ')})`).join('\n');
    try { await navigator.clipboard.writeText(txt); toast('List copied'); } catch { toast('Could not copy'); }
    return;
  }
  if (b.id === 'sync-now') { await store.flush(); await store.refresh(); return; }
  if (b.id === 'unlink') {
    if (!await ask({ title: 'Unlink this device?', body: '<p>Your data stays in Dropbox. This device forgets the link and its local copy.</p>', ok: 'Unlink', danger: true })) return;
    if (state.dirty) await store.flush();
    await dbx.unlink(); await store.clearLocal(); location.hash = '#/'; render(); return;
  }
  if (s && b.dataset.part) {
    const p = s.missing.find(x => x.id === b.dataset.part);
    if (p) {
      const before = missingOf(s);
      p.have = Math.max(0, Math.min(+p.need || 0, (+p.have || 0) + +b.dataset.d)); store.changed(id);
      if (before && !missingOf(s) && [INCOMPLETE, TO_CHECK, RESTORING].includes(s.status))
        await suggestStatus(id, s, COMPLETE, 'All parts found', 'Every missing part has been found. Mark the set as complete?');
    }
    return;
  }
  if (b.dataset.tab) { setTab.tab = b.dataset.tab; localStorage.setItem('bim.setTab', b.dataset.tab); render(); return; }
  if (s && b.id === 'start-rest') {
    if (await suggestStatus(id, s, RESTORING, 'Start a restoration', 'The set moves to in restoration and the restoration log opens.')) { setTab.tab = 'work'; render(); }
    return;
  }
  if (s && b.dataset.histDel) { s.history = (s.history || []).filter(x => x.id !== b.dataset.histDel); store.changed(id); return; }
  if (s && b.dataset.partDel) { s.missing = s.missing.filter(x => x.id !== b.dataset.partDel); store.changed(id); return; }
  if (s && b.dataset.restDel) { s.restorations = s.restorations.filter(x => x.id !== b.dataset.restDel); store.changed(id); return; }
  if (s && b.id === 'photo-del') { const old = s.photo; delete s.photo; store.changed(id); if (old) store.deletePhoto(old); return; }
  if (s && b.id === 'set-del') {
    if (!await ask({ title: 'Delete this set?', body: `<p><b>${esc(setTitle(s))}</b> and its missing parts and restoration log will be deleted.</p>`, ok: 'Delete', danger: true })) return;
    const p = s.photo; delete sets()[id]; state.data.deleted[id] = Date.now(); store.changed();
    if (p) store.deletePhoto(p);
    location.hash = '#/sets'; toast('Set deleted'); return;
  }
  if (b.dataset.liMove) {
    const l = list(b.dataset.liMove), i = l.findIndex(x => x.id === b.dataset.id), j = i + +b.dataset.d;
    if (i >= 0 && j >= 0 && j < l.length) { [l[i], l[j]] = [l[j], l[i]]; store.listsChanged(); }
    return;
  }
  if (b.dataset.liDel) {
    const key = b.dataset.liDel, l = list(key), it = l.find(x => x.id === b.dataset.id); if (!it) return;
    const used = usage(key, it.id);
    let repl = '';
    if (used) {
      const others = l.filter(x => x.id !== it.id);
      const d = await ask({
        title: `Delete “${it.label}”?`, ok: 'Delete', danger: true,
        body: `<p>It is used ${used} ${used === 1 ? 'time' : 'times'}. Replace it with:</p>
          <label>Replacement<select id="repl"><option value="">— (leave empty)</option>${others.map(x => `<option value="${esc(x.id)}">${esc(x.label)}</option>`).join('')}</select></label>`,
      });
      if (!d) return;
      repl = $('#repl', d).value;
      for (const [sid, st] of Object.entries(sets())) {
        let touched = false;
        if (key === 'restoreTypes') (st.restorations || []).forEach(r => { if (r.type === it.id) { r.type = repl || 'other'; touched = true; } });
        else if (key === 'costTypes') (st.costs || []).forEach(r => { if (r.type === it.id) { r.type = repl || 'other'; touched = true; } });
        else (store.LIST_FIELDS[key] || []).forEach(f => { if (st[f] === it.id) { st[f] = repl; touched = true; } });
        if (touched) st.updated = Date.now();
      }
    } else if (!await ask({ title: `Delete “${it.label}”?`, body: '<p>No set uses it.</p>', ok: 'Delete', danger: true })) return;
    state.data.lists[key] = l.filter(x => x.id !== it.id);
    store.listsChanged(); return;
  }
});

view.addEventListener('submit', async e => {
  e.preventDefault();
  const f = e.target, id = currentSetId(), s = id && sets()[id];
  if (f.id === 'keyform') { dbx.setAppKey($('#appkey').value); render(); return; }
  if (f.id === 'add-part' && s) {
    const code = $('#p-code').value.trim(), color = $('#p-color').value.trim(), desc = $('#p-desc').value.trim();
    const need = Math.max(1, parseInt($('#p-need').value) || 1);
    if (!code && !desc) { toast('Enter a part number or a description'); return; }
    (s.missing ||= []).push({ id: uid(), code, color, desc, need, have: 0 });
    store.changed(id); $('#p-code')?.focus();
    if (s.status === COMPLETE || s.status === TO_CHECK) await suggestStatus(id, s, INCOMPLETE, 'Set is incomplete?', 'You recorded a missing part. Mark the set as incomplete?');
    return;
  }
  if (f.id === 'add-rest' && s) {
    (s.restorations ||= []).push({ id: uid(), type: $('#r-type').value, date: $('#r-date').value || today(), cost: num($('#r-cost').value) || null, note: $('#r-note').value.trim(), at: Date.now() });
    store.changed(id);
    if (s.status !== RESTORING) await suggestStatus(id, s, RESTORING, 'Restoration in progress?', 'You recorded restoration work. Set the status to in restoration?');
    return;
  }
  if (f.id === 'add-cost' && s) {
    const amount = num($('#c-amount').value);
    if (!amount) { toast('Enter the amount'); return; }
    (s.costs ||= []).push({ id: uid(), type: $('#c-type').value, amount, date: $('#c-date').value || '', note: $('#c-note').value.trim() });
    store.changed(id); return;
  }
  if (f.id === 'add-note') {
    const v = $('#note-new').value.trim(); if (!v) return;
    const nid = uid();
    (state.data.notes ||= {})[nid] = { text: v, done: false, created: Date.now() };
    store.changed(nid); $('#note-new')?.focus(); return;
  }
  if (f.id === 'add-loc') {
    const v = $('#loc-new').value.trim(); if (!v) return;
    state.data.lists.locations.push({ id: newId(v), label: v }); store.listsChanged(); $('#loc-new')?.focus(); return;
  }
  if (f.dataset.liAdd) {
    const key = f.dataset.liAdd, inp = f.querySelector('input'), v = inp.value.trim(); if (!v) return;
    const def = store.LIST_DEFS.find(d => d.key === key);
    state.data.lists[key].push(def?.colors ? { id: newId(v), label: v, color: '#7a7d86' } : { id: newId(v), label: v });
    store.listsChanged(); $('#a-' + key)?.focus();
  }
});

/* ================= footer and header height ================= */
function renderFooter() {
  $('#foot').innerHTML = `<div class="wrap">
    <span><b>${esc(CONFIG.appName)}</b> · version ${esc(CONFIG.version)}</span>
    <nav aria-label="Footer"><a href="#/about">About</a><a href="#/about">MIT licence</a>
    <a href="${esc(CONFIG.repoUrl)}" target="_blank" rel="noopener">Source on GitHub</a>
    <a href="https://rebrickable.com" target="_blank" rel="noopener">Catalog by Rebrickable</a></nav>
    <span class="meta">Your data stays in your Dropbox.</span></div>`;
}
// Sticky elements below the header need its height (it changes with the window width).
const header = $('header');
new ResizeObserver(() => document.documentElement.style.setProperty('--hh', header.offsetHeight + 'px')).observe(header);
/* ================= start ================= */
store.subscribe(kind => {
  if (kind === 'sync') renderSync();
  else if (kind === 'unlinked') { connectError = state.msg; render(); }
  else { applyLook(settings().look); rerender(); fillFromCatalog(); }
});
addEventListener('beforeunload', e => { if (state.dirty) { store.flush(); e.preventDefault(); e.returnValue = ''; } });
document.addEventListener('visibilitychange', () => {
  if (!dbx.isLinked()) return;
  if (document.visibilityState === 'hidden') store.flush(); else { store.refresh(); store.loadPrices(); }
});
addEventListener('online', () => dbx.isLinked() && (state.dirty ? store.flush() : store.refresh()));

// Shows the token for the price updater once, after Dropbox sends the user back.
function showUpdaterToken(token) {
  ask({ title: 'Token for the price updater', ok: 'Done',
    body: `<p>Save this token as the secret <b>DROPBOX_REFRESH_TOKEN</b> in the GitHub repository
      (Settings → Secrets and variables → Actions → New repository secret), or in a terminal:</p>
      <pre class="lic">gh secret set DROPBOX_REFRESH_TOKEN --repo ${esc(CONFIG.repoUrl.replace('https://github.com/', ''))}</pre>
      <label>Token<textarea id="tok" readonly rows="3">${esc(token)}</textarea></label>
      <p class="note">Keep it private: it gives access to the app folder in your Dropbox. It is shown only now and not stored on this device.</p>
      <button type="button" id="tok-copy">Copy token</button>`,
    onOpen: d => { $('#tok-copy', d).onclick = async () => { try { await navigator.clipboard.writeText(token); toast('Token copied'); } catch { $('#tok', d).select(); } }; } });
}

(async () => {
  let updaterToken = '';
  try { const r = await dbx.handleRedirect(); if (r?.updater) updaterToken = r.updater; else if (r) toast('Dropbox linked'); } catch (e) { connectError = e.message; }
  store.restoreLocal();
  applyLook(settings().look);
  renderFooter(); render(); renderSync();
  if (updaterToken) { location.hash = '#/settings'; showUpdaterToken(updaterToken); }
  if (dbx.isLinked()) { store.load(); store.loadPrices(true); }
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
})();
