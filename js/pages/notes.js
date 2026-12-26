// Notes: a simple to-do list (things to look for, to do, to remember). Also shown in short on Home.
import * as store from '../store.js';
import { esc, uid, whenText } from '../util.js';
import { state } from '../model.js';
import { $, ui, render } from '../ui/core.js';

const notes = () => Object.entries(state.data.notes || {});
const openNotes = () => notes().filter(([, n]) => !n.done).sort((a, b) => (b[1].created || 0) - (a[1].created || 0));
const doneNotes = () => notes().filter(([, n]) => n.done).sort((a, b) => (b[1].updated || 0) - (a[1].updated || 0));

const row = ([id, n]) => `<div class="noteitem${n.done ? ' done' : ''}">
    <input type="checkbox" id="nd-${esc(id)}" data-note-done="${esc(id)}"${n.done ? ' checked' : ''} aria-label="Done">
    <span class="ntext"><input id="nt-${esc(id)}" data-note-text="${esc(id)}" value="${esc(n.text)}" aria-label="Note">
    <span class="meta">${n.created ? whenText(new Date(n.created).toISOString()) : ''}</span></span>
    <button class="x" data-note-del="${esc(id)}" aria-label="Delete note">✕</button></div>`;
const addForm = () => `<form class="addbox inline" id="add-note"><label>New note<input id="note-new" placeholder="e.g. Look for grey 2×4 bricks at the fair"></label><button class="pri">Add</button></form>`;

export function notesPage() {
  const open = openNotes(), done = doneNotes();
  return `<section class="notes">
    <div class="head"><h1>Notes <small>${open.length ? open.length + ' open' : ''}</small></h1></div>
    ${addForm()}
    ${open.map(row).join('') || '<p class="note">No open notes.</p>'}
    ${done.length ? `<button id="toggle-done" class="linkbtn">${ui.showDoneNotes ? 'Hide' : 'Show'} done (${done.length})</button>${ui.showDoneNotes ? done.map(row).join('') : ''}` : ''}
  </section>`;
}

// The short version on Home: add a note and the latest open ones.
export function notesPreview(max = 5) {
  const open = openNotes();
  return `<section class="notes" id="notes">
    <h2><a href="#/notes">Notes</a> <small>${open.length ? open.length + ' open' : ''}</small></h2>
    ${addForm()}
    ${open.slice(0, max).map(row).join('') || '<p class="note">No open notes.</p>'}
    <p><a href="#/notes">${open.length > max ? `All notes (${open.length} open) →` : 'All notes →'}</a></p>
  </section>`;
}

export const on = {
  click(b) {
    if (b.id === 'toggle-done') { ui.showDoneNotes = !ui.showDoneNotes; render(); return true; }
    if (b.dataset.noteDel) { delete state.data.notes[b.dataset.noteDel]; state.data.deleted[b.dataset.noteDel] = Date.now(); store.changed(); return true; }
    return false;
  },
  change(t) {
    if (t.dataset.noteDone) {
      const n = state.data.notes[t.dataset.noteDone];
      if (n) { n.done = t.checked; store.changed(t.dataset.noteDone); render(); }
      return true;
    }
    if (t.dataset.noteText) {
      const n = state.data.notes[t.dataset.noteText], v = t.value.trim();
      if (n && v && v !== n.text) { n.text = v; store.changed(t.dataset.noteText); } else if (n) t.value = n.text;
      return true;
    }
    return false;
  },
  submit(f) {
    if (f.id !== 'add-note') return false;
    const v = $('#note-new').value.trim(); if (!v) return true;
    const nid = uid();
    (state.data.notes ||= {})[nid] = { text: v, done: false, created: Date.now() };
    store.changed(nid); render(); $('#note-new')?.focus(); return true;   // redraw now: the cursor stays in the field
  },
};
