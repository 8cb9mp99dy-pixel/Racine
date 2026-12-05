// Review: stats, message templates and settings (port of ReviewScreen.tsx).

import { html, on, onClick, render } from '../ui/core.js';
import { Avatar, Card, Section, Segmented, contactDisplayName } from '../ui/components.js';
import { AreaChart, BarList, ColumnChart, Ring, StackedBar, WeekHeatStrip } from '../ui/charts.js';
import {
  allInteractions,
  contacts as allContacts,
  lastInteractionMap,
  reminders as allReminders,
  valueLogs as allValueLogs,
} from '../selectors.js';
import {
  cumulativeContacts,
  followUpRate,
  interactionMix,
  interactionsPerMonth,
  networkDistributions,
  newContactsPerMonth,
  weeklyActivity,
} from '../lib/logic/stats.js';
import { contactStatus } from '../lib/logic/status.js';
import { INTERACTION_TYPES, labelOf } from '../lib/labels.js';
import { openContact, setTab } from '../ui/nav.js';
import { localMonthKey, todayYmd } from '../lib/dates.js';
import { DataQuality } from './data-quality.js';
import { SettingsPanel } from './settings.js';
import { Templates } from './templates.js';

/** 'stats' | 'templates' | 'settings' */
const state = { view: 'stats' };

/** Opens Review on its Settings view (the sync badge leads here). */
export function openReviewSettings() {
  state.view = 'settings';
  setTab('review');
}

on('review.view', (_e, _el, view) => {
  state.view = view;
  render();
});
on('review.open', (_e, _el, id) => openContact(id));

export function ReviewScreen() {
  const contacts = allContacts();
  const interactions = allInteractions();
  const reminders = allReminders();
  const valueLogs = allValueLogs();
  const lastMap = lastInteractionMap();
  const view = state.view;

  const living = contacts.filter((c) => !c.deceased);

  const growth = cumulativeContacts(contacts, 12);
  const newPerMonth = newContactsPerMonth(contacts);
  const interPerMonth = interactionsPerMonth(interactions);
  const weekly = weeklyActivity(interactions);
  const mix = interactionMix(interactions);
  const distributions = networkDistributions(contacts);
  const follow = followUpRate(reminders);

  const statuses = { active: 0, drifting: 0, lost: 0, memory: 0 };
  for (const c of contacts) statuses[contactStatus(c, lastMap.get(c.id)?.date ?? null)] += 1;

  const circles = { family: 0, friends: 0, work: 0, acquaintances: 0 };
  for (const c of contacts) circles[c.circle] += 1;

  const thisMonth = interactions.filter((i) => !i.planned && localMonthKey(i.date) === todayYmd().slice(0, 7));
  const wantedToSee = living.filter((c) => c.goal_type === 'see_again' || c.to_meet_again);
  const drifting = living.filter((c) => contactStatus(c, lastMap.get(c.id)?.date ?? null) === 'drifting');

  const coverage = living.length
    ? living.filter((c) => contactStatus(c, lastMap.get(c.id)?.date ?? null) === 'active').length / living.length
    : 0;

  return html`<div>
    <header class="mb-4 flex flex-wrap items-center justify-between gap-3 px-0.5 lg:mb-7">
      <h1 class="text-xl font-semibold tracking-tight lg:text-2xl">Review</h1>
      ${Segmented({
        value: view,
        change: (v) => onClick('review.view', v),
        options: [
          ['stats', 'Stats'],
          ['templates', 'Templates'],
          ['settings', 'Settings'],
        ],
      })}
    </header>

    ${view === 'stats' &&
    html`<div class="masonry">
      ${Section(
        { title: 'This month' },
        Card(
          {},
          html`<div class="grid grid-cols-3 gap-3 text-center">
              ${Metric(thisMonth.length, 'interactions')}
              ${Metric(new Set(thisMonth.map((i) => i.contact_id)).size, 'people reached')}
              ${Metric(newPerMonth[newPerMonth.length - 1]?.count ?? 0, 'new people')}
            </div>
            <p class="mt-4 border-t border-line pt-3 text-xs leading-relaxed text-muted">
              ${wantedToSee.length} ${wantedToSee.length === 1 ? 'person' : 'people'} you said you
              wanted to see again, ${drifting.length}
              ${drifting.length === 1 ? 'link' : 'links'} quietly drifting. No pressure — just so
              you know.
            </p>`,
        ),
      )}

      ${Section(
        { title: 'Network growth' },
        Card(
          {},
          html`${AreaChart({ data: growth.map((m) => ({ label: m.label, value: m.count })), showEvery: 2 })}
            <p class="mt-2 text-2xs text-muted">People you know, cumulative, over the last 12 months.</p>`,
        ),
      )}

      ${Section(
        { title: 'New people met' },
        Card({}, ColumnChart({ data: newPerMonth.map((m) => ({ label: m.label, value: m.count })) })),
      )}

      ${Section(
        { title: 'Interactions logged' },
        Card(
          {},
          html`${ColumnChart({ data: interPerMonth.map((m) => ({ label: m.label, value: m.count })) })}
            <div class="mt-4 border-t border-line pt-3">
              <div class="mb-2 text-2xs uppercase tracking-[0.1em] text-muted">Last 52 weeks</div>
              ${WeekHeatStrip({ weeks: weekly })}
            </div>`,
        ),
      )}

      ${Section(
        { title: 'Relationship health' },
        Card(
          {},
          html`${StackedBar({
              segments: [
                { label: 'Active', value: statuses.active, className: 'bg-ok' },
                { label: 'Drifting', value: statuses.drifting, className: 'bg-warn' },
                { label: 'Lost touch', value: statuses.lost, className: 'bg-alert' },
                { label: 'In memory', value: statuses.memory, className: 'bg-muted' },
              ],
            })}
            <div class="mt-5 flex flex-wrap items-center justify-between gap-4 border-t border-line pt-4">
              ${Ring({
                value: coverage,
                label: `${Math.round(coverage * 100)}%`,
                caption: 'of people are within their rhythm',
              })}
              ${Ring({
                value: follow.rate ?? 0,
                label: follow.rate == null ? '—' : `${Math.round(follow.rate * 100)}%`,
                caption: `follow-ups kept (${follow.done}/${follow.total})`,
              })}
            </div>`,
        ),
      )}

      ${Section(
        { title: 'Circles' },
        Card(
          {},
          StackedBar({
            segments: [
              { label: 'Family', value: circles.family, className: 'bg-ink' },
              { label: 'Friends', value: circles.friends, className: 'bg-ok' },
              { label: 'Work', value: circles.work, className: 'bg-warn' },
              { label: 'Acquaintances', value: circles.acquaintances, className: 'bg-muted' },
            ],
          }),
        ),
      )}

      ${mix.length > 0 &&
      Section(
        { title: 'How you stay in touch' },
        Card(
          {},
          BarList({
            data: mix.map((m) => ({
              label: labelOf(INTERACTION_TYPES, m.label),
              value: m.count,
            })),
          }),
        ),
      )}

      ${distributions.cities.length > 0 &&
      Section(
        { title: 'Top cities' },
        Card({}, BarList({ data: distributions.cities.slice(0, 6).map((c) => ({ label: c.label, value: c.count })) })),
      )}

      ${distributions.interests.length > 0 &&
      Section(
        { title: 'Shared interests across your network' },
        Card(
          {},
          BarList({ data: distributions.interests.slice(0, 6).map((c) => ({ label: c.label, value: c.count })) }),
        ),
      )}

      ${Section(
        { title: 'Give and take' },
        Card(
          {},
          html`<div class="grid grid-cols-3 gap-3 text-center">
            ${Metric(valueLogs.filter((v) => v.direction === 'given').length, 'given')}
            ${Metric(valueLogs.filter((v) => v.direction === 'received').length, 'received')}
            ${Metric(
              contacts.reduce((sum, c) => sum + c.gifts.length, 0),
              'gifts logged',
            )}
          </div>`,
        ),
      )}

      ${DataQuality()}

      ${drifting.length > 0 &&
      Section(
        { title: 'Quietly drifting' },
        html`<div class="space-y-1.5">
          ${drifting.slice(0, 6).map((c) =>
            Card(
              { click: onClick('review.open', c.id) },
              html`<div class="flex items-center gap-3">
                ${Avatar(c, 'sm')}
                <div class="min-w-0 flex-1 truncate text-sm">${contactDisplayName(c)}</div>
                <span class="text-2xs text-muted">Open</span>
              </div>`,
            ),
          )}
        </div>`,
      )}
    </div>`}

    ${view === 'templates' && html`<div class="lg:max-w-2xl">${Templates()}</div>`}
    ${view === 'settings' && html`<div class="lg:max-w-2xl">${SettingsPanel()}</div>`}
  </div>`;
}

function Metric(value, label) {
  return html`<div>
    <div class="text-2xl font-semibold tabular-nums">${value}</div>
    <div class="text-2xs text-muted">${label}</div>
  </div>`;
}
