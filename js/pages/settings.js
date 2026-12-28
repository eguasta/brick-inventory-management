// Settings (gear icon): Dropbox and backups, appearance, prices, valuation rules and the editable lists.
import { CONFIG } from '../config.js';
import * as dbx from '../dropbox.js';
import * as store from '../store.js';
import { applyLook, THEMES, FONTS, LOGOS } from '../look.js';
import { esc, newId, today, whenText, fmtDate, parseInput, numInput, CURRENCIES, currency } from '../util.js';
import { state, sets, list, settings, pricesData } from '../model.js';
import { $, ui, render, toast, ask, run } from '../ui/core.js';
import { REGIONS, pricesWhen, AMAZONS } from '../ui/widgets.js';
import * as cat from '../catalog.js';
import * as pdb from '../parts-db.js';

// How many times a list item is used by the sets.
function usage(listKey, id) {
  if (listKey === 'restoreTypes') return Object.values(sets()).reduce((a, s) => a + (s.restorations || []).filter(r => r.type === id).length, 0);
  if (listKey === 'costTypes') return Object.values(sets()).reduce((a, s) => a + (s.costs || []).filter(r => r.type === id).length, 0);
  const f = store.LIST_FIELDS[listKey] || [];
  return Object.values(sets()).filter(s => f.some(k => s[k] === id)).length;
}
// How the editable lists are grouped.
const LIST_GROUPS = [
  ['Set status', ['status', 'physical', 'condition']],
  ['Box, instructions & stickers', ['box', 'instructions', 'paperCondition', 'stickers']],
  ['Where & how', ['locations', 'acquisition', 'themes']],
  ['Restorations & costs', ['restoreTypes', 'costTypes']],
];
const getPath = p => p.split('.').reduce((o, k) => o?.[k], settings());
function setPath(p, v) {
  const ks = p.split('.'), last = ks.pop();
  ks.reduce((o, k) => (o[k] ??= {}), settings())[last] = v;
}
const sel = (path, options, label) => `<label>${label}<select id="st-${path.replace(/\./g, '-')}" data-st="${path}">
  ${options.map(([v, l]) => `<option value="${esc(v)}"${String(getPath(path) ?? '') === v ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></label>`;
const pct = (path, label, unit = '%') => `<label>${label}<span class="unit"><input id="st-${path.replace(/\./g, '-')}" data-st="${path}" data-num="1" inputmode="decimal" value="${esc(numInput(getPath(path)))}"><span>${unit}</span></span></label>`;
const ACTIONS_URL = () => CONFIG.repoUrl + '/actions/workflows/prices.yml';
const CATALOG_URL = () => CONFIG.repoUrl + '/actions/workflows/catalog.yml';

const lastBackup = () => { try { return +localStorage.getItem('bim.lastBackup') || 0; } catch { return 0; } };

export function settingsPage() {
  const look = settings().look, p = pricesData();
  const nPriced = p?.sets ? Object.keys(p.sets).length : 0;
  return `<section class="settings">
    <div class="head"><h1>Settings</h1></div>
    <div class="setcols"><div class="setcol">
    <h2>Dropbox</h2>
    <div class="card f1">
      <p id="acct">Linked to Dropbox.</p>
      <p class="note">Data file: <code>Dropbox/Apps/&lt;your app folder&gt;/inventory.json</code>, photos in <code>/photos</code>, weekly copies in <code>/backups</code>, market prices in <code>/prices.json</code>.</p>
      <div class="row2"><button id="sync-now">Sync now</button><button class="x" id="unlink">Unlink this device</button></div>
    </div>

    <h2>Catalog</h2>
    <div class="card f1">
      <p id="cat-info">${catInfo || 'Set catalog and parts database: checking…'}</p>
      <p class="note">From Rebrickable: every LEGO set, and the parts list of each set with photos (used to pick missing parts). Updated automatically on the 1st of every month by a GitHub Action.</p>
      <div class="row2"><button id="cat-sync">Sync now</button>
        <a class="btn" href="${esc(CATALOG_URL())}" target="_blank" rel="noopener">Update from Rebrickable now (GitHub)</a></div>
      <p class="note">“Sync now” loads the latest catalog on this device. To fetch new sets from Rebrickable before the 1st, open GitHub, press “Run workflow”, wait about a minute, then “Sync now”.</p>
    </div>

    <h2>Backup</h2>
    <div class="card f1">
      <p class="note">Once a week the app also saves a dated copy of your data in <code>/backups</code> on Dropbox; the last 12 are kept.${lastBackup() ? ' Last copy from this device: ' + esc(whenText(new Date(lastBackup()).toISOString())) + '.' : ''}</p>
      <div class="row2"><button id="backup-dl">Download backup</button>
        <label class="filebtn">Restore from backup<input type="file" id="backup-file" accept=".json,application/json"></label></div>
      <p class="note">A backup holds your sets, wishlist, notes, lists and settings (photos stay in <code>/photos</code>). Restoring replaces the current data on every device.</p>
    </div>

    <h2>Appearance</h2>
    <div class="card">
      <div class="themes">${Object.entries(THEMES).map(([k, t]) => `<button class="themebtn${look.theme === k ? ' on' : ''}" data-theme-pick="${k}" aria-pressed="${look.theme === k}">
        <span class="sw" style="background:${t.header};border-color:${t.accent}"><i style="background:${t.accent}"></i></span>${esc(t.label)}</button>`).join('')}</div>
      <p class="lbl">Logo</p>
      <div class="logos">${Object.entries(LOGOS).map(([k, l]) => `<button class="logobtn${(look.logo || 'classic') === k ? ' on' : ''}" data-logo-pick="${k}" aria-pressed="${(look.logo || 'classic') === k}">
        <img src="icons/logos/${k}.svg" alt="" width="40" height="40">${esc(l)}</button>`).join('')}</div>
      <div class="f4">
        <label>Accent colour<span class="row2 tight"><input type="color" id="st-look-accent" data-st="look.accent" value="${esc(look.accent || THEMES[look.theme]?.accent || '#d01012')}">
          ${look.accent ? '<button id="accent-reset" class="linkbtn">Use the theme colour</button>' : ''}</span></label>
        ${sel('look.font', Object.entries(FONTS).map(([k, f]) => [k, f.label]), 'Font')}
        ${sel('look.size', [['small', 'Small'], ['normal', 'Normal'], ['large', 'Large']], 'Text size')}
        ${sel('look.mode', [['auto', 'Automatic (like the device)'], ['light', 'Light'], ['dark', 'Dark']], 'Light or dark')}
      </div>
      <p class="note">The same look is used on all your devices.</p>
    </div>

    </div><div class="setcol">
    <h2>Prices and currency</h2>
    <div class="card f1">
      <div class="f4">
        ${sel('format.currency', CURRENCIES.map(([c, l]) => [c, `${c} — ${l}`]), 'Currency')}
        ${sel('format.decimal', [[',', 'Comma: 1.234,50'], ['.', 'Point: 1,234.50']], 'Decimal separator')}
      </div>
      <p class="note">Each amount has its own currency, chosen in the menu next to it; the one chosen here (${esc(currency())}) is proposed for new amounts. Nothing is converted. Number fields accept only the chosen decimal separator.</p>
      ${store.prices.data && !p ? `<p class="err">prices.json is in ${esc(store.prices.data.currency || 'EUR')}: market prices are hidden until the next weekly update fetches them in ${esc(currency())}.</p>` : ''}
      <p>${p ? `Market prices for <b>${nPriced}</b> ${nPriced === 1 ? 'set' : 'sets'}, updated <b>${esc(pricesWhen())}</b>.` : 'The price updater has not written any prices yet.'}</p>
      <div class="f4">
        ${sel('prices.region', REGIONS, 'Market (where sales happen)')}
        ${sel('prices.vat', [['Y', 'Including VAT'], ['N', 'Excluding VAT']], 'Prices')}
        ${sel('prices.amazon', AMAZONS.map(([k, l]) => [k, l]), 'Amazon store (Keepa charts)')}
      </div>
      <p class="note">Every Monday a GitHub Action reads your set numbers (collection and wishlist) from Dropbox, gets the BrickLink price guide and Brickset retail prices, and writes <code>prices.json</code> to your Dropbox. Prices stay private.</p>
      <div class="row2"><button id="updater-token">Create a Dropbox token for the price updater</button>
        <a class="btn" href="${esc(ACTIONS_URL())}" target="_blank" rel="noopener">Run the update now (GitHub)</a>
        <button id="prices-reload">Reload prices</button></div>
    </div>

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

    </div></div>

    <h2>Lists</h2>
    <p class="note">Rename, reorder, add or delete the choices used in your sets. Renaming updates every set automatically. Tap a list to open it.</p>
    <div class="lgrid">
    ${LIST_GROUPS.map(([g, keys]) => `<div class="lgcol"><h3 class="lgroup">${g}</h3>${store.LIST_DEFS.filter(d => keys.includes(d.key)).map(d => `<details class="card lst" id="lst-${d.key}"${ui.openLists.has(d.key) ? ' open' : ''}>
      <summary><b>${esc(d.label)}</b> <span class="meta">${list(d.key).length} ${list(d.key).length === 1 ? 'item' : 'items'}</span></summary>
      ${list(d.key).map((x, i, a) => `<div class="li">
        ${d.colors ? `<input type="color" id="c-${d.key}-${esc(x.id)}" data-li-color="${d.key}" data-id="${esc(x.id)}" value="${esc(x.color || '#7a7d86')}" aria-label="Colour of ${esc(x.label)}">` : ''}
        <input id="n-${d.key}-${esc(x.id)}" data-li-name="${d.key}" data-id="${esc(x.id)}" value="${esc(x.label)}" aria-label="Name">
        <button id="u-${d.key}-${esc(x.id)}" data-li-move="${d.key}" data-id="${esc(x.id)}" data-d="-1" aria-label="Move up"${i ? '' : ' disabled'}>↑</button>
        <button id="d-${d.key}-${esc(x.id)}" data-li-move="${d.key}" data-id="${esc(x.id)}" data-d="1" aria-label="Move down"${i < a.length - 1 ? '' : ' disabled'}>↓</button>
        <button class="x" data-li-del="${d.key}" data-id="${esc(x.id)}" aria-label="Delete ${esc(x.label)}">✕</button></div>`).join('') || '<p class="note">No items yet.</p>'}
      <form class="li add" data-li-add="${d.key}"><input id="a-${d.key}" placeholder="New item" aria-label="New item for ${esc(d.label)}"><button class="pri">Add</button></form>
    </details>`).join('')}</div>`).join('')}
    </div>

    <h2>About</h2>
    <p>${esc(CONFIG.appName)} — version ${esc(CONFIG.version)} · <a href="#/about">Release notes and licence</a></p>
  </section>`;
}

let catInfo = '';
export async function loadCatalogInfo(fresh) {
  const e = () => $('#cat-info');
  try {
    const [c, p] = await Promise.all([fresh ? cat.reloadCatalog() : cat.loadCatalog(), pdb.loadColors(fresh)]);
    catInfo = `Set catalog: <b>${c.sets.length.toLocaleString()}</b> sets, updated <b>${fmtDate(c.updated)}</b>.<br>Parts database: updated <b>${fmtDate(p.updated)}</b>.`;
    if (e()) e().innerHTML = catInfo;
  } catch (err) { catInfo = esc(err.message); if (e()) e().innerHTML = catInfo; }
}

export async function loadAccount() {
  try { const a = await dbx.account(); const e = $('#acct'); if (e) e.textContent = `Linked to Dropbox as ${a.name?.display_name || ''} (${a.email || ''}).`; } catch {}
}

function downloadBackup() {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([store.backupJSON()], { type: 'application/json' }));
  a.download = `brick-inventory-backup-${today()}.json`;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
async function restoreFrom(input) {
  const file = input.files[0]; input.value = ''; if (!file) return;
  let b;
  try { b = store.readBackup(await file.text()); } catch (e) { toast(e.message); return; }
  const now = Object.keys(sets()).length;
  if (!await ask({ title: 'Restore this backup?', ok: 'Restore', danger: true,
    body: `<p><b>${esc(file.name)}</b>${b.at ? ' · made ' + esc(whenText(b.at)) : ''}</p>
      <p>It holds ${b.sets} ${b.sets === 1 ? 'set' : 'sets'}, ${b.wishlist} on the wishlist and ${b.notes} ${b.notes === 1 ? 'note' : 'notes'}. You have ${now} ${now === 1 ? 'set' : 'sets'} now.</p>
      <p>The current data is replaced on every device. Download a backup first if you may want it back.</p>` })) return;
  store.restoreBackup(b.data);
  toast('Backup restored');
}

// Shows the token for the price updater once, after Dropbox sends the user back.
export function showUpdaterToken(token) {
  ask({ title: 'Token for the price updater', ok: 'Done',
    body: `<p>Save this token as the secret <b>DROPBOX_REFRESH_TOKEN</b> in the GitHub repository
      (Settings → Secrets and variables → Actions → New repository secret), or in a terminal:</p>
      <pre class="lic">gh secret set DROPBOX_REFRESH_TOKEN --repo ${esc(CONFIG.repoUrl.replace('https://github.com/', ''))}</pre>
      <label>Token<textarea id="tok" readonly rows="3">${esc(token)}</textarea></label>
      <p class="note">Keep it private: it gives access to the app folder in your Dropbox. It is shown only now and not stored on this device.</p>
      <button type="button" id="tok-copy">Copy token</button>`,
    onOpen: d => { $('#tok-copy', d).onclick = async () => { try { await navigator.clipboard.writeText(token); toast('Token copied'); } catch { $('#tok', d).select(); } }; } });
}

async function deleteListItem(key, itemId) {
  const l = list(key), it = l.find(x => x.id === itemId); if (!it) return;
  const used = usage(key, it.id);
  if (used) {
    const others = l.filter(x => x.id !== it.id);
    const d = await ask({ title: `Delete “${it.label}”?`, ok: 'Delete', danger: true,
      body: `<p>It is used ${used} ${used === 1 ? 'time' : 'times'}. Replace it with:</p>
        <label>Replacement<select id="repl"><option value="">— (leave empty)</option>${others.map(x => `<option value="${esc(x.id)}">${esc(x.label)}</option>`).join('')}</select></label>` });
    if (!d) return;
    const repl = $('#repl', d).value;
    for (const st of Object.values(sets())) {
      let touched = false;
      if (key === 'restoreTypes') (st.restorations || []).forEach(r => { if (r.type === it.id) { r.type = repl || 'other'; touched = true; } });
      else if (key === 'costTypes') (st.costs || []).forEach(r => { if (r.type === it.id) { r.type = repl || 'other'; touched = true; } });
      else (store.LIST_FIELDS[key] || []).forEach(f => { if (st[f] === it.id) { st[f] = repl; touched = true; } });
      if (touched) st.updated = Date.now();
    }
  } else if (!await ask({ title: `Delete “${it.label}”?`, body: '<p>No set uses it.</p>', ok: 'Delete', danger: true })) return;
  state.data.lists[key] = l.filter(x => x.id !== it.id);
  store.listsChanged();
}

export const on = {
  change(t) {
    // Changing the currency does not convert the amounts already recorded: ask first.
    if (t.dataset.st === 'format.currency') return run(async () => {
      const from = currency(), to = t.value;
      if (from === to) return;
      if (!await ask({ title: `Change the currency to ${to}?`, ok: 'Change currency', danger: true,
        body: `<p><b>${esc(to)}</b> will be proposed for new amounts (you can still choose another next to each one). The amounts already recorded keep their currency and are <b>not converted</b>.</p>
          <p>Totals show each currency separately; amounts in different currencies are not compared. Market prices are fetched in ${esc(to)} from the next weekly update.</p>` })) { t.value = from; return; }
      setPath('format.currency', to); store.settingsChanged();
    });
    if (t.dataset.st) {
      const path = t.dataset.st;
      let v = t.value.trim();
      if (t.dataset.num) { v = parseInput(v) ?? 0; t.value = numInput(v); }   // wrong numbers are stopped before (app.js)
      setPath(path, v); store.settingsChanged();
      if (path.startsWith('look.')) applyLook(settings().look);
      return true;
    }
    if (t.dataset.liName) {
      const it = list(t.dataset.liName).find(x => x.id === t.dataset.id), v = t.value.trim();
      if (it && v && v !== it.label) { it.label = v; store.listsChanged(); } else if (it) t.value = it.label;
      return true;
    }
    if (t.dataset.liColor) {
      const it = list(t.dataset.liColor).find(x => x.id === t.dataset.id);
      if (it) { it.color = t.value; store.listsChanged(); }
      return true;
    }
    if (t.id === 'backup-file') return run(() => restoreFrom(t));
    return false;
  },
  click(b) {
    if (b.dataset.themePick) { settings().look.theme = b.dataset.themePick; settings().look.accent = ''; store.settingsChanged(); applyLook(settings().look); return true; }
    if (b.dataset.logoPick) { settings().look.logo = b.dataset.logoPick; store.settingsChanged(); applyLook(settings().look); return true; }
    if (b.id === 'accent-reset') { settings().look.accent = ''; store.settingsChanged(); applyLook(settings().look); return true; }
    if (b.id === 'prices-reload') return run(async () => { await store.loadPrices(true); toast(pricesData() ? 'Prices loaded' : 'No prices.json on Dropbox yet'); render(); });
    if (b.id === 'updater-token') return run(async () => {
      if (!await ask({ title: 'Token for the price updater', ok: 'Continue to Dropbox',
        body: `<p>The weekly price update needs its own access to the app folder in your Dropbox.</p>
          <p>You will approve access on Dropbox as usual. Back here, the app shows a token: you save it as a secret in the GitHub repository. This device stays linked as before.</p>` })) return;
      try { await dbx.link('updater'); } catch (err) { toast(err.message); }
    });
    if (b.id === 'backup-dl') { downloadBackup(); return true; }
    if (b.id === 'sync-now') return run(async () => { await store.flush(); await store.refresh(); });
    if (b.id === 'cat-sync') return run(async () => { pdb.reset(); await loadCatalogInfo(true); toast('Catalog loaded again'); });
    if (b.id === 'unlink') return run(async () => {
      if (!await ask({ title: 'Unlink this device?', body: '<p>Your data stays in Dropbox. This device forgets the link and its local copy.</p>', ok: 'Unlink', danger: true })) return;
      if (state.dirty) await store.flush();
      await dbx.unlink(); await store.clearLocal(); location.hash = '#/'; render();
    });
    if (b.dataset.liMove) {
      const l = list(b.dataset.liMove), i = l.findIndex(x => x.id === b.dataset.id), j = i + +b.dataset.d;
      if (i >= 0 && j >= 0 && j < l.length) { [l[i], l[j]] = [l[j], l[i]]; store.listsChanged(); }
      return true;
    }
    if (b.dataset.liDel) return run(() => deleteListItem(b.dataset.liDel, b.dataset.id));
    return false;
  },
  submit(f) {
    if (!f.dataset.liAdd) return false;
    const key = f.dataset.liAdd, v = f.querySelector('input').value.trim(); if (!v) return true;
    const def = store.LIST_DEFS.find(d => d.key === key);
    state.data.lists[key].push(def?.colors ? { id: newId(v), label: v, color: '#7a7d86' } : { id: newId(v), label: v });
    store.listsChanged(); render(); $('#a-' + key)?.focus();
    return true;
  },
  // Remembers which lists are unfolded.
  toggle(e) {
    const k = e.id?.startsWith('lst-') && e.id.slice(4);
    if (!k) return false;
    e.open ? ui.openLists.add(k) : ui.openLists.delete(k); return true;
  },
};
