// Wishlist: sets to buy. For each: the condition wanted, the most you would pay, the market reference,
// quick searches on the main sites, and the offers seen around (shops, fairs, online) to compare them.
import * as store from '../store.js';
import * as val from '../value.js';
import * as cat from '../catalog.js';
import { esc, uid, num, numOrNull, money, today, fmtDate, parseInput, isBadNum, numInput, numberHint, currency, moneyOf, sumOf } from '../util.js';
import { state, sets, labelOf, isSold, paidOf, setTitle, copyKey, applyCatalog, themeIdFor, pricesData, setAmount, syncMoves, UNPAID, SEALED } from '../model.js';
import { $, route, ui, render, toast, ask, run } from '../ui/core.js';
import { statusTag, photoBox, setLinks, rebrickableLink, extA, viewToggle, collection, priceStatusNote, amountBox, curNextTo, amazonBlock, keepaOk, saveAsin, keepaClick } from '../ui/widgets.js';
import { askNewSet, catalogSearchBox } from './add.js';

export const PRIORITIES = [['must', 'Must have'], ['nice', 'Nice to have'], ['someday', 'Someday']];
const prioLabel = p => PRIORITIES.find(x => x[0] === p)?.[1] || 'Nice to have';
const prioRank = p => Math.max(0, PRIORITIES.findIndex(x => x[0] === (p || 'nice')));

const wishes = () => state.data.wishlist || {};
const ownedCount = w => Object.values(sets()).filter(s => !isSold(s) && copyKey(s) === copyKey(w)).length;
const condOf = w => w.cond === 'N' ? 'N' : 'U';
const condText = c => c === 'N' ? 'New / sealed' : 'Used';
const yesNo = v => v === 'yes' ? 'yes' : v === 'no' ? 'no' : '?';

/* ---- offers ---- */
// Each offer has one currency (cur) for its price and shipping. Amounts in different currencies are not compared.
const curOf = o => o?.cur || 'EUR';
const total = o => num(o.price) + num(o.shipping);
// Cheapest first; offers in the Settings currency come before the others.
const sortedOffers = w => [...(w.offers || [])].filter(o => num(o.price))
  .sort((a, b) => (curOf(a) !== currency()) - (curOf(b) !== currency()) || total(a) - total(b));
const bestOffer = w => sortedOffers(w)[0];
const sameCur = (o, w) => curOf(o) === (w.maxCur || 'EUR');
const isDeal = w => { const b = bestOffer(w); return !!(b && num(w.maxPrice) && sameCur(b, w) && total(b) <= num(w.maxPrice)); };
// "−12% vs market" for a price in the given condition, or ''. Market prices are in the Settings currency.
function vsMarket(w, price, cond, cur) {
  if ((cur || 'EUR') !== currency()) return '';
  const cmp = val.versusMarket(price, val.priceEntry(pricesData(), w), cond);
  return cmp ? `<span class="tag ${cmp.pct <= 0 ? 'good' : 'bad'}">${cmp.pct <= 0 ? '−' : '+'}${Math.abs(Math.round(cmp.pct))}% vs market</span>` : '';
}
function vsMax(w, t, cur) {
  const max = num(w.maxPrice); if (!max || (cur || 'EUR') !== (w.maxCur || 'EUR')) return '';
  const d = t - max;
  return d <= 0 ? `<span class="pos">${money(-d, cur)} under your max</span>` : `<span class="neg">${money(d, cur)} over your max</span>`;
}

/* ---- quick searches on shopping sites ---- */
function shopLinks(w) {
  const q = encodeURIComponent('LEGO ' + (w.number || w.name || ''));
  return `<span class="extl">${[
    ['eBay', `https://www.ebay.it/sch/i.html?_nkw=${q}`],
    ['Vinted', `https://www.vinted.it/catalog?search_text=${q}`],
    ['Subito', `https://www.subito.it/annunci-italia/vendita/usato/?q=${q}`],
    ['Amazon', `https://www.amazon.it/s?k=${q}`],
  ].map(([l, h]) => extA(h, l)).join('')}</span>`;
}

/* ---- list ---- */
export function wishlistPage() {
  const items = Object.entries(wishes()).sort((a, b) => prioRank(a[1].priority) - prioRank(b[1].priority) || (b[1].created || 0) - (a[1].created || 0));
  const bought = Object.entries(sets()).filter(([, s]) => s.fromWish)
    .sort((a, b) => String(b[1].acquiredDate || '').localeCompare(String(a[1].acquiredDate || '')));
  const paid = sumOf(...bought.map(([, s]) => paidOf(s)));
  return `<section>
    <div class="head"><h1>Wishlist <small>${items.length || ''}</small></h1><span class="row2">${viewToggle()}<a class="btn pri" href="#/wishadd">+ Add a set</a></span></div>
    <p class="note">Sets you want to buy, most wanted first. Open one to record the offers you see around and compare them. ${priceStatusNote()}</p>
    ${items.length ? collection(items, {
        href: id => '#/wish/' + encodeURIComponent(id), copies: false,
        meta: w => { const b = bestOffer(w); return [prioLabel(w.priority), condText(condOf(w)), num(w.maxPrice) ? 'max ' + money(num(w.maxPrice), w.maxCur) : '',
          b ? `best ${money(total(b), curOf(b))}${b.where ? ' (' + b.where + ')' : ''}` : 'no offers yet', ownedCount(w) ? `you own ${ownedCount(w)}` : '']; },
        right: (id, w) => isDeal(w) ? '<span class="tag good">Deal</span>' : (bestOffer(w) ? vsMarket(w, total(bestOffer(w)), condOf(w), curOf(bestOffer(w))) : '') })
      : '<p class="empty">The wishlist is empty.</p>'}
    ${bought.length ? `<h2>Bought from the wishlist <small>${bought.length} · ${moneyOf(paid)} paid</small></h2>
      ${collection(bought, { copies: false,
        meta: s => [s.acquiredDate ? 'bought ' + fmtDate(s.acquiredDate) : '', UNPAID.includes(s.acquisition) ? labelOf('acquisition', s.acquisition) : 'paid ' + moneyOf(paidOf(s)), num(s.fromWish.maxPrice) ? 'max ' + money(num(s.fromWish.maxPrice), s.fromWish.maxCur) : '', isSold(s) ? 'since sold' : ''],
        right: (id, s) => statusTag(s.status) })}` : ''}
  </section>`;
}

/* ---- one set ---- */
export function wishPage(id) {
  const w = wishes()[id];
  if (!w) return `<p class="empty">${state.loaded ? 'This wishlist item does not exist.' : 'Loading…'}</p><p><a href="#/wishlist">Back to the wishlist</a></p>`;
  const cond = condOf(w), e = val.priceEntry(pricesData(), w);
  const base = val.marketBase(e, cond), rrp = val.retailOf(e, currency()), stock = e?.stock?.[cond];
  const offers = sortedOffers(w), noPrice = (w.offers || []).filter(o => !num(o.price));
  const tabs = [['offers', 'Offers & notes'], ...(keepaOk(w) ? [['amazon', 'Amazon']] : [])];
  const tab = tabs.some(([k]) => k === ui.wishTab) ? ui.wishTab : 'offers';
  const sel = (k, label, opts) => `<label>${label}<select id="w-${k}" data-w="${k}" data-id="${esc(id)}">${opts.map(([v, l]) => `<option value="${v}"${(w[k] || '') === v ? ' selected' : ''}>${l}</option>`).join('')}</select></label>`;
  const offerRow = (o, i) => { const t = total(o), c = curOf(o); return `<div class="offer${i === 0 ? ' best' : ''}">
      <span class="oprice"><b>${money(t, c)}</b>${num(o.shipping) ? `<span class="meta">${money(num(o.price), c)} + ${money(num(o.shipping), c)} shipping</span>` : ''}</span>
      <span class="owhere"><b>${esc(o.where || '—')}</b>${o.url ? ' ' + extA(esc(o.url), 'open') : ''}
        <span class="meta">${[condText(o.cond), `box ${yesNo(o.box)}`, `instructions ${yesNo(o.instructions)}`, o.date ? fmtDate(o.date) : ''].filter(Boolean).join(' · ')}</span>
        ${o.note ? `<span class="meta">${esc(o.note)}</span>` : ''}</span>
      <span class="overdict">${i === 0 ? '<span class="tag soft">Best</span>' : ''}${vsMax(w, t, c)} ${vsMarket(w, t, o.cond === 'N' ? 'N' : 'U', c)}</span>
      <span class="oact"><button class="pri small" data-wish-buy="${esc(id)}" data-offer="${esc(o.id)}">Bought this one</button>
        <button class="x small" data-offer-del="${esc(o.id)}" aria-label="Delete offer">✕</button></span></div>`; };
  return `<section class="wishp" data-wish="${esc(id)}">
    <div class="head sticky"><a href="#/wishlist" class="back">← <span>Wishlist</span></a><h1>${esc(setTitle(w))}</h1>${isDeal(w) ? '<span class="tag good">Deal</span>' : ''}</div>
    <div class="sumcard">
      ${photoBox(w, 'ph sum')}
      <div class="sumf">
        <div class="f3">${sel('cond', 'Condition wanted', [['U', 'Used'], ['N', 'New / sealed']])}
          <label>Max I would pay${amountBox(`<input id="w-maxPrice" data-w="maxPrice" data-id="${esc(id)}" inputmode="decimal" value="${esc(numInput(w.maxPrice))}">`, w.maxCur, `id="w-maxCur" data-wc="maxCur" data-id="${esc(id)}"`)}</label>
          ${sel('priority', 'Priority', PRIORITIES)}</div>
        <p class="sumline">${[base ? `Market (${cond === 'N' ? 'new' : 'used'}): <b>${money(base.price)}</b> <span class="meta">${esc(base.how)}</span>` : 'No market prices yet',
          stock?.lots ? `for sale now ${money(stock.min)} – ${money(stock.max)}` : '', rrp ? `original retail ${money(rrp)}` : ''].filter(Boolean).join(' · ')}</p>
        <p class="extrow">Open on ${setLinks(w)}${rebrickableLink(w)}</p>
        <p class="extrow">Search on ${shopLinks(w)}</p>
      </div>
    </div>
    ${tabs.length > 1 ? `<div class="tabs" role="tablist">${tabs.map(([k, l]) => `<button role="tab" data-wtab="${k}" aria-selected="${k === tab}">${l}</button>`).join('')}</div>` : ''}
    ${tab === 'amazon' ? `<div class="amz">${amazonBlock(w, `data-id="${esc(id)}"`)}</div>` : `
    ${ownedCount(w) ? `<p class="note">You already own ${ownedCount(w)} ${ownedCount(w) === 1 ? 'copy' : 'copies'} of this set.</p>` : ''}

    <h2>Offers seen <small>${offers.length ? offers.length + ', cheapest first (price + shipping)' : ''}</small></h2>
    ${offers.map(offerRow).join('') || '<p class="note">No offers yet. Add what you see in shops, at fairs or online.</p>'}
    ${noPrice.map(o => `<p class="note">${esc(o.where || 'Offer')} without a price <button class="x small" data-offer-del="${esc(o.id)}" aria-label="Delete offer">✕</button></p>`).join('')}
    <form class="addbox" id="add-offer">
      <div class="f4">
        <label>Price${amountBox('<input id="o-price" inputmode="decimal" required>', '', 'id="o-cur"')}</label>
        <label>Shipping <span class="meta">(same currency)</span><input id="o-ship" inputmode="decimal" placeholder="0"></label>
        <label>Where<input id="o-where" placeholder="e.g. Vinted, fair, shop"></label>
        <label>Condition<select id="o-cond"><option value="U"${cond === 'U' ? ' selected' : ''}>Used</option><option value="N"${cond === 'N' ? ' selected' : ''}>New / sealed</option></select></label>
        <label>Box<select id="o-box"><option value="">?</option><option value="yes">Yes</option><option value="no">No</option></select></label>
        <label>Instructions<select id="o-instr"><option value="">?</option><option value="yes">Yes</option><option value="no">No</option></select></label>
        <label>Date seen<input id="o-date" type="date" value="${today()}"></label>
        <label>Link (optional)<input id="o-url" type="url" placeholder="https://…"></label>
      </div>
      <label>Note<input id="o-note" placeholder="e.g. 2 minifigures missing, seller negotiable"></label>
      <button class="pri">Add offer</button>
    </form>

    <h2>Notes</h2>
    <textarea id="w-note" data-w="note" data-id="${esc(id)}" rows="5" aria-label="Notes">${esc(w.note)}</textarea>`}
    <div class="row2"><button data-wish-buy="${esc(id)}">Bought elsewhere</button><button class="x" data-wish-del="${esc(id)}">Remove from the wishlist</button></div>
  </section>`;
}

export const wishAddPage = () => `<section class="addpage">
    <div class="head"><a class="back" href="#/wishlist">← Wishlist</a><h1>Add to the wishlist</h1></div>
    ${catalogSearchBox()}
    <p class="note">Prices for new wishlist sets are fetched in the next weekly price update.</p>
  </section>`;

// "Bought": the wishlist item becomes a set. With an offer, its price, shipping, seller, box and instructions are used.
// The wishlist details are kept on the set (fromWish).
async function buy(wid, offerId) {
  const w = wishes()[wid]; if (!w) return;
  const o = (w.offers || []).find(x => x.id === offerId);
  const cond = o ? (o.cond === 'N' ? 'N' : 'U') : condOf(w);
  const base = await askNewSet(`Add ${setTitle(w)} to the collection`, { acquisition: 'bought', status: cond === 'N' ? SEALED : '' }); if (!base) return;
  const nid = uid(), row = cat.catalog()?.byNum.get(w.catalogNum);
  const bought = base.acquisition === 'bought';
  const price = bought && o ? numOrNull(o.price) : null;
  const s = sets()[nid] = { ...base, price, ...(price !== null ? { priceCur: curOf(o) } : {}), acquiredFrom: o?.where || '', notes: w.note || '',
    fromWish: { added: w.created ? new Date(w.created).toISOString().slice(0, 10) : '', cond, maxPrice: numOrNull(w.maxPrice), ...(w.maxCur ? { maxCur: w.maxCur } : {}),
      offer: o ? total(o) : null, ...(o ? { offerCur: curOf(o) } : {}), priority: w.priority || '' } };
  syncMoves(s);   // the purchase price goes into the "in" movement
  if (o && base.status !== SEALED) { if (o.box) s.box = o.box; if (o.instructions) s.instructions = o.instructions; }
  if (bought && o && num(o.shipping)) s.costs = [{ id: uid(), type: 'shipping', amount: num(o.shipping), cur: curOf(o), date: base.acquiredDate || today(), note: o.where || '' }];
  if (row) applyCatalog(s, row, true);
  else Object.assign(s, { catalogNum: w.catalogNum, number: w.number, name: w.name, year: w.year, pieces: numOrNull(w.pieces), img: w.img, theme: themeIdFor(w.theme) });
  if (w.asin) s.asin = w.asin;
  delete wishes()[wid]; state.data.deleted[wid] = Date.now();
  store.changed(nid);
  location.hash = '#/set/' + encodeURIComponent(nid); toast('Moved to your collection');
}

// Adding a set: a dialog asks the essentials at once. Only the first price seen is required.
export async function addWish(num) {
  const row = cat.catalog()?.byNum.get(num); if (!row) return;
  const have = Object.entries(wishes()).find(([, w]) => w.catalogNum === row[0]);
  if (have) { location.hash = '#/wish/' + encodeURIComponent(have[0]); toast(row[0] + ' is already on the wishlist'); return; }
  const d = await ask({ title: `Add ${row[0]} ${row[1]} to the wishlist`, ok: 'Add to the wishlist',
    body: `<div class="f2"><label>Price seen${amountBox('<input id="aw-price" inputmode="decimal" required>', '', 'id="aw-cur"')}</label>
        <label>Shipping <span class="meta">(same currency)</span><input id="aw-ship" inputmode="decimal" placeholder="0"></label></div>
      <label>Where <span class="meta">(optional)</span><input id="aw-where" placeholder="e.g. Vinted, fair, shop"></label>
      <div class="f2"><label>Condition<select id="aw-cond"><option value="U">Used</option><option value="N">New / sealed</option></select></label>
        <label>Max I would pay <span class="meta">(optional)</span>${amountBox('<input id="aw-max" inputmode="decimal">', '', 'id="aw-maxcur"')}</label></div>
      <label>Priority<select id="aw-prio">${PRIORITIES.map(([v, l]) => `<option value="${v}"${v === 'nice' ? ' selected' : ''}>${l}</option>`).join('')}</select></label>`,
    onOpen: d => $('#aw-price', d).focus() });
  if (!d) return;
  const price = parseInput($('#aw-price', d).value), ship = parseInput($('#aw-ship', d).value), max = parseInput($('#aw-max', d).value);
  if ([price, ship, max].some(isBadNum)) { toast(numberHint()); return; }
  if (price === null) { toast('Enter the price you saw'); return; }
  const cond = $('#aw-cond', d).value;
  const wid = uid(), [main] = cat.themePath(row[3]);
  (state.data.wishlist ||= {})[wid] = { catalogNum: row[0], number: row[0].replace(/-1$/, ''), name: row[1], year: row[2] ? String(row[2]) : '',
    theme: main || '', pieces: row[4] || null, img: cat.imageUrl(row), cond, maxPrice: max, ...(max !== null ? { maxCur: $('#aw-maxcur', d).value } : {}), priority: $('#aw-prio', d).value,
    offers: [{ id: uid(), price, shipping: ship, cur: $('#aw-cur', d).value, where: $('#aw-where', d).value.trim(), cond, box: '', instructions: '', url: '', date: today(), note: '' }],
    note: '', created: Date.now() };
  store.changed(wid); ui.catQuery = '';
  location.hash = '#/wish/' + encodeURIComponent(wid); toast('Added to the wishlist');
}

const wishOnPage = () => route().name === 'wish' ? wishes()[route().arg] : null;

export const on = {
  change(t) {
    if (t.dataset.asin && t.dataset.id) { const w = wishes()[t.dataset.id]; if (w && saveAsin(w, t, toast)) store.changed(t.dataset.id); return true; }
    if (t.dataset.wc) { const w = wishes()[t.dataset.id]; if (w) { w[t.dataset.wc] = t.value; store.changed(t.dataset.id); } return true; }   // currency of the max price
    if (!t.dataset.w) return false;
    const w = wishes()[t.dataset.id], k = t.dataset.w;
    if (w) { if (store.NUMBER_FIELDS.has(k)) setAmount(w, k, parseInput(t.value), curNextTo(t)); else w[k] = t.value.trim(); store.changed(t.dataset.id); }
    return true;
  },
  click(b) {
    if (b.dataset.wtab) { ui.wishTab = b.dataset.wtab; render(); return true; }
    if (route().name === 'wish' && keepaClick(b)) return true;
    if (b.dataset.cat && route().name === 'wishadd') return run(() => addWish(b.dataset.cat));
    if (b.dataset.wishBuy) return run(() => buy(b.dataset.wishBuy, b.dataset.offer));
    if (b.dataset.offerDel) {
      const w = wishOnPage(); if (!w) return true;
      w.offers = (w.offers || []).filter(o => o.id !== b.dataset.offerDel); store.changed(route().arg);
      return true;
    }
    if (b.dataset.wishDel) return run(async () => {
      const wid = b.dataset.wishDel, w = wishes()[wid]; if (!w) return;
      if (!await ask({ title: 'Remove from the wishlist?', body: `<p><b>${esc(setTitle(w))}</b> and the offers recorded for it.</p>`, ok: 'Remove', danger: true })) return;
      delete wishes()[wid]; state.data.deleted[wid] = Date.now(); store.changed();
      if (route().name === 'wish') location.hash = '#/wishlist';
    });
    return false;
  },
  submit(f) {
    if (f.id !== 'add-offer') return false;
    const w = wishOnPage(); if (!w) return true;
    const price = parseInput($('#o-price').value), ship = parseInput($('#o-ship').value), where = $('#o-where').value.trim();
    if (isBadNum(price) || isBadNum(ship)) { toast(numberHint()); (isBadNum(price) ? $('#o-price') : $('#o-ship')).focus(); return true; }
    if (price === null) { toast('Enter the price you saw'); return true; }
    (w.offers ||= []).push({ id: uid(), price, shipping: ship, cur: $('#o-cur').value, where, cond: $('#o-cond').value,
      box: $('#o-box').value, instructions: $('#o-instr').value, url: /^https?:\/\//.test($('#o-url').value.trim()) ? $('#o-url').value.trim() : '',
      date: $('#o-date').value || today(), note: $('#o-note').value.trim() });
    store.changed(route().arg); toast('Offer added');
    return true;
  },
};
