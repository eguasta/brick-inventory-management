// Minimal Dropbox client for the browser: OAuth 2 PKCE login + file API.
// All paths are relative to the app's own folder (Dropbox/Apps/<app name>/).
import { CONFIG } from './config.js';

const TOKEN_KEY = 'bim.dbx';
const PKCE_KEY = 'bim.pkce';
const APPKEY_KEY = 'bim.appkey';

export class DbxError extends Error {
  constructor(code, message, detail) { super(message); this.code = code; this.detail = detail; }
}

const redirectUri = () => location.origin + location.pathname;
export const getRedirectUri = redirectUri;

export const appKey = () => CONFIG.dropboxAppKey || localStorage.getItem(APPKEY_KEY) || '';
export const appKeyIsBuiltIn = () => !!CONFIG.dropboxAppKey;
export function setAppKey(k) { localStorage.setItem(APPKEY_KEY, k.trim()); }

let tok = readToken();
function readToken() { try { return JSON.parse(localStorage.getItem(TOKEN_KEY)); } catch { return null; } }
function writeToken(t) {
  tok = t;
  try { t ? localStorage.setItem(TOKEN_KEY, JSON.stringify(t)) : localStorage.removeItem(TOKEN_KEY); } catch {}
}
export const isLinked = () => !!tok?.refresh;

const b64url = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes)))
  .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const randomString = n => { const a = new Uint8Array(n); crypto.getRandomValues(a); return b64url(a).slice(0, n); };

// Step 1: send the user to Dropbox to approve access.
// purpose 'updater': get a token for the nightly price updater instead of linking this device.
export async function link(purpose = 'device') {
  if (!appKey()) throw new DbxError('config', 'The Dropbox App key is missing.');
  const verifier = randomString(64);
  const state = randomString(16);
  sessionStorage.setItem(PKCE_KEY, JSON.stringify({ verifier, state, purpose }));
  const challenge = b64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
  const u = new URL('https://www.dropbox.com/oauth2/authorize');
  const params = {
    client_id: appKey(), response_type: 'code', redirect_uri: redirectUri(),
    code_challenge: challenge, code_challenge_method: 'S256',
    token_access_type: 'offline', state,
  };
  for (const [k, v] of Object.entries(params)) u.searchParams.set(k, v);
  location.assign(u.href);
}

// Step 2: Dropbox sends the user back with ?code=...; exchange it for tokens.
export async function handleRedirect() {
  const p = new URLSearchParams(location.search);
  if (!p.has('code') && !p.has('error')) return false;
  const clean = () => history.replaceState(null, '', location.pathname + location.hash);
  if (p.has('error')) { clean(); throw new DbxError('auth', p.get('error_description') || 'Dropbox authorization was cancelled.'); }
  let saved = null;
  try { saved = JSON.parse(sessionStorage.getItem(PKCE_KEY)); } catch {}
  sessionStorage.removeItem(PKCE_KEY);
  if (!saved || saved.state !== p.get('state')) { clean(); throw new DbxError('auth', 'The authorization expired. Please try linking again.'); }
  let r;
  try {
    r = await fetch('https://api.dropboxapi.com/oauth2/token', {
      method: 'POST',
      body: new URLSearchParams({
        code: p.get('code'), grant_type: 'authorization_code',
        code_verifier: saved.verifier, client_id: appKey(), redirect_uri: redirectUri(),
      }),
    });
  } catch { clean(); throw new DbxError('offline', 'No connection to Dropbox.'); }
  clean();
  if (!r.ok) throw new DbxError('auth', 'Dropbox login failed (' + r.status + ').');
  const j = await r.json();
  if (saved.purpose === 'updater') return { updater: j.refresh_token };   // this device's own link is unchanged
  writeToken({ access: j.access_token, refresh: j.refresh_token, exp: Date.now() + (j.expires_in - 60) * 1000 });
  return true;
}

let refreshing = null;
async function accessToken() {
  if (!tok) throw new DbxError('not_linked', 'Dropbox is not linked.');
  if (tok.access && Date.now() < tok.exp) return tok.access;
  refreshing ??= (async () => {
    let r;
    try {
      r = await fetch('https://api.dropboxapi.com/oauth2/token', {
        method: 'POST',
        body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: tok.refresh, client_id: appKey() }),
      });
    } catch { throw new DbxError('offline', 'No connection to Dropbox.'); }
    if (r.status === 400 || r.status === 401) { writeToken(null); throw new DbxError('not_linked', 'Dropbox access has expired. Please link Dropbox again.'); }
    if (!r.ok) throw new DbxError('http', 'Dropbox error ' + r.status + '.');
    const j = await r.json();
    writeToken({ ...tok, access: j.access_token, exp: Date.now() + (j.expires_in - 60) * 1000 });
    return tok.access;
  })().finally(() => { refreshing = null; });
  return refreshing;
}

// The Dropbox-API-Arg header must be plain ASCII.
const asciiJson = v => JSON.stringify(v).replace(/[\u007f-\uffff]/g, c => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));

async function call(url, { arg, body, json, headers = {} } = {}, retry = true) {
  const h = { Authorization: 'Bearer ' + await accessToken(), ...headers };
  if (arg !== undefined) h['Dropbox-API-Arg'] = asciiJson(arg);
  let b = body;
  if (json !== undefined) { h['Content-Type'] = 'application/json'; b = JSON.stringify(json); }
  let r;
  try { r = await fetch(url, { method: 'POST', headers: h, body: b }); }
  catch { throw new DbxError('offline', 'No connection to Dropbox.'); }
  if (r.status === 401 || r.status === 400) {
    let detail = '';
    try { detail = await r.clone().text(); } catch {}
    if (/scope/i.test(detail)) {
      writeToken(null);
      throw new DbxError('not_linked', 'The Dropbox app is missing permissions. In the Dropbox App Console, Permissions tab, tick files.content.read and files.content.write and press Submit. Then press “Link Dropbox” again.', detail);
    }
  }
  if (r.status === 401 && retry) { tok.exp = 0; return call(url, { arg, body, json, headers }, false); }
  if (r.status === 401) { writeToken(null); throw new DbxError('not_linked', 'Dropbox access has expired. Please link Dropbox again.'); }
  if (r.status === 409) {
    let e = {}; try { e = await r.json(); } catch {}
    throw new DbxError('conflict', e.error_summary || 'conflict', e);
  }
  if (r.status === 429) throw new DbxError('rate', 'Dropbox is busy. Retrying shortly.');
  if (r.status === 507) throw new DbxError('full', 'Your Dropbox is full.');
  if (!r.ok) {
    let detail = '';
    try { detail = (await r.text()).slice(0, 300); } catch {}
    console.error('Dropbox', r.status, url, detail);
    if (/scope/i.test(detail)) throw new DbxError('scope', 'The Dropbox app is missing permissions. In the Dropbox App Console tick files.content.read and files.content.write, press Submit, then unlink and link Dropbox again in Settings.', detail);
    throw new DbxError('http', 'Dropbox error ' + r.status + (detail ? ': ' + detail : '.'), detail);
  }
  return r;
}

const notFound = e => e.code === 'conflict' && /not_found/.test(e.message);

// Returns { blob, rev, modified } or null if the file does not exist.
// modified: when Dropbox last stored the file (ISO time), from any device.
export async function download(path) {
  try {
    const r = await call('https://content.dropboxapi.com/2/files/download', { arg: { path } });
    const meta = JSON.parse(r.headers.get('Dropbox-API-Result') || '{}');
    return { blob: await r.blob(), rev: meta.rev || null, modified: meta.server_modified || null };
  } catch (e) { if (notFound(e)) return null; throw e; }
}

// rev: a revision string to update only if unchanged, null to create a new file.
// Throws DbxError 'conflict' if the file changed meanwhile (or already exists).
// Returns { rev, modified }.
export async function upload(path, blob, rev) {
  const mode = rev ? { '.tag': 'update', update: rev } : { '.tag': 'add' };
  const r = await call('https://content.dropboxapi.com/2/files/upload', {
    arg: { path, mode, autorename: false, mute: true, strict_conflict: true },
    body: blob, headers: { 'Content-Type': 'application/octet-stream' },
  });
  const j = await r.json();
  return { rev: j.rev, modified: j.server_modified || null };
}

// Files in a folder of the app folder: [{ name, path }]. An empty list if the folder does not exist.
export async function list(path) {
  try {
    const r = await call('https://api.dropboxapi.com/2/files/list_folder', { json: { path, limit: 2000 } });
    const j = await r.json();
    return (j.entries || []).filter(e => e['.tag'] === 'file').map(e => ({ name: e.name, path: e.path_display || e.path_lower }));
  } catch (e) { if (notFound(e)) return []; throw e; }
}

export async function remove(path) {
  try { await call('https://api.dropboxapi.com/2/files/delete_v2', { json: { path } }); }
  catch (e) { if (!notFound(e)) throw e; }
}

export async function account() {
  const r = await call('https://api.dropboxapi.com/2/users/get_current_account', { json: null });
  return r.json();
}

export async function unlink() {
  try { await call('https://api.dropboxapi.com/2/auth/token/revoke', { json: null }); } catch {}
  writeToken(null);
}
