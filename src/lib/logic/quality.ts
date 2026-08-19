import type { ContactRow } from '../db';

/**
 * Housekeeping helpers: what is missing from a profile, and which people
 * look like the same person entered twice (which is what an address-book
 * import tends to produce).
 */

export type MissingField =
  | 'city'
  | 'birthday'
  | 'occupation'
  | 'how_we_met'
  | 'interests'
  | 'reach';

const FIELD_LABELS: Record<MissingField, string> = {
  city: 'No city',
  birthday: 'No birthday',
  occupation: 'No occupation',
  how_we_met: 'No idea how you met',
  interests: 'No interests',
  reach: 'No phone or email',
};

export function missingFieldLabel(field: MissingField): string {
  return FIELD_LABELS[field];
}

export function missingFields(contact: ContactRow): MissingField[] {
  const out: MissingField[] = [];
  if (!contact.city) out.push('city');
  if (!contact.birthday) out.push('birthday');
  if (!contact.occupation) out.push('occupation');
  // Family needs no meeting story — you did not "meet" your sister.
  if (contact.circle !== 'family' && !contact.met_place && !contact.met_context) {
    out.push('how_we_met');
  }
  if (contact.interests.length === 0) out.push('interests');
  if (!contact.phone && !contact.email) out.push('reach');
  return out;
}

/** 0–1: how filled-in a profile is, across the fields that matter for recall. */
export function completeness(contact: ContactRow): number {
  const total = contact.circle === 'family' ? 5 : 6;
  return (total - missingFields(contact).length) / total;
}

function normalize(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]/g, '');
}

export type DuplicatePair = { a: ContactRow; b: ContactRow; reason: string };

/**
 * Same full name, or same first name plus a matching phone-book signal
 * (city, company or birthday). Deliberately narrow: a false positive here
 * costs the user more than a miss.
 */
export function findDuplicates(contacts: ContactRow[]): DuplicatePair[] {
  const out: DuplicatePair[] = [];
  for (let i = 0; i < contacts.length; i++) {
    for (let j = i + 1; j < contacts.length; j++) {
      const a = contacts[i];
      const b = contacts[j];
      const sameFirst = normalize(a.first_name) === normalize(b.first_name);
      if (!sameFirst) continue;

      const aLast = normalize(a.last_name ?? '');
      const bLast = normalize(b.last_name ?? '');
      if (aLast && bLast && aLast === bLast) {
        out.push({ a, b, reason: 'Same full name' });
        continue;
      }
      if (a.birthday && a.birthday === b.birthday) {
        out.push({ a, b, reason: 'Same first name and birthday' });
        continue;
      }
      if (a.company && normalize(a.company) === normalize(b.company ?? '')) {
        out.push({ a, b, reason: `Same first name, both at ${a.company}` });
        continue;
      }
      if (a.city && normalize(a.city) === normalize(b.city ?? '') && (!aLast || !bLast)) {
        out.push({ a, b, reason: `Same first name, both in ${a.city}` });
      }
    }
  }
  return out;
}
