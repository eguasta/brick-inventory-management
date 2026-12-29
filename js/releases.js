// Release notes and licence shown on the About page. Newest release first.
// The first entry, marked unreleased, lists the changes made since the last release.
export const RELEASES = [
  {
    version: 'Unreleased',
    date: '',
    unreleased: true,
    notes: [
      'Home: the news panel has two tabs, News (as before) and New sets',
      'New sets: the catalog sets from 2026 on (with parts), with a theme filter; the first 8 are shown and the others fold behind a triangle. Sets that appeared in the catalog in the last 120 days come first, marked New. Each row shows Owned or ★ Wishlist, or a + Wishlist button that adds the set to the wishlist',
      'The monthly catalog update now records the date each set first appears in the catalog (catalog/new.json), starting from the catalog of 27 Dec 2026',
    ],
  },
  {
    version: '0.8.3',
    date: '28 Dec 2026',
    notes: [
      'Amazon tab in sets and wishlist sets from 2017 on: paste the link of the Amazon page (or the ASIN) and the Keepa chart of the Amazon prices appears (sold by Amazon, new and used from other sellers), for 3 months, 1 year or all; tap it to open Keepa. A link searches the set on Amazon',
      'The wishlist set page has two tabs: Offers & notes, and Amazon',
      'Settings → Prices and currency: the Amazon store of the charts (Amazon.it by default, also .de, .fr, .es, .co.uk, .com)',
      'Six app logos to choose from in Settings → Appearance (Classic, From above, Stack, Check, Tag, Monogram B), used in the header and as the browser tab icon',
      'New optional fields: asin on sets and wishlist sets (kept when a wishlist set is bought), settings.look.logo and settings.prices.amazon; the data file format stays version 8',
      'About: every version of the release notes and the licence text are folded; tap one to open it',
      'Parts to find: a photo for every part and a search by part number, colour, name or set',
      'Missing parts typed by hand (also the ones recorded before) get photo, colour id and name from the parts list of their set, when number and colour match',
      'Typing a part number in a set suggests the matching parts of that set with photos (tap one to add it); colours are suggested from the LEGO colour names',
      'A typed part is checked against the parts list of the set: a number not in the set, a colour the part does not come in, or a part in several colours without a colour ask for confirmation; a match is saved with the database colour name and photo',
    ],
  },
  {
    version: '0.8.2',
    date: '27 Dec 2026',
    notes: [
      'Parts database: the parts list of every set from Rebrickable (about 20,000 sets), with a photo of each part in its colour and the minifigures. In a set (Parts & work), “Pick from the parts list” shows the parts with photos: filter by number, colour or name and tap a part to record it as missing, tap again for more. Typing a part by hand still works',
      'Photos of the parts in the missing parts of a set and in Parts to find',
      'Catalog section in Settings, under Dropbox: dates of the set catalog and the parts database, “Sync now” to load the latest on this device, and a link to update from Rebrickable at once on GitHub',
      'The set catalog and the parts database are updated on the 1st of every month (the set catalog was weekly)',
      'Missing parts picked from the list also keep the colour id and the photo (colorId, img); optional fields, the data file format stays version 8',
      'Storage: filters for status, theme, box and instructions plus a search, like My sets (kept apart from the My sets filters); each location opens and closes, with Open all / Close all, and the folded ones are remembered on this device; each set shows its status',
      'Settings reorganised: Dropbox, Catalog and Backup on the left with Appearance below; on the right “Prices and currency” (currency, decimal separator, market prices) with Valuation rules below; the lists follow at full width, in four groups side by side (Set status · Box, instructions & stickers · Where & how · Restorations & costs)',
    ],
  },
  {
    version: '0.8.1',
    date: '26 Dec 2026',
    notes: [
      'Currency in Settings → Appearance, as an ISO 4217 code (EUR, USD, GBP, CHF, …): it is the currency proposed for new amounts. Each amount has its own currency, chosen in a menu next to it (price paid, sale and asking price, your valuation, costs, restorations, wishlist max price and offers); the purchase and sale movements of the history carry amount and currency too. Everything recorded so far is EUR. Nothing is converted',
      'Totals (Home, Value, Sold, Analytics, a set’s costs and profit) keep each currency apart, e.g. “1.234,00 € + 20,00 $”; amounts in different currencies are not compared (wishlist max price, gains). Analytics averages and charts count only the amounts in the chosen currency',
      'Changing the number of an amount keeps its currency; change the currency in its menu',
      'The sale price is now in the “Sold” movement of the history (amount and currency), no longer written in its note',
      'Market prices are fetched by the weekly update in the chosen currency; until then prices in another currency are not used. Original retail prices: German shop for EUR, UK for GBP, US for USD',
      'Data file version 8: currency codes next to every amount',
      'Tests are now in the repository (tests/): end-to-end pages run in headless Chrome on a local server, see tests/README.md',
    ],
  },
  {
    version: '0.8.0',
    date: '26 Dec 2026',
    notes: [
      'Notes is now its own section in the menu, before About; Home keeps a short version (add a note, the 5 latest open notes, a link to all)',
      'Adding a note, a storage location or a list item shows it at once (before, the list waited until you left the field)',
      'Wishlist redesigned to compare prices quickly: condition wanted, max price and priority first, then the market reference, links to BrickLink, Brickset and Rebrickable, and quick searches on eBay, Vinted, Subito and Amazon',
      'Offers seen: record every price you see in shops, at fairs or online (price, shipping, where, condition, box, instructions, link, date, note); cheapest first by total, with the difference from your max and from the market; “Bought this one” moves the set into the collection with that price, seller and shipping',
      'Adding a set to the wishlist opens a short form at once; only the price seen is required',
      'Priority for wishlist sets (Must have, Nice to have, Someday); the list shows most wanted first, the best offer and a “Deal” tag when an offer is within your max',
      'Wishlist notes on 5 lines',
      'Decimal separator in Settings → Appearance: comma (1.234,50, the default) or point (1,234.50). Number fields accept only the chosen format: a wrong value turns the field red, shows how to write it and is not saved. Amounts are shown in the same format',
      'Header: one Dropbox line; the sync state (saving, unsaved, offline, errors) appears next to it only when there is something to say',
      'Data file version 6: wishlist items keep a list of offers; the old single offer and seller become the first offer automatically',
    ],
  },
  {
    version: '0.7.0',
    date: '26 Dec 2026',
    notes: [
      'Inventory id for every copy of a set: SET-000001, SET-000002, … It is given when the copy is added and never changes (whatever the status, also when sold), and an id is never reused, also after a set is deleted. Shown in every list, in the set header and in the Details tab; you can search by it',
      'Existing sets got their ids automatically, oldest first (in the order they were added to the app)',
      'Data file version 5 (invId on each set, nextInvNo counter); older files are upgraded and saved again in the new format. If two devices give the same id while offline, the newer set gets a new id when they sync',
      'Box condition is asked only when there is a box (or its front panel); instructions condition only for paper instructions (not for none or digital)',
      'Credits: author in the About page, footer and README',
    ],
  },
  {
    version: '0.6.0',
    date: '26 Dec 2026',
    notes: [
      'Set page reorganised: a summary card (photo, status, storage location, cost, value, missing parts, links) and tabs Condition, Parts & work, Money and Details; the open tab is remembered',
      'Missing parts and restorations follow the status: shown while checking, incomplete or in restoration; for complete, for sale and sold sets only a closed history; never for sealed sets',
      'Status flows: marking a set complete with parts still missing asks to mark them found; finding the last part, recording a missing part or a restoration offers the matching status; “Start a restoration” button',
      'Links to BrickLink and Brickset in sets, restorations, parts to find and missing parts',
      'Wishlist keeps track of sets bought from it: origin and maximum price on the set, “Bought from the wishlist” history',
      'Value page: “Enter values” mode to type valuations for all sets in one list, with BrickLink price guide links',
      'New Analytics page (beta): collection, money and wishlist figures, spending per year, sets by status, theme, decade and storage location, most valuable sets and biggest gains',
      'Add several sets at once from a list of set numbers (Add a set, then “Add several sets at once”); they start as Needs checking',
      'Sets that need checking, or have only a number, get name, year, theme, pieces and picture from the catalog automatically (only empty fields)',
      'Date acquired asked when a set is added (today proposed, can be left empty), also for several sets at once; “In collection since” in the set summary',
      'History of movements for every set (Details tab): entry into the collection, status changes, moves between storage locations and the sale, with dates you can correct',
      'Market prices are updated once a week (Mondays) instead of every night',
      'Home: Settings and About tiles removed (they stay in the menu and behind the gear icon)',
      'Backups: “Download backup” and “Restore from backup” in Settings; once a week a dated copy is also saved in /backups on Dropbox (the last 12 are kept)',
      'Data file version 4: amounts and counts are stored as numbers (older files are upgraded automatically); deletion records older than 90 days are removed; every field is documented in the README',
      'Code reorganised into one module per screen, to keep the app easy to extend (no visible change)',
    ],
  },
  {
    version: '0.5.0',
    date: '26 Dec 2026',
    notes: [
      'Costs per set (purchase, restorations, shipping, replacement parts, …) with editable cost types; profit on sold sets uses the total cost',
      'Market prices: a nightly GitHub Action writes prices.json to your Dropbox from the BrickLink price guide (for sale now and sold in the last 6 months, new and used: min, average, max) and Brickset retail prices',
      'Estimated value of every set and of the collection, with adjustable rules (box, instructions, parts condition, missing parts); your own valuation replaces the estimate',
      'New Value page: total cost, estimated value and difference, sortable',
      'New Wishlist: compare the price you are offered with the market; “Bought it” moves the set into the collection',
      'Copies of the same set: each copy keeps its own condition, costs and parts; “Copy 1 of 2” labels, “Add another copy”, counts of different sets',
      'List or grid view in every section',
      'Appearance: colour theme, accent colour, font, text size, light or dark',
      'Settings behind the gear icon, in two columns; new menu order with Storage, Sold and Value grouped',
      'Sticky set title, page footer, required fields when a set is created, lists grouped in Settings',
      'Versions 0.3 and 0.4 were not released separately',
    ],
  },
  {
    version: '0.2.0',
    date: '26 Dec 2026',
    notes: [
      'Sealed sets: box, instructions and stickers fixed automatically; parts condition, missing parts and restorations not needed',
      'How a set was acquired (bought, gift, trade, inherited, found), where from and when; price only when paid',
      'New “For sale” status with asking price',
      'Sold sets leave the collection and move to a new Sold section, with sale price, date, buyer and profit',
      'Spending totals count only what you paid',
    ],
  },
  {
    version: '0.1.0',
    date: '26 Dec 2026',
    notes: [
      'Dashboard with key numbers, shortcuts, notes and a news panel',
      'Current date and time, and when Dropbox was last updated',
      'Set catalog from Rebrickable (about 29,000 sets, updated weekly)',
      'Sets with status, physical state, condition, box, instructions, stickers and storage location',
      'Missing parts per set and one combined list of parts to find',
      'Restoration log per set and an overview of all restorations',
      'Editable lists in Settings',
      'Data saved in your own Dropbox, with automatic merging between devices',
      'Installable on the phone home screen, opens offline',
    ],
  },
];

export const LICENSE_NAME = 'MIT License';
export const LICENSE_TEXT = `MIT License

Copyright (c) 2026 eguasta

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
`;
