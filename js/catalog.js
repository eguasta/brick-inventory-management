// Set catalog (catalog/sets.json, built weekly from Rebrickable by a GitHub Action).
// Row format: [set_num, name, year, theme_id, num_parts, image]
let cat = null, loading = null;

export async function loadCatalog() {
  if (cat) return cat;
  loading ??= fetch('catalog/sets.json')
    .then(r => { if (!r.ok) throw new Error('The set catalog is not available yet.'); return r.json(); })
    .then(j => {
      j.byNum = new Map(j.sets.map(s => [s[0], s]));
      j.idx = j.sets.map(s => [s[0].toLowerCase(), s[0].toLowerCase().replace(/-1$/, ''), s[1].toLowerCase()]);
      cat = j; return j;
    })
    .finally(() => { loading = null; });
  return loading;
}
export const catalog = () => cat;

// When each set first appeared in the catalog (catalog/new.json, kept by the monthly update):
// { since: date the tracking started, first: { set_num: date } }.
let fresh = null;
export const firstSeen = () => fresh;
export function loadFirstSeen(reload) {
  if (fresh && !reload) return Promise.resolve(fresh);
  return fetch('catalog/new.json', reload ? { cache: 'reload' } : {}).then(r => r.ok ? r.json() : {}).catch(() => ({}))
    .then(j => (fresh = { since: j.since || '', first: j.first || {} }));
}

// Reads the catalog again, bypassing the browser cache (after a catalog update).
export function reloadCatalog() {
  cat = null; fresh = null;
  loading = fetch('catalog/sets.json', { cache: 'reload' }).then(() => { loading = null; return loadCatalog(); });
  return loading;
}

export function imageUrl(row) {
  const v = row?.[5];
  if (!v) return '';
  return typeof v === 'number' ? `https://cdn.rebrickable.com/media/sets/${row[0]}/${v}.jpg` : String(v);
}

// [main theme, sub theme] — main is the top level, sub the level just below it ('' if none).
export function themePath(themeId) {
  if (!cat) return ['', ''];
  const chain = [];
  let id = String(themeId);
  for (let i = 0; i < 10 && cat.themes[id]; i++) { chain.unshift(cat.themes[id][0]); const p = cat.themes[id][1]; if (!p) break; id = String(p); }
  return [chain[0] || '', chain[1] || ''];
}

// Best matches first: exact number, number prefix, name prefix, name contains, all words.
export function search(q, limit = 40) {
  if (!cat) return [];
  q = q.trim().toLowerCase();
  if (!q) return [];
  const words = q.split(/\s+/).filter(Boolean);
  const hits = [];
  for (let i = 0; i < cat.idx.length; i++) {
    const [full, short, name] = cat.idx[i];
    let score = -1;
    if (short === q || full === q) score = 0;
    else if (full.startsWith(q)) score = 1;
    else if (name.startsWith(q)) score = 2;
    else if (name.includes(q)) score = 3;
    else if (words.length > 1 && words.every(w => name.includes(w) || full.startsWith(w))) score = 4;
    if (score >= 0) hits.push([score, i]);
  }
  hits.sort((a, b) => a[0] - b[0] || cat.sets[b[1]][2] - cat.sets[a[1]][2]);
  return hits.slice(0, limit).map(h => cat.sets[h[1]]);
}
