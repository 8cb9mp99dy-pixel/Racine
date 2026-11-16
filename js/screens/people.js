// The People tab: search, filters and the full list (port of ContactsScreen.tsx).

import { cls, html, on, onClick, onInput, render } from '../ui/core.js';
import { Avatar, Chip, EmptyState, Icon, StatusDot, contactDisplayName, inputCls } from '../ui/components.js';
import { allInteractions, contacts, lastInteractionMap, profile } from '../selectors.js';
import { contactStatus } from '../lib/logic/status.js';
import { searchContacts } from '../lib/logic/search.js';
import { warmthScore } from '../lib/logic/warmth.js';
import { timeAgo } from '../lib/dates.js';
import { CIRCLES } from '../lib/labels.js';
import { openContact, push } from '../ui/nav.js';

const STATUSES = [
  ['active', 'Active'],
  ['drifting', 'Drifting'],
  ['lost', 'Lost touch'],
  ['memory', 'In memory'],
];

const SORTS = [
  ['name', 'Name'],
  ['recent', 'Recent'],
  ['warmth', 'Warmth'],
];

/** Screen-wide filters, kept at module level (so they now survive a tab switch). */
const state = {
  query: '',
  circle: null,
  status: null,
  meetAgain: false,
  sort: 'name',
};

on('people.query', (_e, el) => {
  state.query = el.value;
  render();
});
on('people.circle', (_e, _el, id) => {
  state.circle = state.circle === id ? null : id;
  render();
});
on('people.status', (_e, _el, id) => {
  state.status = state.status === id ? null : id;
  render();
});
on('people.meet-again', () => {
  state.meetAgain = !state.meetAgain;
  render();
});
on('people.sort', (_e, _el, id) => {
  state.sort = id;
  render();
});
on('people.open', (_e, _el, id) => openContact(id));
on('people.add', () => push({ kind: 'capture' }));

// The per-contact interaction lists and warmth scores only change with the
// data (or the profile's interests), not with every keystroke in the search.
let derived = { contacts: null, interactions: null, interests: null, byContact: new Map(), warmth: new Map() };

function derive(list, interactions, interests) {
  const interestsKey = JSON.stringify(interests);
  if (derived.contacts === list && derived.interactions === interactions && derived.interests === interestsKey) {
    return derived;
  }
  const byContact = new Map();
  for (const i of interactions) {
    const items = byContact.get(i.contact_id) ?? [];
    items.push(i);
    byContact.set(i.contact_id, items);
  }
  const warmth = new Map();
  for (const c of list) warmth.set(c.id, warmthScore(c, byContact.get(c.id) ?? [], interests));
  derived = { contacts: list, interactions, interests: interestsKey, byContact, warmth };
  return derived;
}

function visibleContacts(list, byContact, lastMap, warmthOf) {
  const { query, circle, status, meetAgain, sort } = state;
  const searching = query.trim().length > 0;
  if (searching) {
    const results = searchContacts(list, byContact, query);
    const byId = new Map(list.map((c) => [c.id, c]));
    list = results.map((r) => byId.get(r.contactId)).filter(Boolean);
  }
  if (circle) list = list.filter((c) => c.circle === circle);
  if (status) list = list.filter((c) => contactStatus(c, lastMap.get(c.id)?.date ?? null) === status);
  if (meetAgain) list = list.filter((c) => c.to_meet_again);

  // Search already ranks by relevance; explicit sorts override it.
  if (!searching || sort !== 'name') {
    list = [...list];
    if (sort === 'warmth') list.sort((a, b) => (warmthOf.get(b.id) ?? 0) - (warmthOf.get(a.id) ?? 0));
    else if (sort === 'recent') {
      list.sort((a, b) => (lastMap.get(b.id)?.date ?? '').localeCompare(lastMap.get(a.id)?.date ?? ''));
    } else if (!searching) list.sort((a, b) => a.first_name.localeCompare(b.first_name));
  }
  return list;
}

function ContactRowButton(contact, lastMap, warmthOf) {
  const last = lastMap.get(contact.id) ?? null;
  const st = contactStatus(contact, last?.date ?? null);
  const warmth = warmthOf.get(contact.id) ?? 0;
  const subtitle = [contact.job, contact.city].filter(Boolean).join(' · ') || contact.met_context || '';
  return html`<button type="button" ${onClick('people.open', contact.id)} class="flex w-full items-center gap-3 bg-surface px-3 py-2.5 text-left transition-colors active:bg-soft lg:rounded-xl lg:border lg:border-line lg:py-3 lg:hover:bg-soft/60">
    ${Avatar(contact)}
    <div class="min-w-0 flex-1">
      <div class="flex items-center gap-1.5">
        ${StatusDot(st)}
        <span class="truncate text-sm">${contactDisplayName(contact)}</span>
        ${contact.to_meet_again ? Icon('star', { size: 12, className: 'shrink-0 text-muted' }) : ''}
      </div>
      ${subtitle ? html`<div class="truncate text-2xs text-muted">${subtitle}</div>` : ''}
      <div class="text-2xs text-muted opacity-70">
        ${contact.deceased ? 'In memory' : last ? `Last touch ${timeAgo(last.date)}` : 'No interaction yet'}
      </div>
    </div>
    ${!contact.deceased
      ? html`<div class="w-10 shrink-0">
          <div class="h-1 w-full overflow-hidden rounded-full bg-line">
            <div class="h-full rounded-full bg-ink" style="width: ${warmth}%"></div>
          </div>
          <div class="mt-1 text-right text-2xs tabular-nums text-muted">${warmth}</div>
        </div>`
      : ''}
  </button>`;
}

export function ContactsScreen() {
  const list = contacts();
  const lastMap = lastInteractionMap();
  const { byContact, warmth: warmthOf } = derive(list, allInteractions(), profile().interests);
  const visible = visibleContacts(list, byContact, lastMap, warmthOf);

  return html`<div>
    <header class="mb-3 flex items-center justify-between px-0.5 lg:mb-5">
      <h1 class="text-xl font-semibold tracking-tight lg:text-2xl">People</h1>
      <span class="text-xs text-muted">${list.length}</span>
    </header>

    <div class="relative mb-2.5 lg:max-w-xl">
      <span class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted">
        ${Icon('search', { size: 16 })}
      </span>
      <input class="${inputCls} pl-9" data-key="people-search" placeholder="Search names, jobs, cities, notes…" value="${state.query}" ${onInput('people.query')}>
    </div>

    <div class="no-scrollbar mb-4 flex gap-1.5 overflow-x-auto pb-1" data-scroll-key="people-chips">
      ${CIRCLES.map(([id, label]) => Chip({ label, active: state.circle === id, click: onClick('people.circle', id) }))}
      ${STATUSES.map(([id, label]) => Chip({ label, active: state.status === id, click: onClick('people.status', id) }))}
      ${Chip({ label: 'Meet again', active: state.meetAgain, click: onClick('people.meet-again') })}
    </div>

    <div class="mb-3 flex items-center justify-between px-0.5 text-2xs text-muted">
      <span>${visible.length} ${visible.length === 1 ? 'result' : 'results'}</span>
      <div class="flex gap-3">
        ${SORTS.map(
          ([id, label]) => html`<button type="button" ${onClick('people.sort', id)} class="${cls(state.sort === id && 'font-medium text-ink')}">${label}</button>`,
        )}
      </div>
    </div>

    ${visible.length === 0
      ? EmptyState({
          title: list.length === 0 ? 'No one yet' : 'No match',
          hint:
            list.length === 0
              ? 'Tap the plus button to add your first person — it takes twenty seconds.'
              : 'Try different words, or clear the filters.',
        })
      : html`<div class="divide-y divide-line overflow-hidden rounded-xl border border-line lg:grid lg:grid-cols-2 lg:gap-2 lg:divide-y-0 lg:rounded-none lg:border-0 xl:grid-cols-3">
          ${visible.map((contact) => ContactRowButton(contact, lastMap, warmthOf))}
        </div>`}

    <button type="button" ${onClick('people.add')} class="fixed bottom-20 right-4 z-30 flex h-12 w-12 items-center justify-center rounded-full bg-ink text-page shadow-lg lg:hidden" style="margin-bottom: env(safe-area-inset-bottom)" aria-label="Add person">
      ${Icon('plus', { size: 22, strokeWidth: 1.8 })}
    </button>
  </div>`;
}
