import { useMemo, useState } from 'react';
import { NetworkGraph } from './NetworkGraph';
import {
  useConnections,
  useContacts,
  useLastInteractionMap,
  useOpportunities,
  useValueLogs,
} from '../../lib/hooks';
import {
  Avatar,
  Card,
  Chip,
  EmptyState,
  Section,
  contactDisplayName,
  inputCls,
} from '../../components/ui';
import { BarList } from '../../components/charts';
import { suggestIntros } from '../../lib/logic/intros';
import { shortestPath } from '../../lib/logic/graphpath';
import { networkDistributions } from '../../lib/logic/stats';
import { saveConnection, blankConnection } from '../../lib/api';
import { timeAgo } from '../../lib/dates';
import { PIPELINES } from '../../lib/labels';
import { useNav } from '../../lib/nav';
import { EventMode } from './EventMode';
import { GoalsView } from './GoalsView';

type View = 'pipeline' | 'goals' | 'graph' | 'intros' | 'gaps' | 'event';

const VIEWS: [View, string][] = [
  ['pipeline', 'Pipeline'],
  ['goals', 'Goals'],
  ['graph', 'Graph'],
  ['intros', 'Intros'],
  ['gaps', 'Gaps'],
  ['event', 'Event mode'],
];

export function NetworkScreen() {
  const contacts = useContacts();
  const connections = useConnections();
  const opportunities = useOpportunities();
  const valueLogs = useValueLogs();
  const lastMap = useLastInteractionMap();
  const { openContact } = useNav();

  const [view, setView] = useState<View>('pipeline');
  const [target, setTarget] = useState('');

  const pro = useMemo(
    () => contacts.filter((c) => !c.deceased && (c.pipeline || c.circle === 'work')),
    [contacts],
  );

  const intros = useMemo(
    () => suggestIntros(contacts.filter((c) => !c.deceased), connections),
    [contacts, connections],
  );

  const path = useMemo(() => {
    if (!target) return null;
    // Warm intro: the shortest known chain from anyone I know to the target.
    let best: string[] | null = null;
    for (const c of contacts) {
      if (c.id === target) continue;
      const p = shortestPath(connections, c.id, target);
      if (p && (!best || p.length < best.length)) best = p;
    }
    return best;
  }, [target, contacts, connections]);

  const gaps = useMemo(() => networkDistributions(contacts), [contacts]);
  const pendingIntroFollowUps = connections.filter((c) => c.kind === 'introduced' && !c.followed_up);
  const nameOf = (id: string) => {
    const c = contacts.find((x) => x.id === id);
    return c ? contactDisplayName(c) : '?';
  };

  return (
    <div>
      <header className="mb-3 px-0.5 lg:mb-5">
        <h1 className="text-xl font-semibold tracking-tight lg:text-2xl">Network</h1>
      </header>

      <div className="no-scrollbar mb-5 flex gap-1.5 overflow-x-auto pb-1">
        {VIEWS.map(([id, label]) => (
          <Chip key={id} label={label} active={view === id} onClick={() => setView(id)} />
        ))}
      </div>

      {view === 'pipeline' && (
        <div className="masonry">
          {pro.length === 0 ? (
            <EmptyState
              title="No professional contacts yet"
              hint="Set a pipeline stage on someone's profile, or put them in the Work circle."
            />
          ) : (
            <>
              {PIPELINES.map(([stage, label]) => {
                const inStage = pro.filter((c) => (c.pipeline ?? 'met') === stage);
                if (inStage.length === 0) return null;
                return (
                  <Section key={stage} title={`${label} · ${inStage.length}`}>
                    <div className="space-y-1.5">
                      {inStage.map((c) => {
                        const last = lastMap.get(c.id);
                        const opps = opportunities.filter(
                          (o) => o.contact_id === c.id && o.status !== 'lost',
                        );
                        return (
                          <Card key={c.id} onClick={() => openContact(c.id)}>
                            <div className="flex items-center gap-3">
                              <Avatar contact={c} size="sm" />
                              <div className="min-w-0 flex-1">
                                <div className="truncate text-sm">{contactDisplayName(c)}</div>
                                <div className="truncate text-2xs text-muted">
                                  {[c.job, c.company].filter(Boolean).join(' · ') || '—'}
                                </div>
                                <div className="text-2xs text-muted opacity-70">
                                  {last ? `Last contact ${timeAgo(last.date)}` : 'Never contacted'}
                                  {opps.length > 0 &&
                                    ` · ${opps.length} ${opps.length === 1 ? 'opportunity' : 'opportunities'}`}
                                </div>
                              </div>
                            </div>
                          </Card>
                        );
                      })}
                    </div>
                  </Section>
                );
              })}

              {pendingIntroFollowUps.length > 0 && (
                <Section title="Introductions to follow up">
                  <div className="space-y-1.5">
                    {pendingIntroFollowUps.map((cn) => (
                      <Card key={cn.id}>
                        <div className="flex items-center gap-2">
                          <div className="min-w-0 flex-1 text-sm">
                            Was the intro between {nameOf(cn.contact_a)} and {nameOf(cn.contact_b)}{' '}
                            useful?
                          </div>
                          <button
                            type="button"
                            onClick={() => void saveConnection({ ...cn, followed_up: true }, false)}
                            className="whitespace-nowrap rounded-md border border-line px-2.5 py-1 text-2xs"
                          >
                            Asked
                          </button>
                        </div>
                      </Card>
                    ))}
                  </div>
                </Section>
              )}

              <Section title="Give and take">
                <Card>
                  <div className="grid grid-cols-3 gap-3 text-center">
                    <Metric
                      value={valueLogs.filter((v) => v.direction === 'given').length}
                      label="given"
                    />
                    <Metric
                      value={valueLogs.filter((v) => v.direction === 'received').length}
                      label="received"
                    />
                    <Metric value={opportunities.length} label="opportunities" />
                  </div>
                </Card>
              </Section>
            </>
          )}
        </div>
      )}

      {view === 'graph' && (
        <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start lg:gap-8">
          <div className="-mx-1 mb-5 lg:mx-0 lg:mb-0">
            {contacts.length === 0 ? (
              <EmptyState title="Nothing to draw yet" />
            ) : (
              <NetworkGraph
                contacts={contacts}
                connections={connections}
                highlight={path ?? []}
                onSelect={openContact}
              />
            )}
          </div>

          <Section title="Warm intro path">
            <Card>
              <select
                className={inputCls}
                value={target}
                onChange={(e) => setTarget(e.target.value)}
              >
                <option value="">Who do you want to reach?</option>
                {contacts.map((c) => (
                  <option key={c.id} value={c.id}>
                    {contactDisplayName(c)}
                  </option>
                ))}
              </select>
              {target && (
                <div className="mt-3 text-sm">
                  {path && path.length > 1 ? (
                    <>
                      <div>{path.map(nameOf).join(' → ')}</div>
                      <div className="mt-3 rounded-md bg-soft p-2.5 text-2xs leading-relaxed text-muted">
                        Suggested ask: “Hey {contacts.find((c) => c.id === path[0])?.first_name}, you
                        know {contacts.find((c) => c.id === path[1])?.first_name} — would you feel
                        comfortable introducing me? Happy to send a short blurb you can forward.”
                      </div>
                    </>
                  ) : (
                    <div className="text-muted">
                      No known path yet — add “Knows” links on profiles to build the graph.
                    </div>
                  )}
                </div>
              )}
            </Card>
          </Section>
        </div>
      )}

      {view === 'intros' && (
        <Section title="People who should meet">
          {intros.length === 0 ? (
            <EmptyState
              title="No suggestions yet"
              hint="Add interests, tags, jobs and cities — Racine pairs people from what they share."
            />
          ) : (
            <div className="space-y-1.5">
              {intros.map((intro, i) => (
                <Card key={i}>
                  <div className="text-sm">
                    {contactDisplayName(intro.a)} · {contactDisplayName(intro.b)}
                  </div>
                  <ul className="mt-1.5 space-y-0.5 text-2xs text-muted">
                    {intro.reasons.map((r, j) => (
                      <li key={j}>{r}</li>
                    ))}
                  </ul>
                  <button
                    type="button"
                    onClick={() =>
                      void saveConnection(
                        blankConnection(intro.a.id, intro.b.id, {
                          kind: 'introduced',
                          intro_date: new Date().toISOString().slice(0, 10),
                        }),
                        true,
                      )
                    }
                    className="mt-2.5 rounded-md border border-line px-3 py-1.5 text-2xs"
                  >
                    I made this intro
                  </button>
                </Card>
              ))}
            </div>
          )}
        </Section>
      )}

      {view === 'gaps' && (
        <div className="masonry">
          <Section title="Roles">
            <Card>
              <BarList data={gaps.jobs.slice(0, 8).map((j) => ({ label: j.label, value: j.count }))} />
            </Card>
          </Section>
          <Section title="Companies">
            <Card>
              <BarList
                data={gaps.companies.slice(0, 8).map((j) => ({ label: j.label, value: j.count }))}
              />
            </Card>
          </Section>
          <Section title="Cities">
            <Card>
              <BarList data={gaps.cities.slice(0, 8).map((j) => ({ label: j.label, value: j.count }))} />
            </Card>
          </Section>
          <Section title="Thin spots">
            <Card>
              <ul className="space-y-1.5 text-sm text-muted">
                {gaps.jobs
                  .filter((j) => j.count === 1)
                  .slice(0, 5)
                  .map((j) => (
                    <li key={j.label}>Only one contact in “{j.label}”.</li>
                  ))}
                {gaps.cities.length > 0 && gaps.cities.length < 3 && (
                  <li>Your network sits in {gaps.cities.length} city or two.</li>
                )}
                {contacts.filter((c) => c.link_type === 'mentor').length === 0 && (
                  <li>No one marked as a mentor yet.</li>
                )}
                {contacts.filter((c) => c.pipeline === 'opportunity').length === 0 && (
                  <li>No active opportunity in your pipeline.</li>
                )}
              </ul>
            </Card>
          </Section>
        </div>
      )}

      {view === 'goals' && <GoalsView />}
      {view === 'event' && <EventMode />}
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
