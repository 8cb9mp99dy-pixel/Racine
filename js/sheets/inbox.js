// The Inbox sheet: everyone imported, one card at a time. Three answers
// that take a few taps — who they are to you, how close, where you know
// them from — then Keep, Set aside or Later. A list view sorts many at
// once; set-aside people can be brought back. Overlay: { kind: 'inbox', state }.

import { cls, html, on, onChange, onClick, onInput, onKeydown, raw, render } from '../ui/core.js';
import { Avatar, Field, Flag, GhostButton, Icon, Pills, PrimaryButton, Segmented, Sheet, TagInput, contactDisplayName, inputCls } from '../ui/components.js';
import { CityPicker } from '../ui/city-picker.js';
import { nav, pop, push } from '../ui/nav.js';
import * as sel from '../selectors.js';
import { blankInteraction, saveContact, saveInteraction, softDelete } from '../lib/api.js';
import { putRows } from '../store.js';
import { resizeToDataUrl } from '../lib/media.js';
import { addInteractionType, interactionTypes } from '../lib/interaction-types.js';
import { nowIso } from '../lib/id.js';
import { formatBirthday } from '../lib/dates.js';
import { countryName, searchCountries } from '../lib/geo.js';
import { LAST_TALK, backToInboxPatch, circleHint, inboxQueue, keepPatch, lastTalkInteraction, setAsidePatch } from '../lib/logic/inbox.js';
import {
  CIRCLES,
  CIRCLE_ROLES,
  CLOSENESS,
  EDUCATION_LEVELS,
  MET_CONTEXTS,
  MOODS,
  OCCUPATIONS,
  OPINIONS,
  SOCIALS,
  roleField,
} from '../lib/labels.js';

const DEFAULT_FOLDED = ['name', 'reach', 'work', 'notes', 'rhythm'];

/** How often to be in touch, in days (the contact's frequency_days). */
const RHYTHMS = [
  [7, 'Weekly'],
  [14, 'Every 2 weeks'],
  [30, 'Monthly'],
  [90, 'Every 3 months'],
  [180, 'Twice a year'],
  [365, 'Yearly'],
];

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
  /** Last-talk answers per person — they become an interaction, not contact fields. */
  s.talk ??= {};
  s.originQuery ??= {};
  /** Sections folded away; remembered from one person to the next. */
  s.folded ??= new Set(DEFAULT_FOLDED);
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

/** Any field from a pill or picker: re-render so the choice shows. */
on('inbox.set', (_e, _el, id, field, value) => answer(id, { [field]: value }));
/** Typed text: stored as you type, no redraw (the field keeps its caret). */
on('inbox.text', (_e, el, id, field) => {
  const value = el.value.trim() ? el.value : null;
  if (field === 'first_name' && !value) return;
  answersFor(id)[field] = value;
});
on('inbox.placeAt', (_e, _el, id, prefix, p) =>
  answer(id, { [`${prefix}city`]: p.city, [`${prefix}country`]: p.country, [`${prefix}lat`]: p.lat, [`${prefix}lng`]: p.lng }),
);
on('inbox.social', (_e, el, id, kind) => {
  const socials = { ...(sel.contact(id)?.socials ?? {}), ...(answersFor(id).socials ?? {}) };
  if (el.value.trim()) socials[kind] = el.value.trim();
  else delete socials[kind];
  answersFor(id).socials = socials;
});
on('inbox.originQuery', (_e, el, id) => {
  stateOf().originQuery[id] = el.value;
  render();
});
on('inbox.originAdd', (_e, _el, id, code) => {
  const s = stateOf();
  const origins = answersFor(id).origins ?? sel.contact(id)?.origins ?? [];
  if (!origins.includes(code)) answersFor(id).origins = [...origins, code];
  s.originQuery[id] = '';
  render();
});
on('inbox.originRemove', (_e, _el, id, code) => {
  const origins = answersFor(id).origins ?? sel.contact(id)?.origins ?? [];
  answer(id, { origins: origins.filter((o) => o !== code) });
});
on('inbox.photoPick', (_e, el) => {
  el.parentElement.querySelector('input[type="file"]')?.click();
});
on('inbox.photo', async (_e, el, id) => {
  const file = el.files?.[0];
  if (!file) return;
  const photo = await resizeToDataUrl(file);
  el.value = '';
  answer(id, { photo });
});
on('inbox.fold', (_e, _el, section) => {
  const s = stateOf();
  if (s.folded.has(section)) s.folded.delete(section);
  else s.folded.add(section);
  render();
});

// Last time you talked: rough answers, logged as an interaction on Keep.
function talkFor(id) {
  const s = stateOf();
  s.talk[id] ??= {};
  return s.talk[id];
}
on('inbox.talk', (_e, _el, id, field, value) => {
  Object.assign(talkFor(id), { [field]: value });
  render();
});
on('inbox.talkText', (_e, el, id) => {
  talkFor(id).summary = el.value || null;
});
on('inbox.newType', (_e, el, id) => {
  const s = stateOf();
  s.newType = el.value;
});
on('inbox.addType', (e, el, id) => {
  if (e?.type === 'keydown' && e.key !== 'Enter') return;
  e?.preventDefault?.();
  const s = stateOf();
  const input = el.closest('[data-type-adder]')?.querySelector('input');
  const label = (input?.value ?? s.newType ?? '').trim();
  if (!label) return;
  const type = addInteractionType(label);
  s.newType = '';
  if (input) input.value = '';
  Object.assign(talkFor(id), { type });
  render();
});

on('inbox.keep', async (_e, _el, id) => {
  const s = stateOf();
  const c = sel.contact(id);
  if (!s || !c) return;
  remember(s, c, `Kept ${contactDisplayName(c)}`);
  await saveContact(keepPatch(c, s.answers[id]), false);
  const talk = lastTalkInteraction(id, s.talk[id]);
  if (talk) {
    const row = blankInteraction(id, talk);
    await saveInteraction(row, true);
    s.undo.interactionId = row.id;
  }
  delete s.answers[id];
  delete s.talk[id];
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
  const { before, interactionId } = s.undo;
  s.undo = null;
  if (interactionId) await softDelete('interaction', interactionId);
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

/** A group of questions that folds away; folded groups stay folded for the next person. */
function Group(s, id, title, body, summary = '') {
  const folded = s.folded.has(id);
  return html`<section class="rounded-2xl border border-line bg-surface">
    <button type="button" ${onClick('inbox.fold', id)} aria-expanded="${folded ? 'false' : 'true'}" class="flex w-full items-center gap-2 px-4 py-3 text-left">
      <span class="flex-1 text-sm font-medium">${title}</span>
      ${folded && summary ? html`<span class="max-w-[50%] truncate text-2xs text-muted">${summary}</span>` : ''}
      ${Icon(folded ? 'chevron-down' : 'chevron-up', { size: 15, className: 'shrink-0 text-muted' })}
    </button>
    ${folded ? '' : html`<div class="space-y-4 border-t border-line px-4 pb-4 pt-3.5">${body}</div>`}
  </section>`;
}

function Text(id, merged, field, { placeholder = '', type = 'text', label = '', inputmode = '' } = {}) {
  const input = html`<input type="${type}" class="${inputCls}" data-key="inbox-${field}-${id}" ${placeholder ? html`placeholder="${placeholder}"` : ''} ${inputmode ? html`inputmode="${inputmode}"` : ''} value="${merged[field] ?? ''}" ${onInput('inbox.text', id, field)}>`;
  return label ? Field({ label }, input) : input;
}

function Suggestions(items, active, click) {
  if (!items.length) return '';
  return html`<div class="flex flex-wrap gap-1.5">
    ${items.map(
      (p) => html`<button type="button" ${click(active === p ? null : p)} class="${cls(
        'rounded-full border px-2.5 py-1 text-2xs transition-colors',
        active === p ? 'border-ink bg-ink text-page' : 'border-dashed border-line text-muted',
      )}">${p}</button>`,
    )}
  </div>`;
}

function PhotoButton(c, merged) {
  const photo = typeof merged.photo === 'string' && merged.photo.startsWith('data:') ? merged.photo : null;
  return html`<div class="relative shrink-0">
    <button type="button" ${onClick('inbox.photoPick')} aria-label="${photo ? 'Change photo' : 'Add a photo'}" class="relative block h-16 w-16 overflow-hidden rounded-full">
      ${photo ? html`<img src="${photo}" alt="" class="h-full w-full object-cover">` : Avatar(c, 'lg')}
      <span class="absolute inset-x-0 bottom-0 flex h-5 items-center justify-center bg-ink/55 text-page">${Icon('camera', { size: 11, strokeWidth: 2 })}</span>
    </button>
    <input type="file" accept="image/*" class="hidden" data-key="inbox-photo-${c.id}" ${onChange('inbox.photo', c.id)}>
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
  const id = c.id;
  const a = answersFor(id);
  const merged = { ...c, ...a };
  const talk = talkFor(id);
  const roles = CIRCLE_ROLES[merged.circle] ?? [];
  const role = merged[roleField(merged.circle)];
  const hint = circleHint(c, sel.profile().name);
  const later = s.skipped.has(id);
  const places = sel.metPlaces().slice(0, 8);
  const types = interactionTypes();
  const originQuery = s.originQuery[id] ?? '';
  const originMatches = searchCountries(originQuery, 6).filter((x) => !merged.origins.includes(x.code));
  const studies = merged.occupation === 'student' || merged.occupation === 'minor';

  return html`<div class="space-y-3">
    <div class="rounded-2xl border border-line bg-surface p-4">
      <div class="flex items-center gap-3">
        ${PhotoButton(c, merged)}
        <div class="min-w-0 flex-1">
          <div class="truncate text-lg font-semibold leading-tight">${contactDisplayName(merged)}</div>
          <div class="mt-0.5 flex items-center gap-1.5 text-2xs text-muted">
            ${merged.country ? Flag(merged.country, 12) : ''}
            <span>${c.imported_from === 'linkedin' ? 'From LinkedIn' : c.imported_from === 'sample' ? 'Sample contact' : 'From your contacts'}${later ? ' · left for later' : ''}</span>
          </div>
        </div>
      </div>
      ${Facts(c)}
    </div>

    ${Group(
      s,
      'who',
      'Who they are to you',
      html`${Pills({ value: merged.circle, clearable: false, options: CIRCLES, change: (v) => onClick('inbox.circle', id, v) })}
        ${hint && hint !== merged.circle ? html`<p class="text-2xs text-muted">Same last name as you — family?</p>` : ''}
        ${roles.length ? Pills({ value: role, options: roles, change: (v) => onClick('inbox.role', id, merged.circle, v) }) : ''}
        ${Question('How close are you?', Pills({ value: merged.closeness, options: CLOSENESS, change: (v) => onClick('inbox.closeness', id, v) }))}`,
    )}

    ${Group(
      s,
      'think',
      'What you think of them',
      html`${Pills({ value: merged.opinion, options: OPINIONS, change: (v) => onClick('inbox.set', id, 'opinion', v) })}
        <textarea class="${inputCls} min-h-16" data-key="inbox-impression-${id}" placeholder="In a few words: funny, generous, always late, great listener…" ${onInput('inbox.text', id, 'impression')}>\n${merged.impression ?? ''}</textarea>`,
      OPINIONS.find(([v]) => v === merged.opinion)?.[1] ?? '',
    )}

    ${Group(
      s,
      'talk',
      'Last time you talked',
      html`${Pills({ value: talk.when ?? null, options: LAST_TALK, change: (v) => onClick('inbox.talk', id, 'when', v) })}
        ${talk.when && talk.when !== 'never'
          ? html`${Question(
                'How',
                html`${Pills({ value: talk.type ?? null, options: types, change: (v) => onClick('inbox.talk', id, 'type', v) })}
                  <div class="flex gap-2" data-type-adder>
                    <input class="${inputCls}" data-key="inbox-newtype" placeholder="Another kind — Board games, Gym…" value="${s.newType ?? ''}" ${onInput('inbox.newType', id)} ${onKeydown('inbox.addType', id)} enterkeyhint="done">
                    <button type="button" ${onClick('inbox.addType', id)} class="shrink-0 rounded-lg border border-line px-3 text-xs">Add</button>
                  </div>`,
              )}
              ${Question('How did it go?', Pills({ value: talk.mood ?? null, options: MOODS, change: (v) => onClick('inbox.talk', id, 'mood', v) }))}
              <input class="${inputCls}" data-key="inbox-talk-${id}" placeholder="What you talked about (optional)" value="${talk.summary ?? ''}" ${onInput('inbox.talkText', id)}>`
          : ''}`,
      LAST_TALK.find(([v]) => v === talk.when)?.[1] ?? '',
    )}

    ${merged.circle !== 'family'
      ? Group(
          s,
          'know',
          'Where you know them from',
          html`${Pills({ value: merged.met_context, options: MET_CONTEXTS.map((m) => [m, m]), change: (v) => onClick('inbox.context', id, v) })}
            ${Text(id, merged, 'met_place', { placeholder: 'Place, school, event… (optional)' })}
            ${Suggestions(places, merged.met_place, (v) => onClick('inbox.metPlacePick', id, v))}
            ${Field(
              { label: 'Met in (city)' },
              CityPicker({
                key: `inbox-met-city-${id}`,
                value: { city: merged.met_city, country: merged.met_country, lat: merged.met_lat, lng: merged.met_lng },
                change: ['inbox.placeAt', id, 'met_'],
              }),
            )}
            <div class="grid grid-cols-2 gap-3">
              ${Text(id, merged, 'met_date', { type: 'date', label: 'Met on' })}
              ${Text(id, merged, 'introduced_by', { label: 'Introduced by' })}
            </div>`,
          merged.met_context ?? '',
        )
      : ''}

    ${Group(
      s,
      'places',
      'Places',
      html`${Field(
          { label: 'Lives in' },
          CityPicker({
            key: `inbox-city-${id}`,
            value: { city: merged.city, country: merged.country, lat: merged.lat, lng: merged.lng },
            change: ['inbox.place', id],
          }),
        )}
        ${Text(id, merged, 'address', { label: 'Address', placeholder: 'Street, postcode, city' })}
        ${Field(
          { label: 'Grew up in' },
          CityPicker({
            key: `inbox-origin-${id}`,
            value: { city: merged.origin_city, country: merged.origin_country, lat: merged.origin_lat, lng: merged.origin_lng },
            change: ['inbox.placeAt', id, 'origin_'],
          }),
        )}
        ${Field(
          { label: 'Origins' },
          html`<div>
            ${merged.origins.length
              ? html`<div class="mb-1.5 flex flex-wrap gap-1.5">
                  ${merged.origins.map(
                    (code) => html`<button type="button" ${onClick('inbox.originRemove', id, code)} aria-label="Remove ${countryName(code)}" class="flex items-center gap-1.5 rounded-full border border-line bg-soft py-1 pl-1 pr-2.5 text-xs">
                      ${Flag(code, 16)}${countryName(code)}${Icon('close', { size: 11, strokeWidth: 2, className: 'text-muted' })}
                    </button>`,
                  )}
                </div>`
              : ''}
            <input class="${inputCls}" data-key="inbox-origin-query-${id}" placeholder="Add a country" value="${originQuery}" autocomplete="off" ${onInput('inbox.originQuery', id)}>
            ${originMatches.length && originQuery
              ? html`<div class="mt-1.5 flex flex-wrap gap-1.5">
                  ${originMatches.map(
                    (x) => html`<button type="button" ${onClick('inbox.originAdd', id, x.code)} class="flex items-center gap-1.5 rounded-full border border-line py-1 pl-1 pr-2.5 text-xs">${Flag(x.code, 16)}${x.name}</button>`,
                  )}
                </div>`
              : ''}
          </div>`,
        )}`,
      merged.city ?? '',
    )}

    ${Group(
      s,
      'tags',
      'Tags & interests',
      html`${Field({ label: 'Tags' }, TagInput({ key: `inbox-tags-${id}`, value: merged.tags, change: ['inbox.tags', id], suggestions: sel.allTags() }))}
        ${Field({ label: 'Interests' }, TagInput({ key: `inbox-interests-${id}`, value: merged.interests, change: ['inbox.set', id, 'interests'] }))}`,
      [...merged.tags, ...merged.interests].slice(0, 4).join(', '),
    )}

    ${Group(
      s,
      'work',
      'Work & studies',
      html`${Pills({ value: merged.occupation, options: OCCUPATIONS, change: (v) => onClick('inbox.set', id, 'occupation', v) })}
        <div class="grid grid-cols-2 gap-3">
          ${Text(id, merged, 'job', { label: merged.occupation === 'retired' ? 'Former job' : 'Job' })}
          ${Text(id, merged, 'company', { label: 'Company' })}
        </div>
        ${Question('Studies', Pills({ value: merged.education_level, options: EDUCATION_LEVELS, change: (v) => onClick('inbox.set', id, 'education_level', v) }))}
        ${Text(id, merged, 'education', { label: studies ? 'School / university' : 'Studied at' })}`,
      [merged.job, merged.company].filter(Boolean).join(' · '),
    )}

    ${Group(
      s,
      'name',
      'Name & birthday',
      html`<div class="grid grid-cols-2 gap-3">
          ${Text(id, merged, 'first_name', { label: 'First name' })}
          ${Text(id, merged, 'last_name', { label: 'Last name' })}
          ${Text(id, merged, 'nickname', { label: 'Nickname' })}
          ${Text(id, merged, 'birthday', { type: 'date', label: 'Birthday' })}
        </div>
        <p class="text-2xs text-muted">No year? Use 1604 — only the day and month will show.</p>`,
      merged.birthday ? formatBirthday(merged.birthday) : '',
    )}

    ${Group(
      s,
      'reach',
      'Phone, email & socials',
      html`<div class="grid grid-cols-2 gap-3">
          ${Text(id, merged, 'phone', { type: 'tel', label: 'Phone' })}
          ${Text(id, merged, 'email', { type: 'email', label: 'Email' })}
          ${SOCIALS.map(([kind, label, placeholder]) =>
            Field(
              { label },
              html`<input class="${inputCls}" data-key="inbox-social-${kind}-${id}" placeholder="${placeholder}" autocapitalize="none" autocomplete="off" value="${merged.socials[kind] ?? ''}" ${onInput('inbox.social', id, kind)}>`,
            ),
          )}
        </div>`,
    )}

    ${Group(
      s,
      'rhythm',
      'Staying in touch',
      html`${Question(
          'How often would you like to be in touch?',
          Pills({ value: merged.frequency_days, options: RHYTHMS, change: (v) => onClick('inbox.set', id, 'frequency_days', v) }),
        )}
        <label class="flex items-center gap-2.5 text-sm">
          <input type="checkbox" ${merged.to_meet_again ? raw('checked') : ''} ${onChange('inbox.meetAgain', id)} class="h-4 w-4 accent-ink">
          Worth meeting again
        </label>`,
      RHYTHMS.find(([v]) => v === merged.frequency_days)?.[1] ?? '',
    )}

    ${Group(
      s,
      'notes',
      'Notes',
      html`<textarea class="${inputCls} min-h-24" data-key="inbox-notes-${id}" placeholder="Anything worth remembering" ${onInput('inbox.text', id, 'notes')}>\n${merged.notes ?? ''}</textarea>
        ${Field(
          { label: 'Gift ideas' },
          html`<textarea class="${inputCls} min-h-16" data-key="inbox-gifts-${id}" placeholder="Sizes, allergies, ideas" ${onInput('inbox.text', id, 'gift_notes')}>\n${merged.gift_notes ?? ''}</textarea>`,
        )}`,
    )}

    <button type="button" ${onClick('inbox.full', id)} class="w-full py-2 text-center text-2xs text-muted underline-offset-2 hover:underline">Open the full form</button>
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
