import type {
  Circle,
  EducationLevel,
  Energy,
  FamilyRole,
  GoalType,
  InteractionType,
  LinkType,
  Occupation,
  Pipeline,
  Privacy,
} from './db';

// One place for every enum's human wording, so the forms, the detail view
// and the spreadsheet export never drift apart.

export const CIRCLES: [Circle, string][] = [
  ['family', 'Family'],
  ['friends', 'Friends'],
  ['work', 'Work'],
  ['acquaintances', 'Acquaintance'],
];

export const FAMILY_ROLES: [FamilyRole, string][] = [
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

export const OCCUPATIONS: [Occupation, string][] = [
  ['employed', 'Employed'],
  ['self_employed', 'Self-employed'],
  ['student', 'Student'],
  ['unemployed', 'Not working'],
  ['retired', 'Retired'],
  ['minor', 'Child / minor'],
  ['other', 'Other'],
];

export const EDUCATION_LEVELS: [EducationLevel, string][] = [
  ['primary', 'Primary school'],
  ['middle_school', 'Middle school'],
  ['high_school', 'High school'],
  ['university', 'University'],
  ['vocational', 'Vocational'],
  ['other', 'Other'],
];

export const ENERGIES: [Energy, string][] = [
  ['close', 'Close'],
  ['friendly', 'Friendly'],
  ['professional', 'Professional'],
  ['casual', 'Casual'],
  ['nurture', 'To nurture'],
];

export const LINK_TYPES: [LinkType, string][] = [
  ['direct', 'Direct contact'],
  ['trusted', 'Trusted contact'],
  ['mentor', 'Mentor'],
  ['ex_colleague', 'Former colleague'],
  ['prospect', 'Prospect'],
  ['to_introduce', 'To introduce'],
];

export const GOAL_TYPES: [GoalType, string][] = [
  ['see_again', 'See again'],
  ['become_friends', 'Become friends'],
  ['collaborate', 'Collaborate'],
  ['keep_in_touch', 'Keep in touch'],
];

export const PIPELINES: [Pipeline, string][] = [
  ['met', 'Met'],
  ['follow_up', 'To follow up'],
  ['in_discussion', 'In discussion'],
  ['opportunity', 'Opportunity'],
  ['established', 'Established'],
];

export const PRIVACIES: [Privacy, string][] = [
  ['normal', 'Normal'],
  ['private', 'Private'],
  ['sensitive', 'Sensitive'],
];

export const INTERACTION_TYPES: [InteractionType, string][] = [
  ['message', 'Message'],
  ['call', 'Call'],
  ['coffee', 'Coffee'],
  ['meetup', 'Met up'],
  ['event', 'Event'],
  ['gift', 'Gift'],
  ['milestone', 'Life event'],
  ['other', 'Other'],
];

export function labelOf<T extends string>(pairs: [T, string][], value: T | null): string {
  if (!value) return '';
  return pairs.find(([id]) => id === value)?.[1] ?? value;
}
