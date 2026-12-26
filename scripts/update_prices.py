"""Nightly price updater for Brick Inventory Management.

Reads the set numbers of the collection and the wishlist from inventory.json in the user's
Dropbox app folder, gets market prices from the BrickLink price guide (for sale now and sold in
the last 6 months, new and used) and retail prices from Brickset, and writes prices.json back to
the same Dropbox folder. Prices never go into the (public) repository.

The workflow log is public, so this script prints only counts, never set numbers or prices.

Secrets (GitHub repository secrets):
  DROPBOX_REFRESH_TOKEN                    created in the app: Settings > Prices
  BRICKLINK_CONSUMER_KEY, BRICKLINK_CONSUMER_SECRET,
  BRICKLINK_TOKEN, BRICKLINK_TOKEN_SECRET  from bricklink.com > My account > API
  BRICKSET_API_KEY                         optional, from brickset.com/tools/webservices/requestkey
Standard library only.
"""
import base64
import hashlib
import hmac
import json
import os
import re
import secrets
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timedelta, timezone

INVENTORY = '/inventory.json'
PRICES = '/prices.json'
BL_API = 'https://api.bricklink.com/api/store/v1'
MAX_SETS = 1000            # 4 BrickLink calls per set; BrickLink allows 5,000 calls a day
REFRESH_AFTER = timedelta(hours=20)
RRP_AFTER = timedelta(days=60)
MAX_RRP_CALLS = 60         # Brickset limits getSets calls per day
UA = 'brick-inventory-management-price-updater'


def env(k):
    return os.environ.get(k, '').strip()


def now():
    return datetime.now(timezone.utc)


def iso(d):
    return d.strftime('%Y-%m-%dT%H:%M:%SZ')


def parse_iso(s):
    try:
        return datetime.strptime(s, '%Y-%m-%dT%H:%M:%SZ').replace(tzinfo=timezone.utc)
    except (TypeError, ValueError):
        return None


class Fail(Exception):
    pass


def http(method, url, data=None, headers=None, timeout=60):
    h = {'User-Agent': UA, **(headers or {})}
    req = urllib.request.Request(url, data=data, headers=h, method=method)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return r.status, r.read()
    except urllib.error.HTTPError as e:
        return e.code, e.read()
    except (urllib.error.URLError, TimeoutError) as e:
        raise Fail('network error: ' + type(e).__name__)


# ---------- Dropbox ----------
def app_key():
    if env('DROPBOX_APP_KEY'):
        return env('DROPBOX_APP_KEY')
    here = os.path.dirname(os.path.abspath(__file__))
    with open(os.path.join(here, '..', 'js', 'config.js'), encoding='utf-8') as f:
        m = re.search(r"dropboxAppKey:\s*'([^']+)'", f.read())
    if not m:
        raise Fail('Dropbox app key not found in js/config.js')
    return m.group(1)


def dropbox_token():
    body = urllib.parse.urlencode({'grant_type': 'refresh_token', 'refresh_token': env('DROPBOX_REFRESH_TOKEN'),
                                   'client_id': app_key()}).encode()
    st, b = http('POST', 'https://api.dropboxapi.com/oauth2/token', body,
                 {'Content-Type': 'application/x-www-form-urlencoded'})
    if st != 200:
        raise Fail(f'Dropbox token refresh failed (HTTP {st}). Create a new token in the app (Settings > Prices).')
    return json.loads(b)['access_token']


def dbx_download(tok, path):
    st, b = http('POST', 'https://content.dropboxapi.com/2/files/download', b'',
                 {'Authorization': 'Bearer ' + tok, 'Dropbox-API-Arg': json.dumps({'path': path}), 'Content-Type': 'text/plain'})
    if st == 409:
        return None
    if st != 200:
        raise Fail(f'Dropbox download failed (HTTP {st})')
    return b


def dbx_upload(tok, path, data):
    arg = {'path': path, 'mode': 'overwrite', 'mute': True}
    st, b = http('POST', 'https://content.dropboxapi.com/2/files/upload', data,
                 {'Authorization': 'Bearer ' + tok, 'Dropbox-API-Arg': json.dumps(arg), 'Content-Type': 'application/octet-stream'})
    if st != 200:
        raise Fail(f'Dropbox upload failed (HTTP {st})')


# ---------- BrickLink (OAuth 1.0a, HMAC-SHA1) ----------
def pct(s):
    return urllib.parse.quote(str(s), safe='~-._')


def bl_get(path, params):
    url = BL_API + path
    oauth = {
        'oauth_consumer_key': env('BRICKLINK_CONSUMER_KEY'), 'oauth_token': env('BRICKLINK_TOKEN'),
        'oauth_signature_method': 'HMAC-SHA1', 'oauth_timestamp': str(int(time.time())),
        'oauth_nonce': secrets.token_hex(16), 'oauth_version': '1.0',
    }
    pairs = sorted((pct(k), pct(v)) for k, v in {**params, **oauth}.items())
    base = '&'.join(['GET', pct(url), pct('&'.join(f'{k}={v}' for k, v in pairs))])
    key = pct(env('BRICKLINK_CONSUMER_SECRET')) + '&' + pct(env('BRICKLINK_TOKEN_SECRET'))
    oauth['oauth_signature'] = base64.b64encode(hmac.new(key.encode(), base.encode(), hashlib.sha1).digest()).decode()
    auth = 'OAuth realm="", ' + ', '.join(f'{k}="{pct(v)}"' for k, v in oauth.items())
    st, b = http('GET', url + '?' + urllib.parse.urlencode(params), headers={'Authorization': auth})
    try:
        j = json.loads(b)
    except ValueError:
        return st, None
    return (j.get('meta') or {}).get('code', st), j.get('data')


# Currencies the app offers (ISO 4217 codes); BrickLink accepts all of them.
CURRENCIES = {'EUR', 'USD', 'GBP', 'CHF', 'SEK', 'NOK', 'DKK', 'PLN', 'CZK', 'HUF', 'CAD', 'AUD', 'NZD', 'JPY'}


def num(v):
    try:
        return round(float(v), 2)
    except (TypeError, ValueError):
        return 0


def guide(d):
    return {'min': num(d.get('min_price')), 'max': num(d.get('max_price')), 'avg': num(d.get('avg_price')),
            'qavg': num(d.get('qty_avg_price')), 'lots': int(d.get('unit_quantity') or 0), 'qty': int(d.get('total_quantity') or 0)}


def bl_prices(item, region, vat, currency):
    out = {'stock': {}, 'sold': {}}
    for gt in ('stock', 'sold'):
        for cond in ('N', 'U'):
            params = {'guide_type': gt, 'new_or_used': cond, 'currency_code': currency, 'vat': vat}
            if region:
                params['region'] = region
            code, data = bl_get(f'/items/SET/{urllib.parse.quote(item)}/price', params)
            if code == 401:
                raise Fail('BrickLink refused the credentials (check the four BRICKLINK_* secrets and the token IP address 0.0.0.0)')
            if code == 429:
                raise Fail('BrickLink daily limit reached')
            if code in (400, 404):
                return {'error': 'not found'}
            if code != 200 or not isinstance(data, dict):
                raise Fail(f'BrickLink error {code}')
            out[gt][cond] = guide(data)
    return out


# ---------- Brickset retail prices ----------
def brickset_rrp(item):
    params = {'apiKey': env('BRICKSET_API_KEY'), 'userHash': '', 'params': json.dumps({'setNumber': item})}
    st, b = http('GET', 'https://brickset.com/api/v3.asmx/getSets?' + urllib.parse.urlencode(params))
    if st != 200:
        raise Fail(f'Brickset error {st}')
    j = json.loads(b)
    if j.get('status') != 'success':
        raise Fail('Brickset: ' + str(j.get('message', 'error'))[:80])
    rrp = {}
    for s in j.get('sets') or []:
        for region, info in (s.get('LEGOCom') or {}).items():
            if isinstance(info, dict) and info.get('retailPrice'):
                rrp[region] = num(info['retailPrice'])
    return rrp


# ---------- main ----------
def bl_number(s):
    if s.get('catalogNum'):
        return str(s['catalogNum']).strip()
    n = str(s.get('number') or '').strip()
    if not n:
        return ''
    return n if re.search(r'-\d+$', n) else n + '-1'


def main():
    have_bl = all(env(k) for k in ('BRICKLINK_CONSUMER_KEY', 'BRICKLINK_CONSUMER_SECRET', 'BRICKLINK_TOKEN', 'BRICKLINK_TOKEN_SECRET'))
    have_bs = bool(env('BRICKSET_API_KEY'))
    if not env('DROPBOX_REFRESH_TOKEN'):
        print('DROPBOX_REFRESH_TOKEN is not set: nothing to do. Create it in the app, Settings > Prices.')
        return 0
    if not have_bl and not have_bs:
        print('Neither BrickLink nor Brickset secrets are set: nothing to do.')
        return 0

    tok = dropbox_token()
    raw = dbx_download(tok, INVENTORY)
    if raw is None:
        print('inventory.json not found in the Dropbox app folder.')
        return 0
    inv = json.loads(raw)
    settings = (inv.get('settings') or {}).get('prices') or {}
    region = settings.get('region', 'europe') or ''
    vat = 'N' if settings.get('vat') == 'N' else 'Y'
    # The collection currency (ISO 4217 code, Settings -> Appearance); amounts recorded before it existed are EUR.
    currency = str(((inv.get('settings') or {}).get('format') or {}).get('currency') or 'EUR').upper()
    if currency not in CURRENCIES:
        currency = 'EUR'

    wanted = set()
    for s in (inv.get('sets') or {}).values():
        if s.get('status') != 'sold':
            wanted.add(bl_number(s))
    for w in (inv.get('wishlist') or {}).values():
        wanted.add(bl_number(w))
    wanted.discard('')

    old = {}
    prev = dbx_download(tok, PRICES)
    if prev:
        try:
            old = json.loads(prev)
        except ValueError:
            old = {}
    same_market = old.get('region', 'europe') == region and old.get('vat', 'Y') == vat and old.get('currency', 'EUR') == currency
    entries = {k: v for k, v in (old.get('sets') or {}).items() if k in wanted}
    t = now()

    def stale(item, key, after):
        at = parse_iso((entries.get(item) or {}).get(key))
        return at is None or t - at > after

    done_bl = done_rrp = failed = 0
    stop_reason = ''
    if have_bl:
        todo = [i for i in wanted if not same_market or stale(i, 'at', REFRESH_AFTER)]
        todo.sort(key=lambda i: (entries.get(i) or {}).get('at') or '')
        for item in todo[:MAX_SETS]:
            try:
                p = bl_prices(item, region, vat, currency)
            except Fail as e:
                stop_reason = str(e)
                break
            e = {k: v for k, v in (entries.get(item) or {}).items() if k in ('rrp', 'rrpAt')}
            e.update(p)
            e['at'] = iso(now())
            entries[item] = e
            done_bl += 1
            if 'error' in p:
                failed += 1
            time.sleep(0.2)
    if have_bs:
        todo = [i for i in wanted if stale(i, 'rrpAt', RRP_AFTER)]
        for item in todo[:MAX_RRP_CALLS]:
            try:
                rrp = brickset_rrp(item)
            except Fail as e:
                stop_reason = stop_reason or str(e)
                break
            e = entries.setdefault(item, {})
            e['rrp'] = rrp
            e['rrpAt'] = iso(now())
            done_rrp += 1

    out = {'app': 'brick-inventory-management', 'updated': iso(now()), 'currency': currency,
           'region': region, 'vat': vat, 'source': 'BrickLink price guide; retail prices from Brickset',
           'sets': entries}
    dbx_upload(tok, PRICES, json.dumps(out, separators=(',', ':')).encode())
    print(f'Sets wanted: {len(wanted)}. BrickLink updated: {done_bl} ({failed} without a price guide). '
          f'Retail prices updated: {done_rrp}. Written prices.json.')
    if stop_reason:
        print('Stopped early: ' + stop_reason)
        return 1
    return 0


if __name__ == '__main__':
    try:
        sys.exit(main())
    except Fail as e:
        print('Error: ' + str(e))
        sys.exit(1)
