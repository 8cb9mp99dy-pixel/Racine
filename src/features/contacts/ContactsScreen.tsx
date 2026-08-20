import { useMemo, useState } from 'react';
import type { Circle, ContactRow } from '../../lib/db';
import { Avatar, Chip, EmptyState, StatusDot, contactDisplayName, inputCls } from '../../components/ui';
import { useAllInteractions, useContacts, useLastInteractionMap, useProfile } from '../../lib/hooks';
import { contactStatus, type ContactStatus } from '../../lib/logic/status';
import { searchContacts } from '../../lib/logic/search';
import { warmthScore } from '../../lib/logic/warmth';
import { timeAgo } from '../../lib/dates';
import { CIRCLES } from '../../lib/labels';
import { useNav } from '../../lib/nav';
import { Icon } from '../../components/Icon';

const STATUSES: [ContactStatus, string][] = [
  ['active', 'Active'],
  ['drifting', 'Drifting'],
  ['lost', 'Lost touch'],
  ['memory', 'In memory'],
];

type Sort = 'name' | 'recent' | 'warmth';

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
  const [sort, setSort] = useState<Sort>('name');

  const interactionsByContact = useMemo(() => {
    const map = new Map<string, typeof interactions>();
    for (const i of interactions) {
      const list = map.get(i.contact_id) ?? [];
      list.push(i);
      map.set(i.contact_id, list);
    }
    return map;
  }, [interactions]);

  const warmthOf = useMemo(() => {
    const map = new Map<string, number>();
    for (const c of contacts) {
      map.set(c.id, warmthScore(c, interactionsByContact.get(c.id) ?? [], profile.interests));
    }
    return map;
  }, [contacts, interactionsByContact, profile.interests]);

  const visible: ContactRow[] = useMemo(() => {
    let list = contacts;
    const searching = query.trim().length > 0;
    if (searching) {
      const results = searchContacts(contacts, interactionsByContact, query);
      const byId = new Map(contacts.map((c) => [c.id, c]));
      list = results.map((r) => byId.get(r.contactId)!).filter(Boolean);
    }
    if (circle) list = list.filter((c) => c.circle === circle);
    if (status) list = list.filter((c) => contactStatus(c, lastMap.get(c.id)?.date ?? null) === status);
    if (meetAgain) list = list.filter((c) => c.to_meet_again);

    // Search already ranks by relevance; explicit sorts override it.
    if (!searching || sort !== 'name') {
      list = [...list];
      if (sort === 'warmth') list.sort((a, b) => (warmthOf.get(b.id) ?? 0) - (warmthOf.get(a.id) ?? 0));
      else if (sort === 'recent') {
        list.sort((a, b) =>
          (lastMap.get(b.id)?.date ?? '').localeCompare(lastMap.get(a.id)?.date ?? ''),
        );
      } else if (!searching) list.sort((a, b) => a.first_name.localeCompare(b.first_name));
    }
    return list;
  }, [contacts, query, circle, status, meetAgain, sort, interactionsByContact, lastMap, warmthOf]);

  return (
    <div>
      <header className="mb-3 flex items-center justify-between px-0.5 lg:mb-5">
        <h1 className="text-xl font-semibold tracking-tight lg:text-2xl">People</h1>
        <span className="text-xs text-muted">{contacts.length}</span>
      </header>

      <div className="relative mb-2.5 lg:max-w-xl">
        <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted">
          <Icon name="search" size={16} />
        </span>
        <input
          className={`${inputCls} pl-9`}
          placeholder="Search names, jobs, cities, notes…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>

      <div className="no-scrollbar mb-4 flex gap-1.5 overflow-x-auto pb-1">
        {CIRCLES.map(([id, label]) => (
          <Chip
            key={id}
            label={label}
            active={circle === id}
            onClick={() => setCircle(circle === id ? null : id)}
          />
        ))}
        {STATUSES.map(([id, label]) => (
          <Chip
            key={id}
            label={label}
            active={status === id}
            onClick={() => setStatus(status === id ? null : id)}
          />
        ))}
        <Chip label="Meet again" active={meetAgain} onClick={() => setMeetAgain(!meetAgain)} />
      </div>

      <div className="mb-3 flex items-center justify-between px-0.5 text-2xs text-muted">
        <span>
          {visible.length} {visible.length === 1 ? 'result' : 'results'}
        </span>
        <div className="flex gap-3">
          {(
            [
              ['name', 'Name'],
              ['recent', 'Recent'],
              ['warmth', 'Warmth'],
            ] as [Sort, string][]
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setSort(id)}
              className={sort === id ? 'font-medium text-ink' : ''}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {visible.length === 0 ? (
        <EmptyState
          title={contacts.length === 0 ? 'No one yet' : 'No match'}
          hint={
            contacts.length === 0
              ? 'Tap the plus button to add your first person — it takes twenty seconds.'
              : 'Try different words, or clear the filters.'
          }
        />
      ) : (
        <div className="divide-y divide-line overflow-hidden rounded-xl border border-line lg:grid lg:grid-cols-2 lg:gap-2 lg:divide-y-0 lg:rounded-none lg:border-0 xl:grid-cols-3">
          {visible.map((contact) => {
            const last = lastMap.get(contact.id) ?? null;
            const st = contactStatus(contact, last?.date ?? null);
            const warmth = warmthOf.get(contact.id) ?? 0;
            const subtitle =
              [contact.job, contact.city].filter(Boolean).join(' · ') || contact.met_context || '';
            return (
              <button
                key={contact.id}
                type="button"
                onClick={() => openContact(contact.id)}
                className="flex w-full items-center gap-3 bg-surface px-3 py-2.5 text-left transition-colors active:bg-soft lg:rounded-xl lg:border lg:border-line lg:py-3 lg:hover:bg-soft/60"
              >
                <Avatar contact={contact} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <StatusDot status={st} />
                    <span className="truncate text-sm">{contactDisplayName(contact)}</span>
                    {contact.to_meet_again && (
                      <Icon name="star" size={12} className="shrink-0 text-muted" />
                    )}
                  </div>
                  {subtitle && <div className="truncate text-2xs text-muted">{subtitle}</div>}
                  <div className="text-2xs text-muted opacity-70">
                    {contact.deceased
                      ? 'In memory'
                      : last
                        ? `Last touch ${timeAgo(last.date)}`
                        : 'No interaction yet'}
                  </div>
                </div>
                {!contact.deceased && (
                  <div className="w-10 shrink-0">
                    <div className="h-1 w-full overflow-hidden rounded-full bg-line">
                      <div className="h-full rounded-full bg-ink" style={{ width: `${warmth}%` }} />
                    </div>
                    <div className="mt-1 text-right text-2xs tabular-nums text-muted">{warmth}</div>
                  </div>
                )}
              </button>
            );
          })}
        </div>
      )}

      <button
        type="button"
        onClick={() => push({ kind: 'capture' })}
        className="fixed bottom-20 right-4 z-30 flex h-12 w-12 items-center justify-center rounded-full bg-ink text-page shadow-lg lg:hidden"
        style={{ marginBottom: 'env(safe-area-inset-bottom)' }}
        aria-label="Add person"
      >
        <Icon name="plus" size={22} strokeWidth={1.8} />
      </button>
    </div>
  );
}
