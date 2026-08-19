import { useMemo } from 'react';
import { Avatar, Card, EmptyState, Section, StatusDot, contactDisplayName } from '../../components/ui';
import { useContacts, useLastInteractionMap, useReminders, useAllInteractions } from '../../lib/hooks';
import { contactStatus, daysOverdue, daysSinceTouch } from '../../lib/logic/status';
import { followUpSuggestions } from '../../lib/logic/suggestions';
import { daysUntilBirthday, formatDate, timeAgo, todayYmd } from '../../lib/dates';
import { completeReminder, saveInteraction } from '../../lib/api';
import { useNav } from '../../lib/nav';
import { SyncBadge } from '../review/SyncBadge';

export function TodayScreen() {
  const contacts = useContacts();
  const lastMap = useLastInteractionMap();
  const reminders = useReminders();
  const interactions = useAllInteractions();
  const { openContact, push } = useNav();
  const today = todayYmd();

  const overdue = useMemo(
    () =>
      contacts
        .map((c) => ({
          contact: c,
          days: daysOverdue(c, lastMap.get(c.id)?.date ?? null),
          status: contactStatus(c, lastMap.get(c.id)?.date ?? null),
        }))
        .filter((x) => x.days > 0)
        .sort((a, b) => b.days - a.days),
    [contacts, lastMap],
  );

  const birthdays = useMemo(
    () =>
      contacts
        .map((c) => ({ contact: c, days: c.birthday ? daysUntilBirthday(c.birthday) : null }))
        .filter((x): x is { contact: (typeof contacts)[number]; days: number } => x.days != null && x.days <= 7)
        .sort((a, b) => a.days - b.days),
    [contacts],
  );

  const dueReminders = reminders.filter((r) => !r.done && r.due_date <= today);

  const awaitingReply = useMemo(
    () =>
      interactions
        .filter((i) => i.needs_reply && !i.planned)
        .map((i) => ({ interaction: i, contact: contacts.find((c) => c.id === i.contact_id) }))
        .filter((x) => x.contact),
    [interactions, contacts],
  );

  const upcoming = useMemo(
    () =>
      interactions
        .filter((i) => i.planned && i.date >= new Date().toISOString().slice(0, 10))
        .sort((a, b) => a.date.localeCompare(b.date))
        .slice(0, 5)
        .map((i) => ({ interaction: i, contact: contacts.find((c) => c.id === i.contact_id) }))
        .filter((x) => x.contact),
    [interactions, contacts],
  );

  // Rotating active question: a stable daily pick among contacts not seen recently.
  const questionContact = useMemo(() => {
    const candidates = contacts.filter((c) => daysSinceTouch(c, lastMap.get(c.id)?.date ?? null) > 30);
    if (candidates.length === 0) return null;
    let hash = 0;
    for (const ch of today) hash = (hash * 31 + ch.charCodeAt(0)) | 0;
    return candidates[Math.abs(hash) % candidates.length];
  }, [contacts, lastMap, today]);

  const contactById = (id: string | null) => contacts.find((c) => c.id === id);

  return (
    <div>
      <header className="mb-4 flex items-center justify-between px-1">
        <div>
          <h1 className="text-2xl font-bold">Today</h1>
          <p className="text-sm text-gray-500">{formatDate(new Date().toISOString())}</p>
        </div>
        <SyncBadge />
      </header>

      {contacts.length === 0 && (
        <EmptyState
          icon="🌱"
          title="Welcome to Racine"
          hint="Add your first person from the People tab — Racine will start suggesting who to reach out to."
        />
      )}

      {dueReminders.length > 0 && (
        <Section title="Reminders due">
          <div className="space-y-2">
            {dueReminders.map((r) => {
              const contact = contactById(r.contact_id);
              return (
                <Card key={r.id}>
                  <div className="flex items-center gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-medium">{r.title}</div>
                      <div className="text-xs text-gray-500">
                        {r.kind === 'promise' ? 'Promise · ' : r.kind === 'ritual' ? 'Ritual · ' : ''}
                        {contact ? contactDisplayName(contact) + ' · ' : ''}
                        due {formatDate(r.due_date)}
                      </div>
                    </div>
                    {contact && (
                      <button
                        type="button"
                        onClick={() => openContact(contact.id)}
                        className="text-xs font-medium text-accent-600 dark:text-accent-400"
                      >
                        Open
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void completeReminder(r)}
                      className="rounded-lg bg-emerald-100 px-2.5 py-1.5 text-xs font-semibold text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300"
                    >
                      Done ✓
                    </button>
                  </div>
                </Card>
              );
            })}
          </div>
        </Section>
      )}

      {birthdays.length > 0 && (
        <Section title="Birthdays">
          <div className="space-y-2">
            {birthdays.map(({ contact, days }) => (
              <Card key={contact.id} onClick={() => openContact(contact.id)}>
                <div className="flex items-center gap-3">
                  <Avatar contact={contact} size="sm" />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium">🎂 {contactDisplayName(contact)}</div>
                    <div className="text-xs text-gray-500">
                      {days === 0 ? 'Today!' : days === 1 ? 'Tomorrow' : `In ${days} days`}
                    </div>
                  </div>
                </div>
              </Card>
            ))}
          </div>
        </Section>
      )}

      {overdue.length > 0 && (
        <Section title="Reach out this week">
          <div className="space-y-2">
            {overdue.slice(0, 8).map(({ contact, days, status }) => {
              const suggestion = followUpSuggestions(contact, lastMap.get(contact.id) ?? null)[0];
              return (
                <Card key={contact.id} onClick={() => openContact(contact.id)}>
                  <div className="flex items-start gap-3">
                    <Avatar contact={contact} size="sm" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 text-sm font-medium">
                        <StatusDot status={status} />
                        <span className="truncate">{contactDisplayName(contact)}</span>
                      </div>
                      <div className="text-xs text-gray-500">
                        {days} days past your usual rhythm
                      </div>
                      {suggestion && (
                        <div className="mt-1 rounded-lg bg-gray-50 p-2 text-xs text-gray-600 dark:bg-gray-800 dark:text-gray-300">
                          💡 {suggestion.reason}
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        push({ kind: 'log', contactId: contact.id });
                      }}
                      className="rounded-lg bg-accent-50 px-2.5 py-1.5 text-xs font-semibold text-accent-700 dark:bg-accent-700/20 dark:text-accent-300"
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
          <div className="space-y-2">
            {awaitingReply.map(({ interaction, contact }) => (
              <Card key={interaction.id} onClick={() => openContact(contact!.id)}>
                <div className="flex items-center gap-3">
                  <Avatar contact={contact!} size="sm" />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium">{contactDisplayName(contact!)}</div>
                    <div className="text-xs text-gray-500">
                      No reply since {timeAgo(interaction.date)} — nudge politely or let it go.
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      void saveInteraction({ ...interaction, needs_reply: false }, false);
                    }}
                    className="text-xs font-medium text-gray-400"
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
          <div className="space-y-2">
            {upcoming.map(({ interaction, contact }) => (
              <Card key={interaction.id} onClick={() => push({ kind: 'prepare', id: contact!.id })}>
                <div className="flex items-center gap-3">
                  <Avatar contact={contact!} size="sm" />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium">
                      {interaction.type === 'coffee' ? '☕️' : '📅'} {contactDisplayName(contact!)}
                    </div>
                    <div className="text-xs text-gray-500">
                      {formatDate(interaction.date)}
                      {interaction.summary ? ` · ${interaction.summary}` : ''}
                    </div>
                  </div>
                  <span className="text-xs font-medium text-accent-600 dark:text-accent-400">Prepare →</span>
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
              Have you seen <span className="font-semibold">{contactDisplayName(questionContact)}</span>{' '}
              recently? Anything new to note?
            </div>
            <div className="mt-2 flex gap-2">
              <button
                type="button"
                onClick={() => push({ kind: 'log', contactId: questionContact.id })}
                className="rounded-lg bg-accent-50 px-3 py-1.5 text-xs font-semibold text-accent-700 dark:bg-accent-700/20 dark:text-accent-300"
              >
                Yes, log it
              </button>
              <button
                type="button"
                onClick={() => openContact(questionContact.id)}
                className="rounded-lg bg-gray-100 px-3 py-1.5 text-xs font-medium text-gray-600 dark:bg-gray-800 dark:text-gray-300"
              >
                Open profile
              </button>
            </div>
          </Card>
        </Section>
      )}
    </div>
  );
}
