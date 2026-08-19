import type { ContactRow, InteractionRow, ReminderRow } from '../db';

export type MonthCount = { month: string; label: string; count: number };

function monthKey(iso: string): string {
  return iso.slice(0, 7);
}

function lastMonths(n: number): string[] {
  const out: string[] = [];
  const d = new Date();
  d.setDate(1);
  for (let i = 0; i < n; i++) {
    out.unshift(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
    d.setMonth(d.getMonth() - 1);
  }
  return out;
}

function monthLabel(key: string): string {
  const [y, m] = key.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString('en-GB', { month: 'short' });
}

/** New people met per month (met_date, falling back to created_at). */
export function newContactsPerMonth(contacts: ContactRow[], months = 6): MonthCount[] {
  const keys = lastMonths(months);
  const counts = new Map(keys.map((k) => [k, 0]));
  for (const c of contacts) {
    const key = monthKey(c.met_date ?? c.created_at);
    if (counts.has(key)) counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return keys.map((k) => ({ month: k, label: monthLabel(k), count: counts.get(k) ?? 0 }));
}

export function interactionsPerMonth(interactions: InteractionRow[], months = 6): MonthCount[] {
  const keys = lastMonths(months);
  const counts = new Map(keys.map((k) => [k, 0]));
  for (const i of interactions) {
    if (i.planned) continue;
    const key = monthKey(i.date);
    if (counts.has(key)) counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return keys.map((k) => ({ month: k, label: monthLabel(k), count: counts.get(k) ?? 0 }));
}

/** Follow-up success: reminders completed vs created, last 90 days. */
export function followUpRate(reminders: ReminderRow[]): { done: number; total: number; rate: number | null } {
  const cutoff = Date.now() - 90 * 86_400_000;
  const recent = reminders.filter((r) => new Date(r.created_at).getTime() >= cutoff);
  const done = recent.filter((r) => r.done).length;
  const total = recent.length;
  return { done, total, rate: total === 0 ? null : done / total };
}

export type Distribution = { label: string; count: number }[];

function countBy(values: (string | null)[]): Distribution {
  const counts = new Map<string, number>();
  for (const v of values) {
    if (!v) continue;
    const key = v.trim();
    if (!key) continue;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return [...counts.entries()]
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => b.count - a.count);
}

/** Where the network is concentrated — the inverse view is the gaps. */
export function networkDistributions(contacts: ContactRow[]): {
  jobs: Distribution;
  companies: Distribution;
  cities: Distribution;
  tags: Distribution;
} {
  return {
    jobs: countBy(contacts.map((c) => c.job)),
    companies: countBy(contacts.map((c) => c.company)),
    cities: countBy(contacts.map((c) => c.city)),
    tags: countBy(contacts.flatMap((c) => (c.tags.length > 0 ? c.tags : [null]))),
  };
}
