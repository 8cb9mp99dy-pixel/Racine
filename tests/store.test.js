import { describe, it, beforeEach } from 'node:test';
import { expect } from './expect.js';

// The store talks to localStorage; a Map stands in for it here.
const memory = new Map();
globalThis.localStorage = {
  getItem: (k) => (memory.has(k) ? memory.get(k) : null),
  setItem: (k, v) => memory.set(k, String(v)),
  removeItem: (k) => memory.delete(k),
};

const store = await import('../js/store.js');

beforeEach(() => {
  memory.clear();
  store.load();
});

describe('deepDefaults', () => {
  it('fills missing keys without touching existing ones', () => {
    const out = store.deepDefaults({ a: 1, nested: { x: 'kept' } }, { a: 0, b: 2, nested: { x: '', y: [] } });
    expect(out).toEqual({ a: 1, b: 2, nested: { x: 'kept', y: [] } });
  });

  it('keeps arrays whole and unknown keys alive', () => {
    const out = store.deepDefaults({ list: [3], extra: true }, { list: [1, 2] });
    expect(out).toEqual({ list: [3], extra: true });
  });

  it('replaces a wrong type with the default', () => {
    expect(store.deepDefaults({ tables: 'oops' }, { tables: { contact: [] } })).toEqual({ tables: { contact: [] } });
  });
});

describe('migrate', () => {
  it('turns an empty or partial document into a complete one', () => {
    const doc = store.migrate({ tables: { contact: [{ id: 'a' }] } });
    expect(doc.schemaVersion).toBe(store.SCHEMA_VERSION);
    expect(doc.tables.contact).toHaveLength(1);
    expect(doc.tables.value_log).toEqual([]);
    expect(doc.meta).toEqual({});
  });

  it('refuses data written by a newer version instead of mangling it', () => {
    let message = '';
    try {
      store.migrate({ schemaVersion: store.SCHEMA_VERSION + 1 });
    } catch (error) {
      message = error.message;
    }
    expect(message).toContain('newer Racine');
  });
});

describe('saving', () => {
  it('writes every change to localStorage', () => {
    store.putRow('contact', { ...store.baseRow(), first_name: 'Ada' });
    const saved = JSON.parse(memory.get(store.STORAGE_KEY));
    expect(saved.tables.contact[0].first_name).toBe('Ada');
    expect(typeof saved.updatedAt).toBe('string');
  });

  it('keeps photos out of the JSON (they go to IndexedDB)', () => {
    store.putRow('contact', { ...store.baseRow(), first_name: 'Ada', photo: 'data:image/jpeg;base64,AAAA' });
    expect(memory.get(store.STORAGE_KEY)).not.toContain('data:image');
    expect(memory.get(store.STORAGE_KEY)).toContain('@photo');
    // The in-memory row keeps its picture for the screens.
    expect(store.data.tables.contact[0].photo).toBe('data:image/jpeg;base64,AAAA');
  });

  it('keeps device-only settings out of the data', () => {
    store.setMeta('strict_local', 'true');
    store.setMeta('profile', '{"name":"Me"}');
    expect(store.getMeta('strict_local')).toBe('true');
    expect(store.data.meta.strict_local).toBe(undefined);
    expect(store.data.meta.profile).toBe('{"name":"Me"}');
  });
});

describe('parseBackup', () => {
  it('reads a backup from the previous (React) version', () => {
    const old = {
      app: 'racine',
      version: 1,
      exported_at: '2026-10-01T00:00:00.000Z',
      tables: { contact: [{ id: 'a', deleted: false }, { id: 'b', deleted: true }], interaction: [] },
      meta: [{ key: 'profile', value: '{}' }],
    };
    const { counts } = store.parseBackup(JSON.stringify(old));
    expect(counts.contact).toBe(1);
    expect(counts.reminder).toBe(0);
  });

  it('rejects files that are not Racine backups', () => {
    for (const text of ['not json', '{"app":"trackr","tables":{}}', '{"app":"racine","version":9,"tables":{}}']) {
      let failed = false;
      try {
        store.parseBackup(text);
      } catch {
        failed = true;
      }
      expect(failed).toBe(true);
    }
  });

  it('round-trips its own export', () => {
    store.putRow('contact', { ...store.baseRow(), first_name: 'Ada' });
    const { backup, counts } = store.parseBackup(JSON.stringify(store.exportBackup()));
    expect(backup.version).toBe(2);
    expect(counts.contact).toBe(1);
  });
});

describe('photos and sync', () => {
  const photo = 'data:image/jpeg;base64,AAAA';

  it('marks a photo by its content, so another device can tell it apart', () => {
    store.putRow('contact', { ...store.baseRow(), first_name: 'Ada', photo });
    const marker = store.cloudDoc().tables.contact[0].photo;
    expect(marker).toBe(`@photo:${store.photoHash(photo)}`);
    expect(store.photoHash(photo)).not.toBe(store.photoHash(`${photo}B`));
  });

  it('keeps a photo not downloaded yet as its marker, and never sends it as empty', () => {
    const id = 'x1';
    store.replaceData({ tables: { contact: [{ id, first_name: 'Bo', photo: '@photo:abc', updated_at: 't' }] } });
    expect(store.data.tables.contact[0].photo).toBe('@photo:abc');
    expect(store.cloudDoc().tables.contact[0].photo).toBe('@photo:abc');
  });

  it('tells sync about local edits, not about copies taken from the cloud', () => {
    let calls = 0;
    store.onLocalSave(() => (calls += 1));
    store.replaceData({ tables: { contact: [] } });
    expect(calls).toBe(0);
    store.putRow('contact', { ...store.baseRow(), first_name: 'Cy' });
    expect(calls).toBe(1);
    store.onLocalSave(null);
  });
});
