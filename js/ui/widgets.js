// Pieces of screen used by several pages: tags, pictures, set lists and grids, form fields, links, bar charts.
import { imgUrl } from '../parts-db.js';
import * as store from '../store.js';
import * as val from '../value.js';
import { esc, whenText, numInput, currency, CURRENCIES } from '../util.js';
import { list, labelOf, pricesData, setTitle, copyLabel, REQUIRED } from '../model.js';
import { view, ui, render } from './core.js';

/* ---- status tag ---- */
export function statusTag(id) {
  const it = list('status').find(x => x.id === id);
  if (!it) return '';
  const c = /^#[0-9a-f]{6}$/i.test(it.color || '') ? it.color : '#7a7d86';
  const [r, g, b] = [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
  const ink = (r * 299 + g * 587 + b * 114) / 1000 > 150 ? '#1b1b1f' : '#fff';
  return `<span class="tag" style="background:${c};color:${ink}">${esc(it.label)}</span>`;
}

/* ---- pictures: your photo (Dropbox), else the catalog image, else the set number ---- */
const safeImg = u => /^https:\/\/cdn\.rebrickable\.com\//.test(u || '') ? u : '';
export const photoBox = (s, cls = 'ph') => `<div class="${cls}${!s.photo && safeImg(s.img) ? ' cat' : ''}">${s.photo
  ? `<img data-photo="${esc(s.photo)}" alt="Photo of set ${esc(s.number)}">`
  : safeImg(s.img) ? `<img src="${esc(s.img)}" alt="Set ${esc(s.number)}" loading="lazy" referrerpolicy="no-referrer">`
  : `<span class="ph-num">${esc(s.number || '?')}</span>`}</div>`;

// Loads the Dropbox photos on the page.
export function hydratePhotos() {
  view.querySelectorAll('img[data-photo]:not([src])').forEach(img => {
    store.photoURL(img.dataset.photo).then(u => { img.src = u; })
      .catch(() => { const s = document.createElement('span'); s.className = 'ph-num small'; s.textContent = 'Photo not available'; img.replaceWith(s); });
  });
}

/* ---- links to BrickLink, Brickset and Rebrickable ---- */
export const blLink = s => `https://www.bricklink.com/v2/catalog/catalogitem.page?S=${encodeURIComponent(val.blNumber(s))}#T=P`;
const bsLink = s => `https://brickset.com/sets/${encodeURIComponent(val.blNumber(s))}`;
const blPart = code => `https://www.bricklink.com/v2/catalog/catalogitem.page?P=${encodeURIComponent(code)}`;
const bsPart = code => `https://brickset.com/parts?query=${encodeURIComponent(code)}`;
export const extA = (href, label) => `<a class="ext" href="${href}" target="_blank" rel="noopener">${label}</a>`;
// Rows that are links already cannot hold another <a>: these spans open the page instead (see app.js).
const extS = (href, label) => `<span class="ext" role="link" tabindex="0" data-ext="${href}">${label}</span>`;
export const setLinks = (s, nested) => val.blNumber(s) ? `<span class="extl">${(nested ? extS : extA)(blLink(s), 'BrickLink')}${(nested ? extS : extA)(bsLink(s), 'Brickset')}</span>` : '';
export const partLinks = code => code ? `<span class="extl">${extA(blPart(code), 'BrickLink')}${extA(bsPart(code), 'Brickset')}</span>` : '<span></span>';
export const rebrickableLink = s => s.catalogNum ? extA(`https://rebrickable.com/sets/${encodeURIComponent(s.catalogNum)}/`, 'Rebrickable') : '';

/* ---- market prices ---- */
export const REGIONS = [['europe', 'Europe'], ['eu', 'European Union'], ['north_america', 'North America'], ['asia', 'Asia'], ['oceania', 'Oceania'], ['', 'Whole world']];
export const pricesWhen = () => pricesData()?.updated ? whenText(pricesData().updated) : '';
export function priceStatusNote() {
  return pricesData() ? `Market prices updated ${esc(pricesWhen())}.`
    : 'Market prices are not set up yet: see <a href="#/settings">Settings → Prices</a>. Until then only your own valuations are used.';
}

/* ---- list or grid of sets ---- */
// The choice is shared by every section and remembered on this device.
export const viewToggle = () => `<span class="seg" role="group" aria-label="View">
  <button data-view="list" aria-pressed="${ui.setsView === 'list'}" title="List">☰ List</button><button data-view="grid" aria-pressed="${ui.setsView === 'grid'}" title="Grid">▦ Grid</button></span>`;

// o.href(id, s), o.meta(s, id): plain-text parts joined by " · ", o.sub(id, s): extra html line,
// o.right(id, s): html on the right / bottom, o.links: BrickLink and Brickset links, o.copies: false hides "Copy 1 of 2".
export function collection(items, o = {}) {
  const href = o.href || (id => '#/set/' + encodeURIComponent(id));
  const meta = (id, s) => [s.invId, ...(o.meta ? o.meta(s, id) : [labelOf('themes', s.theme), s.year, labelOf('locations', s.location)]), o.copies === false ? '' : copyLabel(id, s)].filter(Boolean).map(esc).join(' · ');
  const right = o.right || ((id, s) => statusTag(s.status));
  const sub = o.links ? (id, s) => (o.sub ? o.sub(id, s) : '') + setLinks(s, true) : o.sub || (() => '');
  if (ui.setsView === 'grid') return `<div class="grid">${items.map(([id, s]) => `<a class="card set" href="${href(id, s)}">
      ${photoBox(s)}
      <span class="in"><span class="num">${esc(s.number || 'No number')}</span><b class="nm">${esc(s.name || 'Untitled')}</b>
      <span class="meta">${meta(id, s) || '&nbsp;'}</span>${sub(id, s)}<span class="tags">${right(id, s)}</span></span></a>`).join('')}</div>`;
  return `<div class="rows setlist">${items.map(([id, s]) => `<a class="srow" href="${href(id, s)}">${photoBox(s, 'thumb')}
      <span><b>${esc(setTitle(s))}</b><span class="meta">${meta(id, s)}</span>${sub(id, s)}</span>
      ${right(id, s)}</a>`).join('')}</div>`;
}
// One compact row (home page).
export const setRow = (id, s) => `<a class="srow" href="#/set/${encodeURIComponent(id)}">${photoBox(s, 'thumb')}
  <span><b>${esc(setTitle(s))}</b><span class="meta">${[s.invId, labelOf('themes', s.theme), s.year].filter(Boolean).map(esc).join(' · ')}</span></span>
  ${statusTag(s.status)}</a>`;

/* ---- form fields bound to a set (data-f = field name; saved by the set page) ---- */
export function pick(field, listKey, text, s) {
  const v = s[field] || '';
  if (REQUIRED.includes(field) && !v) text += ' <span class="req">required</span>';
  const known = list(listKey).some(x => x.id === v);
  return `<label>${text}<select id="f-${field}" data-f="${field}"><option value="">—</option>
    ${list(listKey).map(x => `<option value="${esc(x.id)}"${x.id === v ? ' selected' : ''}>${esc(x.label)}</option>`).join('')}
    ${v && !known ? `<option value="${esc(v)}" selected>(removed item)</option>` : ''}</select></label>`;
}
// Number fields show the stored number with the chosen decimal separator and are checked while typing (data-n).
// Amount fields (store.CUR_FIELD) get a currency menu next to them (data-fc: the field that holds the currency).
export const text = (field, label, s, extra = '') => store.CUR_FIELD[field]
  ? `<label>${label}${amountBox(`<input id="f-${field}" data-f="${field}" data-n="1" value="${esc(numInput(s[field]))}" ${extra}>`, s[store.CUR_FIELD[field]], `id="f-${store.CUR_FIELD[field]}" data-fc="${store.CUR_FIELD[field]}"`)}</label>`
  : store.NUMBER_FIELDS.has(field)
  ? `<label>${label}<input id="f-${field}" data-f="${field}" data-n="1" value="${esc(numInput(s[field]))}" ${extra}></label>`
  : `<label>${label}<input id="f-${field}" data-f="${field}" value="${esc(s[field])}" ${extra}></label>`;
// The currency menu of an amount: its own currency, or the Settings one for a new amount.
export const curSelect = (cur, attrs = '') => `<select class="cur" ${attrs} aria-label="Currency">${CURRENCIES.map(([c, l]) => `<option value="${c}" title="${esc(l)}"${c === (cur || currency()) ? ' selected' : ''}>${c}</option>`).join('')}</select>`;
// An amount input followed by its currency menu.
export const amountBox = (input, cur, attrs) => `<span class="amt">${input}${curSelect(cur, attrs)}</span>`;
// The currency chosen next to an amount input.
export const curNextTo = el => el?.closest('.amt, .unit')?.querySelector('select.cur')?.value;
export const fixed = (label, value) => `<label>${label}<input value="${esc(value)}" disabled></label>`;
export const dateField = (field, label, s) => `<label>${label}<input type="date" id="f-${field}" data-f="${field}" value="${esc(s[field])}"></label>`;

/* ---- horizontal bar list: one measure, one colour, values written next to each bar ---- */
export function bars(rows, fmt = v => String(v)) {
  const max = Math.max(...rows.map(r => r[1]), 0);
  if (!rows.length || !max) return '<p class="note">No data yet.</p>';
  return `<div class="bars">${rows.map(([label, v, href]) => {
    const w = Math.max(v > 0 ? 1.5 : 0, v / max * 100);
    const lab = href ? `<a href="${href}">${esc(label)}</a>` : esc(label);
    return `<div class="bar" title="${esc(label)}: ${esc(fmt(v))}"><span class="bl">${lab}</span>
      <span class="bt"><span class="bf" style="width:${w.toFixed(1)}%"></span></span><span class="bv">${esc(fmt(v))}</span></div>`;
  }).join('')}</div>`;
}

/* ---- events shared by all pages ---- */
export const on = {
  click(b) {
    if (!b.dataset.view) return false;
    ui.setsView = b.dataset.view;
    try { localStorage.setItem('bim.setsView', ui.setsView); } catch {}
    render(); return true;
  },
};

// Photo of a part from the parts database (Rebrickable images only).
export const partImg = (img, alt = '') => { const u = imgUrl(img); return /^https:\/\/cdn\.rebrickable\.com\//.test(u) ? `<img class="pimg" src="${esc(u)}" alt="${esc(alt)}" loading="lazy">` : '<span class="pimg"></span>'; };
