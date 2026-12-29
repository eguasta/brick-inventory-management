"""Build catalog/sets.json from the public Rebrickable downloads.

Run by .github/workflows/catalog.yml (monthly) or by hand:  python scripts/build_catalog.py
Uses only the Python standard library.

Output (compact JSON):
  {
    "source": "Rebrickable", "updated": "YYYY-MM-DD",
    "themes": { "<id>": ["Name", <parent id or 0>] },
    "sets":   [ ["6080-1", "King's Castle", 1984, <theme id>, <parts>, <image>] ]
  }
<image> is the numeric image id (url = https://cdn.rebrickable.com/media/sets/<set_num>/<id>.jpg),
a full URL when it does not follow that pattern, or 0 when the set has no image.

It also keeps catalog/new.json, the date each set first appeared in the catalog (for "New sets" on Home):
  { "since": "YYYY-MM-DD" (first catalog compared), "updated": "YYYY-MM-DD", "first": { "<set_num>": "YYYY-MM-DD" } }
A set missing from the previous catalog gets today's date; dates older than 400 days are dropped.
"""
import csv
import datetime
import gzip
import io
import json
import os
import re
import urllib.request

BASE = 'https://cdn.rebrickable.com/media/downloads/'
OUT = os.path.join(os.path.dirname(__file__), '..', 'catalog', 'sets.json')
NEW = os.path.join(os.path.dirname(__file__), '..', 'catalog', 'new.json')


def fetch_csv(name):
    req = urllib.request.Request(BASE + name, headers={'User-Agent': 'brick-inventory-management catalog builder'})
    with urllib.request.urlopen(req, timeout=120) as r:
        text = gzip.decompress(r.read()).decode('utf-8')
    return list(csv.DictReader(io.StringIO(text)))


def read_json(path):
    try:
        with open(path, encoding='utf-8') as f:
            return json.load(f)
    except (OSError, ValueError):
        return None


def first_seen(rows, today):
    """Dates when the sets first appeared, from the previous catalog (read before it is replaced)."""
    prev = read_json(OUT)
    prev_nums = {s[0] for s in prev['sets']} if prev and prev.get('sets') else None
    data = read_json(NEW) or {}
    first = dict(data.get('first') or {})
    since = data.get('since') or (prev or {}).get('updated') or today
    if prev_nums:
        for r in rows:
            if r[0] not in prev_nums and r[0] not in first:
                first[r[0]] = today
    cutoff = (datetime.date.fromisoformat(today) - datetime.timedelta(days=400)).isoformat()
    first = {k: v for k, v in sorted(first.items()) if v >= cutoff}
    return {'since': since, 'updated': today, 'first': first}


def main():
    themes = {
        t['id']: [t['name'], int(t['parent_id']) if t['parent_id'] else 0]
        for t in fetch_csv('themes.csv.gz')
    }
    rows = []
    for s in fetch_csv('sets.csv.gz'):
        num, url = s['set_num'], (s['img_url'] or '').strip()
        m = re.fullmatch(r'https://cdn\.rebrickable\.com/media/sets/' + re.escape(num) + r'/(\d+)\.jpg', url)
        img = int(m.group(1)) if m else (url or 0)
        rows.append([num, s['name'], int(s['year'] or 0), int(s['theme_id'] or 0), int(s['num_parts'] or 0), img])
    rows.sort(key=lambda r: (r[2], r[0]))
    today = datetime.date.today().isoformat()
    fresh = first_seen(rows, today)
    out = {
        'source': 'Rebrickable',
        'updated': today,
        'themes': themes,
        'sets': rows,
    }
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, 'w', encoding='utf-8', newline='\n') as f:
        json.dump(out, f, ensure_ascii=False, separators=(',', ':'))
    with open(NEW, 'w', encoding='utf-8', newline='\n') as f:
        json.dump(fresh, f, ensure_ascii=False, separators=(',', ':'))
    print(f'{len(rows)} sets, {len(themes)} themes -> {os.path.normpath(OUT)}')
    print(f'{len(fresh["first"])} sets first seen since {fresh["since"]} -> {os.path.normpath(NEW)}')


if __name__ == '__main__':
    main()
