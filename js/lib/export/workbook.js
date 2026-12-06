import { db, withContactDefaults } from '../db.js';
import { buildXlsx } from '../xlsx.js';
import { CIRCLES, EDUCATION_LEVELS, ENERGIES, FAMILY_ROLES, GOAL_TYPES, LINK_TYPES, OCCUPATIONS, PIPELINES, PRIVACIES, CLOSENESS, MOODS, OPINIONS, labelOf, roleLabel, } from '../labels.js';
import { interactionLabel } from '../interaction-types.js';
import { contactStatus, daysSinceTouch, effectiveFrequencyDays } from '../logic/status.js';
import { computeReciprocity, warmthScore } from '../logic/warmth.js';
import { countryName } from '../geo.js';
import { getProfile } from '../settings.js';
import { STATUS_LABELS } from '../labels.js';
/**
 * The whole personal memory as one spreadsheet: every field the app stores,
 * split into readable sheets rather than one wide dump. Derived columns
 * (status, warmth, days since contact) travel with it so the file is
 * useful on its own, outside the app.
 */
export async function buildFullWorkbook(options = {}) {
    const [contactsRaw, interactions, reminders, opportunities, connections, valueLogs, profile] = await Promise.all([
        db.contact.toArray(),
        db.interaction.toArray(),
        db.reminder.toArray(),
        db.opportunity.toArray(),
        db.connection.toArray(),
        db.value_log.toArray(),
        getProfile(),
    ]);
    const all = contactsRaw.filter((c) => !c.deleted).map(withContactDefaults);
    // Leaving someone out removes them everywhere: their rows in every other
    // sheet are dropped below through the `kept` id set, not just renamed.
    const contacts = options.excludePrivate ? all.filter((c) => c.privacy === 'normal') : all;
    const kept = new Set(contacts.map((c) => c.id));
    const liveInteractions = interactions.filter((i) => !i.deleted && kept.has(i.contact_id));
    const nameById = new Map(contacts.map((c) => [c.id, [c.first_name, c.last_name].filter(Boolean).join(' ')]));
    const name = (id) => (id ? nameById.get(id) ?? '(deleted)' : '');
    const lastByContact = new Map();
    for (const i of liveInteractions) {
        if (i.planned)
            continue;
        const current = lastByContact.get(i.contact_id);
        if (!current || i.date > current)
            lastByContact.set(i.contact_id, i.date);
    }
    const interactionsByContact = new Map();
    for (const i of liveInteractions) {
        const list = interactionsByContact.get(i.contact_id) ?? [];
        list.push(i);
        interactionsByContact.set(i.contact_id, list);
    }
    const identity = {
        name: 'People',
        columns: [
            'First name', 'Last name', 'Nickname', 'Phone', 'Email', 'Circle', 'Role', 'Closeness', 'What I think', 'Impression', 'Status', 'Warmth',
            'Days since contact', 'Contact rhythm (days)', 'Birthday', 'Deceased', 'Date of passing',
            'Privacy', 'Worth meeting again', 'Added on', 'Last updated',
        ],
        rows: contacts.map((c) => {
            const last = lastByContact.get(c.id) ?? null;
            return [
                c.first_name,
                c.last_name ?? '',
                c.nickname ?? '',
                c.phone ?? '',
                c.email ?? '',
                labelOf(CIRCLES, c.circle),
                roleLabel(c),
                labelOf(CLOSENESS, c.closeness),
                labelOf(OPINIONS, c.opinion),
                c.impression ?? '',
                STATUS_LABELS[contactStatus(c, last)],
                warmthScore(c, interactionsByContact.get(c.id) ?? [], profile.interests),
                c.deceased ? '' : daysSinceTouch(c, last),
                effectiveFrequencyDays(c),
                c.birthday ?? '',
                c.deceased ? 'Yes' : 'No',
                c.deceased_date ?? '',
                labelOf(PRIVACIES, c.privacy),
                c.to_meet_again ? 'Yes' : 'No',
                c.created_at.slice(0, 10),
                c.updated_at.slice(0, 10),
            ];
        }),
    };
    const work = {
        name: 'Work & education',
        columns: [
            'Name', 'Occupation', 'Job', 'Company', 'Education level', 'School / university',
            'Link type', 'Pipeline stage', 'Goal', 'Goal details',
        ],
        rows: contacts.map((c) => [
            fullName(c),
            labelOf(OCCUPATIONS, c.occupation),
            c.job ?? '',
            c.company ?? '',
            labelOf(EDUCATION_LEVELS, c.education_level),
            c.education ?? '',
            labelOf(LINK_TYPES, c.link_type),
            labelOf(PIPELINES, c.pipeline),
            labelOf(GOAL_TYPES, c.goal_type),
            c.goal ?? '',
        ]),
    };
    const places = {
        name: 'Places',
        columns: [
            'Name', 'City', 'Country', 'Latitude', 'Longitude',
            'Hometown', 'Hometown country', 'Hometown latitude', 'Hometown longitude',
        ],
        rows: contacts.map((c) => [
            fullName(c),
            c.city ?? '',
            countryName(c.country),
            c.lat ?? '',
            c.lng ?? '',
            c.origin_city ?? '',
            countryName(c.origin_country),
            c.origin_lat ?? '',
            c.origin_lng ?? '',
        ]),
    };
    const howWeMet = {
        name: 'How we met',
        columns: ['Name', 'Circle', 'Met on', 'Met at', 'Context', 'Introduced by'],
        rows: contacts.map((c) => [
            fullName(c),
            labelOf(CIRCLES, c.circle),
            c.met_date ?? '',
            c.met_place ?? '',
            c.met_context ?? '',
            c.introduced_by ?? '',
        ]),
    };
    const personal = {
        name: 'Personal',
        columns: [
            'Name', 'Interests', 'Tags', 'Social energy', 'Family notes', 'Gift notes',
            'Last topic', 'Notes', 'Links',
        ],
        rows: contacts.map((c) => [
            fullName(c),
            c.interests.join(', '),
            c.tags.join(', '),
            labelOf(ENERGIES, c.energy),
            c.family_notes ?? '',
            c.gift_notes ?? '',
            c.last_topic ?? '',
            c.notes ?? '',
            c.links.map((l) => l.url).join(' | '),
        ]),
    };
    const interactionSheet = {
        name: 'Interactions',
        columns: ['Date', 'Name', 'Type', 'How it went', 'Initiated by', 'Summary', 'Notes', 'Awaiting reply', 'Planned'],
        rows: liveInteractions
            .sort((a, b) => b.date.localeCompare(a.date))
            .map((i) => [
            i.date.slice(0, 16).replace('T', ' '),
            name(i.contact_id),
            interactionLabel(i.type),
            labelOf(MOODS, i.mood),
            i.direction === 'me' ? 'Me' : i.direction === 'them' ? 'Them' : 'Mutual',
            i.summary ?? '',
            i.notes ?? '',
            i.needs_reply ? 'Yes' : 'No',
            i.planned ? 'Yes' : 'No',
        ]),
    };
    const reminderSheet = {
        name: 'Reminders',
        columns: ['Due date', 'Name', 'Title', 'Kind', 'Repeats every (days)', 'Done', 'Completed on', 'Detected from'],
        rows: reminders
            .filter((r) => !r.deleted && (!r.contact_id || kept.has(r.contact_id)))
            .sort((a, b) => a.due_date.localeCompare(b.due_date))
            .map((r) => [
            r.due_date,
            name(r.contact_id),
            r.title,
            r.kind.replace(/_/g, ' '),
            r.repeat_days ?? '',
            r.done ? 'Yes' : 'No',
            r.done_at?.slice(0, 10) ?? '',
            r.source ?? '',
        ]),
    };
    const giftSheet = {
        name: 'Gifts',
        columns: ['Name', 'Direction', 'Gift', 'Date', 'Occasion'],
        rows: contacts.flatMap((c) => c.gifts.map((g) => [
            fullName(c),
            g.direction === 'given' ? 'Given' : 'Received',
            g.what,
            g.date,
            g.occasion ?? '',
        ])),
    };
    const valueSheet = {
        name: 'Value exchanged',
        columns: ['Date', 'Name', 'Direction', 'What'],
        rows: valueLogs
            .filter((v) => !v.deleted && kept.has(v.contact_id))
            .sort((a, b) => b.date.localeCompare(a.date))
            .map((v) => [v.date, name(v.contact_id), v.direction === 'given' ? 'Given' : 'Received', v.what]),
    };
    const opportunitySheet = {
        name: 'Opportunities',
        columns: ['Name', 'Title', 'Type', 'Status', 'Notes', 'Created'],
        rows: opportunities
            .filter((o) => !o.deleted && kept.has(o.contact_id))
            .map((o) => [
            name(o.contact_id),
            o.title,
            o.opp_type,
            o.status,
            o.notes ?? '',
            o.created_at.slice(0, 10),
        ]),
    };
    const connectionSheet = {
        name: 'Connections',
        columns: ['Person A', 'Person B', 'Relationship', 'Intro made on', 'Followed up', 'Notes'],
        rows: connections
            .filter((c) => !c.deleted && kept.has(c.contact_a) && kept.has(c.contact_b))
            .map((c) => [
            name(c.contact_a),
            name(c.contact_b),
            c.kind.replace(/_/g, ' '),
            c.intro_date ?? '',
            c.followed_up ? 'Yes' : 'No',
            c.notes ?? '',
        ]),
    };
    const reciprocitySheet = {
        name: 'Reciprocity',
        columns: ['Name', 'Interactions', 'I initiated', 'They initiated', 'Balance', 'Last contact'],
        rows: contacts.map((c) => {
            const list = (interactionsByContact.get(c.id) ?? []).filter((i) => !i.planned);
            const { me, them, balance } = computeReciprocity(list);
            return [
                fullName(c),
                list.length,
                me,
                them,
                Number(balance.toFixed(2)),
                lastByContact.get(c.id)?.slice(0, 10) ?? '',
            ];
        }),
    };
    const summary = {
        name: 'Summary',
        columns: ['Metric', 'Value'],
        rows: [
            ['Exported on', new Date().toISOString().slice(0, 16).replace('T', ' ')],
            ['People', contacts.length],
            ['Family', contacts.filter((c) => c.circle === 'family').length],
            ['Love', contacts.filter((c) => c.circle === 'love').length],
            ['Friends', contacts.filter((c) => c.circle === 'friends').length],
            ['Work', contacts.filter((c) => c.circle === 'work').length],
            ['Acquaintances', contacts.filter((c) => c.circle === 'acquaintances').length],
            ['Remembered (deceased)', contacts.filter((c) => c.deceased).length],
            ['Interactions logged', liveInteractions.length],
            [
                'Open reminders',
                reminders.filter((r) => !r.deleted && !r.done && (!r.contact_id || kept.has(r.contact_id))).length,
            ],
            ['Opportunities', opportunities.filter((o) => !o.deleted && kept.has(o.contact_id)).length],
            [
                'Connections mapped',
                connections.filter((c) => !c.deleted && kept.has(c.contact_a) && kept.has(c.contact_b))
                    .length,
            ],
            ['Private and sensitive left out', options.excludePrivate ? all.length - contacts.length : 0],
            ['Countries', new Set(contacts.map((c) => c.country).filter(Boolean)).size],
            ['Cities', new Set(contacts.map((c) => c.city).filter(Boolean)).size],
        ],
    };
    return buildXlsx([
        summary,
        identity,
        work,
        places,
        howWeMet,
        personal,
        interactionSheet,
        reminderSheet,
        giftSheet,
        valueSheet,
        opportunitySheet,
        connectionSheet,
        reciprocitySheet,
    ]);
}
function fullName(c) {
    return [c.first_name, c.last_name].filter(Boolean).join(' ');
}
export function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}
