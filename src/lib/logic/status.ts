import type { Circle, ContactRow, Energy } from '../db';

export type ContactStatus = 'active' | 'drifting' | 'lost' | 'memory';

const CIRCLE_DEFAULT_DAYS: Record<Circle, number> = {
  family: 30,
  friends: 45,
  work: 90,
  acquaintances: 180,
};

const ENERGY_DAYS: Record<Energy, number> = {
  close: 21,
  nurture: 30,
  friendly: 60,
  professional: 90,
  casual: 180,
};

/** Desired contact cadence: explicit override, else the tightest of circle/energy defaults. */
export function effectiveFrequencyDays(contact: ContactRow): number {
  if (contact.frequency_days && contact.frequency_days > 0) return contact.frequency_days;
  const circleDays = CIRCLE_DEFAULT_DAYS[contact.circle] ?? 90;
  const energyDays = contact.energy ? ENERGY_DAYS[contact.energy] : Infinity;
  return Math.min(circleDays, energyDays);
}

/** Reference point for "how long since we talked": last interaction, else met date, else creation. */
export function lastTouchIso(contact: ContactRow, lastInteractionIso: string | null): string {
  if (lastInteractionIso) return lastInteractionIso;
  if (contact.met_date) return `${contact.met_date}T12:00:00`;
  return contact.created_at;
}

export function daysSinceTouch(
  contact: ContactRow,
  lastInteractionIso: string | null,
  now = new Date(),
): number {
  const ref = new Date(lastTouchIso(contact, lastInteractionIso)).getTime();
  return Math.floor((now.getTime() - ref) / 86_400_000);
}

/**
 * active: within cadence · drifting: up to 2.5x cadence · lost: beyond.
 * Someone who has passed away is never "lost touch" — their file rests at
 * `memory`, and nothing in the app nudges about them again.
 */
export function contactStatus(
  contact: ContactRow,
  lastInteractionIso: string | null,
  now = new Date(),
): ContactStatus {
  if (contact.deceased) return 'memory';
  const days = daysSinceTouch(contact, lastInteractionIso, now);
  const freq = effectiveFrequencyDays(contact);
  if (days <= freq) return 'active';
  if (days <= freq * 2.5) return 'drifting';
  return 'lost';
}

/**
 * Positive when a follow-up is overdue (days past the cadence). Always
 * negative-infinity for someone who has died, so they never surface in any
 * "reach out" list.
 */
export function daysOverdue(
  contact: ContactRow,
  lastInteractionIso: string | null,
  now = new Date(),
): number {
  if (contact.deceased) return -Infinity;
  return daysSinceTouch(contact, lastInteractionIso, now) - effectiveFrequencyDays(contact);
}

/** Tags the importers put on people they bring in (vCard, LinkedIn). */
export const IMPORT_TAGS = ['imported', 'linkedin'];

/**
 * An imported contact you have never logged anything with. A LinkedIn export
 * dates everyone by when you connected, often years ago, so without this
 * rule a single import would put hundreds of near-strangers at the top of
 * Today and into every notification. They start being nudged about the
 * moment you log a first interaction.
 */
export function isDormantImport(contact: ContactRow, lastInteractionIso: string | null): boolean {
  return lastInteractionIso == null && contact.tags.some((t) => IMPORT_TAGS.includes(t));
}

/** Whether the app should ever suggest reaching out to this person now. */
export function shouldNudge(
  contact: ContactRow,
  lastInteractionIso: string | null,
  graceDays = 0,
  now = new Date(),
): boolean {
  if (contact.deceased || isDormantImport(contact, lastInteractionIso)) return false;
  return daysOverdue(contact, lastInteractionIso, now) > graceDays;
}
