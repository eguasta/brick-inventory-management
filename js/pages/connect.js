// First screen: link this device to Dropbox.
import * as dbx from '../dropbox.js';
import { esc } from '../util.js';
import { $, ui, render, run } from '../ui/core.js';

export function connectPage() {
  const needKey = !dbx.appKey();
  return `<section class="hero">
    <h1>Brick Inventory Management</h1>
    <p class="lead">Keep track of your sets, missing parts, restorations and where everything is stored. Your data lives in your own Dropbox, in <b>Apps/…/inventory.json</b>.</p>
    ${ui.connectError ? `<p class="err">${esc(ui.connectError)}</p>` : ''}
    ${needKey ? `<form id="keyform" class="card f1">
      <h2>Set up Dropbox</h2>
      <p>Paste the <b>App key</b> of your Dropbox app. You only need to do this once per device, until it is saved in the app's configuration.</p>
      <label>Dropbox App key<input id="appkey" autocomplete="off" autocapitalize="off" spellcheck="false" required></label>
      <p class="note">The redirect URI to register in the Dropbox app is:<br><code>${esc(dbx.getRedirectUri())}</code></p>
      <button class="pri">Save key</button></form>`
    : `<button class="pri big" id="link">Link Dropbox</button>
       <p class="note">You will sign in on Dropbox and allow access to the app's own folder only.</p>`}
  </section>`;
}

export const on = {
  click(b) {
    if (b.id !== 'link') return false;
    return run(async () => { try { await dbx.link(); } catch (err) { ui.connectError = err.message; render(); } });
  },
  submit(f) {
    if (f.id !== 'keyform') return false;
    dbx.setAppKey($('#appkey').value); render(); return true;
  },
};
