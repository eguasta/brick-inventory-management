// Wishlist: sets to buy, the price offered compared with the market, and what was bought from it.
import * as store from '../store.js';
import * as val from '../value.js';
import * as cat from '../catalog.js';
import { esc, uid, num, numOrNull, money, fmtDate } from '../util.js';
import { state, sets, labelOf, isSold, paidOf, setTitle, copyKey, applyCatalog, themeIdFor, pricesData, UNPAID, SEALED } from '../model.js';
import { route, ui, toast, ask, run } from '../ui/core.js';
import { statusTag, photoBox, blLink, viewToggle, collection, priceStatusNote } from '../ui/widgets.js';
import { askNewSet, catalogSearchBox } from './add.js';

const wishes = () => state.data.wishlist || {};
const ownedCount = w => Object.values(sets()).filter(s => !isSold(s) && copyKey(s) === copyKey(w)).length;
function wishVerdict(w) {
  const cmp = val.versusMarket(w.offer, val.priceEntry(pricesData(), w), w.cond === 'N' ? 'N' : 'U');
  return cmp ? `<span class="tag ${cmp.pct <= 0 ? 'good' : 'bad'}">${cmp.pct <= 0 ? '−' : '+'}${Math.abs(Math.round(cmp.pct))}% vs market</span>` : '';
}

export function wishlistPage() {
  const items = Object.entries(wishes()).sort((a, b) => (b[1].created || 0) - (a[1].created || 0));
  const bought = Object.entries(sets()).filter(([, s]) => s.fromWish)
    .sort((a, b) => String(b[1].acquiredDate || '').localeCompare(String(a[1].acquiredDate || '')));
  const paid = bought.reduce((a, [, s]) => a + paidOf(s), 0);
  return `<section>
    <div class="head"><h1>Wishlist <small>${items.length || ''}</small></h1><span class="row2">${viewToggle()}<a class="btn pri" href="#/wishadd">+ Add a set</a></span></div>
    <p class="note">Sets you want to buy. Open one to enter the price you are offered and compare it with the market. ${priceStatusNote()}</p>
    ${items.length ? collection(items, {
        href: id => '#/wish/' + encodeURIComponent(id), copies: false,
        meta: w => [w.year, w.theme, w.cond === 'N' ? 'New' : 'Used', num(w.offer) ? 'offered ' + money(num(w.offer)) : '', ownedCount(w) ? `you own ${ownedCount(w)}` : ''],
        right: (id, w) => wishVerdict(w) })
      : '<p class="empty">The wishlist is empty.</p>'}
    ${bought.length ? `<h2>Bought from the wishlist <small>${bought.length} · ${money(paid)} paid</small></h2>
      ${collection(bought, { copies: false,
        meta: s => [s.acquiredDate ? 'bought ' + fmtDate(s.acquiredDate) : '', UNPAID.includes(s.acquisition) ? labelOf('acquisition', s.acquisition) : 'paid ' + money(paidOf(s)), num(s.fromWish.maxPrice) ? 'max ' + money(num(s.fromWish.maxPrice)) : '', isSold(s) ? 'since sold' : ''],
        right: (id, s) => statusTag(s.status) })}` : ''}
  </section>`;
}

export function wishPage(id) {
  const w = wishes()[id];
  if (!w) return `<p class="empty">${state.loaded ? 'This wishlist item does not exist.' : 'Loading…'}</p><p><a href="#/wishlist">Back to the wishlist</a></p>`;
  const cond = w.cond === 'N' ? 'N' : 'U';
  const e = val.priceEntry(pricesData(), w);
  const base = val.marketBase(e, cond);
  const stock = e?.stock?.[cond];
  const over = num(w.maxPrice) && num(w.offer) > num(w.maxPrice);
  const f = (k, label, extra = '') => `<label>${label}<input id="w-${k}-${esc(id)}" data-w="${k}" data-id="${esc(id)}" value="${esc(w[k])}" ${extra}></label>`;
  return `<section>
    <div class="head sticky"><a href="#/wishlist" class="back">← <span>Wishlist</span></a><h1>${esc(setTitle(w))}</h1>${wishVerdict(w)}</div>
    <div class="card wish">
    <div class="wtop">${photoBox(w, 'thumb')}
      <span><b>${esc(setTitle(w))}</b><span class="meta">${[w.year, w.theme, w.pieces ? w.pieces + ' pieces' : ''].filter(Boolean).map(esc).join(' · ')}
        · <a href="${blLink(w)}" target="_blank" rel="noopener">BrickLink</a></span></span></div>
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
    </div>
  </section>`;
}

export const wishAddPage = () => `<section class="addpage">
    <div class="head"><a class="back" href="#/wishlist">← Wishlist</a><h1>Add to the wishlist</h1></div>
    ${catalogSearchBox()}
    <p class="note">Prices for new wishlist sets are fetched in the next weekly price update.</p>
  </section>`;

// "Bought it": the wishlist item becomes a set; the wishlist details are kept on the set (fromWish).
async function buy(wid) {
  const w = wishes()[wid]; if (!w) return;
  const base = await askNewSet(`Add ${setTitle(w)} to the collection`, { acquisition: 'bought', status: w.cond === 'N' ? SEALED : '' }); if (!base) return;
  const nid = uid(), row = cat.catalog()?.byNum.get(w.catalogNum);
  const s = sets()[nid] = { ...base, price: base.acquisition === 'bought' ? numOrNull(w.offer) : null, acquiredFrom: w.seller || '', notes: w.note || '',
    fromWish: { added: w.created ? new Date(w.created).toISOString().slice(0, 10) : '', cond: w.cond || '', maxPrice: numOrNull(w.maxPrice), offer: numOrNull(w.offer) } };
  if (row) applyCatalog(s, row, true);
  else Object.assign(s, { catalogNum: w.catalogNum, number: w.number, name: w.name, year: w.year, pieces: numOrNull(w.pieces), img: w.img, theme: themeIdFor(w.theme) });
  delete wishes()[wid]; state.data.deleted[wid] = Date.now();
  store.changed(nid);
  location.hash = '#/set/' + encodeURIComponent(nid); toast('Moved to your collection');
}

export const on = {
  change(t) {
    if (!t.dataset.w) return false;
    const w = wishes()[t.dataset.id], k = t.dataset.w;
    if (w) { w[k] = store.NUMBER_FIELDS.has(k) ? numOrNull(t.value) : t.value.trim(); store.changed(t.dataset.id); }
    return true;
  },
  click(b) {
    if (b.dataset.cat && route().name === 'wishadd') {
      const row = cat.catalog()?.byNum.get(b.dataset.cat); if (!row) return true;
      if (Object.values(wishes()).some(w => w.catalogNum === row[0])) { location.hash = '#/wishlist'; toast(row[0] + ' is already on the wishlist'); return true; }
      const wid = uid(), [main] = cat.themePath(row[3]);
      (state.data.wishlist ||= {})[wid] = { catalogNum: row[0], number: row[0].replace(/-1$/, ''), name: row[1], year: row[2] ? String(row[2]) : '',
        theme: main || '', pieces: row[4] || null, img: cat.imageUrl(row), cond: 'U', offer: null, maxPrice: null, seller: '', note: '', created: Date.now() };
      store.changed(wid); ui.catQuery = '';
      location.hash = '#/wishlist'; toast('Added to the wishlist'); return true;
    }
    if (b.dataset.wishBuy) return run(() => buy(b.dataset.wishBuy));
    if (b.dataset.wishDel) return run(async () => {
      const wid = b.dataset.wishDel, w = wishes()[wid]; if (!w) return;
      if (!await ask({ title: 'Remove from the wishlist?', body: `<p><b>${esc(setTitle(w))}</b></p>`, ok: 'Remove', danger: true })) return;
      delete wishes()[wid]; state.data.deleted[wid] = Date.now(); store.changed();
      if (route().name === 'wish') location.hash = '#/wishlist';
    });
    return false;
  },
};
