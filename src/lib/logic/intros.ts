import type { ConnectionRow, ContactRow } from '../db';

export type IntroSuggestion = { a: ContactRow; b: ContactRow; reasons: string[]; score: number };

// Seniority and filler words say nothing about the field: "Senior designer"
// and "Senior accountant" have nothing to talk about.
const NOT_A_FIELD = new Set([
  'senior', 'junior', 'lead', 'head', 'chief', 'principal', 'staff', 'associate', 'assistant',
  'intern', 'manager', 'director', 'of', 'and', 'the', 'at', 'in', 'de', 'du', 'des', 'et', 'en',
]);

function fieldWords(job: string): string[] {
  return job
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((w) => w.length >= 3 && !NOT_A_FIELD.has(w));
}

function overlap(xs: string[], ys: string[]): string[] {
  const set = new Set(ys.map((s) => s.toLowerCase().trim()));
  return xs.filter((x) => set.has(x.toLowerCase().trim()));
}

/** Pairs of contacts who would likely benefit from knowing each other. */
export function suggestIntros(
  contacts: ContactRow[],
  connections: ConnectionRow[],
  limit = 8,
): IntroSuggestion[] {
  const connected = new Set(
    connections.filter((c) => !c.deleted).map((c) => [c.contact_a, c.contact_b].sort().join('|')),
  );
  const out: IntroSuggestion[] = [];

  for (let i = 0; i < contacts.length; i++) {
    for (let j = i + 1; j < contacts.length; j++) {
      const a = contacts[i];
      const b = contacts[j];
      if (connected.has([a.id, b.id].sort().join('|'))) continue;

      const reasons: string[] = [];
      let score = 0;

      const interests = overlap(a.interests, b.interests);
      if (interests.length > 0) {
        score += interests.length * 2;
        reasons.push(`Shared interests: ${interests.slice(0, 3).join(', ')}`);
      }
      const tags = overlap(a.tags, b.tags);
      if (tags.length > 0) {
        score += tags.length * 2;
        reasons.push(`Shared tags: ${tags.slice(0, 3).join(', ')}`);
      }
      if (a.company && b.company && a.company.toLowerCase() === b.company.toLowerCase()) {
        score += 3;
        reasons.push(`Both at ${a.company}`);
      } else if (a.job && b.job && overlap(fieldWords(a.job), fieldWords(b.job)).length > 0) {
        score += 2;
        reasons.push(`Similar field: ${a.job} / ${b.job}`);
      }
      if (a.city && b.city && a.city.toLowerCase() === b.city.toLowerCase()) {
        score += 1;
        reasons.push(`Both in ${a.city}`);
      }

      if (score >= 3) out.push({ a, b, reasons, score });
    }
  }
  return out.sort((x, y) => y.score - x.score).slice(0, limit);
}
