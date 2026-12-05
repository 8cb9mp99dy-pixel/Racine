// Pure rules behind cloud sync: comparing two copies, merging them, the
// setup code and the Sync ID. No network, no storage — see js/sync.js for
// the engine and tests/sync.test.js for the cases.

const TABLES = ['contact', 'interaction', 'reminder', 'opportunity', 'connection', 'value_log'];
/** Changes on every save without being an edit, so never a reason to call two copies different. */
const VOLATILE_KEYS = new Set(['updatedAt']);

/** Order-independent text form (Postgres jsonb does not keep key order). */
export function fingerprint(doc) {
  const norm = (v) => {
    if (Array.isArray(v)) return v.map(norm);
    if (v && typeof v === 'object') {
      const out = {};
      for (const k of Object.keys(v).sort()) if (!VOLATILE_KEYS.has(k) && v[k] != null) out[k] = norm(v[k]);
      return out;
    }
    return v;
  };
  return JSON.stringify(norm(doc));
}

export function sameContent(a, b) {
  return fingerprint(a) === fingerprint(b);
}

const rowsOf = (doc, table) => (Array.isArray(doc?.tables?.[table]) ? doc.tables[table] : []);

/** Every row ever written (deleted ones included: a delete is a flag, never a removal). */
export function rowCount(doc) {
  return TABLES.reduce((n, t) => n + rowsOf(doc, t).length, 0);
}

export function isEmptyDoc(doc) {
  return rowCount(doc) === 0;
}

/**
 * A copy that has lost rows it used to have looks cut short (a wiped or
 * restored device). Rows are never removed by normal use, so losing half of
 * them is never an edit: sync stops and asks instead of sending it.
 */
export function looksPartial(localDoc, baselineRows) {
  return baselineRows >= 20 && rowCount(localDoc) < baselineRows / 2;
}

/**
 * Both copies together: every row from either side, and for a row present
 * in both, the version edited last (by its updated_at; this device wins a
 * tie). Settings: this device's value where both have one. Nothing is lost
 * except the older edit of a row that was changed on both devices.
 */
export function mergeDocs(local, remote) {
  const tables = {};
  for (const table of TABLES) {
    const byId = new Map();
    for (const row of rowsOf(remote, table)) if (row && typeof row.id === 'string') byId.set(row.id, row);
    for (const row of rowsOf(local, table)) {
      if (!row || typeof row.id !== 'string') continue;
      const other = byId.get(row.id);
      if (!other || (row.updated_at ?? '') >= (other.updated_at ?? '')) byId.set(row.id, row);
    }
    tables[table] = [...byId.values()];
  }
  return {
    ...remote,
    ...local,
    schemaVersion: Math.max(local?.schemaVersion ?? 1, remote?.schemaVersion ?? 1),
    tables,
    meta: { ...(remote?.meta ?? {}), ...(local?.meta ?? {}) },
  };
}

/** What each choice in the conflict banner would cost, counted in people. */
export function difference(local, remote) {
  const ids = (doc) => new Set(rowsOf(doc, 'contact').filter((c) => !c.deleted).map((c) => c.id));
  const here = ids(local);
  const there = ids(remote);
  return {
    here: here.size,
    there: there.size,
    onlyHere: [...here].filter((id) => !there.has(id)).length,
    onlyThere: [...there].filter((id) => !here.has(id)).length,
  };
}

const SETUP_PREFIX = 'racine-sync:';

const toBase64 = (text) =>
  typeof btoa === 'function' ? btoa(unescape(encodeURIComponent(text))) : Buffer.from(text, 'utf8').toString('base64');
const fromBase64 = (text) =>
  typeof atob === 'function' ? decodeURIComponent(escape(atob(text))) : Buffer.from(text, 'base64').toString('utf8');

/** Everything another device needs to join, in one line to paste. Private like a password. */
export function encodeSetupCode({ url, anonKey, secret }) {
  return SETUP_PREFIX + toBase64(JSON.stringify({ u: url, k: anonKey, s: secret }));
}

export function parseSetupCode(text) {
  try {
    const raw = String(text ?? '').replace(/\s+/g, '');
    const at = raw.indexOf(SETUP_PREFIX);
    if (at < 0) return null;
    const o = JSON.parse(fromBase64(raw.slice(at + SETUP_PREFIX.length)));
    if (!o?.u || !o?.k || !o?.s) return null;
    return { url: normalizeUrl(o.u), anonKey: String(o.k).replace(/\s+/g, ''), secret: String(o.s) };
  } catch {
    return null;
  }
}

export function normalizeUrl(url) {
  return String(url ?? '').trim().replace(/\/+$/, '');
}

/**
 * Six characters from project + secret: two devices showing the same Sync
 * ID share the same data. A mistyped secret shows a different one, which
 * otherwise just looks like "sync doesn't work". Reveals nothing usable.
 */
export function syncId({ url, secret }) {
  let h = 0x811c9dc5;
  const str = `${normalizeUrl(url).toLowerCase()}|${secret ?? ''}`;
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 0x01000193) >>> 0;
  return h.toString(36).toUpperCase().padStart(6, '0').slice(-6).replace(/(...)(...)/, '$1-$2');
}

export const MIN_SECRET_LENGTH = 16;
