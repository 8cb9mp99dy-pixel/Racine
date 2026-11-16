// Read side of the data, ported from the React hooks (hooks.ts). Every
// selector is synchronous and cached until the next change to the data.

import { data, getMeta, rev } from './store.js';
import { withContactDefaults } from './lib/db.js';
import { DEFAULT_TEMPLATES } from './lib/logic/templates.js';

const cache = new Map();

function memo(key, fn) {
  const hit = cache.get(key);
  if (hit && hit.rev === rev) return hit.value;
  const value = fn();
  cache.set(key, { rev, value });
  return value;
}

const live = (rows) => rows.filter((r) => !r.deleted);

export function contacts() {
  return memo('contacts', () =>
    live(data.tables.contact)
      .map(withContactDefaults)
      .sort((a, b) => a.first_name.localeCompare(b.first_name)),
  );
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

/** Message templates, as edited in Review → Templates (defaults until then). */
export function templates() {
  return json('templates', DEFAULT_TEMPLATES);
}
