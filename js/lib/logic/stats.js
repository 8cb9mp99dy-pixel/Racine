import { localMonthKey } from '../dates.js';
// Local month, so an interaction logged at 00:30 on the 1st counts in the
// month it happened in, matching the local month labels below.
const monthKey = localMonthKey;
function lastMonths(n) {
    const out = [];
    const d = new Date();
    d.setDate(1);
    for (let i = 0; i < n; i++) {
        out.unshift(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
        d.setMonth(d.getMonth() - 1);
    }
    return out;
}
function monthLabel(key) {
    const [y, m] = key.split('-').map(Number);
    return new Date(y, m - 1, 1).toLocaleDateString('en-GB', { month: 'short' });
}
/** New people met per month (met_date, falling back to created_at). */
export function newContactsPerMonth(contacts, months = 6) {
    const keys = lastMonths(months);
    const counts = new Map(keys.map((k) => [k, 0]));
    for (const c of contacts) {
        const key = monthKey(c.met_date ?? c.created_at);
        if (counts.has(key))
            counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    return keys.map((k) => ({ month: k, label: monthLabel(k), count: counts.get(k) ?? 0 }));
}
export function interactionsPerMonth(interactions, months = 6) {
    const keys = lastMonths(months);
    const counts = new Map(keys.map((k) => [k, 0]));
    for (const i of interactions) {
        if (i.planned)
            continue;
        const key = monthKey(i.date);
        if (counts.has(key))
            counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    return keys.map((k) => ({ month: k, label: monthLabel(k), count: counts.get(k) ?? 0 }));
}
/** Cumulative size of the network, month by month — the "growing roots" curve. */
export function cumulativeContacts(contacts, months = 12) {
    const keys = lastMonths(months);
    const firstKey = keys[0];
    let running = contacts.filter((c) => monthKey(c.met_date ?? c.created_at) < firstKey).length;
    const perMonth = new Map(keys.map((k) => [k, 0]));
    for (const c of contacts) {
        const key = monthKey(c.met_date ?? c.created_at);
        if (perMonth.has(key))
            perMonth.set(key, (perMonth.get(key) ?? 0) + 1);
    }
    return keys.map((k) => {
        running += perMonth.get(k) ?? 0;
        return { month: k, label: monthLabel(k), count: running };
    });
}
/** One cell per week over the last year, for the activity strip. */
export function weeklyActivity(interactions, weeks = 52) {
    const now = new Date();
    const start = new Date(now.getTime() - (weeks - 1) * 7 * 86_400_000);
    start.setHours(0, 0, 0, 0);
    const buckets = new Array(weeks).fill(0);
    for (const i of interactions) {
        if (i.planned)
            continue;
        const t = new Date(i.date).getTime();
        const index = Math.floor((t - start.getTime()) / (7 * 86_400_000));
        if (index >= 0 && index < weeks)
            buckets[index] += 1;
    }
    return buckets.map((value, index) => {
        const date = new Date(start.getTime() + index * 7 * 86_400_000);
        return { label: date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }), value };
    });
}
/** Follow-up success: reminders completed vs created, last 90 days. */
export function followUpRate(reminders) {
    const cutoff = Date.now() - 90 * 86_400_000;
    const recent = reminders.filter((r) => new Date(r.created_at).getTime() >= cutoff);
    const done = recent.filter((r) => r.done).length;
    const total = recent.length;
    return { done, total, rate: total === 0 ? null : done / total };
}
function countBy(values) {
    const counts = new Map();
    for (const v of values) {
        if (!v)
            continue;
        const key = v.trim();
        if (!key)
            continue;
        counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    return [...counts.entries()]
        .map(([label, count]) => ({ label, count }))
        .sort((a, b) => b.count - a.count);
}
/** Where the network is concentrated — the inverse view is the gaps. */
export function networkDistributions(contacts) {
    return {
        jobs: countBy(contacts.map((c) => c.job)),
        companies: countBy(contacts.map((c) => c.company)),
        cities: countBy(contacts.map((c) => c.city)),
        tags: countBy(contacts.flatMap((c) => (c.tags.length > 0 ? c.tags : [null]))),
        interests: countBy(contacts.flatMap((c) => c.interests)),
    };
}
/** How each interaction type is used — call vs coffee vs message. */
export function interactionMix(interactions) {
    return countBy(interactions.filter((i) => !i.planned).map((i) => i.type));
}
