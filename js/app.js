// Entry point: the routes, drawing the page, header and footer, events, and start-up.
// Each page lives in js/pages/ and exports its render function and its event handlers (`on`).
import { CONFIG } from './config.js';
import * as dbx from './dropbox.js';
import * as store from './store.js';
import { applyLook } from './look.js';
import { esc, hhmm, whenText, setFormat, parseInput, numberHint } from './util.js';
import { state, sets, settings } from './model.js';
import { $, view, route, setRenderer, ui, toast, currentSetId } from './ui/core.js';
import * as widgets from './ui/widgets.js';
import * as connect from './pages/connect.js';
import * as home from './pages/home.js';
import * as notes from './pages/notes.js';
import * as add from './pages/add.js';
import * as setsP from './pages/sets.js';
import * as set from './pages/set.js';
import * as wishlist from './pages/wishlist.js';
import * as parts from './pages/parts.js';
import * as restorations from './pages/restorations.js';
import * as locations from './pages/locations.js';
import * as sold from './pages/sold.js';
import * as value from './pages/value.js';
import * as analytics from './pages/analytics.js';
import * as settingsP from './pages/settings.js';
import * as about from './pages/about.js';
import * as pdb from './parts-db.js';

/* ================= routes ================= */
const PAGES = {
  home: home.home, add: add.addPage, import: add.importPage, sets: setsP.setsPage, set: set.setPage,
  wishlist: wishlist.wishlistPage, wish: wishlist.wishPage, wishadd: wishlist.wishAddPage,
  parts: parts.partsPage, restorations: restorations.restorationsPage, locations: locations.locationsPage,
  sold: sold.soldPage, value: value.valuePage, analytics: analytics.analyticsPage,
  notes: notes.notesPage, settings: settingsP.settingsPage, about: about.aboutPage,
};
// The menu entry highlighted for pages that are not in the menu themselves.
const NAV_OF = { set: 'sets', import: 'sets', add: 'sets', wishadd: 'wishlist', wish: 'wishlist' };
// Event handlers, asked in this order; the first that returns true has handled the event.
const HANDLERS = [widgets.on, connect.on, home.on, notes.on, wishlist.on, add.on, setsP.on, set.on, value.on, sold.on, parts.on, locations.on, settingsP.on];

/* ================= drawing the page ================= */
let pendingRender = false;
// While the user types in a field, a redraw (for example after a sync) waits until the field is left.
const typing = () => { const a = document.activeElement; return a && view.contains(a) && (a.tagName === 'TEXTAREA' || (a.tagName === 'INPUT' && !/^(button|submit|checkbox|radio|file|color)$/.test(a.type))); };

function render() {
  pendingRender = false;
  const active = document.activeElement?.id;
  const r = route();
  const navName = NAV_OF[r.name] || r.name;
  document.querySelectorAll('#nav a').forEach(a => a.setAttribute('aria-current', a.dataset.r === navName ? 'page' : 'false'));
  $('#gear').setAttribute('aria-current', r.name === 'settings' ? 'page' : 'false');
  const linked = dbx.isLinked();
  $('#nav').hidden = !linked; $('#gear').hidden = !linked;
  if (!linked) { view.innerHTML = connect.connectPage(); return; }
  view.innerHTML = (PAGES[r.name] || home.home)(r.arg);
  widgets.hydratePhotos();
  if (r.name === 'add' || r.name === 'wishadd') { add.renderCatalogResults(); add.prepareCatalog(); if (!active) $('#cat-q')?.focus(); }
  if (r.name === 'settings') { settingsP.loadAccount(); settingsP.loadCatalogInfo(); }
  if (r.name === 'home') home.prepareNewSets();
  if (r.name === 'set' || r.name === 'parts') {
    // colour names for the part form, and photos for parts typed by hand
    if (!pdb.colorsInfo()) pdb.loadColors().then(() => { if (r.name === 'set' && !document.querySelector('[aria-invalid=true]')) rerender(); }, () => {});
    // saved without redrawing; the page is redrawn only when no field is being typed in or marked wrong
    let got = false;
    pdb.enrich(sets(), id => { store.changed(id, true); got = true; })
      .then(() => { if (got && !document.querySelector('[aria-invalid=true]')) rerender(); });
  }
  if (active) { const el = document.getElementById(active); if (el) el.focus({ preventScroll: true }); }
}
setRenderer(render);
const rerender = () => { if (typing()) pendingRender = true; else render(); };
view.addEventListener('focusout', () => setTimeout(() => { if (pendingRender && !typing()) render(); }, 0));
addEventListener('hashchange', () => { render(); scrollTo(0, 0); });

/* ================= header: sync status and clock ================= */
function renderSync() {
  const e = $('#sync');
  // Shown next to "Dropbox updated …" only when there is something to say (saved and idle need no words).
  const t = { loading: 'Syncing…', saving: 'Saving…', pending: 'Unsaved changes', saved: '', offline: 'Offline — changes kept on this device', error: state.msg, idle: '' }[state.sync] ?? '';
  e.textContent = dbx.isLinked() ? t : '';
  e.className = 'sync ' + state.sync;
  e.title = state.msg || '';
  renderClock();
}
function renderClock() {
  const now = new Date();
  $('#now').textContent = now.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) + ' · ' + hhmm(now);
  $('#dbx-time').textContent = !dbx.isLinked() ? '' : state.modified ? 'Dropbox updated ' + whenText(state.modified) : 'Dropbox: not saved yet';
}
setInterval(renderClock, 20000);

function renderFooter() {
  $('#foot').innerHTML = `<div class="wrap">
    <span><b>${esc(CONFIG.appName)}</b> · version ${esc(CONFIG.version)} · by <a href="https://github.com/eguasta" target="_blank" rel="noopener">eguasta</a></span>
    <nav aria-label="Footer"><a href="#/about">About</a><a href="#/about">MIT licence</a>
    <a href="${esc(CONFIG.repoUrl)}" target="_blank" rel="noopener">Source: eguasta/brick-inventory-management</a>
    <a href="https://rebrickable.com" target="_blank" rel="noopener">Catalog by Rebrickable</a></nav>
    <span class="meta">Your data stays in your Dropbox.</span></div>`;
}
// Sticky elements below the header need its height (it changes with the window width).
const header = $('header');
new ResizeObserver(() => document.documentElement.style.setProperty('--hh', header.offsetHeight + 'px')).observe(header);

/* ================= events ================= */
// Number fields (decimal keyboard, or data-n): checked while typing, marked red when wrong, and a wrong value is
// never passed on to the page handlers. Also inside dialogs, which are outside the page area.
const NUM_FIELD = 'input[inputmode=decimal], input[data-n]';
function checkNum(el) {
  const ok = !Number.isNaN(parseInput(el.value));
  el.setAttribute('aria-invalid', String(!ok)); el.title = ok ? '' : numberHint();
  return ok;
}
document.addEventListener('input', e => { if (e.target.matches?.(NUM_FIELD)) checkNum(e.target); }, true);
document.addEventListener('change', e => {
  if (e.target.matches?.(NUM_FIELD) && !checkNum(e.target)) { e.stopImmediatePropagation(); toast(numberHint()); }
}, true);

const ctx = () => { const id = currentSetId(); return { id, s: id && sets()[id] }; };
function dispatch(kind, target) {
  const c = ctx();
  for (const h of HANDLERS) if (h[kind]?.(target, c)) return;
}
view.addEventListener('input', e => dispatch('input', e.target));
view.addEventListener('change', e => dispatch('change', e.target));
view.addEventListener('submit', e => { e.preventDefault(); dispatch('submit', e.target); });
view.addEventListener('click', e => { const b = e.target.closest('button'); if (b) dispatch('click', b); });
view.addEventListener('toggle', e => dispatch('toggle', e.target), true);

// Links inside rows that are links themselves (see extS in ui/widgets.js).
const openExt = e => {
  const x = e.target.closest?.('[data-ext]'); if (!x || (e.type === 'keydown' && e.key !== 'Enter')) return;
  e.preventDefault(); e.stopPropagation(); open(x.dataset.ext, '_blank', 'noopener');
};
view.addEventListener('click', openExt, true);
view.addEventListener('keydown', openExt, true);

// A catalog image that fails to load is replaced by an empty box.
view.addEventListener('error', e => {
  const img = e.target;
  if (img.tagName !== 'IMG' || img.dataset.photo) return;
  if (img.closest('.keepa')) { const p = document.createElement('span'); p.className = 'note'; p.textContent = 'Keepa has no chart for this ASIN, or it could not be reached.'; img.replaceWith(p); return; }
  const s = document.createElement('span'); s.className = 'ph-num small';
  img.replaceWith(s);
}, true);

/* ================= start ================= */
store.subscribe(kind => {
  if (kind === 'sync') renderSync();
  else if (kind === 'unlinked') { ui.connectError = state.msg; render(); }
  else { applyLook(settings().look); setFormat(settings().format); rerender(); add.fillFromCatalog(); }
});
addEventListener('beforeunload', e => { if (state.dirty) { store.flush(); e.preventDefault(); e.returnValue = ''; } });
document.addEventListener('visibilitychange', () => {
  if (!dbx.isLinked()) return;
  if (document.visibilityState === 'hidden') store.flush(); else { store.refresh(); store.loadPrices(); }
});
addEventListener('online', () => dbx.isLinked() && (state.dirty ? store.flush() : store.refresh()));

(async () => {
  let updaterToken = '';
  try { const r = await dbx.handleRedirect(); if (r?.updater) updaterToken = r.updater; else if (r) toast('Dropbox linked'); } catch (e) { ui.connectError = e.message; }
  store.restoreLocal();
  applyLook(settings().look); setFormat(settings().format);
  renderFooter(); render(); renderSync();
  if (updaterToken) { location.hash = '#/settings'; settingsP.showUpdaterToken(updaterToken); }
  if (dbx.isLinked()) { store.load(); store.loadPrices(true); }
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
})();
