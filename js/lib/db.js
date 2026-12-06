// The small table-style API the IndexedDB version of Racine used, served
// from the in-memory document instead. Modules ported from that version
// (import, export, notifications, demo data) read through it unchanged.

import { TABLES, data, getMeta, getRow, setMeta } from '../store.js';

function table(name) {
  const rows = () => data.tables[name];
  return {
    toArray: async () => rows().slice(),
    get: async (id) => getRow(name, id),
    where: (field) => ({
      equals: (value) => ({ toArray: async () => rows().filter((r) => r[field] === value) }),
    }),
  };
}

export const db = {
  ...Object.fromEntries(TABLES.map((name) => [name, table(name)])),
  table,
  meta: {
    get: async (key) => {
      const value = getMeta(key);
      return value === undefined ? undefined : { key, value };
    },
    put: async ({ key, value }) => setMeta(key, value),
  },
};

/**
 * Rows created by an older version can be missing newer fields. Everything
 * that reads a contact goes through this, so screens never guard for
 * undefined.
 */
export function withContactDefaults(row) {
  return {
    ...row,
    family_role: row.family_role ?? null,
    occupation: row.occupation ?? null,
    education_level: row.education_level ?? null,
    phone: row.phone ?? null,
    email: row.email ?? null,
    deceased: row.deceased ?? false,
    deceased_date: row.deceased_date ?? null,
    tags: row.tags ?? [],
    interests: row.interests ?? [],
    links: row.links ?? [],
    gifts: row.gifts ?? [],
    privacy: row.privacy ?? 'normal',
    to_meet_again: row.to_meet_again ?? false,
    role: row.role ?? null,
    closeness: row.closeness ?? null,
    opinion: row.opinion ?? null,
    impression: row.impression ?? null,
    origins: row.origins ?? [],
    met_city: row.met_city ?? null,
    met_country: row.met_country ?? null,
    met_lat: row.met_lat ?? null,
    met_lng: row.met_lng ?? null,
    address: row.address ?? null,
    socials: row.socials ?? {},
    extra_phones: row.extra_phones ?? [],
    extra_emails: row.extra_emails ?? [],
    triage: row.triage ?? null,
    imported_from: row.imported_from ?? null,
  };
}
