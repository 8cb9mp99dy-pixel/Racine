// The Inbox sheet: everyone imported, one card at a time. Three answers
// that take a few taps — who they are to you, how close, where you know
// them from — then Keep, Set aside or Later. A list view sorts many at
// once; set-aside people can be brought back. Overlay: { kind: 'inbox', state }.

import { cls, html, on, onClick, onInput, render } from '../ui/core.js';
import { Avatar, Flag, GhostButton, Icon, Pills, PrimaryButton, Segmented, Sheet, TagInput, contactDisplayName, inputCls } from '../ui/components.js';
import { CityPicker } from '../ui/city-picker.js';
import { nav, pop, push } from '../ui/nav.js';
import * as sel from '../selectors.js';
import { saveContact } from '../lib/api.js';
import { putRows } from '../store.js';
import { nowIso } from '../lib/id.js';
import { formatBirthday } from '../lib/dates.js';
import { countryName } from '../lib/geo.js';
import { backToInboxPatch, circleHint, inboxQueue, keepPatch, setAsidePatch } from '../lib/logic/inbox.js';
import { CIRCLES, CIRCLE_ROLES, CLOSENESS, MET_CONTEXTS, SOCIALS, labelOf, roleField } from '../lib/labels.js';

function current() {
  return nav.overlays.findLast((o) => o.kind === 'inbox');
}

function stateOf() {
  const s = current()?.state;
  if (!s) return null;
  s.view ??= 'sort';
  s.skipped ??= new Set();
  s.answers ??= {};
  s.selected ??= new Set();
  s.query ??= '';
  return s;
}

/** The person on the card right now. */
function front() {
  const s = stateOf();
  return s ? (inboxQueue(sel.inboxContacts(), s.skipped)[0] ?? null) : null;
}

function answersFor(id) {
  const s = stateOf();
  s.answers[id] ??= {};
  return s.answers[id];
}

function answer(id, patch) {
  Object.assign(answersFor(id), patch);
  render();
}

function remember(s, before, label) {
  s.undo = { before, label };
}

on('inbox.close', () => pop());
on('inbox.view', (_e, _el, view) => {
  stateOf().view = view;
  render();
});

on('inbox.circle', (_e, _el, id, circle) => {
  if (!circle) return;
  answer(id, { circle, role: null, family_role: null });
});
on('inbox.role', (_e, _el, id, circle, value) => answer(id, { [roleField(circle)]: value }));
on('inbox.closeness', (_e, _el, id, value) => answer(id, { closeness: value }));
on('inbox.context', (_e, _el, id, value) => answer(id, { met_context: value }));
on('inbox.metPlace', (_e, el, id) => {
  answersFor(id).met_place = el.value || null;
});
on('inbox.metPlacePick', (_e, _el, id, value) => answer(id, { met_place: value }));
on('inbox.tags', (_e, _el, id, tags) => answer(id, { tags }));
on('inbox.place', (_e, _el, id, p) => answer(id, { city: p.city, country: p.country, lat: p.lat, lng: p.lng }));
on('inbox.meetAgain', (_e, _el, id) => answer(id, { to_meet_again: !(answersFor(id).to_meet_again ?? sel.contact(id)?.to_meet_again) }));

on('inbox.keep', async (_e, _el, id) => {
  const s = stateOf();
  const c = sel.contact(id);
  if (!s || !c) return;
  remember(s, c, `Kept ${contactDisplayName(c)}`);
  await saveContact(keepPatch(c, s.answers[id]), false);
  delete s.answers[id];
  s.skipped.delete(id);
});
on('inbox.aside', async (_e, _el, id) => {
  const s = stateOf();
  const c = sel.contact(id);
  if (!s || !c) return;
  remember(s, c, `Set ${contactDisplayName(c)} aside`);
  await saveContact(setAsidePatch(c), false);
  s.skipped.delete(id);
});
on('inbox.later', (_e, _el, id) => {
  const s = stateOf();
  if (!s) return;
  s.skipped.add(id);
  s.undo = null;
  render();
});
on('inbox.undo', async () => {
  const s = stateOf();
  if (!s?.undo) return;
  const { before } = s.undo;
  s.undo = null;
  await saveContact(before, false);
});
on('inbox.full', (_e, _el, id) => {
  // Your answers so far go into the full form, which saves them.
  const s = stateOf();
  const c = sel.contact(id);
  if (!s || !c) return;
  push({ kind: 'edit-contact', id, state: { contact: keepPatch(c, s.answers[id]) } });
});

// ---------------------------------------------------------------- list view

on('inbox.query', (_e, el) => {
  stateOf().query = el.value;
  render();
});
on('inbox.toggle', (_e, _el, id) => {
  const s = stateOf();
  if (s.selected.has(id)) s.selected.delete(id);
  else s.selected.add(id);
  render();
});
on('inbox.selectAll', (_e, _el, ids) => {
  const s = stateOf();
  const all = ids.every((id) => s.selected.has(id));
  for (const id of ids) {
    if (all) s.selected.delete(id);
    else s.selected.add(id);
  }
  render();
});
on('inbox.bulk', (_e, _el, action) => {
  const s = stateOf();
  const ids = [...s.selected];
  if (!ids.length) return;
  if (action === 'aside' && !window.confirm(`Set ${ids.length} ${ids.length === 1 ? 'person' : 'people'} aside? You can bring them back any time.`)) return;
  const now = nowIso();
  const rows = ids
    .map((id) => sel.contact(id))
    .filter(Boolean)
    .map((c) => ({ ...(action === 'keep' ? keepPatch(c, s.answers[c.id]) : action === 'aside' ? setAsidePatch(c) : backToInboxPatch(c)), updated_at: now }));
  s.selected = new Set();
  s.undo = null;
  putRows('contact', rows);
});
on('inbox.restore', async (_e, _el, id) => {
  const c = sel.contact(id);
  if (c) await saveContact(backToInboxPatch(c), false);
});

// Desktop: K keeps, A sets aside, L leaves for later — when not typing.
if (typeof document !== 'undefined') {
  document.addEventListener('keydown', (event) => {
    const top = nav.overlays[nav.overlays.length - 1];
    if (top?.kind !== 'inbox' || stateOf()?.view !== 'sort') return;
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    if (event.target instanceof Element && event.target.closest('input, textarea, select')) return;
    const c = front();
    if (!c) return;
    const name = { k: 'inbox.keep', a: 'inbox.aside', l: 'inbox.later' }[event.key.toLowerCase()];
    if (!name) return;
    event.preventDefault();
    document.querySelector(`[data-click="${name}"]`)?.click();
  });
}

// ---------------------------------------------------------------- views

function Facts(c) {
  const facts = [];
  if (c.phone) facts.push(['phone', c.phone]);
  if (c.email) facts.push(['mail', c.email]);
  if (c.job || c.company) facts.push(['people', [c.job, c.company].filter(Boolean).join(' · ')]);
  if (c.address || c.city) facts.push(['home', c.address || c.city]);
  if (c.birthday) facts.push(['cake', formatBirthday(c.birthday)]);
  const socials = SOCIALS.filter(([k]) => c.socials[k]).map(([, label]) => label);
  if (socials.length) facts.push(['link', socials.join(', ')]);
  const more = c.extra_phones.length + c.extra_emails.length;
  if (more) facts.push(['plus', `${more} more number${more > 1 ? 's' : ''} or email${more > 1 ? 's' : ''}`]);
  if (!facts.length) return '';
  return html`<ul class="mt-3 space-y-1.5 text-xs text-muted">
    ${facts.map(([icon, text]) => html`<li class="flex items-center gap-2">${Icon(icon, { size: 13, className: 'shrink-0' })}<span class="truncate">${text}</span></li>`)}
  </ul>`;
}

function Question(title, body) {
  return html`<div class="space-y-2">
    <div class="text-2xs font-medium uppercase tracking-[0.1em] text-muted">${title}</div>
    ${body}
  </div>`;
}

function SortCard(s, inbox) {
  const c = front();
  if (!c) {
    return html`<div class="flex flex-col items-center gap-2 py-16 text-center">
      ${Icon('check', { size: 32, className: 'text-ok' })}
      <div class="text-sm font-medium">Inbox zero</div>
      <p class="max-w-xs text-xs leading-relaxed text-muted">Everyone has been looked at. New imports will wait here.</p>
      ${GhostButton({ className: 'mt-3', click: onClick('inbox.close') }, 'Done')}
    </div>`;
  }
  const a = answersFor(c.id);
  const merged = { ...c, ...a };
  const roles = CIRCLE_ROLES[merged.circle] ?? [];
  const role = merged[roleField(merged.circle)];
  const hint = circleHint(c, sel.profile().name);
  const later = s.skipped.has(c.id);
  const places = sel.metPlaces().slice(0, 6);

  return html`<div class="space-y-6">
    <div class="rounded-2xl border border-line bg-surface p-4">
      <div class="flex items-center gap-3">
        ${Avatar(c, 'lg')}
        <div class="min-w-0 flex-1">
          <div class="truncate text-lg font-semibold leading-tight">${contactDisplayName(c)}</div>
          <div class="mt-0.5 flex items-center gap-1.5 text-2xs text-muted">
            ${c.country ? Flag(c.country, 12) : ''}
            <span>${c.imported_from === 'linkedin' ? 'From LinkedIn' : c.imported_from === 'sample' ? 'Sample contact' : 'From your contacts'}${later ? ' · left for later' : ''}</span>
          </div>
        </div>
        <button type="button" ${onClick('inbox.full', c.id)} class="shrink-0 rounded-lg border border-line px-2.5 py-1.5 text-2xs text-muted">All fields</button>
      </div>
      ${Facts(c)}
    </div>

    ${Question(
      'Who are they to you?',
      html`${Pills({ value: merged.circle, clearable: false, options: CIRCLES, change: (v) => onClick('inbox.circle', c.id, v) })}
        ${hint && hint !== merged.circle ? html`<p class="text-2xs text-muted">Same last name as you — family?</p>` : ''}
        ${roles.length
          ? html`<div class="pt-1">${Pills({ value: role, options: roles, change: (v) => onClick('inbox.role', c.id, merged.circle, v) })}</div>`
          : ''}`,
    )}

    ${Question('How close are you?', Pills({ value: merged.closeness, options: CLOSENESS, change: (v) => onClick('inbox.closeness', c.id, v) }))}

    ${merged.circle !== 'family'
      ? Question(
          'Where do you know them from?',
          html`${Pills({ value: merged.met_context, options: MET_CONTEXTS.map((m) => [m, m]), change: (v) => onClick('inbox.context', c.id, v) })}
            <input class="${inputCls}" data-key="inbox-met-${c.id}" placeholder="Place, school, event… (optional)" value="${merged.met_place ?? ''}" ${onInput('inbox.metPlace', c.id)}>
            ${places.length
              ? html`<div class="flex flex-wrap gap-1.5">
                  ${places.map(
                    (p) => html`<button type="button" ${onClick('inbox.metPlacePick', c.id, merged.met_place === p ? null : p)} class="${cls(
                      'rounded-full border px-2.5 py-1 text-2xs transition-colors',
                      merged.met_place === p ? 'border-ink bg-ink text-page' : 'border-dashed border-line text-muted',
                    )}">${p}</button>`,
                  )}
                </div>`
              : ''}`,
        )
      : ''}

    ${Question(
      'Lives in',
      CityPicker({
        key: `inbox-city-${c.id}`,
        value: { city: merged.city, country: merged.country, lat: merged.lat, lng: merged.lng },
        change: ['inbox.place', c.id],
      }),
    )}

    ${Question(
      'Tags',
      TagInput({ key: `inbox-tags-${c.id}`, value: merged.tags, change: ['inbox.tags', c.id], suggestions: sel.allTags() }),
    )}

  </div>`;
}

function Row(c, selected, trailing) {
  return html`<div class="flex items-center gap-3 px-3 py-2.5">
    ${selected != null
      ? html`<input type="checkbox" ${selected ? html`checked` : ''} ${onClick('inbox.toggle', c.id)} class="accent-ink h-4 w-4 shrink-0" aria-label="Select ${contactDisplayName(c)}">`
      : ''}
    ${Avatar(c, 'sm')}
    <div class="min-w-0 flex-1">
      <div class="truncate text-sm">${contactDisplayName(c)}</div>
      <div class="truncate text-2xs text-muted">${[c.phone || c.email, c.city ? `${c.city}${c.country ? `, ${countryName(c.country)}` : ''}` : null].filter(Boolean).join(' · ')}</div>
    </div>
    ${trailing}
  </div>`;
}

function matches(c, q) {
  if (!q) return true;
  const hay = [c.first_name, c.last_name, c.nickname, c.company, c.city, c.email, c.phone].filter(Boolean).join(' ').toLowerCase();
  return q
    .toLowerCase()
    .split(/\s+/)
    .every((w) => hay.includes(w));
}

function ListView(s, inbox) {
  const visible = inbox.filter((c) => matches(c, s.query.trim()));
  const ids = visible.map((c) => c.id);
  const count = [...s.selected].filter((id) => inbox.some((c) => c.id === id)).length;
  return html`<div class="space-y-3">
    <input class="${inputCls}" data-key="inbox-search" placeholder="Search the inbox" value="${s.query}" ${onInput('inbox.query')}>
    <div class="flex flex-wrap items-center justify-between gap-2 text-2xs text-muted">
      <button type="button" ${onClick('inbox.selectAll', ids)} class="underline-offset-2 hover:underline">${ids.length && ids.every((id) => s.selected.has(id)) ? 'Select none' : `Select all ${ids.length}`}</button>
      <span>${count} selected</span>
    </div>
    ${count
      ? html`<div class="grid grid-cols-2 gap-2">
          ${GhostButton({ click: onClick('inbox.bulk', 'aside') }, `Set ${count} aside`)}
          ${PrimaryButton({ click: onClick('inbox.bulk', 'keep') }, `Keep ${count}`)}
        </div>
        <p class="text-2xs text-muted">Kept in bulk, people join as Acquaintances — you can sort them properly later.</p>`
      : ''}
    <div class="divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface">
      ${visible.length ? visible.map((c) => Row(c, s.selected.has(c.id), '')) : html`<p class="p-4 text-center text-xs text-muted">No one here.</p>`}
    </div>
  </div>`;
}

function AsideView() {
  const aside = sel.archivedContacts();
  if (!aside.length) {
    return html`<p class="py-12 text-center text-xs text-muted">No one set aside. People you set aside stay out of every list, and can come back from here.</p>`;
  }
  return html`<div class="divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface">
    ${aside.map((c) =>
      Row(c, null, html`<button type="button" ${onClick('inbox.restore', c.id)} class="shrink-0 rounded-lg border border-line px-2.5 py-1.5 text-2xs">Back to inbox</button>`),
    )}
  </div>`;
}

/** Keep / Set aside / Later, always in reach at the bottom of the sheet. */
function SortActions() {
  const c = front();
  if (!c) return '';
  return html`<div class="grid grid-cols-[1fr_1fr_1.3fr] gap-2">
      ${GhostButton({ className: 'whitespace-nowrap px-2', click: onClick('inbox.aside', c.id) }, 'Set aside')}
      ${GhostButton({ className: 'whitespace-nowrap px-2', click: onClick('inbox.later', c.id) }, 'Later')}
      ${PrimaryButton({ click: onClick('inbox.keep', c.id) }, 'Keep')}
    </div>
    <p class="mt-2 hidden text-center text-2xs text-muted lg:block">Keys: K keep · A set aside · L later</p>`;
}

export function InboxSheet(overlay) {
  const s = stateOf();
  const inbox = sel.inboxContacts();
  const aside = sel.archivedContacts().length;
  const kept = s.undo;

  return Sheet(
    {
      title: 'Inbox',
      close: onClick('inbox.close'),
      scrollKey: `inbox:${s.view}:${s.view === 'sort' ? (front()?.id ?? 'done') : ''}`,
      footer: s.view === 'sort' ? SortActions() : '',
      action: html`<span class="text-xs tabular-nums text-muted">${inbox.length} left</span>`,
    },
    html`<div class="space-y-5">
      ${Segmented({
        value: s.view,
        className: 'seg-fill flex w-full',
        change: (v) => onClick('inbox.view', v),
        options: [
          ['sort', 'One by one'],
          ['list', `List (${inbox.length})`],
          ['aside', `Set aside (${aside})`],
        ],
      })}
      ${kept
        ? html`<div class="flex items-center justify-between gap-3 rounded-lg bg-soft px-3 py-2 text-xs">
            <span class="truncate">${kept.label}.</span>
            <button type="button" ${onClick('inbox.undo')} class="shrink-0 font-medium">Undo</button>
          </div>`
        : ''}
      ${s.view === 'sort' ? SortCard(s, inbox) : s.view === 'list' ? ListView(s, inbox) : AsideView()}
    </div>`,
  );
}
