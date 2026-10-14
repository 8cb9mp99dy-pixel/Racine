import { useMemo, useState } from 'react';
import { useContacts } from '../../lib/hooks';
import {
  Avatar,
  Card,
  EmptyState,
  PrimaryButton,
  Section,
  Segmented,
  contactDisplayName,
  inputCls,
} from '../../components/ui';
import { blankReminder, saveReminder, updateContact } from '../../lib/api';
import { addDays, daysAgo, todayYmd } from '../../lib/dates';
import { useNav } from '../../lib/nav';
import { IMPORT_TAGS } from '../../lib/logic/status';

/**
 * Two halves of an event: build a target list beforehand, then triage the
 * people you actually met afterwards.
 */
export function EventMode() {
  const contacts = useContacts();
  const { push, openContact } = useNav();
  const [tab, setTab] = useState<'before' | 'debrief'>('before');
  const [filter, setFilter] = useState('');
  const [targets, setTargets] = useState<Set<string>>(new Set());
  const [intents, setIntents] = useState<Record<string, string>>({});

  // Debrief works on the people captured in the last three days.
  const recent = useMemo(
    // Imports are created in bulk with today's date; they are not people you met.
    () =>
      contacts.filter(
        (c) => daysAgo(c.created_at) <= 3 && !c.tags.some((t) => IMPORT_TAGS.includes(t)),
      ),
    [contacts],
  );

  const candidates = useMemo(() => {
    const q = filter.trim().toLowerCase();
    return contacts
      .filter((c) => !c.deceased)
      .filter((c) =>
        q
          ? [c.first_name, c.last_name, c.job, c.company, c.city, ...c.tags]
              .filter(Boolean)
              .some((v) => v!.toLowerCase().includes(q))
          : true,
      );
  }, [contacts, filter]);

  return (
    <div>
      <div className="mb-5">
        <Segmented
          value={tab}
          onChange={setTab}
          options={[
            ['before', 'Before'],
            ['debrief', 'Debrief'],
          ]}
        />
      </div>

      {tab === 'before' && (
        <Section title={`Target list · ${targets.size} selected`}>
          <input
            className={`${inputCls} mb-2.5`}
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
                      <div className="truncate text-sm">{contactDisplayName(c)}</div>
                      <div className="truncate text-2xs text-muted">
                        {[c.job, c.company].filter(Boolean).join(' · ') || '—'}
                      </div>
                      {selected && (
                        <input
                          className={`${inputCls} mt-2`}
                          placeholder="Intention for this conversation"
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
                      className={`rounded-md border px-2.5 py-1 text-2xs ${
                        selected ? 'border-ink bg-ink text-page' : 'border-line text-muted'
                      }`}
                    >
                      {selected ? 'Selected' : 'Add'}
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
              title="No fresh contacts"
              hint="Capture the people you met from the People tab, then triage them here."
            />
          ) : (
            <div className="space-y-1.5">
              {recent.map((c) => (
                <Card key={c.id}>
                  <div className="flex items-center gap-3">
                    <Avatar contact={c} size="sm" />
                    <div className="min-w-0 flex-1">
                      <button
                        type="button"
                        onClick={() => openContact(c.id)}
                        className="truncate text-left text-sm"
                      >
                        {contactDisplayName(c)}
                      </button>
                      <div className="truncate text-2xs text-muted">
                        {[c.job, c.met_place].filter(Boolean).join(' · ') || '—'}
                      </div>
                    </div>
                  </div>
                  <div className="mt-3 grid grid-cols-3 gap-1.5">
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
                      className="rounded-md bg-ink px-2 py-1.5 text-2xs font-medium text-page"
                    >
                      Follow up
                    </button>
                    <button
                      type="button"
                      onClick={() => void updateContact(c.id, { pipeline: 'met', to_meet_again: true })}
                      className="rounded-md border border-line px-2 py-1.5 text-2xs"
                    >
                      Keep warm
                    </button>
                    <button
                      type="button"
                      onClick={() => void updateContact(c.id, { pipeline: 'met', to_meet_again: false })}
                      className="rounded-md border border-line px-2 py-1.5 text-2xs"
                    >
                      Not now
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => push({ kind: 'log', contactId: c.id })}
                    className="mt-2 w-full text-2xs text-muted underline"
                  >
                    Log what you talked about
                  </button>
                </Card>
              ))}
            </div>
          )}
        </Section>
      )}
    </div>
  );
}
