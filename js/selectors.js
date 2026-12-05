// Read side of the data, ported from the React hooks (hooks.ts). Every
// selector is synchronous and cached until the next change to the data.

import { data, getMeta, rev } from './store.js';
import { withContactDefaults } from './lib/db.js';

const cache = new Map();

function memo(key, fn) {
  const hit = cache.get(key);
  if (hit && hit.rev === rev) return hit.value;
  const value = fn();
  cache.set(key, { rev, value });
  return value;
}

const live = (rows) => rows.filter((r) => !r.deleted);

function everyone() {
  return memo('everyone', () =>
    live(data.tables.contact)
      .map(withContactDefaults)
      .sort((a, b) => a.first_name.localeCompare(b.first_name)),
  );
}

/**
 * The people you have — everywhere in the app. Someone still in the inbox
 * (just imported, not looked at yet) or set aside from it is not one of
 * them until you keep them.
 */
export function contacts() {
  return memo('contacts', () => everyone().filter((c) => !c.triage));
}

/** Imported, waiting for you to look at them — oldest import first. */
export function inboxContacts() {
  return memo('inbox', () =>
    everyone()
      .filter((c) => c.triage === 'inbox')
      .sort((a, b) => (a.created_at ?? '').localeCompare(b.created_at ?? '') || a.first_name.localeCompare(b.first_name)),
  );
}

/** Set aside from the inbox: kept out of every list, never deleted, restorable. */
export function archivedContacts() {
  return memo('archived', () => everyone().filter((c) => c.triage === 'archived'));
}

/** Every tag in use, most used first — offered as one-tap choices. */
export function allTags() {
  return memo('tags', () => {
    const counts = new Map();
    for (const c of contacts()) for (const t of c.tags) counts.set(t, (counts.get(t) ?? 0) + 1);
    return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([t]) => t);
  });
}

export function contact(id) {
  if (!id) return undefined;
  const row = data.tables.contact.find((c) => c.id === id);
  return row ? withContactDefaults(row) : undefined;
}

/** Newest first. */
export function allInteractions() {
  return memo('interactions', () => live(data.tables.interaction).sort((a, b) => b.date.localeCompare(a.date)));
}

export function interactionsFor(contactId) {
  return allInteractions().filter((i) => i.contact_id === contactId);
}

export function reminders() {
  return memo('reminders', () => live(data.tables.reminder).sort((a, b) => a.due_date.localeCompare(b.due_date)));
}

export function connections() {
  return memo('connections', () => live(data.tables.connection));
}

export function opportunities() {
  return memo('opportunities', () => live(data.tables.opportunity));
}

export function valueLogs() {
  return memo('valueLogs', () => live(data.tables.value_log));
}

/** contactId -> most recent non-planned interaction. */
export function lastInteractionMap() {
  return memo('lastInteraction', () => {
    const map = new Map();
    const now = new Date().toISOString();
    for (const i of allInteractions()) {
      if (i.planned || i.date > now) continue;
      if (!map.has(i.contact_id)) map.set(i.contact_id, i); // list is newest first
    }
    return map;
  });
}

function json(key, fallback) {
  const value = getMeta(key);
  if (value == null) return fallback;
  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
}

export function profile() {
  return { name: '', city: '', interests: [], goals: [], ...json('profile', {}) };
}

export function strictLocal() {
  return getMeta('strict_local') === 'true';
}


/** Places you met people at, most used first — offered as one-tap answers. */
export function metPlaces() {
  return memo('metPlaces', () => {
    const counts = new Map();
    for (const c of contacts()) {
      const place = c.met_place?.trim();
      if (place) counts.set(place, (counts.get(place) ?? 0) + 1);
    }
    return [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([p]) => p);
  });
}
