// Shared screen plumbing: the page area, the address (route), what the screens remember, messages and dialogs.
import { esc } from '../util.js';

export const $ = (s, r = document) => r.querySelector(s);
export const view = $('#view');

// "#/set/abc" -> { name: 'set', arg: 'abc' }
export function route() {
  const [name, arg] = location.hash.replace(/^#\/?/, '').split('/');
  return { name: name || 'home', arg: arg ? decodeURIComponent(arg) : '' };
}

// Redraws the current page. The app sets the real function at start (see app.js).
let renderer = () => {};
export const setRenderer = f => { renderer = f; };
export const render = () => renderer();

// What the screens remember while the app is open (not saved in the data).
export const filters = { q: '', status: '', location: '', box: '', instructions: '', theme: '' };
export const ui = {
  setsView: (() => { try { return localStorage.getItem('bim.setsView') === 'grid' ? 'grid' : 'list'; } catch { return 'list'; } })(),
  setTab: { id: null, tab: null },      // open tab of the set page
  wishTab: 'offers',                    // open tab of a wishlist set
  newsTab: (() => { try { return localStorage.getItem('bim.newsTab') === 'new' ? 'new' : 'news'; } catch { return 'news'; } })(),   // Home: News or New sets
  newTheme: '', newErr: '',             // Home, New sets: theme filter, catalog error
  keepaRange: (() => { try { return localStorage.getItem('bim.keepaRange') || '365'; } catch { return '365'; } })(),   // days in the Keepa chart
  catQuery: '', catError: '',           // catalog search
  valueSort: 'value', valueEdit: false, // Value page
  soldYear: '',                         // Sold page
  showDoneNotes: false,                 // Home notes
  openLists: new Set(),                 // Settings lists that are unfolded
  connectError: '',                     // message on the Dropbox link page
};

export function toast(t) {
  const e = $('#toast'); e.textContent = t; e.hidden = false;
  clearTimeout(toast.t); toast.t = setTimeout(() => (e.hidden = true), 3500);
}

// A modal dialog. Resolves with the dialog element when confirmed, null when cancelled.
export function ask({ title, body, ok = 'OK', danger = false, onOpen }) {
  return new Promise(res => {
    const d = $('#dlg');
    d.innerHTML = `<form method="dialog"><h2>${esc(title)}</h2>${body}<div class="row2 end"><button type="button" id="dlg-cancel">Cancel</button><button value="ok" class="pri${danger ? ' danger-btn' : ''}">${esc(ok)}</button></div></form>`;
    d.onclose = () => res(d.returnValue === 'ok' ? d : null);
    d.returnValue = ''; d.showModal();
    $('#dlg-cancel').onclick = () => d.close('cancel');
    onOpen?.(d);
  });
}

// The id of the set shown on the page, if any.
export const currentSetId = () => view.querySelector('[data-set]')?.dataset.set;

// Event handlers answer at once (true = handled); work that waits for a dialog or Dropbox runs on its own.
export const run = f => { try { Promise.resolve(f()).catch(e => toast(e.message || String(e))); } catch (e) { toast(e.message || String(e)); } return true; };
