import type { ContactRow, InteractionRow } from '../db';
import { effectiveFrequencyDays } from './status';

export type Reciprocity = {
  me: number;
  them: number;
  /** -1 = I always initiate, +1 = they always initiate, 0 = balanced. */
  balance: number;
};

export function computeReciprocity(interactions: InteractionRow[]): Reciprocity {
  let me = 0;
  let them = 0;
  for (const i of interactions) {
    if (i.planned) continue;
    if (i.direction === 'me') me += 1;
    else if (i.direction === 'them') them += 1;
    else {
      me += 0.5;
      them += 0.5;
    }
  }
  const total = me + them;
  return { me, them, balance: total === 0 ? 0 : (them - me) / total };
}

/**
 * Warmth 0–100: recency vs desired cadence (40), interaction frequency over
 * the last 6 months (30), shared interests with my profile (15), and
 * initiative balance (15).
 */
export function warmthScore(
  contact: ContactRow,
  interactions: InteractionRow[],
  myInterests: string[],
  now = new Date(),
): number {
  const past = interactions.filter((i) => !i.planned && new Date(i.date) <= now);
  const freq = effectiveFrequencyDays(contact);

  let recency = 0;
  if (past.length > 0) {
    const last = Math.max(...past.map((i) => new Date(i.date).getTime()));
    const days = (now.getTime() - last) / 86_400_000;
    recency = Math.max(0, Math.min(1, 1 - days / (freq * 2.5))) * 40;
  }

  const sixMonthsAgo = now.getTime() - 182 * 86_400_000;
  const recentCount = past.filter((i) => new Date(i.date).getTime() >= sixMonthsAgo).length;
  const frequency = Math.min(recentCount, 6) / 6 * 30;

  const mine = new Set(myInterests.map((s) => s.toLowerCase().trim()));
  const shared = contact.interests.filter((s) => mine.has(s.toLowerCase().trim())).length;
  const affinity = Math.min(shared, 3) / 3 * 15;

  // Balance only means something once there has been an exchange: with no
  // interactions it is 0, which used to read as "perfectly balanced" and gave
  // a stranger 15 points of warmth.
  const { balance } = computeReciprocity(past);
  const reciprocity = past.length > 0 ? (1 - Math.abs(balance)) * 15 : 0;

  return Math.round(recency + frequency + affinity + reciprocity);
}
