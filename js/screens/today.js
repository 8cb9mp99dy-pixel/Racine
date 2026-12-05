// Today: what needs you now (port of TodayScreen.tsx).

import { html, on, onClick, onInput, render } from '../ui/core.js';
import {
  Avatar,
  Card,
  EmptyState,
  Icon,
  Section,
  StatusDot,
  contactDisplayName,
  inputCls,
} from '../ui/components.js';
import { allInteractions, contacts as allContacts, inboxContacts, lastInteractionMap, reminders as allReminders } from '../selectors.js';
import { contactStatus, daysOverdue, daysSinceTouch, isDormantImport, shouldNudge } from '../lib/logic/status.js';
import { followUpSuggestions } from '../lib/logic/suggestions.js';
import { daysUntilBirthday, formatDate, timeAgo, todayYmd } from '../lib/dates.js';
import { completeReminder, resolvePlanned, saveInteraction } from '../lib/api.js';
import { INTERACTION_TYPES, labelOf } from '../lib/labels.js';
import { openContact, push } from '../ui/nav.js';

on('today.inbox', () => push({ kind: 'inbox' }));
import { SyncBadge } from '../ui/sync-badge.js';

/** interaction id -> { open, summary, notes } for the "How did it go?" cards. */
const debriefs = new Map();

function debriefOf(interaction) {
  if (!debriefs.has(interaction.id)) {
    debriefs.set(interaction.id, { open: false, summary: interaction.summary ?? '', notes: '' });
  }
  return debriefs.get(interaction.id);
}

function interactionById(id) {
  return allInteractions().find((i) => i.id === id);
}

on('today.open', (_e, _el, id) => openContact(id));
on('today.log', (_e, _el, contactId) => push({ kind: 'log', contactId }));
on('today.prepare', (_e, _el, id) => push({ kind: 'prepare', id }));
on('today.done', async (_e, _el, id) => {
  const r = allReminders().find((x) => x.id === id);
  if (r) await completeReminder(r);
});
on('today.closeReply', async (_e, _el, id) => {
  const interaction = interactionById(id);
  if (interaction) await saveInteraction({ ...interaction, needs_reply: false }, false);
});
on('today.debriefOpen', (_e, _el, id, open) => {
  const interaction = interactionById(id);
  if (!interaction) return;
  debriefOf(interaction).open = open;
  render();
});
on('today.debriefField', (_e, el, id, field) => {
  const interaction = interactionById(id);
  if (interaction) debriefOf(interaction)[field] = el.value;
});
on('today.debriefSave', async (_e, _el, id) => {
  const interaction = interactionById(id);
  if (!interaction) return;
  const state = debriefOf(interaction);
  await resolvePlanned(interaction, {
    happened: true,
    summary: state.summary.trim() || null,
    notes: state.notes.trim() || null,
  });
  debriefs.delete(id);
});
on('today.debriefSkip', async (_e, _el, id) => {
  const interaction = interactionById(id);
  if (!interaction) return;
  await resolvePlanned(interaction, { happened: false });
  debriefs.delete(id);
});

export function TodayScreen() {
  const contacts = allContacts();
  const lastMap = lastInteractionMap();
  const reminders = allReminders();
  const interactions = allInteractions();
  const today = todayYmd();

  const living = contacts.filter((c) => !c.deceased);

  const overdue = living
    .map((c) => ({
      contact: c,
      days: daysOverdue(c, lastMap.get(c.id)?.date ?? null),
      status: contactStatus(c, lastMap.get(c.id)?.date ?? null),
    }))
    .filter((x) => shouldNudge(x.contact, lastMap.get(x.contact.id)?.date ?? null))
    .sort((a, b) => b.days - a.days);

  const birthdays = contacts
    .map((c) => ({ contact: c, days: c.birthday ? daysUntilBirthday(c.birthday) : null }))
    .filter((x) => x.days != null && x.days <= 7)
    .sort((a, b) => a.days - b.days);

  // Anniversaries of the day you met — a gentle memory trigger.
  const metAnniversaries = living
    .map((c) => ({ contact: c, days: c.met_date ? daysUntilBirthday(c.met_date) : null }))
    .filter((x) => x.days === 0)
    .filter((x) => {
      const year = Number(x.contact.met_date.slice(0, 4));
      return year > 1900 && new Date().getFullYear() > year;
    });

  const remembrances = contacts
    .filter((c) => c.deceased)
    .map((c) => ({
      contact: c,
      days: c.deceased_date
        ? daysUntilBirthday(c.deceased_date)
        : c.birthday
          ? daysUntilBirthday(c.birthday)
          : null,
      kind: c.deceased_date ? 'anniversary' : 'birthday',
    }))
    .filter((x) => x.days === 0);

  // Reminders attached to someone who has died stay on their profile, where
  // they can be read or removed — but they never resurface as a task here.
  const dueReminders = reminders.filter((r) => {
    if (r.done || r.due_date > today) return false;
    if (!r.contact_id) return true;
    const contact = contacts.find((c) => c.id === r.contact_id);
    // No contact means it was deleted: an orphan, not a task.
    return contact != null && !contact.deceased;
  });

  // Planned meetings whose time has come and gone: ask how it went, so they
  // become real history instead of silently disappearing. Never for someone who
  // has died: no debrief, no "Prepare" for them.
  const now = new Date().toISOString();
  const toDebrief = interactions
    .filter((i) => i.planned && i.date < now)
    .map((i) => ({ interaction: i, contact: living.find((c) => c.id === i.contact_id) }))
    .filter((x) => x.contact != null);

  const awaitingReply = interactions
    .filter((i) => i.needs_reply && !i.planned)
    .map((i) => ({ interaction: i, contact: living.find((c) => c.id === i.contact_id) }))
    .filter((x) => x.contact);

  const upcoming = interactions
    .filter((i) => i.planned && i.date >= new Date().toISOString())
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, 5)
    .map((i) => ({ interaction: i, contact: living.find((c) => c.id === i.contact_id) }))
    .filter((x) => x.contact);

  // Rotating active question: a stable daily pick among people not seen recently.
  const questionContact = (() => {
    const candidates = living.filter((c) => {
      const last = lastMap.get(c.id)?.date ?? null;
      return !isDormantImport(c, last) && daysSinceTouch(c, last) > 30;
    });
    if (candidates.length === 0) return null;
    let hash = 0;
    for (const ch of today) hash = (hash * 31 + ch.charCodeAt(0)) | 0;
    return candidates[Math.abs(hash) % candidates.length];
  })();

  const livingBirthdays = birthdays.filter((b) => !b.contact.deceased);
  const contactById = (id) => contacts.find((c) => c.id === id);
  const nothingToDo =
    dueReminders.length === 0 &&
    toDebrief.length === 0 &&
    livingBirthdays.length === 0 &&
    overdue.length === 0 &&
    awaitingReply.length === 0 &&
    upcoming.length === 0;


  return html`<div>
    <header class="mb-5 flex items-start justify-between px-0.5 lg:mb-7">
      <div>
        <h1 class="text-xl font-semibold tracking-tight lg:text-2xl">Today</h1>
        <p class="text-xs text-muted">${formatDate(new Date().toISOString())}</p>
      </div>
      <div class="lg:hidden">${SyncBadge()}</div>
    </header>

    ${inboxContacts().length
      ? html`<button type="button" ${onClick('today.inbox')} class="mb-5 flex w-full items-center gap-3 rounded-xl border border-line bg-surface px-3.5 py-3 text-left transition-colors active:bg-soft lg:max-w-xl lg:hover:bg-soft/60">
          ${Icon('inbox', { size: 18 })}
          <span class="min-w-0 flex-1">
            <span class="block text-sm font-medium">${inboxContacts().length} ${inboxContacts().length === 1 ? 'person' : 'people'} waiting in your Inbox</span>
            <span class="block text-2xs text-muted">Sort a few whenever you have a minute — no rush.</span>
          </span>
          ${Icon('chevron-right', { size: 16, className: 'text-muted' })}
        </button>`
      : ''}

    ${contacts.length === 0 &&
    EmptyState({
      title: 'Nothing here yet',
      hint: 'Add someone from the People tab — Racine will start suggesting who to reach out to.',
    })}

    ${contacts.length > 0 &&
    nothingToDo &&
    EmptyState({ title: 'You are all caught up', hint: 'Nothing needs your attention today.' })}

    <div class="masonry">

    ${dueReminders.length > 0 &&
    Section(
      { title: 'Due' },
      html`<div class="space-y-1.5">
        ${dueReminders.map((r) => {
          const contact = contactById(r.contact_id);
          return Card(
            {},
            html`<div class="flex items-start gap-3">
              <div class="min-w-0 flex-1">
                <div class="text-sm">${r.title}</div>
                <div class="mt-0.5 text-2xs text-muted">
                  ${r.kind === 'promise' ? 'Promise' : r.kind === 'ritual' ? 'Ritual' : 'Reminder'}${contact
                    ? ` · ${contactDisplayName(contact)}`
                    : ''} · ${formatDate(r.due_date)}
                </div>
              </div>
              ${contact &&
              html`<button type="button" ${onClick('today.open', contact.id)} class="text-2xs text-muted">Open</button>`}
              <button type="button" ${onClick('today.done', r.id)} class="rounded-md border border-line px-2.5 py-1 text-2xs">Done</button>
            </div>`,
          );
        })}
      </div>`,
    )}

    ${toDebrief.length > 0 &&
    Section(
      { title: 'How did it go?' },
      html`<div class="space-y-1.5">
        ${toDebrief.map(({ interaction, contact }) => DebriefCard(interaction, contact))}
      </div>`,
    )}

    ${remembrances.length > 0 &&
    Section(
      { title: 'Remembering' },
      html`<div class="space-y-1.5">
        ${remembrances.map(({ contact, kind }) =>
          Card(
            { click: onClick('today.open', contact.id) },
            html`<div class="flex items-center gap-3">
              ${Avatar(contact, 'sm')}
              <div class="min-w-0 flex-1">
                <div class="truncate text-sm">${contactDisplayName(contact)}</div>
                <div class="text-2xs text-muted">
                  ${kind === 'anniversary' ? 'Anniversary of their passing' : 'Their birthday — a day to remember them'}
                </div>
              </div>
            </div>`,
          ),
        )}
      </div>`,
    )}

    ${livingBirthdays.length > 0 &&
    Section(
      { title: 'Birthdays' },
      html`<div class="space-y-1.5">
        ${livingBirthdays.map(({ contact, days }) =>
          Card(
            { click: onClick('today.open', contact.id) },
            html`<div class="flex items-center gap-3">
              ${Avatar(contact, 'sm')}
              <div class="min-w-0 flex-1">
                <div class="truncate text-sm">${contactDisplayName(contact)}</div>
                <div class="text-2xs text-muted">
                  ${days === 0 ? 'Today' : days === 1 ? 'Tomorrow' : `In ${days} days`}
                </div>
              </div>
            </div>`,
          ),
        )}
      </div>`,
    )}

    ${metAnniversaries.length > 0 &&
    Section(
      { title: 'You met on this day' },
      html`<div class="space-y-1.5">
        ${metAnniversaries.map(({ contact }) =>
          Card(
            { click: onClick('today.open', contact.id) },
            html`<div class="flex items-center gap-3">
              ${Avatar(contact, 'sm')}
              <div class="min-w-0 flex-1">
                <div class="truncate text-sm">${contactDisplayName(contact)}</div>
                <div class="text-2xs text-muted">
                  ${new Date().getFullYear() - Number(contact.met_date.slice(0, 4))} years since you met${contact.met_place
                    ? ` at ${contact.met_place}`
                    : ''}
                </div>
              </div>
            </div>`,
          ),
        )}
      </div>`,
    )}

    ${overdue.length > 0 &&
    Section(
      { title: 'Reach out' },
      html`<div class="space-y-1.5">
        ${overdue.slice(0, 8).map(({ contact, days, status }) => {
          const suggestion = followUpSuggestions(contact, lastMap.get(contact.id) ?? null)[0];
          return Card(
            { click: onClick('today.open', contact.id) },
            html`<div class="flex items-start gap-3">
              ${Avatar(contact, 'sm')}
              <div class="min-w-0 flex-1">
                <div class="flex items-center gap-1.5">
                  ${StatusDot(status)}
                  <span class="truncate text-sm">${contactDisplayName(contact)}</span>
                </div>
                <div class="text-2xs text-muted">${days} days past your usual rhythm</div>
                ${suggestion &&
                html`<div class="mt-1.5 rounded-md bg-soft px-2 py-1.5 text-2xs leading-relaxed text-muted">${suggestion.reason}</div>`}
              </div>
              <button type="button" ${onClick('today.log', contact.id)} class="rounded-md border border-line px-2.5 py-1 text-2xs">Log</button>
            </div>`,
          );
        })}
      </div>`,
    )}

    ${awaitingReply.length > 0 &&
    Section(
      { title: 'Awaiting their reply' },
      html`<div class="space-y-1.5">
        ${awaitingReply.map(({ interaction, contact }) =>
          Card(
            { click: onClick('today.open', contact.id) },
            html`<div class="flex items-center gap-3">
              ${Avatar(contact, 'sm')}
              <div class="min-w-0 flex-1">
                <div class="truncate text-sm">${contactDisplayName(contact)}</div>
                <div class="text-2xs text-muted">No reply since ${timeAgo(interaction.date)}</div>
              </div>
              <button type="button" ${onClick('today.closeReply', interaction.id)} class="text-2xs text-muted">Close</button>
            </div>`,
          ),
        )}
      </div>`,
    )}

    ${upcoming.length > 0 &&
    Section(
      { title: 'Coming up' },
      html`<div class="space-y-1.5">
        ${upcoming.map(({ interaction, contact }) =>
          Card(
            { click: onClick('today.prepare', contact.id) },
            html`<div class="flex items-center gap-3">
              ${Avatar(contact, 'sm')}
              <div class="min-w-0 flex-1">
                <div class="truncate text-sm">${contactDisplayName(contact)}</div>
                <div class="text-2xs text-muted">
                  ${formatDate(interaction.date)}${interaction.summary ? ` · ${interaction.summary}` : ''}
                </div>
              </div>
              <span class="text-2xs text-muted">Prepare</span>
            </div>`,
          ),
        )}
      </div>`,
    )}

    ${questionContact &&
    Section(
      { title: 'Quick question' },
      Card(
        {},
        html`<div class="text-sm">
            Have you seen ${contactDisplayName(questionContact)} recently? Anything new to note?
          </div>
          <div class="mt-3 flex gap-2">
            <button type="button" ${onClick('today.log', questionContact.id)} class="rounded-md bg-ink px-3 py-1.5 text-2xs font-medium text-page">Log it</button>
            <button type="button" ${onClick('today.open', questionContact.id)} class="rounded-md border border-line px-3 py-1.5 text-2xs">Open profile</button>
          </div>`,
      ),
    )}
    </div>
  </div>`;
}

/** One past planned meeting: note how it went, or drop it if it never happened. */
function DebriefCard(interaction, contact) {
  const state = debriefOf(interaction);
  const id = interaction.id;

  return Card(
    {},
    html`<div class="flex items-start gap-3">
        ${Avatar(contact, 'sm')}
        <div class="min-w-0 flex-1">
          <div class="truncate text-sm">
            ${labelOf(INTERACTION_TYPES, interaction.type)} with ${contactDisplayName(contact)}
          </div>
          <div class="text-2xs text-muted">
            Planned for ${formatDate(interaction.date)}${interaction.summary ? ` · ${interaction.summary}` : ''}
          </div>
        </div>
      </div>

      ${state.open
        ? html`<div class="mt-3 space-y-2">
            <input class="${inputCls}" data-key="debrief-summary-${id}" placeholder="What did you talk about?" value="${state.summary}" ${onInput('today.debriefField', id, 'summary')}>
            <textarea class="${inputCls} min-h-16" data-key="debrief-notes-${id}" placeholder="Anything to remember — promises become reminders from the log screen" ${onInput('today.debriefField', id, 'notes')}>${state.notes}</textarea>
            <div class="flex gap-2">
              <button type="button" ${onClick('today.debriefSave', id)} class="rounded-md bg-ink px-3 py-1.5 text-2xs font-medium text-page">Save to their timeline</button>
              <button type="button" ${onClick('today.debriefOpen', id, false)} class="rounded-md border border-line px-3 py-1.5 text-2xs">Cancel</button>
            </div>
          </div>`
        : html`<div class="mt-3 flex gap-2">
            <button type="button" ${onClick('today.debriefOpen', id, true)} class="rounded-md bg-ink px-3 py-1.5 text-2xs font-medium text-page">It happened</button>
            <button type="button" ${onClick('today.debriefSkip', id)} class="rounded-md border border-line px-3 py-1.5 text-2xs">Didn't happen</button>
          </div>`}`,
  );
}
