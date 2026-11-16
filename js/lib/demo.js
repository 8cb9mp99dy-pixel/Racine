import { blankConnection, blankContact, blankInteraction, blankReminder, saveConnection, saveContact, saveInteraction, saveReminder } from './api.js';
import { db } from './db.js';
import { addDays, todayYmd } from './dates.js';
const DEMO_TAG = 'sample';
const PEOPLE = [
    {
        first_name: 'Léa', last_name: 'Bernard', circle: 'friends',
        job: 'Product designer', company: 'Doctolib',
        city: 'Paris', country: 'FR', lat: 48.853, lng: 2.349,
        occupation: 'employed',
        interests: ['climbing', 'design', 'coffee'], tags: ['sample', 'design'],
        met_place: 'Climbing gym', met_context: 'Sport', energy: 'close',
        last_topic: 'Interviewing for a lead role',
    },
    {
        first_name: 'Tomás', last_name: 'Silva', circle: 'work',
        job: 'Backend engineer', company: 'Revolut',
        city: 'Lisbon', country: 'PT', lat: 38.717, lng: -9.133,
        origin_city: 'Porto', origin_country: 'PT', origin_lat: 41.15, origin_lng: -8.61,
        occupation: 'employed',
        interests: ['surf', 'fintech', 'coffee'], tags: ['sample', 'fintech'],
        met_place: 'Web Summit', met_context: 'Conference', pipeline: 'in_discussion',
        link_type: 'prospect', last_topic: 'Their team is hiring in Q4',
    },
    {
        first_name: 'Anna', last_name: 'Weber', circle: 'work',
        job: 'VC associate', company: 'Cherry Ventures',
        city: 'Berlin', country: 'DE', lat: 52.524, lng: 13.411,
        occupation: 'employed',
        interests: ['fintech', 'running'], tags: ['sample', 'fintech', 'investor'],
        met_place: 'Slush', met_context: 'Conference', pipeline: 'opportunity',
        link_type: 'mentor', last_topic: 'Suggested I talk to her portfolio founders',
    },
    {
        first_name: 'Marc', last_name: 'Dubois', circle: 'family',
        job: 'Teacher', city: 'Lyon', country: 'FR', lat: 45.749, lng: 4.846,
        occupation: 'retired', family_role: 'parent',
        interests: ['cooking', 'cycling'], tags: ['sample'],
        birthday: '1966-09-14', energy: 'close', frequency_days: 21,
        family_notes: 'Two kids, Chloé (12) and Nils (8)',
    },
    {
        first_name: 'Yuki', last_name: 'Tanaka', circle: 'acquaintances',
        job: 'Illustrator', city: 'Tokyo', country: 'JP', lat: 35.690, lng: 139.692,
        occupation: 'self_employed',
        interests: ['art', 'music'], tags: ['sample'],
        met_place: 'Hostel in Kyoto', met_context: 'Travel', to_meet_again: true,
        last_topic: 'Working on a graphic novel',
    },
];
/** Seeds a small, realistic dataset so every screen has something to show. */
export async function seedDemoData() {
    const existing = await db.contact.toArray();
    if (existing.some((c) => c.tags.includes(DEMO_TAG)))
        return 0;
    const ids = [];
    for (const [index, person] of PEOPLE.entries()) {
        const contact = blankContact({
            ...person,
            met_date: addDays(todayYmd(), -30 * (index + 1)),
        });
        await saveContact(contact, true);
        ids.push(contact.id);
        await saveInteraction(blankInteraction(contact.id, {
            date: new Date(Date.now() - (index + 1) * 12 * 86_400_000).toISOString(),
            type: index % 2 === 0 ? 'coffee' : 'message',
            direction: index % 3 === 0 ? 'them' : 'me',
            summary: person.last_topic ?? null,
            needs_reply: index === 2,
        }), true);
    }
    await saveConnection(blankConnection(ids[1], ids[2], { kind: 'colleagues' }), true);
    await saveConnection(blankConnection(ids[0], ids[3], { kind: 'family' }), true);
    await saveReminder(blankReminder({
        contact_id: ids[0],
        title: 'Send Léa the article on design systems',
        kind: 'promise',
        due_date: todayYmd(),
    }), true);
    await saveReminder(blankReminder({
        contact_id: ids[3],
        title: 'Call Marc on Sunday',
        kind: 'ritual',
        repeat_days: 7,
        due_date: todayYmd(),
    }), true);
    return PEOPLE.length;
}
