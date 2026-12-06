// One place for every enum's human wording, so the forms, the detail view
// and the spreadsheet export never drift apart.
export const CIRCLES = [
    ['family', 'Family'],
    ['love', 'Love'],
    ['friends', 'Friends'],
    ['work', 'Work'],
    ['acquaintances', 'Acquaintance'],
];
export const FAMILY_ROLES = [
    ['parent', 'Parent'],
    ['sibling', 'Sibling'],
    ['child', 'Child'],
    ['grandparent', 'Grandparent'],
    ['grandchild', 'Grandchild'],
    ['partner', 'Partner'],
    ['aunt_uncle', 'Aunt / Uncle'],
    ['niece_nephew', 'Niece / Nephew'],
    ['cousin', 'Cousin'],
    ['in_law', 'In-law'],
    ['step', 'Step-family'],
    ['godparent', 'Godparent'],
    ['godchild', 'Godchild'],
    ['other', 'Other relative'],
];
export const LOVE_ROLES = [
    ['girlfriend', 'Girlfriend'],
    ['boyfriend', 'Boyfriend'],
    ['partner', 'Partner'],
    ['spouse', 'Spouse'],
    ['fiance', 'Fiancé(e)'],
    ['dating', 'Dating'],
    ['crush', 'Crush'],
    ['ex', 'Ex'],
];
export const FRIEND_ROLES = [
    ['best_friend', 'Best friend'],
    ['close_friend', 'Close friend'],
    ['childhood', 'Childhood friend'],
    ['school', 'School friend'],
    ['university', 'Uni friend'],
    ['flatmate', 'Flatmate'],
    ['teammate', 'Teammate'],
    ['travel', 'Travel friend'],
    ['online', 'Online friend'],
    ['friend_of_friend', 'Friend of a friend'],
    ['other', 'Friend'],
];
export const WORK_ROLES = [
    ['colleague', 'Colleague'],
    ['manager', 'Manager'],
    ['report', 'Works for me'],
    ['cofounder', 'Co-founder'],
    ['client', 'Client'],
    ['business_partner', 'Business partner'],
    ['mentor', 'Mentor'],
    ['mentee', 'Mentee'],
    ['recruiter', 'Recruiter'],
    ['investor', 'Investor'],
    ['former', 'Former colleague'],
    ['other', 'Other'],
];
export const ACQUAINTANCE_ROLES = [
    ['classmate', 'Classmate'],
    ['neighbour', 'Neighbour'],
    ['friend_of_friend', 'Friend of a friend'],
    ['party', 'Met at a party'],
    ['event', 'Met at an event'],
    ['travel', 'Met travelling'],
    ['club', 'Sport / club'],
    ['online', 'Met online'],
    ['parent_of_friend', 'Parent of a friend'],
    ['service', 'Doctor / service'],
    ['other', 'Other'],
];
/** Every circle offers its own roles, the way Family always offered relatives. */
export const CIRCLE_ROLES = {
    family: FAMILY_ROLES,
    love: LOVE_ROLES,
    friends: FRIEND_ROLES,
    work: WORK_ROLES,
    acquaintances: ACQUAINTANCE_ROLES,
};
/** Family keeps its historic `family_role` column; every other circle uses `role`. */
export function roleField(circle) {
    return circle === 'family' ? 'family_role' : 'role';
}
export function roleOf(contact) {
    return contact[roleField(contact.circle)] ?? null;
}
export function roleLabel(contact) {
    return labelOf(CIRCLE_ROLES[contact.circle] ?? [], roleOf(contact));
}
/**
 * How close you are, in your own words (picked per person, never computed).
 * Stored as 1–5 so lists can sort by it.
 */
export const CLOSENESS = [
    [5, 'Inner circle'],
    [4, 'Close'],
    [3, 'Good terms'],
    [2, 'Casual'],
    [1, 'Distant'],
];
/** One-tap answers to "where do you know them from?". */
export const MET_CONTEXTS = [
    'School',
    'University',
    'Work',
    'Party',
    'Sport',
    'Travel',
    'Through a friend',
    'Neighbourhood',
    'Online',
    'Event',
    'Family',
    'Other',
];
/** Where else to reach someone. `url(value)` builds the link that opens the app. */
export const SOCIALS = [
    ['whatsapp', 'WhatsApp', 'Number with country code'],
    ['instagram', 'Instagram', '@handle'],
    ['linkedin', 'LinkedIn', 'Profile link or name'],
    ['snapchat', 'Snapchat', 'Username'],
];
const handle = (v) => String(v).trim().replace(/^@/, '').replace(/^https?:\/\/[^/]+\/(add\/|in\/)?/i, '').replace(/\/+$/, '');
export function socialUrl(kind, value) {
    if (!value || !String(value).trim())
        return null;
    const v = String(value).trim();
    if (/^https?:\/\//i.test(v))
        return v;
    switch (kind) {
        case 'whatsapp': {
            const digits = v.replace(/[^\d]/g, '');
            return digits ? `https://wa.me/${digits}` : null;
        }
        case 'instagram':
            return `https://instagram.com/${encodeURIComponent(handle(v))}`;
        case 'linkedin':
            return `https://www.linkedin.com/in/${encodeURIComponent(handle(v))}`;
        case 'snapchat':
            return `https://www.snapchat.com/add/${encodeURIComponent(handle(v))}`;
        default:
            return null;
    }
}
export const OCCUPATIONS = [
    ['employed', 'Employed'],
    ['self_employed', 'Self-employed'],
    ['student', 'Student'],
    ['unemployed', 'Not working'],
    ['retired', 'Retired'],
    ['minor', 'Child / minor'],
    ['other', 'Other'],
];
export const EDUCATION_LEVELS = [
    ['primary', 'Primary school'],
    ['middle_school', 'Middle school'],
    ['high_school', 'High school'],
    ['university', 'University'],
    ['vocational', 'Vocational'],
    ['other', 'Other'],
];
export const ENERGIES = [
    ['close', 'Close'],
    ['friendly', 'Friendly'],
    ['professional', 'Professional'],
    ['casual', 'Casual'],
    ['nurture', 'To nurture'],
];
export const LINK_TYPES = [
    ['direct', 'Direct contact'],
    ['trusted', 'Trusted contact'],
    ['mentor', 'Mentor'],
    ['ex_colleague', 'Former colleague'],
    ['prospect', 'Prospect'],
    ['to_introduce', 'To introduce'],
];
export const GOAL_TYPES = [
    ['see_again', 'See again'],
    ['become_friends', 'Become friends'],
    ['collaborate', 'Collaborate'],
    ['keep_in_touch', 'Keep in touch'],
];
export const PIPELINES = [
    ['met', 'Met'],
    ['follow_up', 'To follow up'],
    ['in_discussion', 'In discussion'],
    ['opportunity', 'Opportunity'],
    ['established', 'Established'],
];
export const PRIVACIES = [
    ['normal', 'Normal'],
    ['private', 'Private'],
    ['sensitive', 'Sensitive'],
];
/** The starting list; Settings → Interactions renames, adds or removes (js/lib/interaction-types.js). */
export const INTERACTION_TYPES = [
    ['message', 'Message'],
    ['call', 'Call'],
    ['video', 'Video call'],
    ['coffee', 'Coffee'],
    ['meal', 'Lunch / dinner'],
    ['drinks', 'Drinks'],
    ['meetup', 'Met up'],
    ['party', 'Party'],
    ['sport', 'Sport'],
    ['trip', 'Trip'],
    ['event', 'Event'],
    ['gift', 'Gift'],
    ['milestone', 'Life event'],
    ['other', 'Other'],
];
/** How an interaction went. */
export const MOODS = [
    ['great', 'Great'],
    ['good', 'Good'],
    ['okay', 'Okay'],
    ['meh', 'Meh'],
    ['tense', 'Tense'],
];
/** What you think of someone, in your own words (never computed). Stored 1–5. */
export const OPINIONS = [
    [5, 'Love them'],
    [4, 'Really like'],
    [3, 'Like'],
    [2, 'Mixed feelings'],
    [1, 'Not a fan'],
];
export function labelOf(pairs, value) {
    if (!value)
        return '';
    return pairs.find(([id]) => id === value)?.[1] ?? value;
}
export const STATUS_LABELS = {
    active: 'Active',
    drifting: 'Drifting',
    lost: 'Lost touch',
    memory: 'In memory',
};
