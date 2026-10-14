import { useMemo, useState } from 'react';
import {
  useAllInteractions,
  useContacts,
  useLastInteractionMap,
  useReminders,
  useValueLogs,
} from '../../lib/hooks';
import { Avatar, Card, Section, Segmented, contactDisplayName } from '../../components/ui';
import { AreaChart, BarList, ColumnChart, Ring, StackedBar, WeekHeatStrip } from '../../components/charts';
import {
  cumulativeContacts,
  followUpRate,
  interactionMix,
  interactionsPerMonth,
  networkDistributions,
  newContactsPerMonth,
  weeklyActivity,
} from '../../lib/logic/stats';
import { contactStatus } from '../../lib/logic/status';
import { INTERACTION_TYPES, labelOf } from '../../lib/labels';
import type { InteractionType } from '../../lib/db';
import { useNav } from '../../lib/nav';
import { localMonthKey, todayYmd } from '../../lib/dates';
import { DataQuality } from './DataQuality';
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

  const living = useMemo(() => contacts.filter((c) => !c.deceased), [contacts]);

  const growth = useMemo(() => cumulativeContacts(contacts, 12), [contacts]);
  const newPerMonth = useMemo(() => newContactsPerMonth(contacts), [contacts]);
  const interPerMonth = useMemo(() => interactionsPerMonth(interactions), [interactions]);
  const weekly = useMemo(() => weeklyActivity(interactions), [interactions]);
  const mix = useMemo(() => interactionMix(interactions), [interactions]);
  const distributions = useMemo(() => networkDistributions(contacts), [contacts]);
  const follow = useMemo(() => followUpRate(reminders), [reminders]);

  const statuses = useMemo(() => {
    const counts = { active: 0, drifting: 0, lost: 0, memory: 0 };
    for (const c of contacts) counts[contactStatus(c, lastMap.get(c.id)?.date ?? null)] += 1;
    return counts;
  }, [contacts, lastMap]);

  const circles = useMemo(() => {
    const counts = { family: 0, friends: 0, work: 0, acquaintances: 0 };
    for (const c of contacts) counts[c.circle] += 1;
    return counts;
  }, [contacts]);

  const thisMonth = interactions.filter(
    (i) => !i.planned && localMonthKey(i.date) === todayYmd().slice(0, 7),
  );
  const wantedToSee = living.filter((c) => c.goal_type === 'see_again' || c.to_meet_again);
  const drifting = living.filter(
    (c) => contactStatus(c, lastMap.get(c.id)?.date ?? null) === 'drifting',
  );

  const coverage = living.length
    ? living.filter((c) => contactStatus(c, lastMap.get(c.id)?.date ?? null) === 'active').length /
      living.length
    : 0;

  return (
    <div>
      <header className="mb-4 flex flex-wrap items-center justify-between gap-3 px-0.5 lg:mb-7">
        <h1 className="text-xl font-semibold tracking-tight lg:text-2xl">Review</h1>
        <Segmented
          value={view}
          onChange={setView}
          options={[
            ['stats', 'Stats'],
            ['templates', 'Templates'],
            ['settings', 'Settings'],
          ]}
        />
      </header>

      {view === 'stats' && (
        <div className="masonry">
          <Section title="This month">
            <Card>
              <div className="grid grid-cols-3 gap-3 text-center">
                <Metric value={thisMonth.length} label="interactions" />
                <Metric
                  value={new Set(thisMonth.map((i) => i.contact_id)).size}
                  label="people reached"
                />
                <Metric value={newPerMonth[newPerMonth.length - 1]?.count ?? 0} label="new people" />
              </div>
              <p className="mt-4 border-t border-line pt-3 text-xs leading-relaxed text-muted">
                {wantedToSee.length} {wantedToSee.length === 1 ? 'person' : 'people'} you said you
                wanted to see again, {drifting.length}{' '}
                {drifting.length === 1 ? 'link' : 'links'} quietly drifting. No pressure — just so
                you know.
              </p>
            </Card>
          </Section>

          <Section title="Network growth">
            <Card>
              <AreaChart data={growth.map((m) => ({ label: m.label, value: m.count }))} showEvery={2} />
              <p className="mt-2 text-2xs text-muted">
                People you know, cumulative, over the last 12 months.
              </p>
            </Card>
          </Section>

          <Section title="New people met">
            <Card>
              <ColumnChart data={newPerMonth.map((m) => ({ label: m.label, value: m.count }))} />
            </Card>
          </Section>

          <Section title="Interactions logged">
            <Card>
              <ColumnChart data={interPerMonth.map((m) => ({ label: m.label, value: m.count }))} />
              <div className="mt-4 border-t border-line pt-3">
                <div className="mb-2 text-2xs uppercase tracking-[0.1em] text-muted">
                  Last 52 weeks
                </div>
                <WeekHeatStrip weeks={weekly} />
              </div>
            </Card>
          </Section>

          <Section title="Relationship health">
            <Card>
              <StackedBar
                segments={[
                  { label: 'Active', value: statuses.active, className: 'bg-ok' },
                  { label: 'Drifting', value: statuses.drifting, className: 'bg-warn' },
                  { label: 'Lost touch', value: statuses.lost, className: 'bg-alert' },
                  { label: 'In memory', value: statuses.memory, className: 'bg-muted' },
                ]}
              />
              <div className="mt-5 flex flex-wrap items-center justify-between gap-4 border-t border-line pt-4">
                <Ring
                  value={coverage}
                  label={`${Math.round(coverage * 100)}%`}
                  caption="of people are within their rhythm"
                />
                <Ring
                  value={follow.rate ?? 0}
                  label={follow.rate == null ? '—' : `${Math.round(follow.rate * 100)}%`}
                  caption={`follow-ups kept (${follow.done}/${follow.total})`}
                />
              </div>
            </Card>
          </Section>

          <Section title="Circles">
            <Card>
              <StackedBar
                segments={[
                  { label: 'Family', value: circles.family, className: 'bg-ink' },
                  { label: 'Friends', value: circles.friends, className: 'bg-ok' },
                  { label: 'Work', value: circles.work, className: 'bg-warn' },
                  { label: 'Acquaintances', value: circles.acquaintances, className: 'bg-muted' },
                ]}
              />
            </Card>
          </Section>

          {mix.length > 0 && (
            <Section title="How you stay in touch">
              <Card>
                <BarList
                  data={mix.map((m) => ({
                    label: labelOf(INTERACTION_TYPES, m.label as InteractionType),
                    value: m.count,
                  }))}
                />
              </Card>
            </Section>
          )}

          {distributions.cities.length > 0 && (
            <Section title="Top cities">
              <Card>
                <BarList data={distributions.cities.slice(0, 6).map((c) => ({ label: c.label, value: c.count }))} />
              </Card>
            </Section>
          )}

          {distributions.interests.length > 0 && (
            <Section title="Shared interests across your network">
              <Card>
                <BarList
                  data={distributions.interests.slice(0, 6).map((c) => ({ label: c.label, value: c.count }))}
                />
              </Card>
            </Section>
          )}

          <Section title="Give and take">
            <Card>
              <div className="grid grid-cols-3 gap-3 text-center">
                <Metric value={valueLogs.filter((v) => v.direction === 'given').length} label="given" />
                <Metric
                  value={valueLogs.filter((v) => v.direction === 'received').length}
                  label="received"
                />
                <Metric
                  value={contacts.reduce((sum, c) => sum + c.gifts.length, 0)}
                  label="gifts logged"
                />
              </div>
            </Card>
          </Section>

          <DataQuality />

          {drifting.length > 0 && (
            <Section title="Quietly drifting">
              <div className="space-y-1.5">
                {drifting.slice(0, 6).map((c) => (
                  <Card key={c.id} onClick={() => openContact(c.id)}>
                    <div className="flex items-center gap-3">
                      <Avatar contact={c} size="sm" />
                      <div className="min-w-0 flex-1 truncate text-sm">{contactDisplayName(c)}</div>
                      <span className="text-2xs text-muted">Open</span>
                    </div>
                  </Card>
                ))}
              </div>
            </Section>
          )}
        </div>
      )}

      {view === 'templates' && (
        <div className="lg:max-w-2xl">
          <Templates />
        </div>
      )}
      {view === 'settings' && (
        <div className="lg:max-w-2xl">
          <SettingsPanel />
        </div>
      )}
    </div>
  );
}

function Metric(props: { value: number; label: string }) {
  return (
    <div>
      <div className="text-2xl font-semibold tabular-nums">{props.value}</div>
      <div className="text-2xs text-muted">{props.label}</div>
    </div>
  );
}
