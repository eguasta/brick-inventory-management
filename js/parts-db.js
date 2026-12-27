// Parts lists of every set (catalog/parts/, built monthly from Rebrickable by a GitHub Action).
// A set's list is in one shard file; shardOf() must match shard() in scripts/build_parts.py.
const MEDIA = 'https://cdn.rebrickable.com/media/';
const shards = new Map();
let colors = null;

export function shardOf(num) {
  let h = 0;
  for (const ch of String(num)) h = (Math.imul(h, 31) + ch.charCodeAt(0)) >>> 0;
  return (h % 256).toString(16).padStart(2, '0');
}
const getJSON = (url, fresh) => fetch(url, fresh ? { cache: 'reload' } : undefined).then(r => { if (!r.ok) throw new Error('The parts database is not available yet.'); return r.json(); });

export async function loadColors(fresh) {
  if (!colors || fresh) colors = await getJSON('catalog/colors.json', fresh);
  return colors;
}
export const colorsInfo = () => colors;
export const imgUrl = path => !path ? '' : /^https?:/.test(path) ? path : MEDIA + path;

// The parts of a catalog set, minifigures last: [{ code, colorId, color, rgb, qty, name, img, fig }]; null if unknown.
export async function setParts(num) {
  const key = shardOf(num);
  if (!shards.has(key)) shards.set(key, getJSON(`catalog/parts/${key}.json`).catch(e => { shards.delete(key); throw e; }));
  const [b, c] = await Promise.all([shards.get(key), loadColors()]);
  const rows = b.sets[num]; if (!rows) return null;
  return rows.map(([code, col, qty]) => {
    const fig = col === -1, cc = c.colors[col] || ['', ''];
    return { code, colorId: col, color: fig ? '' : cc[0], rgb: fig ? '' : cc[1], qty, name: b.names[code] || '', img: b.imgs[fig ? code : code + '|' + col] || '', fig };
  }).sort((a, b) => a.fig - b.fig);
}

// Forget what was loaded, so the next use reads the files again (after a catalog update).
export function reset() { shards.clear(); colors = null; }

const low = v => String(v ?? '').trim().toLowerCase();
// The rows of a set's list with this part number (and colour, by id or name, when given).
export function matches(rows, code, color, colorId) {
  const c = low(code); if (!c || !rows) return [];
  return rows.filter(r => low(r.code) === c && (colorId !== undefined && colorId !== null && colorId !== '' ? r.colorId === +colorId : !low(color) || low(r.color) === low(color)));
}
// Colour names of the database, for the colour field suggestions.
export const colorNames = () => colors ? Object.values(colors.colors).map(c => c[0]).filter(n => n && !n.startsWith('[')).sort() : [];

// Fills in photo, colour id and description of missing parts recorded by hand, from the parts list of their set.
// Each part is looked at once per session; calls changed(id) for every set it completed.
const tried = new Set();
export async function enrich(allSets, changed) {
  for (const [id, s] of Object.entries(allSets)) {
    const todo = (s.missing || []).filter(p => !p.img && p.code && !tried.has(id + '/' + p.id));
    if (!todo.length || !s.catalogNum) continue;
    todo.forEach(p => tried.add(id + '/' + p.id));
    let rows; try { rows = await setParts(s.catalogNum); } catch { return; }
    let any = false;
    for (const p of todo) {
      const m = matches(rows, p.code, p.color, p.colorId);
      const r = m.length === 1 ? m[0] : m.find(x => x.img); if (!r) continue;
      if (m.length > 1 && !low(p.color)) continue;   // same part in several colours: the colour decides
      p.img = r.img; p.colorId = r.colorId; p.color ||= r.color; p.desc ||= r.name; p.code = r.code; any = true;
    }
    if (any) changed(id);
  }
}
