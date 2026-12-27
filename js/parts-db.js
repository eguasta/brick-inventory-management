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
