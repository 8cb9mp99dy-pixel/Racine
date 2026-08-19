import { useMemo, useState } from 'react';
import { NetworkGraph } from './NetworkGraph';
import {
  useConnections,
  useContacts,
  useLastInteractionMap,
  useOpportunities,
  useValueLogs,
} from '../../lib/hooks';
import { Avatar, Card, Chip, EmptyState, Section, contactDisplayName, inputCls } from '../../components/ui';
import { suggestIntros } from '../../lib/logic/intros';
import { shortestPath } from '../../lib/logic/graphpath';
import { networkDistributions } from '../../lib/logic/stats';
import { saveConnection, blankConnection } from '../../lib/api';
import { timeAgo } from '../../lib/dates';
import { useNav } from '../../lib/nav';
import type { Pipeline } from '../../lib/db';
import { EventMode } from './EventMode';

const PIPELINE_STAGES: [Pipeline, string][] = [
  ['met', 'Met'],
  ['follow_up', 'To follow up'],
  ['in_discussion', 'In discussion'],
  ['opportunity', 'Opportunity'],
  ['established', 'Established'],
];

type View = 'pipeline' | 'graph' | 'intros' | 'gaps' | 'event';

export function NetworkScreen() {
  const contacts = useContacts();
  const connections = useConnections();
  const opportunities = useOpportunities();
  const valueLogs = useValueLogs();
  const lastMap = useLastInteractionMap();
  const { openContact } = useNav();

  const [view, setView] = useState<View>('pipeline');
  const [target, setTarget] = useState('');

  const pro = useMemo(() => contacts.filter((c) => c.pipeline || c.circle === 'work'), [contacts]);

  const intros = useMemo(() => suggestIntros(contacts, connections), [contacts, connections]);

  const path = useMemo(() => {
    if (!target) return null;
    // Warm intro: the shortest known chain from anyone I've met to the target.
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

  return (
    <div>
      <header className="mb-3 px-1">
        <h1 className="text-2xl font-bold">Network</h1>
      </header>

      <div className="no-scrollbar mb-3 flex gap-1.5 overflow-x-auto pb-1">
        <Chip label="Pipeline" active={view === 'pipeline'} onClick={() => setView('pipeline')} />
        <Chip label="Graph" active={view === 'graph'} onClick={() => setView('graph')} />
        <Chip label="Intros" active={view === 'intros'} onClick={() => setView('intros')} />
        <Chip label="Gaps" active={view === 'gaps'} onClick={() => setView('gaps')} />
        <Chip label="Event mode" active={view === 'event'} onClick={() => setView('event')} />
      </div>

      {view === 'pipeline' && (
        <>
          {pro.length === 0 ? (
            <EmptyState
              icon="🧭"
              title="No professional contacts yet"
              hint="Set a pipeline stage on someone's profile (or put them in the Work circle) and they show up here."
            />
          ) : (
            <>
              {PIPELINE_STAGES.map(([stage, label]) => {
                const inStage = pro.filter((c) => (c.pipeline ?? 'met') === stage);
                if (inStage.length === 0) return null;
                return (
                  <Section key={stage} title={`${label} (${inStage.length})`}>
                    <div className="space-y-1.5">
                      {inStage.map((c) => {
                        const last = lastMap.get(c.id);
                        const opps = opportunities.filter((o) => o.contact_id === c.id && o.status !== 'lost');
                        return (
                          <Card key={c.id} onClick={() => openContact(c.id)}>
                            <div className="flex items-center gap-3">
                              <Avatar contact={c} size="sm" />
                              <div className="min-w-0 flex-1">
                                <div className="truncate text-sm font-medium">{contactDisplayName(c)}</div>
                                <div className="truncate text-xs text-gray-500">
                                  {[c.job, c.company].filter(Boolean).join(' @ ') || '—'}
                                </div>
                                <div className="text-[10px] text-gray-400">
                                  {last ? `Last contact ${timeAgo(last.date)}` : 'Never contacted'}
                                  {opps.length > 0 && ` · ${opps.length} opportunity`}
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
                  <div className="space-y-2">
                    {pendingIntroFollowUps.map((cn) => {
                      const a = contacts.find((c) => c.id === cn.contact_a);
                      const b = contacts.find((c) => c.id === cn.contact_b);
                      if (!a || !b) return null;
                      return (
                        <Card key={cn.id}>
                          <div className="flex items-center gap-2">
                            <div className="min-w-0 flex-1 text-sm">
                              Was the intro between {contactDisplayName(a)} and {contactDisplayName(b)} useful?
                            </div>
                            <button
                              type="button"
                              onClick={() => void saveConnection({ ...cn, followed_up: true }, false)}
                              className="rounded-lg bg-emerald-100 px-2.5 py-1.5 text-xs font-semibold text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300"
                            >
                              Asked ✓
                            </button>
                          </div>
                        </Card>
                      );
                    })}
                  </div>
                </Section>
              )}

              <Section title="Value exchanged">
                <Card>
                  <div className="flex gap-6 text-sm">
                    <div>
                      <div className="text-xl font-bold">
                        {valueLogs.filter((v) => v.direction === 'given').length}
                      </div>
                      <div className="text-xs text-gray-500">given</div>
                    </div>
                    <div>
                      <div className="text-xl font-bold">
                        {valueLogs.filter((v) => v.direction === 'received').length}
                      </div>
                      <div className="text-xs text-gray-500">received</div>
                    </div>
                    <div>
                      <div className="text-xl font-bold">{opportunities.length}</div>
                      <div className="text-xs text-gray-500">opportunities</div>
                    </div>
                  </div>
                </Card>
              </Section>
            </>
          )}
        </>
      )}

      {view === 'graph' && (
        <>
          <Card className="mb-3 p-1">
            {contacts.length === 0 ? (
              <EmptyState icon="🕸" title="Nothing to draw yet" />
            ) : (
              <NetworkGraph
                contacts={contacts}
                connections={connections}
                highlight={path ?? []}
                onSelect={openContact}
              />
            )}
          </Card>

          <Section title="Warm intro path">
            <Card>
              <select className={inputCls} value={target} onChange={(e) => setTarget(e.target.value)}>
                <option value="">Who do you want to reach?</option>
                {contacts.map((c) => (
                  <option key={c.id} value={c.id}>
                    {contactDisplayName(c)}
                  </option>
                ))}
              </select>
              {target && (
                <div className="mt-2 text-sm">
                  {path && path.length > 1 ? (
                    <>
                      <div className="font-medium">
                        {path
                          .map((id) => {
                            const c = contacts.find((x) => x.id === id);
                            return c ? contactDisplayName(c) : '?';
                          })
                          .join(' → ')}
                      </div>
                      <div className="mt-2 rounded-lg bg-gray-50 p-2 text-xs dark:bg-gray-800">
                        Suggested ask: “Hey {contacts.find((c) => c.id === path[0])?.first_name}, you
                        know {contacts.find((c) => c.id === path[1])?.first_name} — would you feel
                        comfortable introducing me? Happy to send a short blurb you can forward.”
                      </div>
                    </>
                  ) : (
                    <div className="text-gray-500">
                      No known path yet — add “Knows” links on profiles to build the graph.
                    </div>
                  )}
                </div>
              )}
            </Card>
          </Section>
        </>
      )}

      {view === 'intros' && (
        <Section title="People who should meet">
          {intros.length === 0 ? (
            <EmptyState
              icon="🤝"
              title="No suggestions yet"
              hint="Add interests, tags, jobs and cities to profiles — Racine pairs people from what they share."
            />
          ) : (
            <div className="space-y-2">
              {intros.map((intro, i) => (
                <Card key={i}>
                  <div className="text-sm font-medium">
                    {contactDisplayName(intro.a)} ↔ {contactDisplayName(intro.b)}
                  </div>
                  <ul className="mt-1 list-inside list-disc text-xs text-gray-500">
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
                    className="mt-2 rounded-lg bg-accent-50 px-3 py-1.5 text-xs font-semibold text-accent-700 dark:bg-accent-700/20 dark:text-accent-300"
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
        <>
          <Section title="Where your network is concentrated">
            <Card>
              <GapList title="Roles" items={gaps.jobs} />
              <GapList title="Companies" items={gaps.companies} />
              <GapList title="Cities" items={gaps.cities} />
              <GapList title="Tags" items={gaps.tags} />
            </Card>
          </Section>
          <Section title="Thin spots">
            <Card>
              <ul className="list-inside list-disc space-y-1 text-sm text-gray-700 dark:text-gray-300">
                {gaps.jobs.filter((j) => j.count === 1).slice(0, 5).map((j) => (
                  <li key={j.label}>Only one contact in “{j.label}” — worth widening.</li>
                ))}
                {gaps.cities.length > 0 && gaps.cities.length < 3 && (
                  <li>Your network is concentrated in {gaps.cities.length} city/cities.</li>
                )}
                {contacts.filter((c) => c.link_type === 'mentor').length === 0 && (
                  <li>No one tagged as a mentor yet.</li>
                )}
                {contacts.filter((c) => c.pipeline === 'opportunity').length === 0 && (
                  <li>No active opportunity in your pipeline.</li>
                )}
              </ul>
            </Card>
          </Section>
        </>
      )}

      {view === 'event' && <EventMode />}
    </div>
  );
}

function GapList(props: { title: string; items: { label: string; count: number }[] }) {
  if (props.items.length === 0) return null;
  return (
    <div className="mb-3 last:mb-0">
      <div className="mb-1 text-xs font-semibold uppercase text-gray-400">{props.title}</div>
      <div className="flex flex-wrap gap-1.5">
        {props.items.slice(0, 12).map((item) => (
          <Chip key={item.label} label={`${item.label} · ${item.count}`} />
        ))}
      </div>
    </div>
  );
}
