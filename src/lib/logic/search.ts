import type { ContactRow, InteractionRow } from '../db';
import { EDUCATION_LEVELS, FAMILY_ROLES, OCCUPATIONS, labelOf } from '../labels';

// Personal semantic-ish search: "who knows fintech in Berlin", "who told me
// about a product role" — implemented as weighted keyword matching across
// every text field of contacts and their interaction notes.

const STOPWORDS = new Set([
  'who', 'what', 'the', 'a', 'an', 'in', 'at', 'of', 'to', 'me', 'my', 'i',
  'knows', 'know', 'people', 'someone', 'about', 'told', 'talked', 'with',
  'qui', 'quoi', 'le', 'la', 'les', 'de', 'des', 'un', 'une', 'dans', 'à',
  'connait', 'connaît', 'gens', 'parlé', 'avec', 'est', 'and', 'et', 'or',
]);

export function tokenize(query: string): string[] {
  return query
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((t) => t.length >= 2 && !STOPWORDS.has(t));
}

type Haystack = { weight: number; text: string };

function contactHaystacks(c: ContactRow): Haystack[] {
  return [
    { weight: 5, text: [c.first_name, c.last_name, c.nickname].filter(Boolean).join(' ') },
    { weight: 4, text: c.tags.join(' ') },
    { weight: 4, text: c.interests.join(' ') },
    { weight: 4, text: [c.job, c.company, c.education].filter(Boolean).join(' ') },
    {
      weight: 3,
      text: [
        labelOf(OCCUPATIONS, c.occupation),
        labelOf(EDUCATION_LEVELS, c.education_level),
        labelOf(FAMILY_ROLES, c.family_role),
      ]
        .filter(Boolean)
        .join(' '),
    },
    { weight: 3, text: [c.city, c.origin_city, c.met_place, c.met_context].filter(Boolean).join(' ') },
    { weight: 2, text: [c.notes, c.last_topic, c.goal, c.family_notes, c.gift_notes].filter(Boolean).join(' ') },
    { weight: 1, text: [c.introduced_by, c.phone, c.email].filter(Boolean).join(' ') },
  ];
}

export type SearchResult = { contactId: string; score: number };

export function searchContacts(
  contacts: ContactRow[],
  interactionsByContact: Map<string, InteractionRow[]>,
  query: string,
): SearchResult[] {
  const tokens = tokenize(query);
  if (tokens.length === 0) return [];

  const results: SearchResult[] = [];
  for (const contact of contacts) {
    let score = 0;
    const haystacks = contactHaystacks(contact);
    const notes = (interactionsByContact.get(contact.id) ?? [])
      .map((i) => [i.summary, i.notes].filter(Boolean).join(' '))
      .join(' ');
    if (notes) haystacks.push({ weight: 2, text: notes });

    for (const token of tokens) {
      for (const { weight, text } of haystacks) {
        if (text.toLowerCase().includes(token)) score += weight;
      }
    }
    if (score > 0) results.push({ contactId: contact.id, score });
  }
  return results.sort((a, b) => b.score - a.score);
}
