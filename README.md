# Brick Inventory Management

A small web app to manage a collection of brick sets: missing parts, restorations,
box and instructions, storage locations. Works on desktop and phone, and can be installed
to the home screen.

**Your data stays in your own Dropbox**: one file, `inventory.json`, plus a `photos/` folder,
inside the app's folder (`Dropbox/Apps/<app name>/`). This repository contains only the app code.

Version: 0.1.0

## Features (v0.1)

- Dashboard with key numbers, shortcuts to every section, notes and a news panel
- Current date and time, and when the data was last saved to Dropbox
- Set catalog (about 29,000 sets from Rebrickable, updated weekly by a GitHub Action):
  search by number or name and fill in name, year, theme, pieces and picture
- Sets: number, name, year, theme, price, where/when acquired, notes, photo
- Status: collection status (with colours), physical state, parts condition, stickers
- Box and instructions: present or not, and condition
- Missing parts per set, with found/needed counters
- Restoration log per set, and an overview of all restorations
- Parts to find: all missing parts across sets in one list, with BrickLink links
- Storage locations: where every set is kept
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

## Project structure

```
index.html            page shell
styles.css            styles
js/app.js             screens and interactions
js/store.js           data model, saving, merging, photos
js/dropbox.js         Dropbox login (OAuth PKCE) and file API
js/config.js          app key and version
sw.js                 offline support
manifest.webmanifest  install on home screen
```

## Data format

`inventory.json`:

```json
{
  "app": "brick-inventory-management",
  "schema": 1,
  "lists": { "status": [{ "id": "complete", "label": "Complete", "color": "#237841" }], "...": [] },
  "listsUpdated": 0,
  "sets": {
    "<id>": {
      "number": "6080", "name": "King's Castle", "year": "1984", "theme": "castle",
      "status": "incomplete", "physical": "built", "condition": "good", "stickers": "applied",
      "box": "yes", "boxCond": "good", "instructions": "yes", "instrCond": "mint",
      "location": "<location id>", "price": "120", "acquired": "Flea market, 2024", "notes": "",
      "photo": "/photos/<id>-<time>.jpg",
      "missing": [{ "id": "…", "code": "3001", "color": "Red", "desc": "Brick 2x4", "need": 2, "have": 0 }],
      "restorations": [{ "id": "…", "type": "cleaning", "date": "2026-12-26", "cost": 5, "note": "" }],
      "created": 0, "updated": 0
    }
  },
  "deleted": { "<id>": 0 }
}
```

## Licence

MIT, see [LICENSE](LICENSE). Set catalog data and images by [Rebrickable](https://rebrickable.com).
LEGO® is a trademark of the LEGO Group, which does not sponsor, authorise or endorse this app.

