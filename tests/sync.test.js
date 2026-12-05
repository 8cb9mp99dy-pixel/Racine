import { describe, it } from 'node:test';
import { expect } from './expect.js';
import {
  difference,
  encodeSetupCode,
  fingerprint,
  isEmptyDoc,
  looksPartial,
  mergeDocs,
  parseSetupCode,
  rowCount,
  sameContent,
  syncId,
} from '../js/lib/sync-logic.js';

const row = (id, updated_at, extra = {}) => ({ id, updated_at, deleted: false, ...extra });
const doc = (tables = {}, meta = {}) => ({
  schemaVersion: 1,
  updatedAt: '2026-12-01T00:00:00.000Z',
  tables: { contact: [], interaction: [], reminder: [], opportunity: [], connection: [], value_log: [], ...tables },
  meta,
});

describe('sameContent', () => {
  it('ignores the save timestamp and key order', () => {
    const a = doc({ contact: [{ id: 'a', first_name: 'Ada', updated_at: 't1' }] });
    const b = { ...doc(), updatedAt: '2030-01-01', tables: { ...doc().tables, contact: [{ updated_at: 't1', first_name: 'Ada', id: 'a' }] } };
    expect(sameContent(a, b)).toBe(true);
  });

  it('sees a real edit', () => {
    const a = doc({ contact: [row('a', 't1', { first_name: 'Ada' })] });
    const b = doc({ contact: [row('a', 't1', { first_name: 'Ida' })] });
    expect(sameContent(a, b)).toBe(false);
  });

  it('treats a missing key and a null one alike', () => {
    expect(fingerprint({ a: 1, b: null })).toBe(fingerprint({ a: 1 }));
  });
});

describe('mergeDocs', () => {
  it('keeps everyone from both sides', () => {
    const local = doc({ contact: [row('a', '2026-12-01')] });
    const remote = doc({ contact: [row('b', '2026-12-02')] });
    const merged = mergeDocs(local, remote);
    expect(merged.tables.contact.map((c) => c.id).sort()).toEqual(['a', 'b']);
  });

  it('keeps the newer edit of a row changed on both devices', () => {
    const local = doc({ contact: [row('a', '2026-12-03', { first_name: 'Newer' })] });
    const remote = doc({ contact: [row('a', '2026-12-02', { first_name: 'Older' })] });
    expect(mergeDocs(local, remote).tables.contact[0].first_name).toBe('Newer');
    expect(mergeDocs(remote, local).tables.contact[0].first_name).toBe('Newer');
  });

  it('keeps a delete made on the other device when it is the newer change', () => {
    const local = doc({ contact: [row('a', '2026-12-01')] });
    const remote = doc({ contact: [row('a', '2026-12-05', { deleted: true })] });
    expect(mergeDocs(local, remote).tables.contact[0].deleted).toBe(true);
  });

  it("prefers this device's settings, adds the cloud's others", () => {
    const merged = mergeDocs(doc({}, { profile: 'mine' }), doc({}, { profile: 'theirs', templates: 'x' }));
    expect(merged.meta).toEqual({ profile: 'mine', templates: 'x' });
  });

  it('merges every table, not only people', () => {
    const merged = mergeDocs(doc({ interaction: [row('i1', 't')] }), doc({ reminder: [row('r1', 't')] }));
    expect(merged.tables.interaction).toHaveLength(1);
    expect(merged.tables.reminder).toHaveLength(1);
  });
});

describe('safety checks', () => {
  it('counts deleted rows too (a delete is a flag)', () => {
    expect(rowCount(doc({ contact: [row('a', 't'), row('b', 't', { deleted: true })] }))).toBe(2);
  });

  it('flags a copy that lost more than half of its rows', () => {
    const rows = Array.from({ length: 9 }, (_, i) => row(String(i), 't'));
    expect(looksPartial(doc({ contact: rows }), 30)).toBe(true);
    expect(looksPartial(doc({ contact: rows }), 12)).toBe(false);
    expect(looksPartial(doc(), 10)).toBe(false); // too few to judge
  });

  it('knows an empty device', () => {
    expect(isEmptyDoc(doc({}, { profile: '{}' }))).toBe(true);
    expect(isEmptyDoc(doc({ contact: [row('a', 't')] }))).toBe(false);
  });

  it('says what each choice costs in people', () => {
    const local = doc({ contact: [row('a', 't'), row('b', 't')] });
    const remote = doc({ contact: [row('b', 't'), row('c', 't'), row('d', 't', { deleted: true })] });
    expect(difference(local, remote)).toEqual({ here: 2, there: 2, onlyHere: 1, onlyThere: 1 });
  });
});

describe('setup code and Sync ID', () => {
  const cfg = { url: 'https://abc.supabase.co/', anonKey: 'key', secret: 'a-long-secret-é-1234' };

  it('round-trips, accents and stray spaces included', () => {
    const code = encodeSetupCode(cfg);
    expect(parseSetupCode(`  ${code.slice(0, 20)}\n${code.slice(20)} `)).toEqual({
      url: 'https://abc.supabase.co',
      anonKey: 'key',
      secret: cfg.secret,
    });
  });

  it('rejects anything else', () => {
    expect(parseSetupCode('trackr-sync:abc')).toBe(null);
    expect(parseSetupCode('racine-sync:!!!')).toBe(null);
  });

  it('gives the same ID for the same project and secret only', () => {
    expect(syncId(cfg)).toBe(syncId({ ...cfg, url: 'https://ABC.supabase.co' }));
    expect(syncId(cfg)).not.toBe(syncId({ ...cfg, secret: 'another-long-secret' }));
    expect(/^[0-9A-Z]{3}-[0-9A-Z]{3}$/.test(syncId(cfg))).toBe(true);
  });
});
