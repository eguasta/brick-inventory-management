# Brick Inventory Management

A small web app to manage a collection of brick sets: missing parts, restorations,
box and instructions, storage locations, costs and value, a wishlist. Works on desktop and
phone, and can be installed to the home screen.

**Your data stays in your own Dropbox**: `inventory.json`, a `photos/` folder and `prices.json`,
inside the app's folder (`Dropbox/Apps/<app name>/`). This repository contains only the app code.

**Version 0.5.0**, plus the changes listed as *Unreleased* in [CHANGELOG.md](CHANGELOG.md).
Release notes are also on the app's **About** page and in the
[GitHub releases](https://github.com/eguasta/brick-inventory-management/releases).

App: <https://eguasta.github.io/brick-inventory-management/>

## Features

- Dashboard with key numbers, shortcuts to every section, notes and a news panel
- Current date and time, and when the data was last saved to Dropbox
- Set catalog (about 29,000 sets from Rebrickable, updated weekly by a GitHub Action):
  search by number or name and fill in name, year, theme, pieces and picture
- Sets: status, physical state, parts condition, stickers, box and instructions with condition,
  storage location, how acquired, photo, notes; required fields when a set is created
- Set page: summary card (photo, status, location, cost, value, missing parts) and tabs
  Condition, Parts & work, Money, Details
- Status flows: missing parts and restorations appear only when the status needs them (a closed history
  otherwise), and the app offers the matching status when parts are found or work is recorded
- Sealed sets: box, instructions and stickers fixed; no missing parts or restorations
- Missing parts per set, and one combined list of parts to find
- Links to BrickLink and Brickset for sets and parts
- Restoration log per set, and an overview of all restorations
- Costs per set (purchase, restorations, shipping, replacement parts, …)
- Market prices from the BrickLink price guide (for sale now and sold in the last 6 months,
  new and used: minimum, average, maximum), updated every night
- Estimated value of every set and of the whole collection, with adjustable rules;
  "Enter values" mode to type your own valuations for all sets at once
- Analytics (beta): collection, money and wishlist figures and simple charts
- Wishlist: compare the price you are offered with the market; "Bought it" moves a set into the collection
  and keeps a history of what was bought from the wishlist
- Copies of the same set: each copy is its own record (condition, costs, parts), with "Copy 1 of 2" labels
- List or grid view in every section
- For sale and Sold: asking price, sale price, profit
- Appearance: colour theme, accent colour, font, text size, light or dark
- Menu: Home, Wishlist, Sets, Restorations, Parts to find, then Storage, Sold, Value and Analytics as a group, About; Settings behind the gear icon
- All choice lists are editable in Settings (rename, reorder, add, delete with replacement)
- Automatic saving to Dropbox, merging changes made on two devices at the same time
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

A GitHub Action (`.github/workflows/prices.yml`, every night at 02:15 UTC, or by hand with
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
js/app.js                   screens and interactions
js/store.js                 data model, saving, merging, photos, prices file
js/value.js                 costs and valuation
js/look.js                  themes, fonts, light/dark
js/catalog.js               set catalog search
js/dropbox.js               Dropbox login (OAuth PKCE) and file API
js/config.js                app key and version
js/about.js                 release notes and licence
CHANGELOG.md                release notes (same as the About page)
catalog/sets.json           set catalog (built by .github/workflows/catalog.yml)
scripts/build_catalog.py    builds the catalog from Rebrickable
scripts/update_prices.py    nightly price updater (.github/workflows/prices.yml)
sw.js                       offline support
manifest.webmanifest        install on home screen
```

## Data format

`inventory.json` (schema 3):

```json
{
  "app": "brick-inventory-management",
  "schema": 3,
  "lists": { "status": [{ "id": "complete", "label": "Complete", "color": "#237841" }], "...": [] },
  "listsUpdated": 0,
  "settings": { "prices": { "region": "europe", "vat": "Y" }, "valuation": { "noBox": 15, "...": 0 },
                "look": { "theme": "classic", "accent": "", "font": "rubik", "size": "normal", "mode": "auto" } },
  "settingsUpdated": 0,
  "sets": {
    "<id>": {
      "number": "6080", "catalogNum": "6080-1", "name": "King's Castle", "year": "1984", "theme": "castle",
      "pieces": 767, "status": "incomplete", "physical": "built", "condition": "good", "stickers": "applied",
      "box": "yes", "boxCond": "good", "instructions": "yes", "instrCond": "mint", "location": "<location id>",
      "acquisition": "bought", "price": "120", "acquiredFrom": "Flea market", "acquiredDate": "2024-05-01",
      "manualValue": "", "notes": "", "photo": "/photos/<id>-<time>.jpg",
      "missing": [{ "id": "…", "code": "3001", "color": "Red", "desc": "Brick 2x4", "need": 2, "have": 0 }],
      "restorations": [{ "id": "…", "type": "cleaning", "date": "2026-12-26", "cost": 5, "note": "" }],
      "costs": [{ "id": "…", "type": "shipping", "amount": 12, "date": "2026-12-01", "note": "" }],
      "created": 0, "updated": 0
    }
  },
  "wishlist": { "<id>": { "catalogNum": "6086-1", "name": "…", "cond": "U", "offer": "180", "maxPrice": "", "seller": "" } },
  "notes": { "<id>": { "text": "…", "done": false, "created": 0, "updated": 0 } },
  "deleted": { "<id>": 0 }
}
```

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

MIT, see [LICENSE](LICENSE). Set catalog data and images by [Rebrickable](https://rebrickable.com).
Fonts (Rubik, Nunito, Lora, JetBrains Mono) from Google Fonts under the SIL Open Font License 1.1.
Market prices from the [BrickLink](https://www.bricklink.com) price guide; retail prices from [Brickset](https://brickset.com).
LEGO® is a trademark of the LEGO Group, which does not sponsor, authorise or endorse this app.
