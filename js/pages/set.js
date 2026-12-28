// One set: summary on top, then the tabs Condition, Parts & work, Money and Details.
// Status changes follow the built-in flows (sealed, complete, sold, restoration).
import * as store from '../store.js';
import * as val from '../value.js';
import { esc, uid, num, money, today, fmtDate, fmtNum, parseInput, isBadNum, numInput, numberHint, currency,
  moneyOf, signedOf, minus, isEmptySum, isNeg } from '../util.js';
import { state, sets, list, labelOf, isSealed, isSold, missingOf, paidOf, restCostOf, totalCostOf, profitOf, estimateOf, valueSum,
  setTitle, copyKey, copiesOf, copyLabel, logMove, workMode, pricesData, setAmount,
  UNPAID, SEALED, SOLD, FOR_SALE, COMPLETE, INCOMPLETE, RESTORING, TO_CHECK } from '../model.js';
import { $, ui, render, toast, ask, run } from '../ui/core.js';
import { amazonBlock, keepaOk, saveAsin, keepaClick } from '../ui/widgets.js';
import { statusTag, photoBox, blLink, extA, setLinks, partLinks, rebrickableLink, REGIONS, pricesWhen, pick, text, fixed, dateField,
  amountBox, curNextTo, partImg } from '../ui/widgets.js';
import { askNewSet } from './add.js';
import * as pdb from '../parts-db.js';

// Part picker: the parts of the set from the parts database, tap one to record it as missing.
const pk = { id: null, rows: null, q: '', err: '', loading: false };
const sameAs = (p, r) => String(p.code || '').toLowerCase() === r.code.toLowerCase() && (r.fig ? !p.colorId || p.colorId === -1 : +p.colorId === r.colorId);
function openPicker(id, s) {
  Object.assign(pk, { id, rows: null, q: '', err: '', loading: true }); render();
  run(async () => {
    try { pk.rows = await pdb.setParts(s.catalogNum); if (!pk.rows) pk.err = 'This set has no parts list in the database.'; }
    catch (e) { pk.err = e.message; }
    pk.loading = false; render();
  });
}
// Parts lists already read, by catalog number (null while loading); used by the typed-part suggestions and checks.
const lists = new Map();
function listOf(s, then) {
  if (!s.catalogNum) return null;
  if (lists.has(s.catalogNum)) return lists.get(s.catalogNum);
  lists.set(s.catalogNum, null);
  pdb.setParts(s.catalogNum).then(r => { lists.set(s.catalogNum, r || []); then?.(); }, () => lists.set(s.catalogNum, []));
  return null;
}
const tile = (r, attr, s) => { const m = (s.missing || []).find(p => sameAs(p, r)); return `<button type="button" class="ptile${m ? ' on' : ''}" ${attr} title="${esc(r.name)}">
      ${partImg(r.img, r.name)}<span class="pc"><b>${esc(r.code)}</b> ×${r.qty}</span>
      <span class="pcol">${r.fig ? 'Minifigure' : `<i style="background:#${esc(r.rgb)}"></i>${esc(r.color)}`}</span>
      <span class="pname">${esc(r.name)}</span>${m ? `<span class="pmiss">${+m.need || 0} missing</span>` : ''}</button>`; };
// Parts of the set whose number starts with what is typed (or whose name contains it).
function suggestions(s) {
  const q = ($('#p-code')?.value || '').trim().toLowerCase(), rows = listOf(s, () => fillSugg(s));
  if (!q || !s.catalogNum) return '';
  if (rows === null) return '<p class="note">Loading the parts list…</p>';
  const hits = rows.map((r, i) => [r, i]).filter(([r]) => r.code.toLowerCase().startsWith(q) || r.name.toLowerCase().includes(q)).slice(0, 12);
  return hits.length ? `<p class="note">In this set — tap to add:</p><div class="pgrid sugg">${hits.map(([r, i]) => tile(r, `data-sug="${i}"`, s)).join('')}</div>`
    : `<p class="warn">No part “${esc(q)}” in the parts list of this set.</p>`;
}
function fillSugg(s) { const e = $('#p-sugg'); if (e) e.innerHTML = suggestions(s); }
// Records one more missing piece of a part from the set's list.
function addFromRow(id, s, r) {
  const m = (s.missing ||= []).find(p => sameAs(p, r));
  if (m && (+m.need || 0) >= r.qty) { toast(`The set has only ${r.qty} of this part`); return; }
  if (m) m.need = (+m.need || 0) + 1;
  else s.missing.push({ id: uid(), code: r.code, color: r.color, colorId: r.colorId, desc: r.name, img: r.img, need: 1, have: 0 });
  store.changed(id); render();
  if (!m && (s.status === COMPLETE || s.status === TO_CHECK)) run(() => suggestStatus(id, s, INCOMPLETE, 'Set is incomplete?', 'You recorded a missing part. Mark the set as incomplete?'));
}
function pickerHtml(s) {
  if (pk.loading) return '<p class="note">Loading the parts list…</p>';
  if (pk.err) return `<p class="err">${esc(pk.err)}</p>`;
  const q = pk.q.trim().toLowerCase();
  const rows = pk.rows.map((r, i) => [r, i]).filter(([r]) => !q || [r.code, r.color, r.name].join(' ').toLowerCase().includes(q));
  const nPieces = pk.rows.reduce((a, r) => a + r.qty, 0);
  return `<input id="pk-q" type="search" placeholder="Filter by number, colour or name" value="${esc(pk.q)}" aria-label="Filter parts">
    <p class="note">${pk.rows.length} different parts, ${nPieces} pieces in all (spare parts left out). Tap a part to record one missing; tap again for more.</p>
    <div class="pgrid">${rows.map(([r, i]) => tile(r, `data-pick="${i}"`, s)).join('') || '<p class="note">No part matches.</p>'}</div>`;
}

const SET_TABS = [['condition', 'Condition'], ['work', 'Parts & work'], ['money', 'Money'], ['amazon', 'Amazon'], ['details', 'Details']];

// The condition of the box or instructions is asked only when there is something on paper to judge.
const hasBox = s => !!s.box && s.box !== 'no';
const hasPaperInstr = s => !!s.instructions && !['no', 'digital'].includes(s.instructions);

/* ---- money ---- */
const range = g => !g || !(g.lots || g.qty) ? '<span class="meta">—</span>'
  : `<b>${money(g.qavg || g.avg)}</b><span class="meta">${money(g.min)} – ${money(g.max)}</span>`;
function marketTable(s) {
  const e = val.priceEntry(pricesData(), s);
  if (!val.blNumber(s)) return '<p class="note">Add the set number to get market prices.</p>';
  if (!e) return `<p class="note">No market prices yet. ${pricesData() ? 'They are fetched in the next weekly update (Mondays).' : 'The price updater is not set up yet (Settings → Prices).'}</p>`;
  if (e.error && !e.stock) return `<p class="note">BrickLink has no price guide for ${esc(val.blNumber(s))}.</p>`;
  const rrp = val.retailOf(e, currency());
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
  return `<h2>Costs <small>${moneyOf(totalCostOf(s))} in total</small></h2>
    <table class="pl">
      <tr><td>Purchase price${UNPAID.includes(s.acquisition) ? ' (' + esc(labelOf('acquisition', s.acquisition)) + ')' : ''}</td><td>${moneyOf(paidOf(s))}</td></tr>
      <tr><td>Restorations</td><td>${moneyOf(restCostOf(s))}</td></tr>
      ${extra.map(c => `<tr><td>${esc(labelOf('costTypes', c.type) || 'Cost')}${c.date ? ' · ' + fmtDate(c.date) : ''}${c.note ? '<span class="meta">' + esc(c.note) + '</span>' : ''}</td>
        <td>${money(num(c.amount), c.cur)} <button class="x small" data-cost-del="${esc(c.id)}" aria-label="Delete cost">✕</button></td></tr>`).join('')}
      <tr class="sum"><td>Total cost</td><td>${moneyOf(totalCostOf(s))}</td></tr>
    </table>
    <form class="addbox" id="add-cost">
      <div class="f3"><label>Cost<select id="c-type">${list('costTypes').map(x => `<option value="${esc(x.id)}">${esc(x.label)}</option>`).join('')}</select></label>
      <label>Amount${amountBox('<input id="c-amount" inputmode="decimal" required>', '', 'id="c-cur"')}</label>
      <label>Date<input id="c-date" type="date" value="${today()}"></label></div>
      <label>Note<input id="c-note" placeholder="e.g. 12 parts from BrickLink"></label>
      <button class="pri">Add cost</button>
    </form>`;
}
function valueBlock(s) {
  const est = estimateOf(s), cost = totalCostOf(s);
  const gain = minus(valueSum(est), cost);
  return `<h2>Value</h2>
    ${marketTable(s)}
    ${est ? `<table class="pl">
      ${est.manual ? '' : `<tr><td>Market price <span class="meta">${esc(est.how)}</span></td><td>${money(est.base)}</td></tr>
        ${est.adjust.map(([l, p]) => `<tr><td>${esc(l)}</td><td class="neg">−${esc(fmtNum(p))}%</td></tr>`).join('')}`}
      <tr class="sum"><td>Estimated value${est.manual ? ' <span class="meta">your own valuation</span>' : ''}</td><td>${money(est.value, est.cur)}</td></tr>
      ${!isEmptySum(cost) ? `<tr><td>Compared with what it cost</td><td class="${isNeg(gain) ? 'neg' : 'pos'}">${signedOf(gain)}</td></tr>` : ''}
    </table>` : '<p class="note">No estimate yet: there are no market prices for this set. You can enter your own valuation.</p>'}
    <div class="f2">${text('manualValue', 'My valuation (replaces the estimate)', s, 'inputmode="decimal" placeholder="Leave empty to use the estimate"')}<span></span></div>
    <p class="note">How the estimate works: the used market price (new if sealed), lowered for a missing box or instructions, the parts condition and missing parts. Adjust the percentages in <a href="#/settings">Settings</a>.</p>`;
}
// Paid compared with the maximum price set on the wishlist.
function wishDiff(s) {
  const max = num(s.fromWish?.maxPrice), cur = s.priceCur || 'EUR';
  if (!max || UNPAID.includes(s.acquisition) || !num(s.price) || (s.fromWish.maxCur || 'EUR') !== cur) return '';   // not comparable in two currencies
  const d = num(s.price) - max;
  return d <= 0 ? ` · <span class="pos">${money(-d, cur)} under your max</span>` : ` · <span class="neg">${money(d, cur)} over your max</span>`;
}

/* ---- history of movements ---- */
function historyText(h) {
  const amount = h.amount !== undefined && h.amount !== null ? ' · ' + money(h.amount, h.cur) : '';
  if (h.type === 'in') return 'Added to the collection' + (h.note ? ` (${esc(h.note)})` : '') + amount;
  if (h.type === 'out') return 'Sold' + amount + (h.note ? ` · ${esc(h.note)}` : '');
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

/* ---- the page ---- */
export function setPage(id) {
  const s = sets()[id];
  if (!s) return `<p class="empty">${state.loaded ? 'This set does not exist (it may have been deleted).' : 'Loading…'}</p><p><a href="#/sets">Back to my sets</a></p>`;
  const sealed = isSealed(s), sold = isSold(s), forSale = s.status === FOR_SALE;
  const parts = s.missing || [], m = missingOf(s);
  const rest = [...(s.restorations || [])].sort((a, b) => String(b.date).localeCompare(String(a.date)));
  const restCost = restCostOf(s);
  const profit = profitOf(s);
  const wm = workMode(s);

  /* ---- parts & work ---- */
  const partRow = (p, edit) => { const done = (+p.have || 0) >= (+p.need || 0); return `<div class="prow${done ? ' done' : ''}${p.img ? ' wimg' : ''}">
          ${p.img ? partImg(p.img, p.desc) : ''}<span class="pn"><b>${esc(p.code || '—')}</b> ${esc(p.color)}${p.desc ? ' — ' + esc(p.desc) : ''}${p.code ? '<br>' + partLinks(p.code) : ''}</span>
          <span class="qty">${edit ? `<button id="pm-${esc(p.id)}" data-part="${esc(p.id)}" data-d="-1" aria-label="One fewer found">−</button>` : ''}
          <span>${+p.have || 0}/${+p.need || 0}</span>
          ${edit ? `<button id="pp-${esc(p.id)}" data-part="${esc(p.id)}" data-d="1" aria-label="One more found">+</button>
          <button class="x" data-part-del="${esc(p.id)}" aria-label="Delete row">✕</button>` : ''}</span></div>`; };
  const restRow = (r, edit) => `<div class="rlog"><span><b>${esc(labelOf('restoreTypes', r.type) || 'Work')}</b> · ${fmtDate(r.date)}${r.cost ? ' · ' + money(num(r.cost), r.cur) : ''}${r.note ? '<br>' + esc(r.note) : ''}</span>
          ${edit ? `<button class="x" data-rest-del="${esc(r.id)}" aria-label="Delete entry">✕</button>` : ''}</div>`;

  const partsEdit = `
        <h2>Missing parts <small>${parts.length ? (m ? m + ' to find' : 'all found') : ''}</small></h2>
        ${parts.map(p => partRow(p, true)).join('') || '<p class="note">No missing parts recorded.</p>'}
        ${s.catalogNum ? `<div class="picker">
          <button id="pick-parts" class="${pk.id === id ? '' : 'pri'}">${pk.id === id ? 'Close the parts list' : 'Pick from the parts list (with photos)'}</button>
          ${pk.id === id ? pickerHtml(s) : ''}</div>` : '<p class="note">Choose the set in the catalog (Details) to pick missing parts from its parts list with photos.</p>'}
        <h3 class="lgroup">Or type a part</h3>
        <form class="addbox" id="add-part">
          <div class="f3"><label>Part number<input id="p-code" placeholder="e.g. 3001" autocapitalize="off" autocomplete="off"></label>
          <label>Colour<input id="p-color" placeholder="e.g. Red" list="p-colors" autocomplete="off"></label>
          <label>Qty<input id="p-need" type="number" min="1" value="1" inputmode="numeric"></label></div>
          <label>Description (optional)<input id="p-desc" placeholder="e.g. Brick 2×4"></label>
          <div id="p-sugg"></div>
          <datalist id="p-colors">${pdb.colorNames().map(n => `<option value="${esc(n)}">`).join('')}</datalist>
          <button class="pri">Add missing part</button>
        </form>
        <p class="note">Use + and − to record how many you have found; the row is crossed out when complete.</p>`;
  const restEdit = `
        <h2>Restoration log <small>${!isEmptySum(restCost) ? moneyOf(restCost) + ' spent' : ''}</small></h2>
        ${rest.map(r => restRow(r, true)).join('') || '<p class="note">No work recorded yet.</p>'}
        <form class="addbox" id="add-rest">
          <div class="f3"><label>Work<select id="r-type">${list('restoreTypes').map(x => `<option value="${esc(x.id)}">${esc(x.label)}</option>`).join('')}</select></label>
          <label>Date<input id="r-date" type="date" value="${today()}"></label>
          <label>Cost${amountBox('<input id="r-cost" inputmode="decimal">', '', 'id="r-cur"')}</label></div>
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
        <details class="hist"><summary>History: ${[histRest && `${rest.length} restoration ${rest.length === 1 ? 'entry' : 'entries'}${!isEmptySum(restCost) ? ' (' + moneyOf(restCost) + ')' : ''}`,
          histParts && `${found} ${found === 1 ? 'part' : 'parts'} found`].filter(Boolean).join(', ')}</summary>
          ${histRest ? `<h3>Restoration log</h3>${rest.map(r => restRow(r, false)).join('')}` : ''}
          ${histParts ? `<h3>Missing parts</h3>${parts.map(p => partRow(p, false)).join('')}` : ''}
          <p class="note">Kept for reference. Change the status to edit them again.</p>
        </details>` : '';
  const workHtml = (wm.parts === 'edit' ? partsEdit : '') + (wm.rest === 'edit' ? restEdit : wm.rest === 'start' ? restStart : '') + history;

  /* ---- money ---- */
  const saleBlock = sold ? `
        <h2>Sale</h2>
        <div class="f2">${text('salePrice', 'Sale price', s, 'inputmode="decimal"')}${dateField('saleDate', 'Sale date', s)}</div>
        ${text('soldTo', 'Sold to / where', s, 'placeholder="e.g. eBay, a friend"')}
        <table class="pl">
          <tr><td>Total cost <span class="meta">purchase, restorations and other costs (below)</span></td><td>${moneyOf(totalCostOf(s))}</td></tr>
          <tr><td>Sale price</td><td>${money(num(s.salePrice), s.saleCur)}</td></tr>
          <tr class="sum"><td>Profit</td><td class="${isNeg(profit) ? 'neg' : 'pos'}">${signedOf(profit)}</td></tr>
        </table>`
    : forSale ? `
        <h2>For sale</h2>
        <div class="f2">${text('askingPrice', 'Asking price', s, 'inputmode="decimal"')}<label>Cost so far<input value="${esc(moneyOf(totalCostOf(s)))}" disabled></label></div>` : '';
  const moneyHtml = `<div class="cols">
      <div class="col">
        ${saleBlock}
        <h2>Acquisition</h2>
        ${s.fromWish ? `<p class="fromwish">★ From your wishlist${s.fromWish.added ? ' · added ' + fmtDate(s.fromWish.added) : ''}${num(s.fromWish.maxPrice) ? ' · max price ' + money(num(s.fromWish.maxPrice), s.fromWish.maxCur) : ''}${wishDiff(s)}</p>` : ''}
        <div class="f2">${pick('acquisition', 'acquisition', 'How acquired', s)}${UNPAID.includes(s.acquisition) ? fixed('Price paid', 'None') : text('price', 'Price paid', s, 'inputmode="decimal"')}</div>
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
        <div class="f2">${sealed ? fixed('Box', labelOf('box', 'yes') || 'Yes') : pick('box', 'box', 'Box', s)}${hasBox(s) ? pick('boxCond', 'paperCondition', 'Box condition', s) : '<span></span>'}</div>
        <div class="f2">${sealed ? fixed('Instructions', labelOf('instructions', 'yes') || 'Yes') : pick('instructions', 'instructions', 'Instructions', s)}${sealed ? fixed('Instructions condition', 'Inside the box') : hasPaperInstr(s) ? pick('instrCond', 'paperCondition', 'Instructions condition', s) : '<span></span>'}</div>
        ${sealed ? '<p class="note">Some fields are fixed because the set is sealed.</p>' : ''}
      </div>
      <div class="col">
        <h2>Notes</h2>
        <textarea id="f-notes" data-f="notes" rows="8" aria-label="Notes">${esc(s.notes)}</textarea>
      </div>
    </div>`;

  /* ---- details ---- */
  const c = sold ? [] : copiesOf(s), others = c.filter(([i]) => i !== id);
  const detailsHtml = `<div class="cols">
      <div class="col">
        ${photoBox(s, 'ph big')}
        <div class="row2"><label class="filebtn">${s.photo ? 'Change photo' : 'Add photo'}<input type="file" id="f-photo" accept="image/*"></label>
        ${s.photo ? '<button id="photo-del">Remove photo</button>' : ''}</div>
      </div>
      <div class="col">
        <h2>Set</h2>
        <div class="f2">${fixed('Inventory id', s.invId || '—')}<span class="note">Given when the copy was added; it never changes, also when sold.</span></div>
        <p class="catinfo">${s.catalogNum
          ? `Catalog: <a href="https://rebrickable.com/sets/${encodeURIComponent(s.catalogNum)}/" target="_blank" rel="noopener">${esc(s.catalogNum)} on Rebrickable</a>${s.subtheme ? ` · Subtheme: ${esc(s.subtheme)}` : ''}`
          : 'Not linked to the catalog.'}
          <a href="#/add/${encodeURIComponent(id)}">${s.catalogNum ? 'Change' : 'Find in catalog'}</a></p>
        <div class="f2">${text('number', 'Set number', s, 'inputmode="numeric" placeholder="e.g. 6080"')}${text('year', 'Year', s, 'inputmode="numeric"')}</div>
        ${text('name', 'Name', s)}
        <div class="f2">${text('pieces', 'Pieces', s, 'inputmode="numeric"')}${pick('theme', 'themes', 'Theme', s)}</div>
        <div class="copies">${c.length > 1 ? `<b>${esc(copyLabel(id, s))}</b> · Other ${others.length === 1 ? 'copy' : 'copies'}:
            ${others.map(([i, x]) => `<a href="#/set/${encodeURIComponent(i)}">${esc(copyLabel(i, x))}${x.status ? ' (' + esc(labelOf('status', x.status)) + ')' : ''}</a>`).join(', ')}` : ''}
            ${copyKey(s) ? '<button id="add-copy" class="linkbtn">+ Add another copy of this set</button>' : ''}</div>
        ${historyBlock(s)}
        <div class="danger"><button class="x" id="set-del">Delete this set</button></div>
      </div>
    </div>`;

  /* ---- tabs ---- */
  const tabs = SET_TABS.filter(([k]) => (k !== 'work' || workHtml) && (k !== 'amazon' || keepaOk(s)));
  if (ui.setTab.id !== id) ui.setTab = { id, tab: s.status === RESTORING && workHtml ? 'work' : localStorage.getItem('bim.setTab') || 'condition' };
  if (!tabs.some(([k]) => k === ui.setTab.tab)) ui.setTab.tab = 'condition';
  const body = { condition: conditionHtml, work: workHtml, money: moneyHtml, details: detailsHtml,
    amazon: ui.setTab.tab === 'amazon' ? `<div class="amz">${amazonBlock(s)}</div>` : '' }[ui.setTab.tab];

  /* ---- summary ---- */
  const est = sold ? null : estimateOf(s);
  const facts = sold
    ? [`Sold ${s.saleDate ? fmtDate(s.saleDate) : ''} for ${money(num(s.salePrice), s.saleCur)}`, `<span class="${isNeg(profit) ? 'neg' : 'pos'}">${signedOf(profit)}</span>`]
    : [s.acquiredDate ? `In collection since ${fmtDate(s.acquiredDate)}` : '', `Cost ${moneyOf(totalCostOf(s))}`, est ? `Value ${money(est.value, est.cur)}` : 'No valuation',
       m ? `<span class="neg">${m} ${m === 1 ? 'part' : 'parts'} missing</span>` : '',
       s.status === RESTORING && rest.length ? `${rest.length} restoration ${rest.length === 1 ? 'entry' : 'entries'}` : '',
       forSale && num(s.askingPrice) ? `Asking ${money(num(s.askingPrice), s.askingCur)}` : ''];

  return `<section class="detail" data-set="${esc(id)}">
    <div class="sticktop">
      <div class="head sticky"><a href="${sold ? '#/sold' : '#/sets'}" class="back">← <span>${sold ? 'Sold' : 'My sets'}</span></a><h1>${esc(setTitle(s))}</h1>${s.invId ? `<span class="tag soft invid" title="Inventory id: never changes">${esc(s.invId)}</span>` : ''}${copyLabel(id, s) ? `<span class="tag soft">${esc(copyLabel(id, s))}</span>` : ''}${statusTag(s.status)}</div>
      <div class="tabs" role="tablist">${tabs.map(([k, l]) => `<button role="tab" data-tab="${k}" aria-selected="${k === ui.setTab.tab}">${l}${k === 'work' && m ? ` <span class="badge">${m}</span>` : ''}</button>`).join('')}</div>
    </div>
    <div class="sumcard">
      ${photoBox(s, 'ph sum')}
      <div class="sumf">
        <div class="f2">${pick('status', 'status', 'Collection status', s)}${sold ? '<span></span>' : pick('location', 'locations', 'Storage location', s)}</div>
        <p class="sumline">${facts.filter(Boolean).join(' · ')}</p>
        ${val.blNumber(s) ? `<p class="extrow">Open on ${setLinks(s)}${rebrickableLink(s)}</p>` : ''}
      </div>
    </div>
    <div class="tabbody" role="tabpanel">${body}</div>
    <p class="note">Changes are saved automatically.</p>
  </section>`;
}

/* ---- status flows ---- */
// Sealed fixes box, instructions and stickers; complete marks missing parts as found; sold asks for the sale.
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
        <label>Sale price${amountBox(`<input id="sd-price" inputmode="decimal" value="${esc(numInput(s.salePrice ?? s.askingPrice))}">`, s.saleCur || s.askingCur, 'id="sd-cur"')}</label>
        <label>Sale date<input id="sd-date" type="date" value="${esc(s.saleDate || today())}"></label>
        <label>Sold to / where<input id="sd-to" value="${esc(s.soldTo || '')}" placeholder="e.g. eBay, a friend"></label>` });
    if (!d) { sel.value = prev; return; }
    const sp = parseInput($('#sd-price', d).value);
    if (isBadNum(sp)) { sel.value = prev; toast('Sale price: ' + numberHint()); return; }
    s.saleDate = $('#sd-date', d).value; s.soldTo = $('#sd-to', d).value.trim();
    setAmount(s, 'salePrice', sp, $('#sd-cur', d).value);
  }
  s.status = v;
  if (v === SOLD) logMove(s, 'out', '', '', s.soldTo, s.saleDate || today());   // with the sale price and its currency
  else if (prev !== v) logMove(s, 'status', prev, v);
  store.changed(id);
  if (v === SOLD) toast('Moved to Sold');
}
// Offers to move the set to another status after an action; returns true if it did.
async function suggestStatus(id, s, to, title, txt) {
  if (!list('status').some(x => x.id === to) || s.status === to) return false;
  const label = labelOf('status', to);
  if (!await ask({ title, ok: 'Set to ' + label, body: `<p>${txt}</p>` })) return false;
  logMove(s, 'status', s.status, to); s.status = to; store.changed(id); toast('Status: ' + label); return true;
}

/* ---- events (ctx = { id, s } of the set on the page) ---- */
export const on = {
  input(t, { id, s }) {
    if (t.id === 'p-code' && s) { fillSugg(s); return true; }
    if (t.id !== 'pk-q' || pk.id !== id) return false;
    pk.q = t.value; const pos = t.selectionStart; render();
    const el = $('#pk-q'); el?.focus(); el?.setSelectionRange(pos, pos);
    return true;
  },
  change(t, { id, s }) {
    if (!s) return false;
    if (t.dataset.f === 'status') return run(() => changeStatus(id, s, t));
    if (t.dataset.asin) { if (saveAsin(s, t, toast)) store.changed(id); return true; }
    if (t.dataset.fc) { s[t.dataset.fc] = t.value; store.syncMoves(s); store.changed(id); return true; }   // currency of an amount
    if (t.dataset.f) {
      const k = t.dataset.f;
      if (k === 'location' && t.value !== (s.location || '')) logMove(s, 'move', s.location, t.value);
      if (store.NUMBER_FIELDS.has(k)) setAmount(s, k, parseInput(t.value), curNextTo(t));   // wrong numbers are stopped before (app.js)
      else s[k] = t.value.trim();
      if (k === 'acquisition') store.syncMoves(s);
      if (k === 'box' && !hasBox(s)) s.boxCond = '';
      if (k === 'instructions' && !hasPaperInstr(s)) s.instrCond = '';
      store.changed(id); return true;
    }
    if (t.dataset.hist) {
      const h = (s.history || []).find(x => x.id === t.dataset.hist);
      if (h && t.value) {
        h.date = t.value;
        if (h.type === 'in') s.acquiredDate = t.value;
        if (h.type === 'out') s.saleDate = t.value;
        store.changed(id);
      }
      return true;
    }
    if (t.id === 'f-photo' && t.files[0]) return run(async () => {
      t.disabled = true; toast('Uploading photo…');
      try {
        const old = s.photo; s.photo = await store.uploadPhoto(id, t.files[0]); store.changed(id);
        if (old) store.deletePhoto(old);
        toast('Photo saved');
      } catch (err) { toast(err.message || 'Photo upload failed'); t.disabled = false; }
    });
    return false;
  },
  click(b, { id, s }) {
    if (!s) return false;
    if (keepaClick(b)) return true;
    if (b.id === 'pick-parts') { if (pk.id === id) { pk.id = null; render(); } else openPicker(id, s); return true; }
    if (b.dataset.pick !== undefined) {
      const r = pk.rows?.[+b.dataset.pick]; if (!r || pk.id !== id) return true;
      addFromRow(id, s, r); return true;
    }
    if (b.dataset.sug !== undefined) {
      const r = lists.get(s.catalogNum)?.[+b.dataset.sug]; if (!r) return true;
      addFromRow(id, s, r); $('#p-code')?.focus(); return true;
    }
    if (b.dataset.tab) { ui.setTab.tab = b.dataset.tab; try { localStorage.setItem('bim.setTab', b.dataset.tab); } catch {} render(); return true; }
    if (b.dataset.part) {
      const p = s.missing.find(x => x.id === b.dataset.part); if (!p) return true;
      const before = missingOf(s);
      p.have = Math.max(0, Math.min(+p.need || 0, (+p.have || 0) + +b.dataset.d)); store.changed(id);
      if (before && !missingOf(s) && [INCOMPLETE, TO_CHECK, RESTORING].includes(s.status))
        run(() => suggestStatus(id, s, COMPLETE, 'All parts found', 'Every missing part has been found. Mark the set as complete?'));
      return true;
    }
    if (b.id === 'start-rest') return run(async () => {
      if (await suggestStatus(id, s, RESTORING, 'Start a restoration', 'The set moves to in restoration and the restoration log opens.')) { ui.setTab.tab = 'work'; render(); }
    });
    if (b.dataset.histDel) { s.history = (s.history || []).filter(x => x.id !== b.dataset.histDel); store.changed(id); return true; }
    if (b.dataset.partDel) { s.missing = s.missing.filter(x => x.id !== b.dataset.partDel); store.changed(id); return true; }
    if (b.dataset.restDel) { s.restorations = s.restorations.filter(x => x.id !== b.dataset.restDel); store.changed(id); return true; }
    if (b.dataset.costDel) { s.costs = (s.costs || []).filter(x => x.id !== b.dataset.costDel); store.changed(id); return true; }
    if (b.id === 'photo-del') { const old = s.photo; delete s.photo; store.changed(id); if (old) store.deletePhoto(old); return true; }
    if (b.id === 'add-copy') return run(async () => {
      const base = await askNewSet(`Add another copy of ${setTitle(s)}`); if (!base) return;
      const nid = uid();
      const keep = ['number', 'catalogNum', 'name', 'year', 'theme', 'subtheme', 'pieces', 'img'];
      sets()[nid] = { ...Object.fromEntries(keep.filter(k => s[k] !== undefined).map(k => [k, s[k]])), ...base };
      store.changed(nid);
      location.hash = '#/set/' + encodeURIComponent(nid); toast('New copy added');
    });
    if (b.id === 'set-del') return run(async () => {
      if (!await ask({ title: 'Delete this set?', body: `<p><b>${esc(setTitle(s))}</b> and its missing parts and restoration log will be deleted.</p>`, ok: 'Delete', danger: true })) return;
      const p = s.photo; delete sets()[id]; state.data.deleted[id] = Date.now(); store.changed();
      if (p) store.deletePhoto(p);
      location.hash = '#/sets'; toast('Set deleted');
    });
    return false;
  },
  submit(f, { id, s }) {
    if (!s) return false;
    if (f.id === 'add-part') {
      const code = $('#p-code').value.trim(), color = $('#p-color').value.trim(), desc = $('#p-desc').value.trim();
      const need = Math.max(1, parseInt($('#p-need').value) || 1);
      if (!code && !desc) { toast('Enter a part number or a description'); return true; }
      return run(async () => {
        const rows = s.catalogNum ? await pdb.setParts(s.catalogNum).catch(() => null) : null;
        let row = null, problem = '';
        if (rows && code) {
          const same = pdb.matches(rows, code), hit = pdb.matches(rows, code, color);
          if (!same.length) problem = `Part <b>${esc(code)}</b> is not in the parts list of this set.`;
          else if (color && !hit.length) problem = `In this set part <b>${esc(code)}</b> comes in: ${esc(same.map(r => r.color || 'minifigure').join(', '))}; not in “${esc(color)}”.`;
          else if (hit.length === 1) row = hit[0];
          else if (!color) problem = `In this set part <b>${esc(code)}</b> comes in several colours (${esc(same.map(r => r.color).join(', '))}): write the colour.`;
        }
        if (!problem && color && !row && pdb.colorNames().length && !pdb.colorNames().some(n => n.toLowerCase() === color.toLowerCase()))
          problem = `“${esc(color)}” is not a LEGO colour name of the database (e.g. Red, Light Bluish Gray).`;
        if (problem && !await ask({ title: 'Check this part', body: `<p>${problem}</p><p>Add it anyway?</p>`, ok: 'Add anyway' })) return;
        const p = row ? { id: uid(), code: row.code, color: row.color, colorId: row.colorId, desc: desc || row.name, img: row.img, need: Math.min(need, row.qty), have: 0 }
          : { id: uid(), code, color, desc, need, have: 0 };
        const old = row && (s.missing ||= []).find(x => sameAs(x, row));
        if (old) old.need = Math.min(row.qty, (+old.need || 0) + need); else (s.missing ||= []).push(p);
        store.changed(id); render(); $('#p-code')?.focus();
        if (s.status === COMPLETE || s.status === TO_CHECK) await suggestStatus(id, s, INCOMPLETE, 'Set is incomplete?', 'You recorded a missing part. Mark the set as incomplete?');
      });
    }
    if (f.id === 'add-rest') {
      const cost = parseInput($('#r-cost').value);
      if (isBadNum(cost)) { toast('Cost: ' + numberHint()); $('#r-cost').focus(); return true; }
      (s.restorations ||= []).push({ id: uid(), type: $('#r-type').value, date: $('#r-date').value || today(), cost, ...(cost !== null ? { cur: $('#r-cur').value } : {}), note: $('#r-note').value.trim(), at: Date.now() });
      store.changed(id);
      if (s.status !== RESTORING) run(() => suggestStatus(id, s, RESTORING, 'Restoration in progress?', 'You recorded restoration work. Set the status to in restoration?'));
      return true;
    }
    if (f.id === 'add-cost') {
      const amount = parseInput($('#c-amount').value);
      if (isBadNum(amount)) { toast('Amount: ' + numberHint()); $('#c-amount').focus(); return true; }
      if (!amount) { toast('Enter the amount'); return true; }
      (s.costs ||= []).push({ id: uid(), type: $('#c-type').value, amount, cur: $('#c-cur').value, date: $('#c-date').value || '', note: $('#c-note').value.trim() });
      store.changed(id); return true;
    }
    return false;
  },
};
