import { useMemo, useState } from 'react';
import type { Circle, ContactRow } from '../../lib/db';
import { Avatar, Chip, EmptyState, StatusDot, contactDisplayName, inputCls } from '../../components/ui';
import { useAllInteractions, useContacts, useLastInteractionMap, useProfile } from '../../lib/hooks';
import { contactStatus, type ContactStatus } from '../../lib/logic/status';
import { searchContacts } from '../../lib/logic/search';
import { warmthScore } from '../../lib/logic/warmth';
import { timeAgo } from '../../lib/dates';
import { useNav } from '../../lib/nav';

const CIRCLES: { id: Circle; label: string }[] = [
  { id: 'family', label: 'Family' },
  { id: 'friends', label: 'Friends' },
  { id: 'work', label: 'Work' },
  { id: 'acquaintances', label: 'Acquaintances' },
];

const STATUSES: { id: ContactStatus; label: string }[] = [
  { id: 'active', label: 'Active' },
  { id: 'drifting', label: 'Drifting' },
  { id: 'lost', label: 'Lost touch' },
];

export function ContactsScreen() {
  const contacts = useContacts();
  const interactions = useAllInteractions();
  const lastMap = useLastInteractionMap();
  const profile = useProfile();
  const { openContact, push } = useNav();

  const [query, setQuery] = useState('');
  const [circle, setCircle] = useState<Circle | null>(null);
  const [status, setStatus] = useState<ContactStatus | null>(null);
  const [meetAgain, setMeetAgain] = useState(false);

  const interactionsByContact = useMemo(() => {
    const map = new Map<string, typeof interactions>();
    for (const i of interactions) {
      const list = map.get(i.contact_id) ?? [];
      list.push(i);
      map.set(i.contact_id, list);
    }
    return map;
  }, [interactions]);

  const visible: ContactRow[] = useMemo(() => {
    let list = contacts;
    if (query.trim()) {
      const results = searchContacts(contacts, interactionsByContact, query);
      const byId = new Map(contacts.map((c) => [c.id, c]));
      list = results.map((r) => byId.get(r.contactId)!).filter(Boolean);
    }
    if (circle) list = list.filter((c) => c.circle === circle);
    if (status) list = list.filter((c) => contactStatus(c, lastMap.get(c.id)?.date ?? null) === status);
    if (meetAgain) list = list.filter((c) => c.to_meet_again);
    return list;
  }, [contacts, query, circle, status, meetAgain, interactionsByContact, lastMap]);

  return (
    <div>
      <header className="mb-3 flex items-center justify-between px-1">
        <h1 className="text-2xl font-bold">People</h1>
        <span className="text-sm text-gray-500">{contacts.length}</span>
      </header>

      <input
        className={`${inputCls} mb-2`}
        placeholder="Search anything — “fintech Berlin”, “met at the conference”…"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />

      <div className="no-scrollbar mb-3 flex gap-1.5 overflow-x-auto pb-1">
        {CIRCLES.map((c) => (
          <Chip
            key={c.id}
            label={c.label}
            active={circle === c.id}
            onClick={() => setCircle(circle === c.id ? null : c.id)}
          />
        ))}
        {STATUSES.map((s) => (
          <Chip
            key={s.id}
            label={s.label}
            active={status === s.id}
            onClick={() => setStatus(status === s.id ? null : s.id)}
          />
        ))}
        <Chip label="⭐ Meet again" active={meetAgain} onClick={() => setMeetAgain(!meetAgain)} />
      </div>

      {visible.length === 0 ? (
        <EmptyState
          icon="👥"
          title={contacts.length === 0 ? 'No people yet' : 'No match'}
          hint={
            contacts.length === 0
              ? 'Tap + to capture your first contact — it takes 20 seconds.'
              : 'Try different words or clear the filters.'
          }
        />
      ) : (
        <div className="space-y-1.5">
          {visible.map((contact) => {
            const last = lastMap.get(contact.id) ?? null;
            const st = contactStatus(contact, last?.date ?? null);
            const warmth = warmthScore(
              contact,
              interactionsByContact.get(contact.id) ?? [],
              profile.interests,
            );
            const subtitle =
              [contact.job, contact.city].filter(Boolean).join(' · ') ||
              contact.met_context ||
              '';
            return (
              <button
                key={contact.id}
                type="button"
                onClick={() => openContact(contact.id)}
                className="flex w-full items-center gap-3 rounded-xl bg-white p-2.5 text-left shadow-sm ring-1 ring-gray-200/70 active:bg-gray-50 dark:bg-gray-900 dark:ring-gray-800 dark:active:bg-gray-800"
              >
                <Avatar contact={contact} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <StatusDot status={st} />
                    <span className="truncate text-sm font-medium">
                      {contactDisplayName(contact)}
                    </span>
                    {contact.to_meet_again && <span className="text-xs">⭐</span>}
                  </div>
                  {subtitle && <div className="truncate text-xs text-gray-500">{subtitle}</div>}
                  <div className="text-[10px] text-gray-400">
                    {last ? `Last touch ${timeAgo(last.date)}` : 'No interaction logged yet'}
                  </div>
                </div>
                <div className="flex w-10 flex-col items-end gap-1">
                  <span className="text-[10px] font-semibold text-gray-400">{warmth}°</span>
                  <div className="h-1 w-10 overflow-hidden rounded-full bg-gray-100 dark:bg-gray-800">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-sky-400 to-rose-400"
                      style={{ width: `${warmth}%` }}
                    />
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}

      <button
        type="button"
        onClick={() => push({ kind: 'capture' })}
        className="fixed bottom-20 right-4 z-30 flex h-14 w-14 items-center justify-center rounded-full bg-accent-600 text-2xl text-white shadow-lg active:bg-accent-700"
        style={{ marginBottom: 'env(safe-area-inset-bottom)' }}
        aria-label="Add person"
      >
        +
      </button>
    </div>
  );
}
