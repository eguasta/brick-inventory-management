// Inventory data: one JSON file on Dropbox (/inventory.json), photos in /photos/, weekly copies in /backups/.
// Keeps a local copy for fast start and offline viewing, saves automatically,
// and merges changes made on another device at the same time.
// The file format is described in README.md ("Data format"); SCHEMA is its version.
import * as dbx from './dropbox.js';
import { numOrNull, currency } from './util.js';

export const SCHEMA = 8;
const DAY = 864e5;
const KEEP_DELETED = 90 * DAY;     // deletions are remembered this long, so other devices can apply them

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
  prices: { region: 'europe', vat: 'Y', amazon: 'it' },   // amazon: the Amazon store of the Keepa charts
  // Valuation adjustments in percent, applied to the used market price.
  valuation: {
    noBox: 15, boxFront: 8, boxDamaged: 5, noInstr: 10, instrCopy: 7, instrDamaged: 3,
    missingWeight: 2, maxMissing: 60,
    condition: { excellent: 0, good: 5, worn: 15, yellowed: 25 },
  },
  look: { theme: 'classic', accent: '', logo: 'classic', font: 'rubik', size: 'normal', mode: 'auto' },
  format: { decimal: ',', currency: 'EUR' },   // decimal separator (',' or '.') and currency proposed for new amounts (ISO 4217)
};

const fresh = () => ({
  app: 'brick-inventory-management', schema: SCHEMA,
  lists: structuredClone(DEFAULT_LISTS), listsUpdated: 0, sets: {}, notes: {}, wishlist: {}, deleted: {}, nextInvNo: 1,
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

// Upgrades data saved by older versions (schema 1 -> 2 -> 3 -> 4 -> 5), then tidies it.
// Schema 3 only added new parts (costs, wishlist, settings), filled in by normalize().
// Schema 5 added inventory ids (SET-000001), given by assignInvIds() to every set that has none.
// Schema 6: a wishlist item keeps a list of offers seen around (offers) instead of one offer and seller.
// Schema 7: the currency of all amounts is recorded in settings.format.currency (ISO 4217 code; EUR for older files).
// Schema 8: every amount carries its own currency code (see migrate8); settings.format.currency is the one for new amounts.
function migrate(d) {
  const from = d.schema || 1;
  if (from < 2) migrate2(d);
  if (from < 4) migrate4(d);
  if (from < 6) migrate6(d);
  if (from < 7) d.settings.format.currency = 'EUR';   // everything recorded so far is in euro
  if (from < 8) migrate8(d);
  d.schema = SCHEMA;
  pruneDeleted(d);
  assignInvIds(d);
  return d;
}

/* ---------- inventory ids ---------- */
// Every physical copy has an inventory id, SET-000001, SET-000002, …: given once, never changed
// (whatever the status, also when sold) and never reused (nextInvNo only grows).
export const invIdOf = n => 'SET-' + String(n).padStart(6, '0');
export const invNo = id => { const m = /^SET-(\d{6,})$/.exec(id || ''); return m ? +m[1] : 0; };
// Gives the next id to each set without one, oldest first. If two sets share an id (made offline on two
// devices), the older keeps it and the newer gets a new one. bump: mark changed sets as updated.
function assignInvIds(d, bump = false) {
  const all = Object.entries(d.sets).sort((a, b) => (a[1].created || 0) - (b[1].created || 0) || a[0].localeCompare(b[0]));
  let next = Math.max(+d.nextInvNo || 1, ...all.map(([, s]) => invNo(s.invId) + 1));
  const seen = new Set(), todo = [];
  for (const [, s] of all) {
    if (invNo(s.invId) && !seen.has(s.invId)) seen.add(s.invId);
    else todo.push(s);
  }
  for (const s of todo) { s.invId = invIdOf(next++); if (bump) s.updated = Date.now(); }
  d.nextInvNo = next;
  return todo.length;
}
// Schema 4: amounts and counts are stored as numbers (null when empty) instead of text.
const SET_NUMBERS = ['price', 'salePrice', 'askingPrice', 'manualValue', 'pieces'];
const WISH_NUMBERS = ['offer', 'maxPrice'];
function migrate4(d) {
  for (const s of Object.values(d.sets)) {
    for (const k of SET_NUMBERS) if (k in s) s[k] = numOrNull(s[k]);
    if (s.year !== undefined && s.year !== null) s.year = String(s.year);
    for (const p of s.missing || []) { p.need = numOrNull(p.need) ?? 1; p.have = numOrNull(p.have) ?? 0; }
    for (const r of s.restorations || []) r.cost = numOrNull(r.cost);
    for (const c of s.costs || []) c.amount = numOrNull(c.amount) ?? 0;
    if (s.fromWish) for (const k of WISH_NUMBERS) s.fromWish[k] = numOrNull(s.fromWish[k]);
  }
  for (const w of Object.values(d.wishlist)) {
    for (const k of WISH_NUMBERS) if (k in w) w[k] = numOrNull(w[k]);
    if ('pieces' in w) w.pieces = numOrNull(w.pieces);
  }
}
// Schema 6: the single "price offered" and "seller" of a wishlist item become its first offer.
function migrate6(d) {
  for (const [id, w] of Object.entries(d.wishlist)) {
    w.offers ||= [];
    if (numOrNull(w.offer) !== null || w.seller) w.offers.push({ id: id + '-o1', price: numOrNull(w.offer), shipping: null, where: w.seller || '',
      cond: w.cond === 'N' ? 'N' : 'U', box: '', instructions: '', url: '', date: w.created ? new Date(w.created).toISOString().slice(0, 10) : '', note: '' });
    delete w.offer; delete w.seller;
    w.priority ||= 'nice';
  }
}
// Fields of a set or wishlist item that hold numbers (the screens store them with numOrNull).
export const NUMBER_FIELDS = new Set([...SET_NUMBERS, ...WISH_NUMBERS]);
// Amount fields of a set or wishlist item and the field next to each that holds its currency (ISO 4217).
// Costs, restorations and offers keep theirs in "cur"; the "in" and "out" movements of the history in amount + cur.
export const CUR_FIELD = { price: 'priceCur', salePrice: 'saleCur', askingPrice: 'askingCur', manualValue: 'valueCur', maxPrice: 'maxCur' };
// Schema 8: every amount recorded before gets the currency of the collection (settings.format.currency, EUR),
// and the "in" and "out" movements get the purchase and sale amount.
function migrate8(d) {
  const c = d.settings.format.currency || 'EUR';
  const stamp = (o, k, ck) => { if (o && numOrNull(o[k]) !== null && !o[ck]) o[ck] = c; };
  for (const s of Object.values(d.sets)) {
    for (const [k, ck] of Object.entries(CUR_FIELD)) stamp(s, k, ck);
    if (s.fromWish) { stamp(s.fromWish, 'maxPrice', 'maxCur'); stamp(s.fromWish, 'offer', 'offerCur'); }
    for (const r of s.restorations || []) stamp(r, 'cost', 'cur');
    for (const x of s.costs || []) stamp(x, 'amount', 'cur');
    for (const h of s.history || []) {
      if (h.type === 'out' && /^for /.test(h.note || '')) h.note = s.soldTo || '';   // the sale price was written in the note
    }
    syncMoves(s);
  }
  for (const w of Object.values(d.wishlist)) {
    stamp(w, 'maxPrice', 'maxCur');
    for (const o of w.offers || []) if (!o.cur && (numOrNull(o.price) !== null || numOrNull(o.shipping) !== null)) o.cur = c;
  }
}
// Copies the purchase price into the "in" movement of the history and the sale price into the last "out" one.
const UNPAID_ACQ = ['gift', 'inherited', 'found'];
export function syncMoves(s) {
  const h = s.history || [];
  const put = (e, amount, cur) => { if (!e) return; if (amount === null || amount === undefined) { delete e.amount; delete e.cur; } else { e.amount = amount; e.cur = cur || 'EUR'; } };
  put(h.find(x => x.type === 'in'), UNPAID_ACQ.includes(s.acquisition) ? null : numOrNull(s.price), s.priceCur);
  put([...h].reverse().find(x => x.type === 'out'), numOrNull(s.salePrice), s.saleCur);
}
// Stores an amount with its currency (the one chosen next to it; else the one it had; else the Settings one),
// or clears both, and updates the history.
export function setAmount(o, k, v, cur) {
  o[k] = v;
  const ck = CUR_FIELD[k];
  if (ck) { if (v === null || v === undefined) delete o[ck]; else o[ck] = cur || o[ck] || currency(); }
  if (o.history) syncMoves(o);
}
// Forgets deletions older than KEEP_DELETED.
function pruneDeleted(d) {
  const limit = Date.now() - KEEP_DELETED;
  for (const [id, t] of Object.entries(d.deleted)) if (!(t > limit)) delete d.deleted[id];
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
  out.nextInvNo = Math.max(+a.nextInvNo || 1, +b.nextInvNo || 1);
  assignInvIds(out, true);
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
  // upgraded: the file was written by an older version; it is saved again in the new format.
  return { data: normalize(parsed), rev: f.rev, modified: f.modified, upgraded: (parsed?.schema || 1) < SCHEMA };
}

export async function load() {
  setSync('loading');
  try {
    const r = await pull();
    if (!r.data) state.dirty = true;                       // first run: create the file
    else state.data = state.dirty ? merge(state.data, r.data) : r.data;
    if (r.upgraded) state.dirty = true;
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
export function changed(id, quiet) {
  const item = id && (state.data.sets[id] || state.data.notes[id] || state.data.wishlist[id]);
  if (item) item.updated = Date.now();
  assignInvIds(state.data);   // new sets get their inventory id here
  state.dirty = true; keepLocal(); setSync('pending'); if (!quiet) emit('data'); schedule();
}
export function listsChanged() { state.data.listsUpdated = Date.now(); changed(); }
export function settingsChanged() { state.data.settingsUpdated = Date.now(); changed(); }

/* ---------- backups ---------- */
// A copy of the data as a file, for "Download backup" in Settings.
export const backupJSON = () => JSON.stringify({ ...state.data, backupOf: 'inventory.json', backupAt: new Date().toISOString() }, null, 1);

// Checks a backup file and says what it holds; throws if it is not one.
export function readBackup(text) {
  let d;
  try { d = JSON.parse(text); } catch { throw new Error('This file is not valid JSON.'); }
  if (!d || typeof d !== 'object' || d.app !== 'brick-inventory-management' || typeof d.sets !== 'object')
    throw new Error('This file is not a Brick Inventory backup.');
  const data = normalize(d);
  delete data.backupOf; delete data.backupAt;
  return { data, sets: Object.keys(data.sets).length, wishlist: Object.keys(data.wishlist).length, notes: Object.keys(data.notes).length, at: d.backupAt || '' };
}

// Replaces the data with a backup. Everything in the backup is marked as changed now, and what is
// not in the backup is marked as deleted, so the backup also wins when merged with other devices.
export function restoreBackup(data) {
  const now = Date.now(), current = state.data;
  data.nextInvNo = Math.max(+data.nextInvNo || 1, +current.nextInvNo || 1);   // ids given since the backup are not reused
  for (const kind of ['sets', 'notes', 'wishlist']) {
    for (const id of Object.keys(current[kind] || {})) if (!data[kind][id]) data.deleted[id] = now;
    for (const [id, item] of Object.entries(data[kind])) { item.updated = now; delete data.deleted[id]; }
  }
  data.listsUpdated = now; data.settingsUpdated = now;
  state.data = data;
  state.dirty = true; keepLocal(); setSync('pending'); emit('data'); schedule(300);
}

// Once a week, the first save also stores a dated copy in /backups/ on Dropbox; the last 12 are kept.
const BACKUP_DIR = '/backups', BACKUP_KEEP = 12, BACKUP_EVERY = 7 * DAY, BACKUP_KEY = 'bim.lastBackup';
async function weeklyBackup(body) {
  let last = 0;
  try { last = +localStorage.getItem(BACKUP_KEY) || 0; } catch {}
  if (Date.now() - last < BACKUP_EVERY) return;
  try { localStorage.setItem(BACKUP_KEY, String(Date.now())); } catch {}
  const d = new Date(), name = `inventory-${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}.json`;
  try {
    await dbx.upload(`${BACKUP_DIR}/${name}`, new Blob([body], { type: 'application/json' }), null);
  } catch (e) { if (e.code !== 'conflict') { console.warn('Weekly backup failed:', e.message); return; } }   // conflict: already made today
  try {
    const files = (await dbx.list(BACKUP_DIR)).filter(f => /^inventory-\d{4}-\d\d-\d\d\.json$/.test(f.name)).sort((a, b) => b.name.localeCompare(a.name));
    for (const f of files.slice(BACKUP_KEEP)) await dbx.remove(f.path);
  } catch (e) { console.warn('Could not tidy old backups:', e.message); }
}

/* ---------- market prices: /prices.json, written every week by the price updater ---------- */
export const PRICES_FILE = '/prices.json';
const PRICES_KEY = 'bim.prices';
export const prices = { data: null, checked: 0 };
try { prices.data = JSON.parse(localStorage.getItem(PRICES_KEY)) || null; } catch {}

// Reads prices.json at most every 30 minutes (it changes once a week).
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
        weeklyBackup(body);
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
