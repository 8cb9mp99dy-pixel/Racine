// Network → Event mode (port of EventMode.tsx).

import { cls, html, on, onClick, onInput, render } from '../ui/core.js';
import {
  Avatar,
  Card,
  EmptyState,
  PrimaryButton,
  Section,
  Segmented,
  contactDisplayName,
  inputCls,
} from '../ui/components.js';
import { contacts } from '../selectors.js';
import { blankReminder, saveReminder, updateContact } from '../lib/api.js';
import { addDays, daysAgo, todayYmd } from '../lib/dates.js';
import { openContact, push } from '../ui/nav.js';
import { IMPORT_TAGS } from '../lib/logic/status.js';

const state = {
  tab: 'before',
  filter: '',
  /** Contact ids, in the order they were picked. */
  targets: new Set(),
  intents: {},
};

on('event.tab', (_e, _el, tab) => {
  state.tab = tab;
  render();
});
on('event.filter', (_e, el) => {
  state.filter = el.value;
  render();
});
on('event.intent', (_e, el, id) => {
  state.intents = { ...state.intents, [id]: el.value };
});
on('event.toggle', (_e, _el, id) => {
  const next = new Set(state.targets);
  if (next.has(id)) next.delete(id);
  else next.add(id);
  state.targets = next;
  render();
});
on('event.commit', async () => {
  const targets = [...state.targets];
  const intents = state.intents;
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
  state.targets = new Set();
  state.intents = {};
  render();
});
on('event.followUp', async (_e, _el, id) => {
  const c = contacts().find((x) => x.id === id);
  if (!c) return;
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
});
on('event.keepWarm', (_e, _el, id) => void updateContact(id, { pipeline: 'met', to_meet_again: true }));
on('event.notNow', (_e, _el, id) => void updateContact(id, { pipeline: 'met', to_meet_again: false }));
on('event.open', (_e, _el, id) => openContact(id));
on('event.log', (_e, _el, id) => push({ kind: 'log', contactId: id }));

/**
 * Two halves of an event: build a target list beforehand, then triage the
 * people you actually met afterwards.
 */
export function EventMode() {
  const all = contacts();

  // Debrief works on the people captured in the last three days.
  // Imports are created in bulk with today's date; they are not people you met.
  const recent = all.filter((c) => !c.deceased && daysAgo(c.created_at) <= 3 && !c.tags.some((t) => IMPORT_TAGS.includes(t)));

  const q = state.filter.trim().toLowerCase();
  const candidates = all
    .filter((c) => !c.deceased)
    .filter((c) =>
      q
        ? [c.first_name, c.last_name, c.job, c.company, c.city, ...c.tags]
            .filter(Boolean)
            .some((v) => v.toLowerCase().includes(q))
        : true,
    );

  const targets = state.targets;

  return html`<div>
    <div class="mb-5">
      ${Segmented({
        value: state.tab,
        change: (v) => onClick('event.tab', v),
        options: [
          ['before', 'Before'],
          ['debrief', 'Debrief'],
        ],
      })}
    </div>

    ${state.tab === 'before'
      ? Section(
          { title: `Target list · ${targets.size} selected` },
          html`<input class="${inputCls} mb-2.5" data-key="event-filter" placeholder="Filter by role, company, city, tag…" value="${state.filter}" ${onInput('event.filter')}>
            <div class="space-y-1.5">
              ${candidates.map((c) => {
                const selected = targets.has(c.id);
                return Card(
                  {},
                  html`<div class="flex items-center gap-3">
                    ${Avatar(c, 'sm')}
                    <div class="min-w-0 flex-1">
                      <div class="truncate text-sm">${contactDisplayName(c)}</div>
                      <div class="truncate text-2xs text-muted">
                        ${[c.job, c.company].filter(Boolean).join(' · ') || '—'}
                      </div>
                      ${selected
                        ? html`<input class="${inputCls} mt-2" data-key="event-intent-${c.id}" placeholder="Intention for this conversation" value="${state.intents[c.id] ?? ''}" ${onInput('event.intent', c.id)}>`
                        : ''}
                    </div>
                    <button type="button" ${onClick('event.toggle', c.id)} class="${cls(
                      'rounded-md border px-2.5 py-1 text-2xs',
                      selected ? 'border-ink bg-ink text-page' : 'border-line text-muted',
                    )}">
                      ${selected ? 'Selected' : 'Add'}
                    </button>
                  </div>`,
                );
              })}
            </div>
            ${targets.size > 0
              ? PrimaryButton(
                  { click: onClick('event.commit'), className: 'mt-3 w-full' },
                  `Turn ${targets.size} target${targets.size > 1 ? 's' : ''} into reminders`,
                )
              : ''}`,
        )
      : ''}

    ${state.tab === 'debrief'
      ? Section(
          { title: 'People you just met' },
          recent.length === 0
            ? EmptyState({
                title: 'No fresh contacts',
                hint: 'Capture the people you met from the People tab, then triage them here.',
              })
            : html`<div class="space-y-1.5">
                ${recent.map((c) =>
                  Card(
                    {},
                    html`<div class="flex items-center gap-3">
                        ${Avatar(c, 'sm')}
                        <div class="min-w-0 flex-1">
                          <button type="button" ${onClick('event.open', c.id)} class="truncate text-left text-sm">
                            ${contactDisplayName(c)}
                          </button>
                          <div class="truncate text-2xs text-muted">
                            ${[c.job, c.met_place].filter(Boolean).join(' · ') || '—'}
                          </div>
                        </div>
                      </div>
                      <div class="mt-3 grid grid-cols-3 gap-1.5">
                        <button type="button" ${onClick('event.followUp', c.id)} class="rounded-md bg-ink px-2 py-1.5 text-2xs font-medium text-page">
                          Follow up
                        </button>
                        <button type="button" ${onClick('event.keepWarm', c.id)} class="rounded-md border border-line px-2 py-1.5 text-2xs">
                          Keep warm
                        </button>
                        <button type="button" ${onClick('event.notNow', c.id)} class="rounded-md border border-line px-2 py-1.5 text-2xs">
                          Not now
                        </button>
                      </div>
                      <button type="button" ${onClick('event.log', c.id)} class="mt-2 w-full text-2xs text-muted underline">
                        Log what you talked about
                      </button>`,
                  ),
                )}
              </div>`,
        )
      : ''}
  </div>`;
}
