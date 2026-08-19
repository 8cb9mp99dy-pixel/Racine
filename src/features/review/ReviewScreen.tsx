import { useMemo, useState } from 'react';
import {
  useAllInteractions,
  useContacts,
  useLastInteractionMap,
  useReminders,
  useValueLogs,
} from '../../lib/hooks';
import { Avatar, Card, Chip, Section, contactDisplayName } from '../../components/ui';
import { followUpRate, interactionsPerMonth, newContactsPerMonth } from '../../lib/logic/stats';
import { contactStatus } from '../../lib/logic/status';
import { useNav } from '../../lib/nav';
import { SettingsPanel } from './SettingsPanel';
import { Templates } from './Templates';

export function ReviewScreen() {
  const contacts = useContacts();
  const interactions = useAllInteractions();
  const reminders = useReminders();
  const valueLogs = useValueLogs();
  const lastMap = useLastInteractionMap();
  const { openContact } = useNav();
  const [view, setView] = useState<'stats' | 'templates' | 'settings'>('stats');

  const newPerMonth = useMemo(() => newContactsPerMonth(contacts), [contacts]);
  const interPerMonth = useMemo(() => interactionsPerMonth(interactions), [interactions]);
  const follow = useMemo(() => followUpRate(reminders), [reminders]);

  const statuses = useMemo(() => {
    const counts = { active: 0, drifting: 0, lost: 0 };
    for (const c of contacts) counts[contactStatus(c, lastMap.get(c.id)?.date ?? null)] += 1;
    return counts;
  }, [contacts, lastMap]);

  const wantedToSee = contacts.filter(
    (c) => c.goal_type === 'see_again' || c.to_meet_again,
  );
  const drifting = contacts.filter(
    (c) => contactStatus(c, lastMap.get(c.id)?.date ?? null) === 'drifting',
  );
  const thisMonth = interactions.filter(
    (i) => !i.planned && i.date.slice(0, 7) === new Date().toISOString().slice(0, 7),
  );

  const maxNew = Math.max(1, ...newPerMonth.map((m) => m.count));
  const maxInter = Math.max(1, ...interPerMonth.map((m) => m.count));

  return (
    <div>
      <header className="mb-3 px-1">
        <h1 className="text-2xl font-bold">Review</h1>
      </header>

      <div className="no-scrollbar mb-3 flex gap-1.5 overflow-x-auto pb-1">
        <Chip label="Stats" active={view === 'stats'} onClick={() => setView('stats')} />
        <Chip label="Templates" active={view === 'templates'} onClick={() => setView('templates')} />
        <Chip label="Settings" active={view === 'settings'} onClick={() => setView('settings')} />
      </div>

      {view === 'stats' && (
        <>
          <Section title="This month, gently">
            <Card>
              <ul className="space-y-1.5 text-sm">
                <li>
                  🤝 You had <b>{thisMonth.length}</b> interaction{thisMonth.length === 1 ? '' : 's'}{' '}
                  with <b>{new Set(thisMonth.map((i) => i.contact_id)).size}</b> people.
                </li>
                <li>
                  🌱 <b>{newPerMonth[newPerMonth.length - 1]?.count ?? 0}</b> new people met.
                </li>
                <li>
                  💛 <b>{wantedToSee.length}</b> {wantedToSee.length === 1 ? 'person' : 'people'} you
                  said you wanted to see again.
                </li>
                <li>
                  🍂 <b>{drifting.length}</b> link{drifting.length === 1 ? '' : 's'} quietly drifting —
                  no pressure, just so you know.
                </li>
                <li>
                  🎁 <b>{valueLogs.filter((v) => v.direction === 'given').length}</b> favors given,{' '}
                  <b>{valueLogs.filter((v) => v.direction === 'received').length}</b> received.
                </li>
              </ul>
            </Card>
          </Section>

          <Section title="New people met">
            <Card>
              <div className="flex h-28 items-end gap-2">
                {newPerMonth.map((m) => (
                  <div key={m.month} className="flex flex-1 flex-col items-center gap-1">
                    <div className="text-[10px] font-semibold text-gray-500">{m.count}</div>
                    <div
                      className="w-full rounded-t bg-accent-500"
                      style={{ height: `${(m.count / maxNew) * 76}px`, minHeight: m.count ? 4 : 1 }}
                    />
                    <div className="text-[10px] text-gray-400">{m.label}</div>
                  </div>
                ))}
              </div>
            </Card>
          </Section>

          <Section title="Interactions logged">
            <Card>
              <div className="flex h-28 items-end gap-2">
                {interPerMonth.map((m) => (
                  <div key={m.month} className="flex flex-1 flex-col items-center gap-1">
                    <div className="text-[10px] font-semibold text-gray-500">{m.count}</div>
                    <div
                      className="w-full rounded-t bg-emerald-500"
                      style={{ height: `${(m.count / maxInter) * 76}px`, minHeight: m.count ? 4 : 1 }}
                    />
                    <div className="text-[10px] text-gray-400">{m.label}</div>
                  </div>
                ))}
              </div>
            </Card>
          </Section>

          <Section title="Relationship health">
            <Card>
              <div className="mb-2 flex h-3 overflow-hidden rounded-full bg-gray-100 dark:bg-gray-800">
                <div
                  className="bg-emerald-500"
                  style={{ width: `${pct(statuses.active, contacts.length)}%` }}
                />
                <div
                  className="bg-amber-500"
                  style={{ width: `${pct(statuses.drifting, contacts.length)}%` }}
                />
                <div
                  className="bg-rose-500"
                  style={{ width: `${pct(statuses.lost, contacts.length)}%` }}
                />
              </div>
              <div className="flex justify-between text-xs text-gray-500">
                <span>🟢 {statuses.active} active</span>
                <span>🟡 {statuses.drifting} drifting</span>
                <span>🔴 {statuses.lost} lost touch</span>
              </div>
              <div className="mt-3 text-sm">
                Follow-up success (90 days):{' '}
                <b>
                  {follow.rate == null ? '—' : `${Math.round(follow.rate * 100)}%`}
                </b>{' '}
                <span className="text-xs text-gray-500">
                  ({follow.done}/{follow.total} reminders completed)
                </span>
              </div>
            </Card>
          </Section>

          {drifting.length > 0 && (
            <Section title="Quietly drifting">
              <div className="space-y-1.5">
                {drifting.slice(0, 6).map((c) => (
                  <Card key={c.id} onClick={() => openContact(c.id)}>
                    <div className="flex items-center gap-3">
                      <Avatar contact={c} size="sm" />
                      <div className="min-w-0 flex-1 truncate text-sm">{contactDisplayName(c)}</div>
                      <span className="text-xs text-accent-600 dark:text-accent-400">Open →</span>
                    </div>
                  </Card>
                ))}
              </div>
            </Section>
          )}
        </>
      )}

      {view === 'templates' && <Templates />}
      {view === 'settings' && <SettingsPanel />}
    </div>
  );
}

function pct(part: number, total: number): number {
  return total === 0 ? 0 : (part / total) * 100;
}
