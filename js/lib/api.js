import { putRow } from '../store.js';
import { db } from './db.js';
import { newId, nowIso } from './id.js';
import { addDays, todayYmd } from './dates.js';

// Every write in the app goes through these. They are async only so the
// call sites ported from the IndexedDB version keep their awaits.
async function writeRow(table, row) {
    putRow(table, row);
}
function base() {
    const now = nowIso();
    return { id: newId(), created_at: now, updated_at: now, deleted: false };
}
export function blankContact(partial = {}) {
    return {
        ...base(),
        first_name: '',
        last_name: null,
        nickname: null,
        photo: null,
        phone: null,
        email: null,
        birthday: null,
        circle: 'acquaintances',
        family_role: null,
        tags: [],
        interests: [],
        occupation: null,
        job: null,
        company: null,
        education: null,
        education_level: null,
        family_notes: null,
        city: null,
        country: null,
        lat: null,
        lng: null,
        origin_city: null,
        origin_country: null,
        origin_lat: null,
        origin_lng: null,
        met_date: todayYmd(),
        met_place: null,
        met_context: null,
        introduced_by: null,
        links: [],
        link_type: null,
        energy: null,
        goal_type: null,
        goal: null,
        frequency_days: null,
        pipeline: null,
        last_topic: null,
        notes: null,
        gifts: [],
        gift_notes: null,
        privacy: 'normal',
        to_meet_again: false,
        deceased: false,
        deceased_date: null,
        role: null,
        closeness: null,
        opinion: null,
        impression: null,
        origins: [],
        met_city: null,
        met_country: null,
        met_lat: null,
        met_lng: null,
        address: null,
        socials: {},
        extra_phones: [],
        extra_emails: [],
        triage: null,
        imported_from: null,
        ...partial,
    };
}
export async function saveContact(contact, isNew) {
    await writeRow('contact', { ...contact, updated_at: nowIso() }, isNew ? 'insert' : 'update');
}
export async function updateContact(id, patch) {
    const existing = await db.contact.get(id);
    if (!existing)
        return;
    await saveContact({ ...existing, ...patch }, false);
}
export function blankInteraction(contactId, partial = {}) {
    return {
        ...base(),
        contact_id: contactId,
        date: nowIso(),
        type: 'message',
        direction: 'me',
        summary: null,
        notes: null,
        needs_reply: false,
        planned: false,
        mood: null,
        ...partial,
    };
}
export async function saveInteraction(row, isNew) {
    await writeRow('interaction', { ...row, updated_at: nowIso() }, isNew ? 'insert' : 'update');
}
export function blankReminder(partial = {}) {
    return {
        ...base(),
        contact_id: null,
        title: '',
        due_date: todayYmd(),
        done: false,
        done_at: null,
        kind: 'manual',
        repeat_days: null,
        source: null,
        ...partial,
    };
}
export async function saveReminder(row, isNew) {
    await writeRow('reminder', { ...row, updated_at: nowIso() }, isNew ? 'insert' : 'update');
}
/** Completing a ritual re-arms it; anything else just closes. */
export async function completeReminder(row) {
    if (row.repeat_days && row.repeat_days > 0) {
        await saveReminder({ ...row, due_date: addDays(todayYmd(), row.repeat_days) }, false);
    }
    else {
        await saveReminder({ ...row, done: true, done_at: nowIso() }, false);
    }
}
export function blankOpportunity(contactId, partial = {}) {
    return {
        ...base(),
        contact_id: contactId,
        title: '',
        opp_type: 'job',
        status: 'open',
        notes: null,
        ...partial,
    };
}
export async function saveOpportunity(row, isNew) {
    await writeRow('opportunity', { ...row, updated_at: nowIso() }, isNew ? 'insert' : 'update');
}
export function blankConnection(a, b, partial = {}) {
    return {
        ...base(),
        contact_a: a,
        contact_b: b,
        kind: 'know_each_other',
        notes: null,
        intro_date: null,
        followed_up: false,
        ...partial,
    };
}
export async function saveConnection(row, isNew) {
    await writeRow('connection', { ...row, updated_at: nowIso() }, isNew ? 'insert' : 'update');
}
export function blankValueLog(contactId, partial = {}) {
    return {
        ...base(),
        contact_id: contactId,
        direction: 'given',
        what: '',
        date: todayYmd(),
        ...partial,
    };
}
export async function saveValueLog(row, isNew) {
    await writeRow('value_log', { ...row, updated_at: nowIso() }, isNew ? 'insert' : 'update');
}
export async function softDelete(table, id) {
    const row = (await db.table(table).get(id));
    if (!row)
        return;
    await writeRow(table, { ...row, deleted: true, updated_at: nowIso() }, 'delete');
}
/**
 * Deleting a person takes everything that only makes sense with them: their
 * interactions, reminders, opportunities, value log and connections. Left
 * behind, those rows surfaced as nameless reminders in Today and as live
 * interactions pointing at nobody.
 */
export async function deleteContact(id) {
    const [interactions, reminders, opportunities, valueLogs, connectionsA, connectionsB] = await Promise.all([
        db.interaction.where('contact_id').equals(id).toArray(),
        db.reminder.where('contact_id').equals(id).toArray(),
        db.opportunity.where('contact_id').equals(id).toArray(),
        db.value_log.where('contact_id').equals(id).toArray(),
        db.connection.where('contact_a').equals(id).toArray(),
        db.connection.where('contact_b').equals(id).toArray(),
    ]);
    const live = (rows) => rows.filter((r) => !r.deleted);
    for (const r of live(interactions))
        await softDelete('interaction', r.id);
    for (const r of live(reminders))
        await softDelete('reminder', r.id);
    for (const r of live(opportunities))
        await softDelete('opportunity', r.id);
    for (const r of live(valueLogs))
        await softDelete('value_log', r.id);
    for (const r of live([...connectionsA, ...connectionsB]))
        await softDelete('connection', r.id);
    await softDelete('contact', id);
}
/**
 * A planned meeting whose date has passed becomes a real interaction once
 * you say how it went; if it did not happen, it is simply removed.
 */
export async function resolvePlanned(row, outcome) {
    if (!outcome.happened) {
        await softDelete('interaction', row.id);
        return;
    }
    await saveInteraction({
        ...row,
        planned: false,
        summary: outcome.summary ?? row.summary,
        notes: outcome.notes ?? row.notes,
    }, false);
    if (outcome.summary?.trim()) {
        await updateContact(row.contact_id, { last_topic: outcome.summary.trim() });
    }
}
