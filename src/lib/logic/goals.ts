import type { ContactRow, InteractionRow } from '../db';
import { searchContacts } from './search';

export const SUGGESTED_GOALS = [
  'Find a mentor',
  'Explore fintech',
  'Hire a designer',
  'Find clients',
  'Grow my local network',
];

// Words that describe the intent rather than the target: "find", "explore"…
const INTENT_WORDS = new Set([
  'find', 'explore', 'hire', 'grow', 'meet', 'build', 'get', 'looking', 'look', 'for', 'into',
  'more', 'new', 'some', 'network', 'local', 'my', 'a', 'an', 'the', 'people', 'contacts',
  'trouver', 'explorer', 'recruter', 'développer', 'developper', 'réseau', 'reseau', 'mon',
]);

export type GoalMatch = { contact: ContactRow; why: string };

/**
 * Who in the network can help with a goal. Two goals get dedicated rules
 * because keywords cannot express them — a mentor is a relationship, "local"
 * is a place — and everything else goes through the same search as People.
 */
export function matchGoal(
  goal: string,
  contacts: ContactRow[],
  interactionsByContact: Map<string, InteractionRow[]>,
  myCity: string,
): GoalMatch[] {
  const text = goal.toLowerCase();
  const living = contacts.filter((c) => !c.deceased);

  if (/mentor/.test(text)) {
    return living
      .filter(
        (c) =>
          c.link_type === 'mentor' ||
          c.tags.some((t) => /mentor/i.test(t)) ||
          c.goal_type === 'collaborate',
      )
      .map((c) => ({
        contact: c,
        why: c.link_type === 'mentor' ? 'Marked as a mentor' : 'Tagged or flagged to collaborate',
      }));
  }

  if (/local|nearby|my city|ma ville/.test(text)) {
    const city = myCity.trim().toLowerCase();
    if (!city) return [];
    return living
      .filter((c) => c.city?.trim().toLowerCase() === city)
      .map((c) => ({ contact: c, why: `Lives in ${c.city}` }));
  }

  const terms = text
    .split(/[^\p{L}\p{N}]+/u)
    .filter((w) => w.length >= 2 && !INTENT_WORDS.has(w))
    .join(' ');
  if (!terms) return [];

  const byId = new Map(living.map((c) => [c.id, c]));
  return searchContacts(living, interactionsByContact, terms)
    .map((r) => byId.get(r.contactId))
    .filter((c): c is ContactRow => c != null)
    .map((c) => ({
      contact: c,
      why:
        [c.job, c.company].filter(Boolean).join(' at ') ||
        c.tags.slice(0, 3).join(', ') ||
        c.interests.slice(0, 3).join(', ') ||
        'Mentioned in your notes',
    }));
}
