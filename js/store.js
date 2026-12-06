// The whole of Racine's data is one JSON document, kept in memory and
// written to localStorage on every change (Trackr's model). Photos are the
// exception: they live in IndexedDB, because a few hundred of them would
// fill the localStorage quota this origin shares with Trackr.

import { newId, nowIso } from './lib/id.js';
import * as photos from './photos.js';

export const STORAGE_KEY = 'racine-v1';
/** Per-device settings that must never travel with the data (sync, strict mode). */
export const DEVICE_KEY = 'racine-device';
export const SCHEMA_VERSION = 1;
export const TABLES = ['contact', 'interaction', 'reminder', 'opportunity', 'connection', 'value_log'];
/**
 * Stands in for a photo in the stored and synced JSON: '@photo:<hash>'. The
 * picture itself is in IndexedDB (and, with sync on, in the cloud's photo
 * table), so the document stays small. A contact whose photo is still a
 * marker in memory has one that this device has not downloaded yet.
 */
const PHOTO_MARKER = '@photo';

export function isPhotoMarker(value) {
  return typeof value === 'string' && value.startsWith(PHOTO_MARKER);
}

const hashMemo = new Map();
/** Short content hash of a photo data URL (two FNV-1a lanes, 16 hex digits). */
export function photoHash(dataUrl) {
  let cached = hashMemo.get(dataUrl);
  if (cached) return cached;
  let a = 0x811c9dc5;
  let b = 0x01000193 ^ dataUrl.length;
  for (let i = 0; i < dataUrl.length; i++) {
    const c = dataUrl.charCodeAt(i);
    a = Math.imul(a ^ c, 0x01000193) >>> 0;
    b = Math.imul(b ^ c, 0x5bd1e995) >>> 0;
  }
  cached = a.toString(16).padStart(8, '0') + b.toString(16).padStart(8, '0');
  if (hashMemo.size > 2000) hashMemo.clear();
  hashMemo.set(dataUrl, cached);
  return cached;
}

const markerFor = (dataUrl) => `${PHOTO_MARKER}:${photoHash(dataUrl)}`;

export function defaultData() {
  return {
    schemaVersion: SCHEMA_VERSION,
    updatedAt: null,
    tables: { contact: [], interaction: [], reminder: [], opportunity: [], connection: [], value_log: [] },
    // Key → JSON string, exactly as the old IndexedDB `meta` table stored it.
    meta: {},
  };
}

/**
 * Fills in anything missing from `def` without touching what is there:
 * objects are merged key by key, arrays are kept whole, unknown keys
 * survive. Copied from Trackr, where it ended two crashes caused by old
 * documents missing newer fields.
 */
export function deepDefaults(value, def) {
  if (Array.isArray(def)) return Array.isArray(value) ? value : structuredClone(def);
  if (def && typeof def === 'object') {
    const out = value && typeof value === 'object' && !Array.isArray(value) ? value : {};
    Object.keys(def).forEach((k) => {
      out[k] = deepDefaults(out[k], def[k]);
    });
    return out;
  }
  return value === undefined ? def : value;
}

/**
 * Ordered upgrades: MIGRATIONS[n] takes a document from version n + 1 to
 * n + 2. Never edit one that has shipped — add the next one, and bump
 * SCHEMA_VERSION. Each runs once, unlike Trackr's run-every-load fixes.
 */
export const MIGRATIONS = [];

export function migrate(doc) {
  const out = deepDefaults(doc, defaultData());
  if (typeof out.schemaVersion !== 'number' || out.schemaVersion < 1) out.schemaVersion = 1;
  if (out.schemaVersion > SCHEMA_VERSION) {
    throw new Error(
      `This data was written by a newer Racine (format ${out.schemaVersion}). Reload to get the latest version.`,
    );
  }
  while (out.schemaVersion < SCHEMA_VERSION) {
    MIGRATIONS[out.schemaVersion - 1](out);
    out.schemaVersion += 1;
  }
  return out;
}

// ---------------------------------------------------------------- state

export let data = defaultData();
/** Bumped on every change; selectors cache against it. */
export let rev = 0;
/** Set when the last write to localStorage failed (quota full, private mode). */
export let storageError = null;
let photosLoaded = new Map();
const listeners = new Set();

export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function emit() {
  rev += 1;
  for (const fn of listeners) fn();
}

/** Reads the document from localStorage. Throws on unreadable data — the caller shows the crash screen. */
export function load() {
  const raw = localStorage.getItem(STORAGE_KEY);
  data = migrate(raw ? JSON.parse(raw) : defaultData());
  rev += 1;
}

/**
 * Swaps markers for the pictures this device holds. A marker with a hash
 * only resolves to a photo with that same hash; the bare '@photo' of
 * documents saved before sync resolves to whatever is stored.
 */
function resolvePhotos() {
  for (const c of data.tables.contact) {
    if (!isPhotoMarker(c.photo)) continue;
    const local = photosLoaded.get(c.id);
    if (c.photo === PHOTO_MARKER) c.photo = local ?? null;
    else if (local && c.photo === markerFor(local)) c.photo = local;
  }
}

/** Puts the photos back into the contacts that had one. Runs once after load. */
export async function hydratePhotos() {
  const ids = data.tables.contact.filter((c) => isPhotoMarker(c.photo)).map((c) => c.id);
  if (ids.length === 0) return;
  photosLoaded = await photos.getMany(ids);
  resolvePhotos();
  emit();
}

function serialize(doc) {
  return JSON.stringify(doc, (key, value) =>
    key === 'photo' && typeof value === 'string' && value.startsWith('data:') ? markerFor(value) : value,
  );
}

/** The document as stored and synced: photos as markers. */
export function cloudDoc() {
  return JSON.parse(serialize(data));
}

function writeLocal() {
  try {
    localStorage.setItem(STORAGE_KEY, serialize(data));
    storageError = null;
  } catch (error) {
    // Trackr only logged this, and lost edits silently. Here it is shown
    // on every screen with a way to export (see the storage banner).
    storageError = error;
    console.error('Racine could not save to localStorage', error);
  }
}

/** Mirrors photo changes into IndexedDB. Only touches what actually changed. */
async function writePhotos() {
  const seen = new Set();
  for (const c of data.tables.contact) {
    const photo = !c.deleted && typeof c.photo === 'string' && c.photo.startsWith('data:') ? c.photo : null;
    // A marker not downloaded yet: keep whatever picture is stored until it arrives.
    if (photo || (!c.deleted && isPhotoMarker(c.photo))) seen.add(c.id);
    if (photo && photosLoaded.get(c.id) !== photo) {
      await photos.put(c.id, photo);
      photosLoaded.set(c.id, photo);
    }
  }
  for (const id of [...photosLoaded.keys()]) {
    if (!seen.has(id)) {
      await photos.remove(id);
      photosLoaded.delete(id);
    }
  }
}

let saveHook = null;
/** Called after every local edit (not after taking the cloud's copy) — sync listens here. */
export function onLocalSave(fn) {
  saveHook = fn;
}

function persist() {
  writeLocal();
  writePhotos().catch((error) => {
    storageError = error;
    emit();
  });
}

/** Persists after any change. Every write in the app ends here. */
export function save() {
  data.updatedAt = nowIso();
  persist();
  emit();
  saveHook?.();
}

/**
 * Replaces the whole document with one from the cloud (or a merge). Photos
 * this device already has are kept; the others stay markers until
 * downloaded. Not a local edit, so sync is not told about it.
 */
export function replaceData(doc) {
  data = migrate(structuredClone(doc));
  resolvePhotos();
  persist();
  emit();
}

/** A downloaded photo, put in place only if it is the one the document expects. */
export async function setLocalPhoto(id, dataUrl) {
  const c = data.tables.contact.find((row) => row.id === id);
  if (!c || c.photo !== markerFor(dataUrl)) return false;
  await photos.put(id, dataUrl);
  photosLoaded.set(id, dataUrl);
  c.photo = dataUrl;
  emit();
  return true;
}

// ---------------------------------------------------------------- rows

function tableOf(name) {
  const table = data.tables[name];
  if (!table) throw new Error(`Unknown table ${name}`);
  return table;
}

export function getRow(table, id) {
  return tableOf(table).find((r) => r.id === id);
}

/** Insert or replace a row by id. Soft delete is just `{...row, deleted: true}`. */
export function putRow(table, row) {
  const rows = tableOf(table);
  const index = rows.findIndex((r) => r.id === row.id);
  if (index >= 0) rows[index] = row;
  else rows.push(row);
  save();
}

/** Many rows at once (imports): one save and one sync round instead of one per row. */
export function putRows(table, newRows) {
  const rows = tableOf(table);
  const index = new Map(rows.map((r, i) => [r.id, i]));
  for (const row of newRows) {
    const at = index.get(row.id);
    if (at != null) rows[at] = row;
    else {
      index.set(row.id, rows.length);
      rows.push(row);
    }
  }
  if (newRows.length) save();
}

export function baseRow() {
  const now = nowIso();
  return { id: newId(), created_at: now, updated_at: now, deleted: false };
}

// ---------------------------------------------------------------- meta

const DEVICE_META = new Set(['strict_local', 'notify_last_fired', 'theme', 'globe_layout']);

function readDevice() {
  try {
    return JSON.parse(localStorage.getItem(DEVICE_KEY) ?? '{}');
  } catch {
    return {};
  }
}

/** Settings rows, as strings (the format the ported modules expect). */
export function getMeta(key) {
  if (DEVICE_META.has(key)) return readDevice()[key];
  return data.meta[key];
}

export function setMeta(key, value) {
  if (DEVICE_META.has(key)) {
    const device = readDevice();
    if (value == null) delete device[key];
    else device[key] = value;
    localStorage.setItem(DEVICE_KEY, JSON.stringify(device));
    emit();
    return;
  }
  data.meta[key] = value;
  save();
}

// ---------------------------------------------------------------- backup

/**
 * Full export, photos included. `app`/`tables` match the old React
 * Racine's backup so either version can read the other's files.
 */
export function exportBackup() {
  return {
    app: 'racine',
    version: 2,
    schemaVersion: data.schemaVersion,
    exported_at: nowIso(),
    tables: structuredClone(data.tables),
    meta: Object.entries(data.meta).map(([key, value]) => ({ key, value })),
  };
}

export function downloadJson(payload, filename) {
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadBackup() {
  const backup = exportBackup();
  downloadJson(backup, `racine-backup-${backup.exported_at.slice(0, 10)}.json`);
}

/** Reads a backup file (old React format v1 or this one, v2) without applying it. */
export function parseBackup(text) {
  let backup;
  try {
    backup = JSON.parse(text);
  } catch {
    throw new Error('This file is not valid JSON.');
  }
  if (!backup || backup.app !== 'racine' || typeof backup.tables !== 'object') {
    throw new Error('This is not a Racine backup file.');
  }
  if (backup.version !== 1 && backup.version !== 2) {
    throw new Error(`Unknown backup version ${backup.version}.`);
  }
  const counts = {};
  for (const table of TABLES) {
    const rows = Array.isArray(backup.tables[table]) ? backup.tables[table] : [];
    counts[table] = rows.filter((r) => r && !r.deleted).length;
  }
  return { backup, counts };
}

export function liveCounts() {
  const counts = {};
  for (const table of TABLES) counts[table] = data.tables[table].filter((r) => !r.deleted).length;
  return counts;
}

/**
 * Merge-import: a row lands when it is new or newer than ours (by
 * updated_at), so a restore never undoes newer edits. A copy of the data
 * as it was is kept in IndexedDB first, for `undoLastImport()`.
 */
export async function applyBackup(backup) {
  await photos.saveSnapshot('pre-import', exportBackup());
  let imported = 0;
  for (const table of TABLES) {
    const incoming = Array.isArray(backup.tables[table]) ? backup.tables[table] : [];
    const rows = tableOf(table);
    for (const row of incoming) {
      if (!row || typeof row.id !== 'string') continue;
      const index = rows.findIndex((r) => r.id === row.id);
      if (index < 0) rows.push(row);
      else if ((rows[index].updated_at ?? '') < (row.updated_at ?? '')) rows[index] = row;
      else continue;
      imported += 1;
    }
  }
  for (const entry of Array.isArray(backup.meta) ? backup.meta : []) {
    // Old sync watermarks and per-device switches don't belong to the data.
    if (!entry || typeof entry.key !== 'string' || entry.key.startsWith('last_sync:')) continue;
    if (DEVICE_META.has(entry.key)) continue;
    data.meta[entry.key] = entry.value;
  }
  save();
  return { imported };
}

export async function undoLastImport() {
  const snapshot = await photos.getSnapshot('pre-import');
  if (!snapshot) throw new Error('There is no import to undo.');
  data = migrate({
    schemaVersion: snapshot.schemaVersion,
    tables: snapshot.tables,
    meta: Object.fromEntries(snapshot.meta.map((m) => [m.key, m.value])),
  });
  save();
}

/** Wipes this device's copy (data and photos). Device settings stay. */
export async function eraseLocalData() {
  await photos.saveSnapshot('pre-erase', exportBackup());
  data = defaultData();
  save();
}
