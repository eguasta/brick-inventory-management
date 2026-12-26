// Inventory data: one JSON file on Dropbox (/inventory.json), photos in /photos/.
// Keeps a local copy for fast start and offline viewing, saves automatically,
// and merges changes made on another device at the same time.
import * as dbx from './dropbox.js';

export const FILE = '/inventory.json';
const CACHE_KEY = 'bim.data';
const PHOTO_CACHE = 'bim-photos';

// Editable lists (Settings). `colors` lists have a colour per item.
export const LIST_DEFS = [
  { key: 'status', label: 'Collection status', colors: true },
  { key: 'physical', label: 'Physical state' },
  { key: 'condition', label: 'Parts condition' },
  { key: 'box', label: 'Box' },
  { key: 'instructions', label: 'Instructions' },
  { key: 'paperCondition', label: 'Box & instructions condition' },
  { key: 'stickers', label: 'Stickers' },
  { key: 'acquisition', label: 'How acquired' },
  { key: 'locations', label: 'Storage locations' },
  { key: 'restoreTypes', label: 'Restoration types' },
  { key: 'costTypes', label: 'Cost types' },
  { key: 'themes', label: 'Themes' },
];

// Which set fields use each list (for renaming/deleting safely).
export const LIST_FIELDS = {
  status: ['status'], physical: ['physical'], condition: ['condition'],
  box: ['box'], instructions: ['instructions'], paperCondition: ['boxCond', 'instrCond'],
  stickers: ['stickers'], locations: ['location'], themes: ['theme'], acquisition: ['acquisition'],
};

const items = rows => rows.map(([id, label, color]) => (color ? { id, label, color } : { id, label }));
export const DEFAULT_LISTS = {
  status: items([
    ['to-check', 'Needs checking', '#7a7d86'], ['incomplete', 'Incomplete', '#d01012'],
    ['restoring', 'In restoration', '#0055bf'], ['complete', 'Complete', '#237841'],
    ['sealed', 'Sealed', '#b88a00'], ['for-sale', 'For sale', '#c45a00'], ['sold', 'Sold', '#4b4e56'],
  ]),
  physical: items([['built', 'Built'], ['disassembled', 'Disassembled'], ['bagged', 'Bagged'], ['displayed', 'On display']]),
  condition: items([['excellent', 'Excellent'], ['good', 'Good'], ['worn', 'Worn'], ['yellowed', 'Yellowed']]),
  box: items([['yes', 'Yes'], ['no', 'No'], ['front', 'Front panel only']]),
  instructions: items([['yes', 'Yes'], ['no', 'No'], ['copy', 'Copy / print'], ['digital', 'Digital']]),
  paperCondition: items([['mint', 'Mint'], ['good', 'Good'], ['damaged', 'Damaged']]),
  stickers: items([['applied', 'Applied'], ['unapplied', 'Not applied'], ['missing', 'Missing']]),
  acquisition: items([['bought', 'Bought'], ['gift', 'Gift'], ['trade', 'Trade'], ['inherited', 'Inherited'], ['found', 'Found']]),
  locations: [],
  restoreTypes: items([
    ['cleaning', 'Cleaning'], ['retrobright', 'Retrobrighting'], ['replacement', 'Part replacement'],
    ['repair', 'Repair'], ['stickers', 'Stickers'], ['paper', 'Box / instructions'], ['other', 'Other'],
  ]),
  costTypes: items([['shipping', 'Shipping'], ['parts', 'Replacement parts'], ['display', 'Display / storage'], ['other', 'Other']]),
  themes: items([
    ['city', 'City'], ['castle', 'Castle'], ['space', 'Space'], ['pirates', 'Pirates'], ['technic', 'Technic'],
    ['star-wars', 'Star Wars'], ['creator', 'Creator'], ['other', 'Other'],
  ]),
};

// Settings shared by every device (synced through inventory.json).
export const DEFAULT_SETTINGS = {
  prices: { region: 'europe', vat: 'Y' },
  // Valuation adjustments in percent, applied to the used market price.
  valuation: {
    noBox: 15, boxFront: 8, boxDamaged: 5, noInstr: 10, instrCopy: 7, instrDamaged: 3,
    missingWeight: 2, maxMissing: 60,
    condition: { excellent: 0, good: 5, worn: 15, yellowed: 25 },
  },
  look: { theme: 'classic', accent: '', font: 'rubik', size: 'normal', mode: 'auto' },
};

const fresh = () => ({
  app: 'brick-inventory-management', schema: 3,
  lists: structuredClone(DEFAULT_LISTS), listsUpdated: 0, sets: {}, notes: {}, wishlist: {}, deleted: {},
  settings: structuredClone(DEFAULT_SETTINGS), settingsUpdated: 0,
});

const isObj = v => v && typeof v === 'object' && !Array.isArray(v);
// Keeps the saved values and adds defaults that are new in this version.
function deepFill(base, v) {
  if (!isObj(base)) return v === undefined || v === null ? base : v;
  const out = { ...(isObj(v) ? v : {}) };
  for (const k of Object.keys(base)) out[k] = deepFill(base[k], out[k]);
  return out;
}

function normalize(d) {
  d = d && typeof d === 'object' ? d : {};
  const f = fresh();
  const out = {
    ...f, ...d, lists: { ...f.lists, ...(d.lists || {}) },
    sets: d.sets || {}, notes: d.notes || {}, wishlist: d.wishlist || {}, deleted: d.deleted || {},
    settings: deepFill(DEFAULT_SETTINGS, d.settings),
  };
  for (const k of Object.keys(f.lists)) if (!Array.isArray(out.lists[k])) out.lists[k] = f.lists[k];
  return migrate(out);
}

// Upgrades data saved by older versions (schema 1 -> 2 -> 3).
// Schema 3 only adds new parts (costs, wishlist, settings), filled in by normalize().
function migrate(d) {
  if ((d.schema || 1) < 2) migrate2(d);
  d.schema = 3;
  return d;
}
function migrate2(d) {
  const st = d.lists.status;
  if (!st.some(x => x.id === 'for-sale')) {
    const i = st.findIndex(x => x.id === 'sold');
    st.splice(i < 0 ? st.length : i, 0, { id: 'for-sale', label: 'For sale', color: '#c45a00' });
  }
  for (const s of Object.values(d.sets)) {
    if (s.acquired && !s.acquiredFrom) s.acquiredFrom = s.acquired;
    delete s.acquired;
    if (!s.acquisition && s.price) s.acquisition = 'bought';
  }
}

// Newest version of each set and note wins; deletions win over older edits; newest lists win.
export function merge(a, b) {
  const out = normalize({ ...b, deleted: { ...(b.deleted || {}) } });
  for (const [id, t] of Object.entries(a.deleted || {})) if (!(out.deleted[id] >= t)) out.deleted[id] = t;
  for (const kind of ['sets', 'notes', 'wishlist']) {
    out[kind] = {};
    for (const id of new Set([...Object.keys(a[kind] || {}), ...Object.keys(b[kind] || {})])) {
      const x = a[kind]?.[id], y = b[kind]?.[id];
      const s = !x ? y : !y ? x : (x.updated || 0) >= (y.updated || 0) ? x : y;
      if (out.deleted[id] && out.deleted[id] >= (s.updated || 0)) continue;
      out[kind][id] = s;
    }
  }
  if ((a.listsUpdated || 0) > (b.listsUpdated || 0)) { out.lists = a.lists; out.listsUpdated = a.listsUpdated; }
  if ((a.settingsUpdated || 0) > (b.settingsUpdated || 0)) { out.settings = normalize(a).settings; out.settingsUpdated = a.settingsUpdated; }
  return out;
}

// modified: when inventory.json was last stored on Dropbox (ISO time), from any device.
export const state = { data: fresh(), rev: null, modified: null, dirty: false, saving: false, loaded: false, sync: 'idle', msg: '' };

const subs = new Set();
export const subscribe = f => subs.add(f);
const emit = kind => subs.forEach(f => f(kind));
function setSync(s, msg = '') { state.sync = s; state.msg = msg; emit('sync'); }
function fail(e) {
  if (e.code === 'not_linked') { setSync('error', e.message); emit('unlinked'); return; }
  setSync(e.code === 'offline' ? 'offline' : 'error', e.message);
}

function keepLocal() {
  try { localStorage.setItem(CACHE_KEY, JSON.stringify({ data: state.data, rev: state.rev, modified: state.modified, dirty: state.dirty })); }
  catch (e) { console.warn('Could not keep the local copy:', e.message); }
}
export function restoreLocal() {
  try {
    const c = JSON.parse(localStorage.getItem(CACHE_KEY));
    if (c?.data) { state.data = normalize(c.data); state.rev = c.rev || null; state.modified = c.modified || null; state.dirty = !!c.dirty; return true; }
  } catch {}
  return false;
}
export async function clearLocal() {
  try { localStorage.removeItem(CACHE_KEY); localStorage.removeItem(PRICES_KEY); } catch {}
  prices.data = null; prices.checked = 0;
  try { await caches.delete(PHOTO_CACHE); } catch {}
  Object.assign(state, { data: fresh(), rev: null, modified: null, dirty: false, loaded: false });
  emit('data');
}

async function pull() {
  const f = await dbx.download(FILE);
  if (!f) return { data: null, rev: null, modified: null };
  let parsed;
  try { parsed = JSON.parse(await f.blob.text()); }
  catch { throw new dbx.DbxError('corrupt', 'inventory.json on Dropbox is not valid JSON. Fix or remove it, then sync again.'); }
  return { data: normalize(parsed), rev: f.rev, modified: f.modified };
}

export async function load() {
  setSync('loading');
  try {
    const r = await pull();
    if (!r.data) state.dirty = true;                       // first run: create the file
    else state.data = state.dirty ? merge(state.data, r.data) : r.data;
    state.rev = r.rev; state.modified = r.modified; state.loaded = true; keepLocal(); emit('data');
    if (state.dirty) schedule(300); else setSync('saved');
  } catch (e) { state.loaded = true; emit('data'); fail(e); }
}

export async function refresh() {
  if (state.saving) return;
  if (state.dirty) return flush();
  setSync('loading');
  try {
    const r = await pull();
    if (r.data && r.rev !== state.rev) { state.data = r.data; state.rev = r.rev; state.modified = r.modified; keepLocal(); emit('data'); }
    else if (r.modified && r.modified !== state.modified) { state.modified = r.modified; keepLocal(); emit('sync'); }
    setSync('saved');
  } catch (e) { fail(e); }
}

let timer = null;
function schedule(ms = 2000) { clearTimeout(timer); timer = setTimeout(flush, ms); }

// Call after changing state.data. Pass the id of the set (or note) that changed.
export function changed(id) {
  const item = id && (state.data.sets[id] || state.data.notes[id] || state.data.wishlist[id]);
  if (item) item.updated = Date.now();
  state.dirty = true; keepLocal(); setSync('pending'); emit('data'); schedule();
}
export function listsChanged() { state.data.listsUpdated = Date.now(); changed(); }
export function settingsChanged() { state.data.settingsUpdated = Date.now(); changed(); }

/* ---------- market prices: /prices.json, written every night by the price updater ---------- */
export const PRICES_FILE = '/prices.json';
const PRICES_KEY = 'bim.prices';
export const prices = { data: null, checked: 0 };
try { prices.data = JSON.parse(localStorage.getItem(PRICES_KEY)) || null; } catch {}

// Reads prices.json at most every 30 minutes (it changes once a night).
export async function loadPrices(force = false) {
  if (!dbx.isLinked() || (!force && Date.now() - prices.checked < 30 * 60e3)) return;
  prices.checked = Date.now();
  try {
    const f = await dbx.download(PRICES_FILE);
    if (!f) return;
    const d = JSON.parse(await f.blob.text());
    if (JSON.stringify(d) === JSON.stringify(prices.data)) return;
    prices.data = d;
    try { localStorage.setItem(PRICES_KEY, JSON.stringify(d)); } catch {}
    emit('data');
  } catch {}
}

export async function flush() {
  clearTimeout(timer);
  if (!state.dirty || state.saving || !dbx.isLinked()) return;
  state.saving = true; setSync('saving');
  let wait = 0;
  try {
    for (let i = 0; i < 4; i++) {
      const body = JSON.stringify(state.data, null, 1);
      try {
        const u = await dbx.upload(FILE, new Blob([body], { type: 'application/json' }), state.rev);
        state.rev = u.rev; state.modified = u.modified;
        if (JSON.stringify(state.data, null, 1) === body) state.dirty = false;
        keepLocal();
        break;
      } catch (e) {
        if (e.code !== 'conflict') throw e;
        const r = await pull();                              // changed elsewhere: merge and retry
        state.data = r.data ? merge(state.data, r.data) : state.data;
        state.rev = r.rev; state.modified = r.modified; keepLocal(); emit('data');
      }
    }
    setSync(state.dirty ? 'pending' : 'saved');
  } catch (e) { fail(e); wait = 20000; }
  finally { state.saving = false; if (state.dirty) schedule(wait || 1500); }
}

/* ---------- photos ---------- */
const urls = new Map();
const cacheUrl = p => new URL('./__photos' + p, location.href).href;
async function cachePut(p, blob) {
  try { const c = await caches.open(PHOTO_CACHE); await c.put(cacheUrl(p), new Response(blob, { headers: { 'Content-Type': 'image/jpeg' } })); } catch {}
}

export async function photoURL(p) {
  if (urls.has(p)) return urls.get(p);
  let blob = null;
  try { const c = await caches.open(PHOTO_CACHE); const hit = await c.match(cacheUrl(p)); if (hit) blob = await hit.blob(); } catch {}
  if (!blob) {
    const f = await dbx.download(p);
    if (!f) throw new dbx.DbxError('missing', 'Photo not found on Dropbox.');
    blob = f.blob; cachePut(p, blob);
  }
  const u = URL.createObjectURL(blob); urls.set(p, u); return u;
}

export async function uploadPhoto(setId, file) {
  const blob = await shrink(file);
  const p = `/photos/${setId}-${Date.now().toString(36)}.jpg`;
  await dbx.upload(p, blob, null);
  urls.set(p, URL.createObjectURL(blob)); cachePut(p, blob);
  return p;
}

export async function deletePhoto(p) {
  try { await dbx.remove(p); } catch {}
  try { const c = await caches.open(PHOTO_CACHE); await c.delete(cacheUrl(p)); } catch {}
  urls.delete(p);
}

function shrink(file, max = 1400) {
  return new Promise(res => {
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      c.toBlob(b => res(b || file), 'image/jpeg', 0.82);
    };
    img.onerror = () => { URL.revokeObjectURL(url); res(file); };
    img.src = url;
  });
}
