// Restorations: sets in restoration and all the work recorded.
import { esc, num, money, fmtDate, addTo, moneyOf, isEmptySum } from '../util.js';
import { sets, labelOf, setTitle, byNumber, RESTORING } from '../model.js';
import { setLinks, viewToggle, collection } from '../ui/widgets.js';

export function restorationsPage() {
  const ongoing = Object.entries(sets()).filter(([, s]) => s.status === RESTORING).sort((a, b) => byNumber(a[1], b[1]));
  const log = Object.entries(sets()).flatMap(([id, s]) => (s.restorations || []).map(r => ({ ...r, setId: id, set: s })))
    .sort((a, b) => String(b.date).localeCompare(String(a.date)));
  const cost = log.reduce((a, r) => addTo(a, num(r.cost), r.cur), {});
  const restLabel = labelOf('status', RESTORING) || 'In restoration';
  return `<section>
    <div class="head"><h1>Restorations</h1>${viewToggle()}</div>
    <h2>${esc(restLabel)} <small>${ongoing.length}</small></h2>
    ${ongoing.length ? collection(ongoing, { links: true })
      : `<p class="note">No set has the status “${esc(restLabel)}”.</p>`}
    <h2>All work <small>${log.length ? log.length + ' entries' + (!isEmptySum(cost) ? ', ' + moneyOf(cost) : '') : ''}</small></h2>
    ${log.length ? log.slice(0, 100).map(r => `<div class="rlog"><span><b>${esc(labelOf('restoreTypes', r.type) || 'Work')}</b> · ${fmtDate(r.date)}${r.cost ? ' · ' + money(num(r.cost), r.cur) : ''}
      <br><a href="#/set/${encodeURIComponent(r.setId)}">${esc(setTitle(r.set))}</a>${r.note ? ' — ' + esc(r.note) : ''}${setLinks(r.set)}</span></div>`).join('')
      : '<p class="note">Work you add to a set’s restoration log appears here.</p>'}
  </section>`;
}
