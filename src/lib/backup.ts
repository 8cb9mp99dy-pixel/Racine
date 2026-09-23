import { db } from './db';
import { SYNCED_TABLES } from './sync/types';
import { enqueueWrite } from './sync/outbox';
import { flushOnce } from './sync/flush';

export type Backup = {
  app: 'racine';
  version: 1;
  exported_at: string;
  tables: Record<string, unknown[]>;
  meta: { key: string; value: string }[];
};

/** Portable export of everything on this device — the "own your memory" promise. */
export async function exportBackup(): Promise<Backup> {
  const tables: Record<string, unknown[]> = {};
  for (const table of SYNCED_TABLES) {
    tables[table] = await db.table(table).toArray();
  }
  return {
    app: 'racine',
    version: 1,
    exported_at: new Date().toISOString(),
    tables,
    meta: await db.meta.toArray(),
  };
}

export function downloadBackup(backup: Backup): void {
  const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `racine-backup-${backup.exported_at.slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

/**
 * Merge-import: rows win by updated_at, so restoring never loses newer local
 * edits. Every row that lands is also queued in the outbox — written straight
 * to IndexedDB, a restore used to stay on this device forever and never
 * reach the cloud copy.
 */
export async function importBackup(raw: string): Promise<{ imported: number }> {
  const backup = JSON.parse(raw) as Backup;
  if (backup.app !== 'racine') throw new Error('Not a Racine backup file');
  let imported = 0;
  for (const table of SYNCED_TABLES) {
    const rows = (backup.tables[table] ?? []) as { id: string; updated_at: string }[];
    for (const row of rows) {
      const existing = (await db.table(table).get(row.id)) as { updated_at: string } | undefined;
      if (!existing || existing.updated_at < row.updated_at) {
        await db.table(table).put(row);
        await enqueueWrite({
          table_name: table,
          row_id: row.id,
          operation: 'update',
          payload: row as unknown as Record<string, unknown>,
        });
        imported += 1;
      }
    }
  }
  for (const row of backup.meta ?? []) {
    // Sync watermarks must not be restored from another device's state.
    if (row.key.startsWith('last_sync:')) continue;
    await db.meta.put(row);
  }
  void flushOnce();
  return { imported };
}

/**
 * Wipe this device's copy. Sync watermarks go too: keeping them would tell
 * the next pull "you already have everything", and a device that was
 * erased would never get its cloud data back.
 */
export async function eraseLocalData(): Promise<void> {
  await Promise.all([
    ...SYNCED_TABLES.map((table) => db.table(table).clear()),
    db.outbox.clear(),
  ]);
  const watermarks = (await db.meta.toArray()).filter((m) => m.key.startsWith('last_sync:'));
  await db.meta.bulkDelete(watermarks.map((m) => m.key));
}

/** CSV of the contact list — for spreadsheets and other tools. */
export async function exportContactsCsv(): Promise<string> {
  const contacts = (await db.contact.toArray()).filter((c) => !c.deleted);
  const columns = [
    'first_name', 'last_name', 'nickname', 'phone', 'email', 'circle', 'family_role', 'occupation', 'job', 'company',
    'education_level', 'education', 'city', 'country', 'birthday', 'deceased', 'deceased_date',
    'met_date', 'met_place', 'met_context', 'introduced_by', 'tags', 'interests', 'notes',
  ] as const;
  const escape = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const lines = [columns.join(',')];
  for (const c of contacts) {
    lines.push(
      columns
        .map((col) => {
          const value = c[col];
          return escape(Array.isArray(value) ? value.join('; ') : value);
        })
        .join(','),
    );
  }
  return lines.join('\n');
}
