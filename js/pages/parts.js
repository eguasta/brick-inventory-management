// Parts to find: the missing parts of every set, identical parts added together.
import { esc } from '../util.js';
import { sets, isSealed, isSold } from '../model.js';
import { toast, run } from '../ui/core.js';
import { partLinks, partImg } from '../ui/widgets.js';

function shopping() {
  const map = new Map();
  for (const [id, s] of Object.entries(sets())) for (const p of (isSealed(s) || isSold(s) ? [] : s.missing || [])) {
    const q = (+p.need || 0) - (+p.have || 0); if (q <= 0) continue;
    const k = (p.code || '').trim().toLowerCase() + '|' + (p.color || '').trim().toLowerCase();
    const e = map.get(k) || { code: p.code, color: p.color, desc: p.desc, img: p.img, q: 0, sets: [] };
    e.q += q; e.desc ||= p.desc; e.img ||= p.img; e.sets.push([id, s.number || s.name || 'Untitled']); map.set(k, e);
  }
  return [...map.values()].sort((a, b) => String(a.code || '').localeCompare(String(b.code || ''), undefined, { numeric: true }));
}

export function partsPage() {
  const l = shopping(), total = l.reduce((a, e) => a + e.q, 0);
  return `<section>
    <div class="head"><h1>Parts to find <small>${total ? total + ' pieces, ' + l.length + ' different' : ''}</small></h1>${l.length ? '<button id="copy-parts">Copy list</button>' : ''}</div>
    ${l.length ? `<p class="note">Identical parts needed by different sets are added together.</p>
      <div class="plist">${l.map(e => `<div class="prow shop${e.img ? ' wimg' : ''}"><span class="q">${e.q}×</span>${e.img ? partImg(e.img, e.desc) : ''}
      <span class="pn"><b>${esc(e.code || 'No number')}</b> ${esc(e.color)}${e.desc ? ' — ' + esc(e.desc) : ''}<br>
      <span class="meta">For: ${e.sets.map(([id, n]) => `<a href="#/set/${encodeURIComponent(id)}">${esc(n)}</a>`).join(', ')}</span></span>
      ${partLinks(e.code)}</div>`).join('')}</div>`
    : '<p class="empty">Nothing to find. Missing parts you record in a set appear here.</p>'}
  </section>`;
}

export const on = {
  click(b) {
    if (b.id !== 'copy-parts') return false;
    return run(async () => {
    const txt = shopping().map(p => `${p.q}x ${p.code || ''} ${p.color || ''}${p.desc ? ' - ' + p.desc : ''} (${p.sets.map(x => x[1]).join(', ')})`).join('\n');
    try { await navigator.clipboard.writeText(txt); toast('List copied'); } catch { toast('Could not copy'); }
    });
  },
};
