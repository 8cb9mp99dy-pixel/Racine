// The Inbox: people imported from a phone or LinkedIn wait here until you
// look at each of them once — keep (with a few answers: who they are to
// you, how close, where you know them from), set aside, or leave for later.
// Pure rules; the sheet is js/sheets/inbox.js.

import { CIRCLE_ROLES, roleField } from '../labels.js';

/**
 * The row to save when you keep someone: their card, your answers on top,
 * out of the inbox. A role only survives if it belongs to the circle chosen
 * (a "Girlfriend" role must not linger on someone moved to Work).
 */
export function keepPatch(contact, answers = {}) {
  const next = { ...contact, ...answers, triage: null };
  const roles = CIRCLE_ROLES[next.circle] ?? [];
  const field = roleField(next.circle);
  const other = field === 'role' ? 'family_role' : 'role';
  if (next[field] && !roles.some(([v]) => v === next[field])) next[field] = null;
  next[other] = null;
  return next;
}

export function setAsidePatch(contact) {
  return { ...contact, triage: 'archived' };
}

export function backToInboxPatch(contact) {
  return { ...contact, triage: 'inbox' };
}

/** Who to show next: everyone not put off for later first, then the ones you skipped, in order. */
export function inboxQueue(inbox, skipped = new Set()) {
  return [...inbox.filter((c) => !skipped.has(c.id)), ...inbox.filter((c) => skipped.has(c.id))];
}

/**
 * A gentle first guess, shown as a hint and never applied on its own:
 * someone who shares your last name is probably family.
 */
export function circleHint(contact, myName) {
  const mine = String(myName ?? '').trim().split(/\s+/).slice(1).join(' ').toLowerCase();
  const theirs = String(contact.last_name ?? '').trim().toLowerCase();
  if (mine && theirs && mine === theirs) return 'family';
  return null;
}
