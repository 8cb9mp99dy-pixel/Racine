import { useMemo, useState } from 'react';
import {
  Avatar,
  Card,
  EmptyState,
  Section,
  StatusDot,
  contactDisplayName,
  inputCls,
} from '../../components/ui';
import { useContacts, useLastInteractionMap, useReminders, useAllInteractions } from '../../lib/hooks';
import {
  contactStatus,
  daysOverdue,
  daysSinceTouch,
  isDormantImport,
  shouldNudge,
} from '../../lib/logic/status';
import { followUpSuggestions } from '../../lib/logic/suggestions';
import { daysUntilBirthday, formatDate, timeAgo, todayYmd } from '../../lib/dates';
import { completeReminder, resolvePlanned, saveInteraction } from '../../lib/api';
import { INTERACTION_TYPES, labelOf } from '../../lib/labels';
import { useNav } from '../../lib/nav';
import { SyncBadge } from '../review/SyncBadge';
import type { ContactRow, InteractionRow } from '../../lib/db';

export function TodayScreen() {
  const contacts = useContacts();
  const lastMap = useLastInteractionMap();
  const reminders = useReminders();
  const interactions = useAllInteractions();
  const { openContact, push } = useNav();
  const today = todayYmd();

  const living = useMemo(() => contacts.filter((c) => !c.deceased), [contacts]);

  const overdue = useMemo(
    () =>
      living
        .map((c) => ({
          contact: c,
          days: daysOverdue(c, lastMap.get(c.id)?.date ?? null),
          status: contactStatus(c, lastMap.get(c.id)?.date ?? null),
        }))
        .filter((x) => shouldNudge(x.contact, lastMap.get(x.contact.id)?.date ?? null))
        .sort((a, b) => b.days - a.days),
    [living, lastMap],
  );

  const birthdays = useMemo(
    () =>
      contacts
        .map((c) => ({ contact: c, days: c.birthday ? daysUntilBirthday(c.birthday) : null }))
        .filter((x): x is { contact: ContactRow; days: number } => x.days != null && x.days <= 7)
        .sort((a, b) => a.days - b.days),
    [contacts],
  );

  // Anniversaries of the day you met — a gentle memory trigger.
  const metAnniversaries = useMemo(
    () =>
      living
        .map((c) => ({ contact: c, days: c.met_date ? daysUntilBirthday(c.met_date) : null }))
        .filter((x): x is { contact: ContactRow; days: number } => x.days === 0)
        .filter((x) => {
          const year = Number(x.contact.met_date!.slice(0, 4));
          return year > 1900 && new Date().getFullYear() > year;
        }),
    [living],
  );

  const remembrances = useMemo(
    () =>
      contacts
        .filter((c) => c.deceased)
        .map((c) => ({
          contact: c,
          days: c.deceased_date
            ? daysUntilBirthday(c.deceased_date)
            : c.birthday
              ? daysUntilBirthday(c.birthday)
              : null,
          kind: c.deceased_date ? ('anniversary' as const) : ('birthday' as const),
        }))
        .filter((x): x is { contact: ContactRow; days: number; kind: 'anniversary' | 'birthday' } =>
          x.days === 0,
        ),
    [contacts],
  );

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
  // become real history instead of silently disappearing.
  const toDebrief = useMemo(() => {
    const now = new Date().toISOString();
    return interactions
      .filter((i) => i.planned && i.date < now)
      .map((i) => ({ interaction: i, contact: contacts.find((c) => c.id === i.contact_id) }))
      .filter((x): x is { interaction: typeof x.interaction; contact: ContactRow } => x.contact != null);
  }, [interactions, contacts]);

  const awaitingReply = useMemo(
    () =>
      interactions
        .filter((i) => i.needs_reply && !i.planned)
        .map((i) => ({ interaction: i, contact: living.find((c) => c.id === i.contact_id) }))
        .filter((x) => x.contact),
    [interactions, living],
  );

  const upcoming = useMemo(
    () =>
      interactions
        .filter((i) => i.planned && i.date >= new Date().toISOString())
        .sort((a, b) => a.date.localeCompare(b.date))
        .slice(0, 5)
        .map((i) => ({ interaction: i, contact: contacts.find((c) => c.id === i.contact_id) }))
        .filter((x) => x.contact),
    [interactions, contacts],
  );

  // Rotating active question: a stable daily pick among people not seen recently.
  const questionContact = useMemo(() => {
    const candidates = living.filter((c) => {
      const last = lastMap.get(c.id)?.date ?? null;
      return !isDormantImport(c, last) && daysSinceTouch(c, last) > 30;
    });
    if (candidates.length === 0) return null;
    let hash = 0;
    for (const ch of today) hash = (hash * 31 + ch.charCodeAt(0)) | 0;
    return candidates[Math.abs(hash) % candidates.length];
  }, [living, lastMap, today]);

  const contactById = (id: string | null) => contacts.find((c) => c.id === id);
  const nothingToDo =
    dueReminders.length === 0 &&
    toDebrief.length === 0 &&
    birthdays.length === 0 &&
    overdue.length === 0 &&
    awaitingReply.length === 0 &&
    upcoming.length === 0;

  return (
    <div>
      <header className="mb-5 flex items-start justify-between px-0.5 lg:mb-7">
        <div>
          <h1 className="text-xl font-semibold tracking-tight lg:text-2xl">Today</h1>
          <p className="text-xs text-muted">{formatDate(new Date().toISOString())}</p>
        </div>
        <div className="lg:hidden">
          <SyncBadge />
        </div>
      </header>

      <div className="masonry">

      {contacts.length === 0 && (
        <EmptyState
          title="Nothing here yet"
          hint="Add someone from the People tab — Racine will start suggesting who to reach out to."
        />
      )}

      {contacts.length > 0 && nothingToDo && (
        <EmptyState title="You are all caught up" hint="Nothing needs your attention today." />
      )}

      {dueReminders.length > 0 && (
        <Section title="Due">
          <div className="space-y-1.5">
            {dueReminders.map((r) => {
              const contact = contactById(r.contact_id);
              return (
                <Card key={r.id}>
                  <div className="flex items-start gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="text-sm">{r.title}</div>
                      <div className="mt-0.5 text-2xs text-muted">
                        {r.kind === 'promise'
                          ? 'Promise'
                          : r.kind === 'ritual'
                            ? 'Ritual'
                            : 'Reminder'}
                        {contact ? ` · ${contactDisplayName(contact)}` : ''} · {formatDate(r.due_date)}
                      </div>
                    </div>
                    {contact && (
                      <button
                        type="button"
                        onClick={() => openContact(contact.id)}
                        className="text-2xs text-muted"
                      >
                        Open
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void completeReminder(r)}
                      className="rounded-md border border-line px-2.5 py-1 text-2xs"
                    >
                      Done
                    </button>
                  </div>
                </Card>
              );
            })}
          </div>
        </Section>
      )}

      {toDebrief.length > 0 && (
        <Section title="How did it go?">
          <div className="space-y-1.5">
            {toDebrief.map(({ interaction, contact }) => (
              <DebriefCard key={interaction.id} interaction={interaction} contact={contact} />
            ))}
          </div>
        </Section>
      )}

      {remembrances.length > 0 && (
        <Section title="Remembering">
          <div className="space-y-1.5">
            {remembrances.map(({ contact, kind }) => (
              <Card key={contact.id} onClick={() => openContact(contact.id)}>
                <div className="flex items-center gap-3">
                  <Avatar contact={contact} size="sm" />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm">{contactDisplayName(contact)}</div>
                    <div className="text-2xs text-muted">
                      {kind === 'anniversary'
                        ? 'Anniversary of their passing'
                        : 'Their birthday — a day to remember them'}
                    </div>
                  </div>
                </div>
              </Card>
            ))}
          </div>
        </Section>
      )}

      {birthdays.filter((b) => !b.contact.deceased).length > 0 && (
        <Section title="Birthdays">
          <div className="space-y-1.5">
            {birthdays
              .filter((b) => !b.contact.deceased)
              .map(({ contact, days }) => (
                <Card key={contact.id} onClick={() => openContact(contact.id)}>
                  <div className="flex items-center gap-3">
                    <Avatar contact={contact} size="sm" />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm">{contactDisplayName(contact)}</div>
                      <div className="text-2xs text-muted">
                        {days === 0 ? 'Today' : days === 1 ? 'Tomorrow' : `In ${days} days`}
                      </div>
                    </div>
                  </div>
                </Card>
              ))}
          </div>
        </Section>
      )}

      {metAnniversaries.length > 0 && (
        <Section title="You met on this day">
          <div className="space-y-1.5">
            {metAnniversaries.map(({ contact }) => (
              <Card key={contact.id} onClick={() => openContact(contact.id)}>
                <div className="flex items-center gap-3">
                  <Avatar contact={contact} size="sm" />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm">{contactDisplayName(contact)}</div>
                    <div className="text-2xs text-muted">
                      {new Date().getFullYear() - Number(contact.met_date!.slice(0, 4))} years since
                      you met
                      {contact.met_place ? ` at ${contact.met_place}` : ''}
                    </div>
                  </div>
                </div>
              </Card>
            ))}
          </div>
        </Section>
      )}

      {overdue.length > 0 && (
        <Section title="Reach out">
          <div className="space-y-1.5">
            {overdue.slice(0, 8).map(({ contact, days, status }) => {
              const suggestion = followUpSuggestions(contact, lastMap.get(contact.id) ?? null)[0];
              return (
                <Card key={contact.id} onClick={() => openContact(contact.id)}>
                  <div className="flex items-start gap-3">
                    <Avatar contact={contact} size="sm" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <StatusDot status={status} />
                        <span className="truncate text-sm">{contactDisplayName(contact)}</span>
                      </div>
                      <div className="text-2xs text-muted">
                        {days} days past your usual rhythm
                      </div>
                      {suggestion && (
                        <div className="mt-1.5 rounded-md bg-soft px-2 py-1.5 text-2xs leading-relaxed text-muted">
                          {suggestion.reason}
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        push({ kind: 'log', contactId: contact.id });
                      }}
                      className="rounded-md border border-line px-2.5 py-1 text-2xs"
                    >
                      Log
                    </button>
                  </div>
                </Card>
              );
            })}
          </div>
        </Section>
      )}

      {awaitingReply.length > 0 && (
        <Section title="Awaiting their reply">
          <div className="space-y-1.5">
            {awaitingReply.map(({ interaction, contact }) => (
              <Card key={interaction.id} onClick={() => openContact(contact!.id)}>
                <div className="flex items-center gap-3">
                  <Avatar contact={contact!} size="sm" />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm">{contactDisplayName(contact!)}</div>
                    <div className="text-2xs text-muted">
                      No reply since {timeAgo(interaction.date)}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      void saveInteraction({ ...interaction, needs_reply: false }, false);
                    }}
                    className="text-2xs text-muted"
                  >
                    Close
                  </button>
                </div>
              </Card>
            ))}
          </div>
        </Section>
      )}

      {upcoming.length > 0 && (
        <Section title="Coming up">
          <div className="space-y-1.5">
            {upcoming.map(({ interaction, contact }) => (
              <Card key={interaction.id} onClick={() => push({ kind: 'prepare', id: contact!.id })}>
                <div className="flex items-center gap-3">
                  <Avatar contact={contact!} size="sm" />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm">{contactDisplayName(contact!)}</div>
                    <div className="text-2xs text-muted">
                      {formatDate(interaction.date)}
                      {interaction.summary ? ` · ${interaction.summary}` : ''}
                    </div>
                  </div>
                  <span className="text-2xs text-muted">Prepare</span>
                </div>
              </Card>
            ))}
          </div>
        </Section>
      )}

      {questionContact && (
        <Section title="Quick question">
          <Card>
            <div className="text-sm">
              Have you seen {contactDisplayName(questionContact)} recently? Anything new to note?
            </div>
            <div className="mt-3 flex gap-2">
              <button
                type="button"
                onClick={() => push({ kind: 'log', contactId: questionContact.id })}
                className="rounded-md bg-ink px-3 py-1.5 text-2xs font-medium text-page"
              >
                Log it
              </button>
              <button
                type="button"
                onClick={() => openContact(questionContact.id)}
                className="rounded-md border border-line px-3 py-1.5 text-2xs"
              >
                Open profile
              </button>
            </div>
          </Card>
        </Section>
      )}
      </div>
    </div>
  );
}

/** One past planned meeting: note how it went, or drop it if it never happened. */
function DebriefCard(props: { interaction: InteractionRow; contact: ContactRow }) {
  const { interaction, contact } = props;
  const [open, setOpen] = useState(false);
  const [summary, setSummary] = useState(interaction.summary ?? '');
  const [notes, setNotes] = useState('');

  return (
    <Card>
      <div className="flex items-start gap-3">
        <Avatar contact={contact} size="sm" />
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm">
            {labelOf(INTERACTION_TYPES, interaction.type)} with {contactDisplayName(contact)}
          </div>
          <div className="text-2xs text-muted">
            Planned for {formatDate(interaction.date)}
            {interaction.summary ? ` · ${interaction.summary}` : ''}
          </div>
        </div>
      </div>

      {open ? (
        <div className="mt-3 space-y-2">
          <input
            className={inputCls}
            placeholder="What did you talk about?"
            value={summary}
            onChange={(e) => setSummary(e.target.value)}
          />
          <textarea
            className={`${inputCls} min-h-16`}
            placeholder="Anything to remember — promises become reminders from the log screen"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() =>
                void resolvePlanned(interaction, {
                  happened: true,
                  summary: summary.trim() || null,
                  notes: notes.trim() || null,
                })
              }
              className="rounded-md bg-ink px-3 py-1.5 text-2xs font-medium text-page"
            >
              Save to their timeline
            </button>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="rounded-md border border-line px-3 py-1.5 text-2xs"
            >
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <div className="mt-3 flex gap-2">
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="rounded-md bg-ink px-3 py-1.5 text-2xs font-medium text-page"
          >
            It happened
          </button>
          <button
            type="button"
            onClick={() => void resolvePlanned(interaction, { happened: false })}
            className="rounded-md border border-line px-3 py-1.5 text-2xs"
          >
            Didn't happen
          </button>
        </div>
      )}
    </Card>
  );
}
