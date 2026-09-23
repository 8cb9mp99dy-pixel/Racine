import { describe, expect, it } from 'vitest';
import ts from './db.ts?raw';
import sql from '../../supabase/migrations/0001_init.sql?raw';

// Every field the app writes must exist as a column in Supabase, or the
// upsert for that row fails and the change sits in the outbox forever. This
// reads both sources as text so a new field cannot ship without its column.

const TABLES: Record<string, string> = {
  contact: 'ContactRow',
  interaction: 'InteractionRow',
  reminder: 'ReminderRow',
  opportunity: 'OpportunityRow',
  connection: 'ConnectionRow',
  value_log: 'ValueLogRow',
};

function typeFields(typeName: string): string[] {
  const body = ts.match(new RegExp(`export type ${typeName} = \\{([\\s\\S]*?)\\n\\};`))?.[1] ?? '';
  return [...body.matchAll(/^\s+(\w+)\??:/gm)].map((m) => m[1]);
}

function sqlColumns(table: string): Set<string> {
  const create =
    sql.match(new RegExp(`create table if not exists public\\.${table} \\(([\\s\\S]*?)\\n\\);`))?.[1] ?? '';
  const cols = new Set([...create.matchAll(/^\s+(\w+) /gm)].map((m) => m[1]));
  for (const m of sql.matchAll(new RegExp(`alter table public\\.${table} add column if not exists (\\w+)`, 'g'))) {
    cols.add(m[1]);
  }
  return cols;
}

describe('Supabase schema', () => {
  for (const [table, typeName] of Object.entries(TABLES)) {
    it(`has a column for every ${typeName} field`, () => {
      const fields = typeFields(typeName);
      expect(fields.length).toBeGreaterThan(5);
      const columns = sqlColumns(table);
      expect(fields.filter((f) => !columns.has(f))).toEqual([]);
    });
  }

  it('turns on row-level security for every synced table', () => {
    expect(sql).toContain("array['contact','interaction','reminder','opportunity','connection','value_log']");
    expect(sql).toContain('enable row level security');
  });
});
