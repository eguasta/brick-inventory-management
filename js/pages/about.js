// About: version, licence, release notes and credits.
import { CONFIG } from '../config.js';
import * as cat from '../catalog.js';
import { RELEASES, LICENSE_NAME, LICENSE_TEXT } from '../releases.js';
import { esc } from '../util.js';

export function aboutPage() {
  const ext = (h, t) => `<a href="${h}" target="_blank" rel="noopener">${t}</a>`;
  return `<section class="about">
    <div class="head"><h1>About</h1></div>
    <dl>
      <dt>App</dt><dd>${esc(CONFIG.appName)}</dd>
      <dt>Created by</dt><dd>${ext('https://github.com/eguasta', 'eguasta')} — idea, design and testing</dd>
      <dt>Version</dt><dd>${esc(CONFIG.version)}</dd>
      <dt>Licence</dt><dd>${esc(LICENSE_NAME)} — free and open source</dd>
      <dt>Source code</dt><dd>${ext(esc(CONFIG.repoUrl), 'github.com/eguasta/brick-inventory-management')}</dd>
      <dt>Your data</dt><dd>Only in your own Dropbox (<code>inventory.json</code>, <code>photos/</code>, <code>backups/</code> and <code>prices.json</code>). If you set up the price updater, it reads your set numbers from there to fetch prices.</dd>
    </dl>
    <h2>Release notes</h2>
    <p class="note">Tap a version to see what changed.</p>
    ${RELEASES.map(r => `<details class="rel fold"><summary><b>${r.unreleased ? 'Not released yet' : 'Version ' + esc(r.version)}</b>
      <small class="meta">${esc(r.date)}${r.date ? ' · ' : ''}${r.notes.length} ${r.notes.length === 1 ? 'change' : 'changes'}</small></summary>
      <ul>${r.notes.map(n => `<li>${esc(n)}</li>`).join('')}</ul></details>`).join('')}
    <h2>Credits</h2>
    <ul>
      <li>Set catalog, parts lists and images: ${ext('https://rebrickable.com', 'Rebrickable')}${cat.catalog() ? ' (catalog updated ' + esc(cat.catalog().updated) + ')' : ''}</li>
      <li>Amazon price charts: ${ext('https://keepa.com', 'Keepa')}</li>
      <li>Market prices: ${ext('https://www.bricklink.com', 'BrickLink')} price guide; retail prices: ${ext('https://brickset.com', 'Brickset')}</li>
      <li>Storage: ${ext('https://www.dropbox.com', 'Dropbox')} API</li>
      <li>Fonts from ${ext('https://fonts.google.com', 'Google Fonts')}: Rubik (default), Nunito, Lora, JetBrains Mono — all under the SIL Open Font License 1.1</li>
      <li>Prices and catalog data belong to their sources and are used under their terms; they are fetched for your personal use only</li>
    </ul>
    <p class="note">LEGO® is a trademark of the LEGO Group, which does not sponsor, authorise or endorse this app.</p>
    <details class="rel fold"><summary><b>Licence text</b> <small class="meta">${esc(LICENSE_NAME)}</small></summary>
    <pre class="lic">${esc(LICENSE_TEXT)}</pre></details>
  </section>`;
}
