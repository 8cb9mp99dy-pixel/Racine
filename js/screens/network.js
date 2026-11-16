// The Network tab (port of NetworkScreen.tsx): pipeline, goals, graph,
// intro suggestions, gaps and event mode.

import { html, island, on, onChange, onClick, render } from '../ui/core.js';
import { Avatar, Card, Chip, EmptyState, Section, contactDisplayName, inputCls } from '../ui/components.js';
import { BarList } from '../ui/charts.js';
import '../ui/network-graph.js';
import { connections, contacts, lastInteractionMap, opportunities, valueLogs } from '../selectors.js';
import { suggestIntros } from '../lib/logic/intros.js';
import { shortestPath } from '../lib/logic/graphpath.js';
import { networkDistributions } from '../lib/logic/stats.js';
import { blankConnection, saveConnection } from '../lib/api.js';
import { timeAgo, todayYmd } from '../lib/dates.js';
import { PIPELINES } from '../lib/labels.js';
import { openContact } from '../ui/nav.js';
import { EventMode } from './event-mode.js';
import { GoalsView } from './goals.js';

const VIEWS = [
  ['pipeline', 'Pipeline'],
  ['goals', 'Goals'],
  ['graph', 'Graph'],
  ['intros', 'Intros'],
  ['gaps', 'Gaps'],
  ['event', 'Event mode'],
];

const state = { view: 'pipeline', target: '' };

/** Recomputes only when one of the inputs changed (the selectors keep their arrays until the next write). */
function memo(fn) {
  let last = null;
  return (...deps) => {
    if (last && deps.length === last.deps.length && deps.every((d, i) => d === last.deps[i])) return last.value;
    last = { deps, value: fn(...deps) };
    return last.value;
  };
}

const introsFor = memo((all, conns) =>
  suggestIntros(
    all.filter((c) => !c.deceased),
    conns,
  ),
);

const pathFor = memo((target, all, conns) => {
  if (!target) return null;
  // Warm intro: the shortest known chain from anyone I know to the target.
  let best = null;
  for (const c of all) {
    if (c.id === target) continue;
    const p = shortestPath(conns, c.id, target);
    if (p && (!best || p.length < best.length)) best = p;
  }
  return best;
});

const gapsFor = memo((all) => networkDistributions(all));

on('network.view', (_e, _el, view) => {
  state.view = view;
  render();
});
on('network.open', (_e, _el, id) => openContact(id));
on('network.target', (_e, el) => {
  state.target = el.value;
  render();
});
on('network.asked', async (_e, _el, id) => {
  const cn = connections().find((x) => x.id === id);
  if (cn) await saveConnection({ ...cn, followed_up: true }, false);
});
on('network.intro', async (_e, _el, a, b) => {
  await saveConnection(
    blankConnection(a, b, {
      kind: 'introduced',
      intro_date: todayYmd(),
    }),
    true,
  );
});

function Metric({ value, label }) {
  return html`<div>
    <div class="text-2xl font-semibold tabular-nums">${value}</div>
    <div class="text-2xs text-muted">${label}</div>
  </div>`;
}

function PipelineView({ all, conns, opps, valueRows, lastMap, nameOf }) {
  const pro = all.filter((c) => !c.deceased && (c.pipeline || c.circle === 'work'));
  const pendingIntroFollowUps = conns.filter((c) => c.kind === 'introduced' && !c.followed_up);
  return html`<div class="masonry">
    ${pro.length === 0
      ? EmptyState({
          title: 'No professional contacts yet',
          hint: "Set a pipeline stage on someone's profile, or put them in the Work circle.",
        })
      : html`
          ${PIPELINES.map(([stage, label]) => {
            const inStage = pro.filter((c) => (c.pipeline ?? 'met') === stage);
            if (inStage.length === 0) return '';
            return Section(
              { title: `${label} · ${inStage.length}` },
              html`<div class="space-y-1.5">
                ${inStage.map((c) => {
                  const last = lastMap.get(c.id);
                  const cOpps = opps.filter((o) => o.contact_id === c.id && o.status !== 'lost');
                  return Card(
                    { click: onClick('network.open', c.id) },
                    html`<div class="flex items-center gap-3">
                      ${Avatar(c, 'sm')}
                      <div class="min-w-0 flex-1">
                        <div class="truncate text-sm">${contactDisplayName(c)}</div>
                        <div class="truncate text-2xs text-muted">
                          ${[c.job, c.company].filter(Boolean).join(' · ') || '—'}
                        </div>
                        <div class="text-2xs text-muted opacity-70">
                          ${last ? `Last contact ${timeAgo(last.date)}` : 'Never contacted'}${cOpps.length > 0
                            ? ` · ${cOpps.length} ${cOpps.length === 1 ? 'opportunity' : 'opportunities'}`
                            : ''}
                        </div>
                      </div>
                    </div>`,
                  );
                })}
              </div>`,
            );
          })}

          ${pendingIntroFollowUps.length > 0
            ? Section(
                { title: 'Introductions to follow up' },
                html`<div class="space-y-1.5">
                  ${pendingIntroFollowUps.map((cn) =>
                    Card(
                      {},
                      html`<div class="flex items-center gap-2">
                        <div class="min-w-0 flex-1 text-sm">
                          Was the intro between ${nameOf(cn.contact_a)} and ${nameOf(cn.contact_b)} useful?
                        </div>
                        <button type="button" ${onClick('network.asked', cn.id)} class="whitespace-nowrap rounded-md border border-line px-2.5 py-1 text-2xs">
                          Asked
                        </button>
                      </div>`,
                    ),
                  )}
                </div>`,
              )
            : ''}

          ${Section(
            { title: 'Give and take' },
            Card(
              {},
              html`<div class="grid grid-cols-3 gap-3 text-center">
                ${Metric({ value: valueRows.filter((v) => v.direction === 'given').length, label: 'given' })}
                ${Metric({ value: valueRows.filter((v) => v.direction === 'received').length, label: 'received' })}
                ${Metric({ value: opps.length, label: 'opportunities' })}
              </div>`,
            ),
          )}
        `}
  </div>`;
}

function GraphView({ all, conns, path, nameOf }) {
  const first = (id) => all.find((c) => c.id === id)?.first_name;
  return html`<div class="lg:grid lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start lg:gap-8">
    <div class="-mx-1 mb-5 lg:mx-0 lg:mb-0">
      ${all.length === 0
        ? EmptyState({ title: 'Nothing to draw yet' })
        : island('network-graph', 'network-graph', {
            contacts: all,
            connections: conns,
            highlight: path ?? [],
            select: ['network.open'],
          })}
    </div>

    ${Section(
      { title: 'Warm intro path' },
      Card(
        {},
        html`<select class="${inputCls}" data-key="network-target" ${onChange('network.target')}>
            <option value="">Who do you want to reach?</option>
            ${all.map(
              (c) => html`<option value="${c.id}" ${c.id === state.target ? html`selected` : ''}>${contactDisplayName(c)}</option>`,
            )}
          </select>
          ${state.target
            ? html`<div class="mt-3 text-sm">
                ${path && path.length > 1
                  ? html`<div>${path.map(nameOf).join(' → ')}</div>
                      <div class="mt-3 rounded-md bg-soft p-2.5 text-2xs leading-relaxed text-muted">
                        Suggested ask: “Hey ${first(path[0])}, you know ${first(path[1])} — would you feel comfortable introducing me? Happy to send a short blurb you can forward.”
                      </div>`
                  : html`<div class="text-muted">No known path yet — add “Knows” links on profiles to build the graph.</div>`}
              </div>`
            : ''}`,
      ),
    )}
  </div>`;
}

function IntrosView({ intros }) {
  return Section(
    { title: 'People who should meet' },
    intros.length === 0
      ? EmptyState({
          title: 'No suggestions yet',
          hint: 'Add interests, tags, jobs and cities — Racine pairs people from what they share.',
        })
      : html`<div class="space-y-1.5">
          ${intros.map((intro) =>
            Card(
              {},
              html`<div class="text-sm">${contactDisplayName(intro.a)} · ${contactDisplayName(intro.b)}</div>
                <ul class="mt-1.5 space-y-0.5 text-2xs text-muted">
                  ${intro.reasons.map((r) => html`<li>${r}</li>`)}
                </ul>
                <button type="button" ${onClick('network.intro', intro.a.id, intro.b.id)} class="mt-2.5 rounded-md border border-line px-3 py-1.5 text-2xs">
                  I made this intro
                </button>`,
            ),
          )}
        </div>`,
  );
}

function GapsView({ all, gaps }) {
  const bars = (rows) => rows.slice(0, 8).map((j) => ({ label: j.label, value: j.count }));
  return html`<div class="masonry">
    ${Section({ title: 'Roles' }, Card({}, BarList({ data: bars(gaps.jobs) })))}
    ${Section({ title: 'Companies' }, Card({}, BarList({ data: bars(gaps.companies) })))}
    ${Section({ title: 'Cities' }, Card({}, BarList({ data: bars(gaps.cities) })))}
    ${Section(
      { title: 'Thin spots' },
      Card(
        {},
        html`<ul class="space-y-1.5 text-sm text-muted">
          ${gaps.jobs
            .filter((j) => j.count === 1)
            .slice(0, 5)
            .map((j) => html`<li>Only one contact in “${j.label}”.</li>`)}
          ${gaps.cities.length > 0 && gaps.cities.length < 3
            ? html`<li>Your network sits in ${gaps.cities.length} city or two.</li>`
            : ''}
          ${all.filter((c) => c.link_type === 'mentor').length === 0 ? html`<li>No one marked as a mentor yet.</li>` : ''}
          ${all.filter((c) => c.pipeline === 'opportunity').length === 0
            ? html`<li>No active opportunity in your pipeline.</li>`
            : ''}
        </ul>`,
      ),
    )}
  </div>`;
}

export function NetworkScreen() {
  const all = contacts();
  const conns = connections();
  const opps = opportunities();
  const valueRows = valueLogs();
  const lastMap = lastInteractionMap();

  const nameOf = (id) => {
    const c = all.find((x) => x.id === id);
    return c ? contactDisplayName(c) : '?';
  };

  const view = state.view;
  let body = '';
  if (view === 'pipeline') body = PipelineView({ all, conns, opps, valueRows, lastMap, nameOf });
  else if (view === 'graph') body = GraphView({ all, conns, path: pathFor(state.target, all, conns), nameOf });
  else if (view === 'intros') body = IntrosView({ intros: introsFor(all, conns) });
  else if (view === 'gaps') body = GapsView({ all, gaps: gapsFor(all) });
  else if (view === 'goals') body = GoalsView();
  else if (view === 'event') body = EventMode();

  return html`<div>
    <header class="mb-3 px-0.5 lg:mb-5">
      <h1 class="text-xl font-semibold tracking-tight lg:text-2xl">Network</h1>
    </header>

    <div class="no-scrollbar mb-5 flex gap-1.5 overflow-x-auto pb-1">
      ${VIEWS.map(([id, label]) => Chip({ label, active: view === id, click: onClick('network.view', id) }))}
    </div>

    ${body}
  </div>`;
}
