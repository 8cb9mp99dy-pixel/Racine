// Cloud sync with the user's own Supabase project (Trackr's engine, adapted).
//
// The cloud holds one copy of the document per sync secret, written only
// through the functions in supabase/migrations/001_racine_sync.sql. This
// device remembers two facts in its own settings (`racine-sync`, never
// synced, never in the repo):
//   pending           — it has edits the cloud does not have yet
//   lastSeenUpdatedAt — the cloud's own timestamp of the copy it last had
//
//   cloud unchanged + nothing pending → nothing to do
//   cloud changed   + nothing pending → take the cloud's copy
//   cloud unchanged + pending         → send this device's copy
//   cloud changed   + pending         → both changed: stop and ask
//                                       (merge, keep one or the other)
//
// The server refuses a write made against an older copy, so two devices can
// never overwrite each other silently. Photos travel separately, by hash.

import { render } from './ui/core.js';
import { nav } from './ui/nav.js';
import * as store from './store.js';
import {
  MIN_SECRET_LENGTH,
  isEmptyDoc,
  looksPartial,
  mergeDocs,
  normalizeUrl,
  rowCount,
  sameContent,
} from './lib/sync-logic.js';

const CONFIG_KEY = 'racine-sync';
const POLL_MS = 8000;

/** This tab's view of sync. Not stored: it describes the connection, not the data. */
export const syncState = {
  /** { serverData, serverUpdatedAt, reason: 'rejected' | 'unverified' | 'shrink' } */
  conflict: null,
  lastSuccessAt: null,
  lastError: null,
  failures: 0,
  /** Set while a sync round is running, for the badge. */
  busy: false,
};

// ---------------------------------------------------------------- config

export function loadConfig() {
  try {
    const cfg = JSON.parse(localStorage.getItem(CONFIG_KEY) ?? 'null');
    return cfg && cfg.url && cfg.anonKey && cfg.secret ? cfg : null;
  } catch {
    return null;
  }
}

function saveConfig(cfg) {
  localStorage.setItem(CONFIG_KEY, JSON.stringify(cfg));
}

function updateConfig(patch) {
  const cfg = loadConfig();
  if (!cfg) return null;
  Object.assign(cfg, patch);
  saveConfig(cfg);
  return cfg;
}

export function isPending() {
  return loadConfig()?.pending === true;
}

// ---------------------------------------------------------------- network

async function rpc(cfg, fn, body) {
  const ctrl = new AbortController();
  // A phone switching networks can leave a request hanging; the next round retries.
  const timer = setTimeout(() => ctrl.abort(), 20000);
  let res;
  let text;
  try {
    res = await fetch(`${cfg.url}/rest/v1/rpc/${fn}`, {
      method: 'POST',
      headers: { apikey: cfg.anonKey, Authorization: `Bearer ${cfg.anonKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: ctrl.signal,
    });
    text = await res.text();
  } catch {
    const error = new Error('No connection to Supabase.');
    error.kind = 'network';
    throw error;
  } finally {
    clearTimeout(timer);
  }
  if (!res.ok) {
    let detail = text;
    let code;
    try {
      const parsed = JSON.parse(text);
      detail = parsed.message || detail;
      code = parsed.code;
    } catch {
      /* plain-text error */
    }
    const error = new Error(detail || `HTTP ${res.status}`);
    error.status = res.status;
    error.code = code;
    throw error;
  }
  return text ? JSON.parse(text) : null;
}

/** Plain-language reason, for the badge, the banner and Settings. */
export function errorMessage(error) {
  if (!error) return '';
  if (error.kind === 'network') return 'No connection right now. Your changes are kept here and sent when it is back.';
  if (error.status === 401 || error.status === 403) return 'Supabase refused the key. Check the anon key.';
  if (error.code === 'PGRST202' || error.status === 404)
    return "This Supabase project doesn't have Racine's sync functions yet (run the setup SQL).";
  if (/at least 16/.test(error.message ?? '')) return `The secret must be at least ${MIN_SECRET_LENGTH} characters.`;
  return error.message || 'Sync failed.';
}

async function call(cfg, fn, body) {
  try {
    const result = await rpc(cfg, fn, { secret: cfg.secret, ...body });
    syncState.lastSuccessAt = new Date().toISOString();
    syncState.lastError = null;
    syncState.failures = 0;
    return result;
  } catch (error) {
    syncState.lastError = error;
    syncState.failures += 1;
    throw error;
  }
}

// ---------------------------------------------------------------- photos

let photosCheckedAt = 0;

/** Sends photos the cloud lacks, and removes the ones gone from this device. */
async function pushPhotos(cfg) {
  const remote = (await call(cfg, 'list_racine_photos', {})) ?? {};
  const doc = store.data;
  const wanted = new Map();
  for (const c of doc.tables.contact) {
    if (c.deleted) continue;
    if (typeof c.photo === 'string' && c.photo.startsWith('data:')) wanted.set(c.id, c.photo);
    else if (store.isPhotoMarker(c.photo)) wanted.set(c.id, null); // not here yet: leave the cloud's alone
  }
  for (const [id, photo] of wanted) {
    if (!photo) continue;
    const hash = store.photoHash(photo);
    if (remote[id] !== hash) await call(cfg, 'set_racine_photo', { contact_id: id, hash, photo });
  }
  // Only for people this device knows: a photo for someone it hasn't
  // received yet belongs to the other device's next send.
  const known = new Set(doc.tables.contact.map((c) => c.id));
  for (const id of Object.keys(remote)) {
    if (!wanted.has(id) && known.has(id)) await call(cfg, 'set_racine_photo', { contact_id: id, hash: '', photo: null });
  }
  photosCheckedAt = Date.now();
}

/** Downloads the photos this device is missing. A miss is retried on the next round. */
async function pullPhotos(cfg) {
  const missing = store.data.tables.contact
    .filter((c) => !c.deleted && store.isPhotoMarker(c.photo) && c.photo.includes(':'))
    .map((c) => c.id);
  for (let i = 0; i < missing.length; i += 20) {
    const found = (await call(cfg, 'get_racine_photos', { contact_ids: missing.slice(i, i + 20) })) ?? {};
    for (const [id, entry] of Object.entries(found)) {
      if (entry?.photo) await store.setLocalPhoto(id, entry.photo);
    }
  }
}

// ---------------------------------------------------------------- engine

let editSeq = 0; // bumped by every local edit, so one made during a send stays pending
let running = null;
let runAgain = false;
let waitingSince = null;

/** Taking the cloud's copy redraws everything: not while something is being typed (90 s at most). */
function userIsEditing() {
  const el = document.activeElement;
  const typing =
    el &&
    /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) &&
    !(el.tagName === 'INPUT' && /^(checkbox|radio|button|submit|range|file|color)$/i.test(el.type || ''));
  const drafting = nav.overlays.some((o) => o.kind === 'edit-contact' || o.kind === 'capture' || o.kind === 'log');
  return typing || drafting;
}

function shouldWait() {
  if (!userIsEditing()) {
    waitingSince = null;
    return false;
  }
  waitingSince ??= Date.now();
  return Date.now() - waitingSince < 90 * 1000;
}

function adopt(cfg, row) {
  store.replaceData(row.data);
  updateConfig({
    lastSeenUpdatedAt: row.updated_at,
    pending: false,
    lastReceivedAt: new Date().toISOString(),
    baselineRows: rowCount(row.data),
  });
}

function conflictWith(row, reason) {
  syncState.conflict = { serverData: row.data, serverUpdatedAt: row.updated_at, reason };
}

/** Both sides moved. Identical after all → catch up quietly; different → ask. */
function diverged(cfg, row) {
  if (sameContent(store.cloudDoc(), row.data)) {
    updateConfig({ lastSeenUpdatedAt: row.updated_at, baselineRows: rowCount(row.data) });
    if (cfg.pending === true) runAgain = true;
    else updateConfig({ pending: false });
    return;
  }
  conflictWith(row, cfg.lastSeenUpdatedAt ? 'rejected' : 'unverified');
}

async function send(cfg, expected, force = false) {
  const seq = editSeq;
  await pushPhotos(cfg);
  const doc = store.cloudDoc();
  const result = await call(cfg, 'set_racine_data', { new_data: doc, expected_updated_at: expected, force });
  if (result?.conflict) {
    diverged(loadConfig(), { data: result.server_data, updated_at: result.server_updated_at });
    return;
  }
  updateConfig({
    lastSeenUpdatedAt: result.updated_at,
    pending: editSeq !== seq,
    lastSentAt: new Date().toISOString(),
    baselineRows: rowCount(doc),
  });
  if (editSeq !== seq) runAgain = true;
}

async function syncOnce() {
  let cfg = loadConfig();
  if (!cfg || syncState.conflict) return;
  const version = await call(cfg, 'get_racine_version', {});
  cfg = loadConfig();
  if (!cfg || syncState.conflict) return; // disconnected or resolved meanwhile
  const base = cfg.lastSeenUpdatedAt ?? null;

  if (version == null) {
    // Nothing in the cloud for this secret: this device starts it.
    await send(cfg, null);
    return;
  }

  if (cfg.pending === undefined) {
    // Just connected: an empty device takes the cloud's copy; otherwise only
    // identical copies carry on without asking.
    const row = await call(cfg, 'get_racine_data', {});
    if (isEmptyDoc(store.data)) adopt(cfg, row);
    else if (sameContent(store.cloudDoc(), row.data))
      updateConfig({ lastSeenUpdatedAt: row.updated_at, pending: false, baselineRows: rowCount(row.data) });
    else conflictWith(row, 'unverified');
    return;
  }

  const remoteChanged = version !== base;
  if (cfg.pending === false) {
    if (remoteChanged && !shouldWait()) {
      waitingSince = null;
      adopt(cfg, await call(cfg, 'get_racine_data', {}));
    }
    await pullPhotos(cfg);
    // Now and then, even with nothing to send: re-sends a photo that a
    // send from the other device removed in the instant before it arrived.
    if (Date.now() - photosCheckedAt > 10 * 60 * 1000) await pushPhotos(cfg);
    return;
  }

  if (remoteChanged) {
    diverged(cfg, await call(cfg, 'get_racine_data', {}));
    return;
  }
  if (looksPartial(store.data, cfg.baselineRows ?? 0)) {
    conflictWith(await call(cfg, 'get_racine_data', {}), 'shrink');
    return;
  }
  await send(cfg, base);
}

/**
 * Safe to call from anywhere, as often as you like: one round at a time, and
 * a call during a round queues exactly one more. Errors are kept for the
 * badge; `throwErrors` is for Connect, which shows them.
 */
export function syncNow({ throwErrors = false } = {}) {
  if (!loadConfig()) return Promise.resolve();
  if (running) {
    runAgain = true;
    return running;
  }
  syncState.busy = true;
  running = (async () => {
    try {
      let rounds = 0;
      do {
        runAgain = false;
        await syncOnce();
      } while (runAgain && ++rounds < 5);
    } catch (error) {
      console.error('Racine sync failed — changes stay on this device and are retried', error);
      if (throwErrors) throw error;
    } finally {
      running = null;
      syncState.busy = false;
      render();
    }
  })();
  return running;
}

let debounce = null;
function onLocalEdit() {
  editSeq += 1;
  if (!loadConfig()) return;
  updateConfig({ pending: true });
  clearTimeout(debounce);
  debounce = setTimeout(() => syncNow(), 1200);
}

let started = false;
/** Called once at boot, after the photos are back in memory. */
export function startSync() {
  store.onLocalSave(onLocalEdit);
  if (started) return;
  started = true;
  setInterval(() => {
    if (!document.hidden) syncNow();
  }, POLL_MS);
  // Phones freeze timers in the background: check the moment the app is back.
  const wake = () => {
    if (!document.hidden) syncNow();
  };
  document.addEventListener('visibilitychange', wake);
  window.addEventListener('focus', wake);
  window.addEventListener('pageshow', wake);
  window.addEventListener('online', wake);
  syncNow();
}

// ---------------------------------------------------------------- actions

/** Checks the project answers, then saves the settings and runs a first round. */
export async function connect({ url, anonKey, secret }) {
  // A long key copied from a chat or a web page often picks up a line break
  // or spaces; a header with one makes fetch fail before reaching Supabase.
  const cfg = {
    url: normalizeUrl(String(url ?? '').replace(/\s+/g, '')),
    anonKey: String(anonKey ?? '').replace(/\s+/g, ''),
    secret: String(secret ?? '').trim(),
  };
  if (!/^https:\/\/[^/]+$/.test(cfg.url)) throw new Error('The project URL looks like https://xxxx.supabase.co');
  if (!cfg.anonKey) throw new Error('Paste the anon (public) key.');
  if (cfg.secret.length < MIN_SECRET_LENGTH) throw new Error(`The secret must be at least ${MIN_SECRET_LENGTH} characters.`);
  try {
    await rpc(cfg, 'get_racine_version', { secret: cfg.secret });
  } catch (error) {
    throw new Error(
      error.kind === 'network' ? 'Could not reach this project. Check the URL and your connection.' : errorMessage(error),
    );
  }
  syncState.conflict = null;
  saveConfig(cfg); // pending stays undefined: the first round compares both copies
  await syncNow({ throwErrors: true });
}

export function disconnect() {
  localStorage.removeItem(CONFIG_KEY);
  syncState.conflict = null;
  syncState.lastError = null;
  syncState.failures = 0;
  syncState.lastSuccessAt = null;
  render();
}

/** Conflict choice: the cloud's copy replaces this device's. */
export async function useCloud() {
  const cfg = loadConfig();
  const c = syncState.conflict;
  if (!cfg || !c) return;
  syncState.conflict = null;
  adopt(cfg, { data: c.serverData, updated_at: c.serverUpdatedAt });
  await syncNow();
}

/** Conflict choice: this device's copy replaces the cloud's. */
export async function keepLocal() {
  const cfg = loadConfig();
  const c = syncState.conflict;
  if (!cfg || !c) return;
  syncState.conflict = null;
  updateConfig({ pending: true, lastSeenUpdatedAt: c.serverUpdatedAt, baselineRows: rowCount(c.serverData) });
  try {
    await send(loadConfig(), c.serverUpdatedAt);
  } finally {
    render();
  }
}

/** Conflict choice: everyone from both copies; a row edited on both keeps its newer version. */
export async function mergeBoth() {
  const cfg = loadConfig();
  const c = syncState.conflict;
  if (!cfg || !c) return;
  syncState.conflict = null;
  store.replaceData(mergeDocs(store.cloudDoc(), c.serverData));
  updateConfig({ pending: true, lastSeenUpdatedAt: c.serverUpdatedAt, baselineRows: rowCount(c.serverData) });
  try {
    await send(loadConfig(), c.serverUpdatedAt);
  } finally {
    render();
  }
}

/** Settings button: overwrite the cloud with this device's copy, whatever it holds. */
export async function replaceCloud() {
  const cfg = loadConfig();
  if (!cfg) return;
  syncState.conflict = null;
  updateConfig({ pending: true });
  await send(loadConfig(), null, true);
  render();
}
