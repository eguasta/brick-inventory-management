# Brick Inventory Management

A small web app to manage a collection of brick sets: missing parts, restorations,
box and instructions, storage locations, costs and value, a wishlist. Works on desktop and
phone, and can be installed to the home screen.

**Your data stays in your own Dropbox**: `inventory.json`, a `photos/` folder and `prices.json`,
inside the app's folder (`Dropbox/Apps/<app name>/`). This repository contains only the app code.

**Version 0.8.3**, plus the changes listed as *Unreleased* in [CHANGELOG.md](CHANGELOG.md), if any.
Release notes are also on the app's **About** page and in the
[GitHub releases](https://github.com/eguasta/brick-inventory-management/releases).

App: <https://eguasta.github.io/brick-inventory-management/>

Created by [eguasta](https://github.com/eguasta): idea, design and testing. Code written with the help of Claude (Anthropic).

## Features

- Dashboard with key numbers, shortcuts to every section, notes and a panel with two tabs: News, and New sets
  (catalog sets from 2026 on with a theme filter, the ones new in the catalog first, + Wishlist on each)
- Current date and time, and when the data was last saved to Dropbox
- Set catalog (about 29,000 sets from Rebrickable, updated on the 1st of every month by a GitHub Action):
  search by number or name and fill in name, year, theme, pieces and picture
- Parts database (the parts list of about 20,000 sets, with photos and minifigures, updated monthly with the catalog):
  pick the missing parts of a set from its list; photos in the set and in Parts to find. Settings → Catalog shows the dates and syncs
- Sets: status, physical state, parts condition, stickers, box and instructions with condition,
  storage location, how acquired, photo, notes; required fields when a set is created
- Set page: summary card (photo, status, location, cost, value, missing parts) and tabs
  Condition, Parts & work, Money, Amazon (sets from 2017 on), Details
- Status flows: missing parts and restorations appear only when the status needs them (a closed history
  otherwise), and the app offers the matching status when parts are found or work is recorded
- Sealed sets: box, instructions and stickers fixed; no missing parts or restorations
- Missing parts per set, and one combined list of parts to find
- Links to BrickLink and Brickset for sets and parts
- Amazon price history (Keepa chart) for sets from 2017 on, in the set and in the wishlist: paste the Amazon link once
- Six app logos to choose from in Settings → Appearance
- Restoration log per set, and an overview of all restorations
- Costs per set (purchase, restorations, shipping, replacement parts, …)
- Market prices from the BrickLink price guide (for sale now and sold in the last 6 months,
  new and used: minimum, average, maximum), updated every week
- Estimated value of every set and of the whole collection, with adjustable rules;
  "Enter values" mode to type your own valuations for all sets at once
- Analytics (beta): collection, money and wishlist figures and simple charts
- Wishlist: offers seen in shops, at fairs or online compared by total price with your max and the market; priority;
  quick searches on eBay, Vinted, Subito and Amazon; "Bought this one" moves a set into the collection
  and keeps a history of what was bought from the wishlist
- Inventory id for every copy (SET-000001, …): never changes with the status and is never reused
- Copies of the same set: each copy is its own record (condition, costs, parts), with "Copy 1 of 2" labels
- List or grid view in every section
- For sale and Sold: asking price, sale price, profit
- Appearance: colour theme, accent colour, font, text size, light or dark; decimal separator (comma or point) and currency proposed for new amounts (ISO code),
  checked strictly in every number field
- Menu: Home, Wishlist, Sets, Restorations, Parts to find, then Storage, Sold, Value and Analytics as a group, Notes, About; Settings behind the gear icon
- All choice lists are editable in Settings (rename, reorder, add, delete with replacement)
- Automatic saving to Dropbox, merging changes made on two devices at the same time
- Backups: download or restore a backup in Settings, plus a weekly dated copy in Dropbox (`/backups`, last 12 kept)
- History of movements for every set: entry, status changes, moves between storage locations, sale
- Opens offline with the last synced copy

## Setup

### 1. Create the Dropbox app (once)

1. Go to <https://www.dropbox.com/developers/apps> and press **Create app**.
2. Choose **Scoped access** and **App folder**, and give it a unique name.
3. In the **Permissions** tab tick `files.content.write` and `files.content.read`, then **Submit**.
4. In the **Settings** tab, under **OAuth 2 → Redirect URIs**, add the address of the app, for example
   `https://<your-user>.github.io/brick-inventory-management/`.
   Keep **Allow public clients (Implicit Grant & PKCE)** set to *Allow*.
5. Copy the **App key** into `js/config.js` (`dropboxAppKey`). The App key is not a secret.

### 2. Publish with GitHub Pages

Repository **Settings → Pages → Deploy from a branch → main / (root)**.

### 3. Use it

Open the address on each device and press **Link Dropbox**. On a phone, use the browser's
**Add to Home Screen** to install it.

### 4. Market prices (optional)

A GitHub Action (`.github/workflows/prices.yml`, every Monday at 02:15 UTC, or by hand with
**Run workflow**) reads the set numbers of your collection and wishlist from Dropbox, gets the
prices and writes `prices.json` back to your Dropbox. Prices never go into this repository, and
the public workflow log shows only counts. It needs these **repository secrets**
(Settings → Secrets and variables → Actions):

| Secret | Where to get it |
|---|---|
| `DROPBOX_REFRESH_TOKEN` | In the app: **Settings → Prices → Create a Dropbox token for the price updater** |
| `BRICKLINK_CONSUMER_KEY`, `BRICKLINK_CONSUMER_SECRET`, `BRICKLINK_TOKEN`, `BRICKLINK_TOKEN_SECRET` | bricklink.com → My BrickLink → Account → API (register as API consumer, then create an access token with IP address `0.0.0.0` so it works from GitHub) |
| `BRICKSET_API_KEY` (optional, retail prices) | <https://brickset.com/tools/webservices/requestkey> |

With the GitHub CLI: `gh secret set BRICKLINK_CONSUMER_KEY` (and so on) asks for each value.

## Project structure

```
index.html                  page shell
styles.css                  styles
js/app.js                   entry point: routes, drawing the page, header, footer, events, start-up
js/pages/*.js               one file per screen (home, sets, set, add, wishlist, parts, restorations,
                            locations, sold, value, analytics, settings, about, connect); each exports
                            its render function and its event handlers (`on`)
js/ui/core.js               page area, routes, screen memory, messages and dialogs
js/ui/widgets.js            shared pieces: set lists and grids, pictures, links, form fields, bar charts
js/model.js                 collection rules: statuses, copies, costs, catalog details, history
js/store.js                 data file: schema and migrations, saving, merging, backups, photos, prices file
js/value.js                 costs and valuation
js/util.js                  formatting helpers (money, dates, numbers)
js/look.js                  themes, fonts, light/dark
js/catalog.js               set catalog search
js/dropbox.js               Dropbox login (OAuth PKCE) and file API
js/config.js                app key and version
js/releases.js              release notes and licence
CHANGELOG.md                release notes (same as the About page)
catalog/new.json            date each set first appeared in the catalog, for New sets on Home (same workflow)
catalog/parts/, colors.json parts list of every set in 256 files, and the colours (same workflow)
scripts/build_catalog.py    builds the set catalog from Rebrickable
scripts/build_parts.py      builds the parts database from Rebrickable
js/parts-db.js              reads the parts database
scripts/update_prices.py    weekly price updater (.github/workflows/prices.yml)
tests/                      end-to-end tests in headless Chrome (see tests/README.md)
sw.js                       offline support
manifest.webmanifest        install on home screen
```

## Data format

Files in the app folder of your Dropbox:

| File | Written by | Content |
|---|---|---|
| `inventory.json` | the app | all your data (below) |
| `photos/` | the app | your set photos |
| `backups/inventory-YYYY-MM-DD.json` | the app, once a week | dated copies of `inventory.json`; the last 12 are kept |
| `prices.json` | the price updater | market and retail prices (below) |

`inventory.json` (schema 8). Amounts and counts are numbers, `null` when empty; dates are `YYYY-MM-DD` text; ids of list items refer to `lists`.

```json
{
  "app": "brick-inventory-management",
  "schema": 8,
  "lists": { "status": [{ "id": "complete", "label": "Complete", "color": "#237841" }], "...": [] },
  "listsUpdated": 0,
  "settings": { "prices": { "region": "europe", "vat": "Y", "amazon": "it" }, "valuation": { "noBox": 15, "...": 0 },
                "look": { "theme": "classic", "accent": "", "logo": "classic", "font": "rubik", "size": "normal", "mode": "auto" },
                "format": { "decimal": ",", "currency": "EUR" } },
  "settingsUpdated": 0,
  "nextInvNo": 42,
  "sets": {
    "<id>": {
      "invId": "SET-000001",
      "number": "6080", "catalogNum": "6080-1", "name": "King's Castle", "year": "1984",
      "theme": "<theme id>", "subtheme": "Black Falcons", "pieces": 767, "img": "https://cdn.rebrickable.com/…",
      "photo": "/photos/<id>-<time>.jpg",
      "status": "incomplete", "location": "<location id>",
      "physical": "built", "condition": "good", "stickers": "applied",
      "box": "yes", "boxCond": "good", "instructions": "yes", "instrCond": "mint", "notes": "",
      "acquisition": "bought", "price": 120, "priceCur": "EUR", "acquiredFrom": "Flea market", "acquiredDate": "2024-05-01",
      "manualValue": null, "askingPrice": null, "asin": "B0B5CQ7TF2",
      "salePrice": null, "saleDate": "", "soldTo": "",
      "fromWish": { "added": "2024-04-01", "cond": "U", "maxPrice": 130, "maxCur": "EUR", "offer": 120, "offerCur": "EUR" },
      "missing": [{ "id": "…", "code": "3001", "color": "Red", "desc": "Brick 2x4", "need": 2, "have": 0,\n                    "colorId": 4, "img": "parts/elements/300121.jpg" }],
      "restorations": [{ "id": "…", "type": "cleaning", "date": "2026-12-26", "cost": 5, "cur": "EUR", "note": "", "at": 0 }],
      "costs": [{ "id": "…", "type": "shipping", "amount": 12, "cur": "EUR", "date": "2026-12-01", "note": "" }],
      "history": [{ "id": "…", "date": "2024-05-01", "at": 0, "type": "in", "from": "", "to": "", "note": "Bought", "amount": 120, "cur": "EUR" }],
      "created": 0, "updated": 0
    }
  },
  "wishlist": { "<id>": { "catalogNum": "6086-1", "number": "6086", "name": "…", "year": "1992", "theme": "Castle",
                          "pieces": 588, "img": "…", "cond": "U", "maxPrice": 200, "maxCur": "EUR", "priority": "must", "note": "",
                          "offers": [{ "id": "…", "price": 180, "shipping": 8, "cur": "EUR", "where": "Vinted", "cond": "U", "box": "yes",
                                       "instructions": "", "url": "https://…", "date": "2026-12-26", "note": "" }],
                          "created": 0, "updated": 0 } },
  "notes": { "<id>": { "text": "…", "done": false, "created": 0, "updated": 0 } },
  "deleted": { "<id>": 0 }
}
```

- `invId` is the inventory id of the copy, given once from the `nextInvNo` counter (which only grows): it never
  changes and is never reused. The `<id>` key is the internal id used to link devices and photos.
- `history` types: `in` (entered the collection), `status` (from → to status id), `move` (from → to location id), `out` (sold).
  `in` and `out` also carry the purchase and sale price as `amount` and `cur`.
- `asin` (optional, sets and wishlist sets) is the Amazon product code used for the Keepa price chart; it is moved to the set when a wishlist set is bought.
- `fromWish` is kept when a wishlist item is bought, so the wishlist can show what was bought from it.
- `deleted` records when an item was deleted, so other devices delete it too when merging; records older than 90 days are removed.
- Merging two versions: for each set, note and wishlist item the newest `updated` wins; `lists` and `settings` go with the newest `listsUpdated` / `settingsUpdated`.
- Older files are upgraded when read and saved again: schema 4 turned amounts typed as text into numbers,
  schema 5 gave every set its inventory id (oldest first), schema 6 turned the single wishlist offer and seller into
  the first entry of `offers`, schema 8 recorded every amount as EUR.
- Every amount is a plain number with its currency next to it (ISO 4217 code): `priceCur`, `saleCur`, `askingCur`,
  `valueCur` (for `manualValue`) and `maxCur` on sets and wishlist items, `cur` on costs, restorations and offers
  (one for price and shipping). The currency is chosen in a menu next to each amount; `settings.format.currency` is
  the one proposed for new amounts. Nothing is converted: totals keep each currency apart, and amounts in different currencies are not compared.
- Wishlist `priority`: `must`, `nice` or `someday`. Offer `box` and `instructions`: `yes`, `no` or empty (not known).

`prices.json` (written by the price updater, read-only for the app):

```json
{
  "updated": "2026-12-27T02:20:00Z", "currency": "EUR", "region": "europe", "vat": "Y",
  "sets": {
    "6080-1": {
      "at": "…",
      "stock": { "N": { "min": 0, "avg": 0, "max": 0, "qavg": 0, "lots": 0, "qty": 0 }, "U": { "…": 0 } },
      "sold":  { "N": { "…": 0 }, "U": { "…": 0 } },
      "rrp": { "DE": 99.9, "UK": 79.99, "US": 99.99 }, "rrpAt": "…"
    }
  }
}
```

## Licence

MIT, see [LICENSE](LICENSE). Set catalog, parts lists and images by [Rebrickable](https://rebrickable.com). Amazon price charts by [Keepa](https://keepa.com).
Fonts (Rubik, Nunito, Lora, JetBrains Mono) from Google Fonts under the SIL Open Font License 1.1.
Market prices from the [BrickLink](https://www.bricklink.com) price guide; retail prices from [Brickset](https://brickset.com).
LEGO® is a trademark of the LEGO Group, which does not sponsor, authorise or endorse this app.
