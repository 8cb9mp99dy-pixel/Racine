// One place for every enum's human wording, so the forms, the detail view
// and the spreadsheet export never drift apart.
export const CIRCLES = [
    ['family', 'Family'],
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
    ['other', 'Other relative'],
];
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
export const INTERACTION_TYPES = [
    ['message', 'Message'],
    ['call', 'Call'],
    ['coffee', 'Coffee'],
    ['meetup', 'Met up'],
    ['event', 'Event'],
    ['gift', 'Gift'],
    ['milestone', 'Life event'],
    ['other', 'Other'],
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
