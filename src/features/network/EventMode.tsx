import { useMemo, useState } from 'react';
import { useContacts, useLastInteractionMap } from '../../lib/hooks';
import { Avatar, Card, EmptyState, PrimaryButton, Section, contactDisplayName, inputCls } from '../../components/ui';
import { blankReminder, saveReminder, updateContact } from '../../lib/api';
import { addDays, daysAgo, todayYmd } from '../../lib/dates';
import { useNav } from '../../lib/nav';

/**
 * Two halves of an event: build a target list beforehand, then triage the
 * people you actually met afterwards.
 */
export function EventMode() {
  const contacts = useContacts();
  const lastMap = useLastInteractionMap();
  const { push, openContact } = useNav();
  const [tab, setTab] = useState<'before' | 'debrief'>('before');
  const [filter, setFilter] = useState('');
  const [targets, setTargets] = useState<Set<string>>(new Set());
  const [intents, setIntents] = useState<Record<string, string>>({});

  // Debrief works on the people captured in the last 3 days.
  const recent = useMemo(
    () => contacts.filter((c) => daysAgo(c.created_at) <= 3),
    [contacts],
  );

  const candidates = useMemo(() => {
    const q = filter.trim().toLowerCase();
    return contacts.filter((c) =>
      q
        ? [c.first_name, c.last_name, c.job, c.company, c.city, ...c.tags]
            .filter(Boolean)
            .some((v) => v!.toLowerCase().includes(q))
        : true,
    );
  }, [contacts, filter]);

  return (
    <div>
      <div className="mb-3 flex gap-1.5">
        <button
          type="button"
          onClick={() => setTab('before')}
          className={`flex-1 rounded-xl py-2 text-sm font-medium ${
            tab === 'before' ? 'bg-accent-600 text-white' : 'bg-gray-100 dark:bg-gray-800'
          }`}
        >
          Before the event
        </button>
        <button
          type="button"
          onClick={() => setTab('debrief')}
          className={`flex-1 rounded-xl py-2 text-sm font-medium ${
            tab === 'debrief' ? 'bg-accent-600 text-white' : 'bg-gray-100 dark:bg-gray-800'
          }`}
        >
          Debrief
        </button>
      </div>

      {tab === 'before' && (
        <Section title={`Target list (${targets.size} selected)`}>
          <input
            className={`${inputCls} mb-2`}
            placeholder="Filter by role, company, city, tag…"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          />
          <div className="space-y-1.5">
            {candidates.map((c) => {
              const selected = targets.has(c.id);
              return (
                <Card key={c.id}>
                  <div className="flex items-center gap-3">
                    <Avatar contact={c} size="sm" />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-medium">{contactDisplayName(c)}</div>
                      <div className="truncate text-xs text-gray-500">
                        {[c.job, c.company].filter(Boolean).join(' @ ') || '—'}
                      </div>
                      {selected && (
                        <input
                          className={`${inputCls} mt-1.5`}
                          placeholder="Intention — “ask about their move to product”"
                          value={intents[c.id] ?? ''}
                          onChange={(e) => setIntents((s) => ({ ...s, [c.id]: e.target.value }))}
                        />
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setTargets((s) => {
                          const next = new Set(s);
                          if (next.has(c.id)) next.delete(c.id);
                          else next.add(c.id);
                          return next;
                        })
                      }
                      className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold ${
                        selected
                          ? 'bg-accent-600 text-white'
                          : 'bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-300'
                      }`}
                    >
                      {selected ? '✓' : '+'}
                    </button>
                  </div>
                </Card>
              );
            })}
          </div>
          {targets.size > 0 && (
            <PrimaryButton
              className="mt-3 w-full"
              onClick={async () => {
                for (const id of targets) {
                  await saveReminder(
                    blankReminder({
                      contact_id: id,
                      title: intents[id]?.trim() || 'Talk to them at the event',
                      kind: 'manual',
                      due_date: todayYmd(),
                    }),
                    true,
                  );
                }
                setTargets(new Set());
                setIntents({});
              }}
            >
              Turn {targets.size} target{targets.size > 1 ? 's' : ''} into reminders
            </PrimaryButton>
          )}
        </Section>
      )}

      {tab === 'debrief' && (
        <Section title="People you just met">
          {recent.length === 0 ? (
            <EmptyState
              icon="🎪"
              title="No fresh contacts"
              hint="Capture the people you met (People tab, + button) and triage them here."
            />
          ) : (
            <div className="space-y-2">
              {recent.map((c) => (
                <Card key={c.id}>
                  <div className="flex items-center gap-3">
                    <Avatar contact={c} size="sm" />
                    <div className="min-w-0 flex-1">
                      <button
                        type="button"
                        onClick={() => openContact(c.id)}
                        className="truncate text-left text-sm font-medium"
                      >
                        {contactDisplayName(c)}
                      </button>
                      <div className="truncate text-xs text-gray-500">
                        {[c.job, c.met_place].filter(Boolean).join(' · ') || '—'}
                      </div>
                    </div>
                  </div>
                  <div className="mt-2 grid grid-cols-3 gap-1.5">
                    <button
                      type="button"
                      onClick={async () => {
                        await updateContact(c.id, { pipeline: 'follow_up', to_meet_again: true });
                        await saveReminder(
                          blankReminder({
                            contact_id: c.id,
                            title: `Follow up with ${c.first_name} after the event`,
                            kind: 'follow_up',
                            due_date: addDays(todayYmd(), 3),
                          }),
                          true,
                        );
                      }}
                      className="rounded-lg bg-accent-600 px-2 py-1.5 text-[11px] font-semibold text-white"
                    >
                      Follow up
                    </button>
                    <button
                      type="button"
                      onClick={() => void updateContact(c.id, { pipeline: 'met', to_meet_again: true })}
                      className="rounded-lg bg-gray-100 px-2 py-1.5 text-[11px] font-medium dark:bg-gray-800"
                    >
                      Keep warm
                    </button>
                    <button
                      type="button"
                      onClick={() => void updateContact(c.id, { pipeline: 'met', to_meet_again: false })}
                      className="rounded-lg bg-gray-100 px-2 py-1.5 text-[11px] font-medium dark:bg-gray-800"
                    >
                      Not a priority
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => push({ kind: 'log', contactId: c.id })}
                    className="mt-1.5 w-full text-[11px] font-medium text-accent-600 dark:text-accent-400"
                  >
                    + Log what you talked about
                  </button>
                </Card>
              ))}
            </div>
          )}
          {lastMap.size === 0 && recent.length > 0 && (
            <p className="mt-2 px-1 text-xs text-gray-500">
              Tip: logging the conversation now is what makes the follow-up feel personal later.
            </p>
          )}
        </Section>
      )}
    </div>
  );
}
