"""Build the parts lists of every set (catalog/parts/) from the public Rebrickable downloads.

Run by .github/workflows/catalog.yml (monthly) or by hand:  python scripts/build_parts.py
Uses only the Python standard library.

Output:
  catalog/colors.json        {"updated": "YYYY-MM-DD", "colors": {"<id>": ["Name", "RRGGBB"]}}
  catalog/parts/<xx>.json    one file per shard (xx = 00..ff, see shard()); a set is in exactly one shard:
    {
      "names": {"3001": "Brick 2 x 4", "fig-000001": "Toy Store Employee"},
      "imgs":  {"3001|4": "elements/300121.jpg", "fig-000001": "sets/fig-000001/55726.jpg"},
      "sets":  {"6080-1": [["3001", 4, 12], ..., ["fig-000001", -1, 1]]}
    }
Each row is [part number, colour id, quantity]; a minifigure has colour -1. Spare parts are left out.
Image paths are relative to https://cdn.rebrickable.com/media/.
"""
import csv
import datetime
import gzip
import io
import json
import os
import shutil
import urllib.request

BASE = 'https://cdn.rebrickable.com/media/downloads/'
MEDIA = 'https://cdn.rebrickable.com/media/'
ROOT = os.path.join(os.path.dirname(__file__), '..', 'catalog')
SHARDS = 256


def shard(set_num):
    """Same function as shardOf() in js/parts-db.js."""
    h = 0
    for ch in set_num:
        h = (h * 31 + ord(ch)) & 0xFFFFFFFF
    return '%02x' % (h % SHARDS)


def fetch_csv(name):
    req = urllib.request.Request(BASE + name, headers={'User-Agent': 'brick-inventory-management catalog builder'})
    with urllib.request.urlopen(req, timeout=300) as r:
        text = gzip.decompress(r.read()).decode('utf-8')
    return csv.DictReader(io.StringIO(text))


def media(url):
    url = (url or '').strip()
    return url[len(MEDIA):] if url.startswith(MEDIA) else url


def main():
    today = datetime.date.today().isoformat()
    colors = {c['id']: [c['name'], c['rgb']] for c in fetch_csv('colors.csv.gz')}
    names = {p['part_num']: p['name'] for p in fetch_csv('parts.csv.gz')}
    figs = {f['fig_num']: (f['name'], media(f['img_url'])) for f in fetch_csv('minifigs.csv.gz')}

    # The first version of each set's inventory (later versions are rare corrections).
    best = {}
    for inv in fetch_csv('inventories.csv.gz'):
        num, ver = inv['set_num'], int(inv['version'] or 1)
        if num.startswith('fig-'):
            continue
        if num not in best or ver < best[num][1]:
            best[num] = (inv['id'], ver)
    inv_set = {i: num for num, (i, _) in best.items()}

    out = {}  # shard -> {"names", "imgs", "sets"}
    def bucket(num):
        return out.setdefault(shard(num), {'names': {}, 'imgs': {}, 'sets': {}})

    seen = {}
    for r in fetch_csv("inventory_parts.csv.gz"):
        num = inv_set.get(r['inventory_id'])
        if not num or r['is_spare'] == 'True':
            continue
        b, part, col = bucket(num), r['part_num'], int(r['color_id'])
        # the same part and colour can appear twice in one inventory: add them up
        row = seen.get((num, part, col))
        if row:
            row[2] += int(r["quantity"])
        else:
            row = seen[(num, part, col)] = [part, col, int(r["quantity"])]
            b["sets"].setdefault(num, []).append(row)
        b['names'].setdefault(part, names.get(part, ''))
        img = media(r['img_url'])
        if img:
            b['imgs'].setdefault(f'{part}|{col}', img)

    for r in fetch_csv('inventory_minifigs.csv.gz'):
        num = inv_set.get(r['inventory_id'])
        if not num:
            continue
        b, fig = bucket(num), r['fig_num']
        b['sets'].setdefault(num, []).append([fig, -1, int(r['quantity'])])
        name, img = figs.get(fig, ('', ''))
        b['names'].setdefault(fig, name)
        if img:
            b['imgs'].setdefault(fig, img)

    pdir = os.path.join(ROOT, 'parts')
    shutil.rmtree(pdir, ignore_errors=True)
    os.makedirs(pdir)
    total = 0
    for key, b in out.items():
        with open(os.path.join(pdir, key + '.json'), 'w', encoding='utf-8', newline='\n') as f:
            json.dump(b, f, ensure_ascii=False, separators=(',', ':'), sort_keys=True)
        total += len(b['sets'])
    with open(os.path.join(ROOT, 'colors.json'), 'w', encoding='utf-8', newline='\n') as f:
        json.dump({'source': 'Rebrickable', 'updated': today, 'colors': colors}, f, ensure_ascii=False, separators=(',', ':'))
    size = sum(os.path.getsize(os.path.join(pdir, n)) for n in os.listdir(pdir))
    print(f'{total} sets with parts in {len(out)} files, {size / 1e6:.1f} MB; {len(colors)} colours')


if __name__ == '__main__':
    main()
