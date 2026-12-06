// One person's file: status, warmth, ideas, details, reminders, gifts,
// value exchanged, opportunities, links to others and the timeline (port
// of ContactDetail.tsx). Overlay: { kind: 'contact', id, state }.
//
// Handlers find their sheet by its index in the overlay stack, so two
// stacked contact sheets (A → Knows → B) keep separate drafts.

import { html, on, onChange, onClick, onInput, raw, render } from '../ui/core.js';
import {
  Avatar,
  Card,
  Chip,
  Pills,
  STATUS_LABELS,
  Section,
  Sheet,
  StatusDot,
  contactDisplayName,
  inputCls,
} from '../ui/components.js';
import { nav, pop, push } from '../ui/nav.js';
import * as sel from '../selectors.js';
import {
  blankConnection,
  blankOpportunity,
  blankReminder,
  blankValueLog,
  completeReminder,
  saveConnection,
  saveContact,
  saveOpportunity,
  saveReminder,
  saveValueLog,
  softDelete,
  updateContact,
} from '../lib/api.js';
import { addDays, ageFromBirthday, daysAgo, formatBirthday, formatDate, timeAgo, todayYmd } from '../lib/dates.js';
import { contactStatus } from '../lib/logic/status.js';
import { activityIdeas, followUpSuggestions, reconnectPretexts } from '../lib/logic/suggestions.js';
import { computeReciprocity, warmthScore } from '../lib/logic/warmth.js';
import { countryName } from '../lib/geo.js';
import { Flag, Icon } from '../ui/components.js';
import { CLOSENESS, MOODS, OPINIONS, SOCIALS, roleLabel, roleOf, socialUrl } from '../lib/labels.js';
import { interactionLabel } from '../lib/interaction-types.js';
import {
  CIRCLES,
  EDUCATION_LEVELS,
  ENERGIES,
  FAMILY_ROLES,
  GOAL_TYPES,
  LINK_TYPES,
  OCCUPATIONS,
  PIPELINES,
  labelOf,
} from '../lib/labels.js';

const OPP_TYPES = [
  ['job', 'Job'],
  ['mission', 'Mission'],
  ['client', 'Client'],
  ['partnership', 'Partnership'],
  ['investment', 'Investment'],
  ['advice', 'Advice'],
];

const REPEATS = [
  [0, 'Once'],
  [7, 'Every week'],
  [14, 'Every 2 weeks'],
  [30, 'Every month'],
  [90, 'Every 3 months'],
  [365, 'Every year'],
];

const CONNECT_KINDS = [
  ['know_each_other', 'Know each other'],
  ['colleagues', 'Colleagues'],
  ['family', 'Family'],
  ['introduced', 'I introduced them'],
];

function option(value, label, current) {
  return html`<option value="${value}" ${String(value) === String(current) ? raw('selected') : ''}>${label}</option>`;
}

/** State of the contact sheet at `index` in the stack, initialised on first use. */
function stateAt(index) {
  const overlay = nav.overlays[index];
  if (!overlay || overlay.kind !== 'contact') return null;
  const s = overlay.state;
  s.showSuggestions ??= false;
  s.reminderDraft ??= '';
  s.reminderDue ??= addDays(todayYmd(), 1);
  s.reminderRepeat ??= 0;
  s.oppType ??= 'job';
  s.connectKind ??= 'know_each_other';
  s.revealSensitive ??= false;
  s.giftDraft ??= '';
  s.valueDraft ??= '';
  s.oppDraft ??= '';
  s.connectDraft ??= '';
  return s;
}

const copy = (text) => void navigator.clipboard?.writeText(text);

// ---------------------------------------------------------------- handlers

on('detail.close', () => pop());
on('detail.edit', (_e, _el, id) => push({ kind: 'edit-contact', id }));
on('detail.log', (_e, _el, id) => push({ kind: 'log', contactId: id }));
on('detail.prepare', (_e, _el, id) => push({ kind: 'prepare', id }));
on('detail.open', (_e, _el, id) => push({ kind: 'contact', id }));
on('detail.copy', (_e, _el, text) => copy(text));

on('detail.ideas', (_e, _el, index) => {
  const s = stateAt(index);
  if (!s) return;
  s.showSuggestions = !s.showSuggestions;
  render();
});

on('detail.reveal', (_e, _el, index) => {
  const s = stateAt(index);
  if (!s) return;
  s.revealSensitive = !s.revealSensitive;
  render();
});

on('detail.stillAccurate', (_e, _el, id) => {
  const c = sel.contact(id);
  if (c) void saveContact({ ...c }, false);
});

/** Text drafts; `redraw` when a button's disabled state depends on the text. */
on('detail.draft', (_e, el, index, field, redraw) => {
  const s = stateAt(index);
  if (!s) return;
  s[field] = el.value;
  if (redraw) render();
});

// Reminders
on('detail.reminderDue', (_e, el, index) => {
  const s = stateAt(index);
  if (s && el.value) s.reminderDue = el.value;
});
on('detail.reminderRepeat', (_e, el, index) => {
  const s = stateAt(index);
  if (s) s.reminderRepeat = Number(el.value);
});
on('detail.addReminder', async (_e, _el, index, id) => {
  const s = stateAt(index);
  if (!s || !s.reminderDraft.trim()) return;
  await saveReminder(
    blankReminder({
      contact_id: id,
      title: s.reminderDraft.trim(),
      kind: s.reminderRepeat > 0 ? 'ritual' : 'manual',
      repeat_days: s.reminderRepeat > 0 ? s.reminderRepeat : null,
      due_date: s.reminderDue,
    }),
    true,
  );
  s.reminderDraft = '';
  s.reminderRepeat = 0;
  s.reminderDue = addDays(todayYmd(), 1);
  render();
});
on('detail.doneReminder', (_e, _el, reminderId) => {
  const r = sel.reminders().find((x) => x.id === reminderId);
  if (r) void completeReminder(r);
});
on('detail.removeReminder', (_e, _el, reminderId) => void softDelete('reminder', reminderId));

// Gifts
on('detail.addGift', async (_e, _el, index, id, direction) => {
  const s = stateAt(index);
  const c = sel.contact(id);
  if (!s || !c || !s.giftDraft.trim()) return;
  const gift = { direction, what: s.giftDraft.trim(), date: todayYmd() };
  await updateContact(c.id, { gifts: [...c.gifts, gift] });
  s.giftDraft = '';
  render();
});
on('detail.removeGift', (_e, _el, id, i) => {
  const c = sel.contact(id);
  if (c) void updateContact(c.id, { gifts: c.gifts.filter((_, j) => j !== i) });
});

// Value exchanged
on('detail.addValue', async (_e, _el, index, id, direction) => {
  const s = stateAt(index);
  if (!s || !s.valueDraft.trim()) return;
  await saveValueLog(blankValueLog(id, { what: s.valueDraft.trim(), direction }), true);
  s.valueDraft = '';
  render();
});

// Opportunities
on('detail.oppField', (_e, el, oppId, field) => {
  const o = sel.opportunities().find((x) => x.id === oppId);
  if (o) void saveOpportunity({ ...o, [field]: el.value }, false);
});
on('detail.removeOpp', (_e, _el, oppId) => void softDelete('opportunity', oppId));
on('detail.oppType', (_e, el, index) => {
  const s = stateAt(index);
  if (s) s.oppType = el.value;
});
on('detail.addOpp', async (_e, _el, index, id) => {
  const s = stateAt(index);
  if (!s || !s.oppDraft.trim()) return;
  await saveOpportunity(blankOpportunity(id, { title: s.oppDraft.trim(), opp_type: s.oppType }), true);
  s.oppDraft = '';
  render();
});

// Connections
on('detail.connectDraft', (_e, el, index) => {
  const s = stateAt(index);
  if (!s) return;
  s.connectDraft = el.value;
  render();
});
on('detail.connectKind', (_e, el, index) => {
  const s = stateAt(index);
  if (s) s.connectKind = el.value;
});
on('detail.link', async (_e, _el, index, id) => {
  const s = stateAt(index);
  if (!s || !s.connectDraft) return;
  await saveConnection(
    blankConnection(id, s.connectDraft, {
      kind: s.connectKind,
      intro_date: s.connectKind === 'introduced' ? todayYmd() : null,
    }),
    true,
  );
  s.connectKind = 'know_each_other';
  s.connectDraft = '';
  render();
});
on('detail.followedUp', (_e, _el, connectionId) => {
  const cn = sel.connections().find((x) => x.id === connectionId);
  if (cn) void saveConnection({ ...cn, followed_up: true }, false);
});
on('detail.removeLink', (_e, _el, connectionId) => void softDelete('connection', connectionId));

// Timeline
on('detail.opinion', (_e, _el, id, value) => void updateContact(id, { opinion: value }));
// Typed text is kept as a draft so a redraw (sync runs every few seconds)
// never puts back the old words mid-sentence; it is saved on leaving the field.
const impressionDrafts = new Map();
on('detail.impressionDraft', (_e, el, id) => impressionDrafts.set(id, el.value));
on('detail.impression', async (_e, el, id) => {
  await updateContact(id, { impression: el.value.trim() ? el.value : null });
  impressionDrafts.delete(id);
});
on('detail.removeInteraction', (_e, _el, interactionId) => {
  if (window.confirm('Delete this entry?')) void softDelete('interaction', interactionId);
});

// ---------------------------------------------------------------- sheet

/** A value that opens People showing everyone who shares it. */
function focusLink(kind, value, label, text = label, flag = null) {
  return html`<button type="button" ${onClick('people.focus', kind, value, label)} class="inline-flex items-center gap-1.5 text-left underline decoration-line decoration-1 underline-offset-[3px] transition-colors hover:decoration-ink">${flag ? Flag(flag, 15) : ''}${text}</button>`;
}

function countryLink(code, kind = 'country') {
  if (!code) return '';
  const name = countryName(code);
  return focusLink(kind, code, kind === 'origin' ? `Origins: ${name}` : `In ${name}`, name, code);
}

const join = (parts) => parts.filter(Boolean).reduce((out, p, i) => (i ? html`${out}<span class="text-muted">, </span>${p}` : html`${p}`), '');

export function ContactDetail(overlay) {
  const id = overlay.id;
  const index = nav.overlays.indexOf(overlay);
  const state = stateAt(index);
  const contact = sel.contact(id);
  const interactions = sel.interactionsFor(id);
  const reminders = sel.reminders().filter((r) => r.contact_id === id && !r.done);
  const connections = sel.connections().filter((c) => c.contact_a === id || c.contact_b === id);
  const opportunities = sel.opportunities().filter((o) => o.contact_id === id);
  const valueLogs = sel.valueLogs().filter((v) => v.contact_id === id);
  const contacts = sel.contacts();
  const profile = sel.profile();

  const past = interactions.filter((i) => !i.planned);
  const last = past[0] ?? null;

  if (!contact || contact.deleted || !state) return '';

  const status = contactStatus(contact, last?.date ?? null);
  const warmth = warmthScore(contact, interactions, profile.interests);
  const reciprocity = computeReciprocity(past);
  const sameCity =
    !!profile.city.trim() &&
    !!contact.city &&
    contact.city.trim().toLowerCase() === profile.city.trim().toLowerCase();
  const sharedInterests = contact.interests.filter((i) =>
    profile.interests.some((mine) => mine.toLowerCase().trim() === i.toLowerCase().trim()),
  );
  const staleDays = daysAgo(contact.updated_at);

  const details = [];
  const role = roleOf(contact);
  if (role) details.push(['Role', focusLink('role', `${contact.circle}:${role}`, roleLabel(contact))]);
  if (contact.closeness) {
    const label = labelOf(CLOSENESS, contact.closeness);
    details.push(['Closeness', focusLink('closeness', contact.closeness, label)]);
  }
  if (contact.occupation) details.push(['Occupation', labelOf(OCCUPATIONS, contact.occupation)]);
  if (contact.company) details.push(['Works at', focusLink('company', contact.company, `At ${contact.company}`, [contact.job, contact.company].filter(Boolean).join(' · '))]);
  if (contact.education || contact.education_level) {
    details.push([
      'Education',
      [labelOf(EDUCATION_LEVELS, contact.education_level), contact.education].filter(Boolean).join(' · '),
    ]);
  }
  if (contact.birthday) {
    const age = ageFromBirthday(contact.birthday);
    details.push(['Birthday', `${formatBirthday(contact.birthday)}${age != null && !contact.deceased ? ` (${age})` : ''}`]);
  }
  if (contact.deceased && contact.deceased_date) {
    details.push(['Passed away', formatDate(contact.deceased_date)]);
  }
  if (contact.city || contact.country) {
    details.push(['Lives in', join([contact.city ? focusLink('city', contact.city, `Lives in ${contact.city}`, contact.city) : null, countryLink(contact.country)])]);
  }
  if (contact.address) {
    details.push([
      'Address',
      html`<a href="${`https://maps.apple.com/?q=${encodeURIComponent(contact.address)}`}" target="_blank" rel="noreferrer" class="underline decoration-line underline-offset-[3px]">${contact.address}</a>`,
    ]);
  }
  if (contact.origin_city || contact.origin_country) {
    details.push([
      'Grew up in',
      join([
        contact.origin_city ? focusLink('grew_up', contact.origin_city, `Grew up in ${contact.origin_city}`, contact.origin_city) : null,
        countryLink(contact.origin_country, 'origin'),
      ]),
    ]);
  }
  if (contact.origins.length) {
    details.push(['Origins', html`<span class="flex flex-wrap gap-x-3 gap-y-1">${contact.origins.map((o) => countryLink(o, 'origin'))}</span>`]);
  }
  if (contact.deceased && contact.phone) details.push(['Phone', contact.phone]);
  if (contact.deceased && contact.email) details.push(['Email', contact.email]);
  if (contact.family_notes) details.push(['Family', contact.family_notes]);
  if (contact.circle !== 'family' && (contact.met_place || contact.met_context || contact.met_date || contact.met_city)) {
    details.push([
      'Met',
      join([
        contact.met_place ? focusLink('met_place', contact.met_place, `Met at ${contact.met_place}`, contact.met_place) : null,
        contact.met_context ? focusLink('met_context', contact.met_context, contact.met_context) : null,
        contact.met_city ? focusLink('met_city', contact.met_city, `Met in ${contact.met_city}`, contact.met_city, contact.met_country) : null,
        contact.met_date ? formatDate(contact.met_date) : null,
      ]),
    ]);
  }
  if (contact.introduced_by) details.push(['Introduced by', contact.introduced_by]);
  if (contact.link_type) details.push(['Link', labelOf(LINK_TYPES, contact.link_type)]);
  if (contact.goal || contact.goal_type) {
    details.push(['Goal', [labelOf(GOAL_TYPES, contact.goal_type), contact.goal].filter(Boolean).join(' — ')]);
  }
  if (contact.gift_notes) details.push(['Gift notes', contact.gift_notes]);

  // "Sensitive" is the privacy level that actually changes what is on screen:
  // the personal fields stay hidden until you ask for them, so the app can be
  // open on a desk without showing someone's family situation to a passer-by.
  const hidesSensitive = contact.privacy === 'sensitive';
  const revealSensitive = state.revealSensitive;
  const SENSITIVE_LABELS = new Set(['Family', 'Gift notes', 'Phone', 'Email']);
  const visibleDetails =
    hidesSensitive && !revealSensitive ? details.filter(([label]) => !SENSITIVE_LABELS.has(label)) : details;

  const key = (name) => `detail-${index}-${name}`;
  const draft = (field, redraw = false) => onInput('detail.draft', index, field, redraw);

  return Sheet(
    {
      title: contactDisplayName(contact),
      close: onClick('detail.close'),
      wide: true,
      scrollKey: `contact:${index}:${contact.id}`,
      action: html`<button type="button" ${onClick('detail.edit', contact.id)} class="font-medium">Edit</button>`,
    },
    html`
      <div class="mb-6 flex items-center gap-4">
        ${Avatar(contact, 'lg')}
        <div class="min-w-0 flex-1">
          <div class="text-lg font-semibold leading-tight">${contactDisplayName(contact)}</div>
          ${contact.job || contact.company || contact.occupation
            ? html`<div class="mt-0.5 text-sm text-muted">
                ${[contact.job, contact.company].filter(Boolean).join(' · ') || labelOf(OCCUPATIONS, contact.occupation)}
              </div>`
            : ''}
          <div class="mt-1.5 flex flex-wrap items-center gap-1.5 text-2xs text-muted">
            ${StatusDot(status)}
            <span>${STATUS_LABELS[status]}</span>
            ${!contact.deceased ? html`<span>· ${warmth} warmth</span>` : ''}
            ${contact.privacy !== 'normal' ? html`<span>· ${contact.privacy}</span>` : ''}
          </div>
          <div class="mt-2 flex flex-wrap gap-1">
            ${Chip({ label: labelOf(CIRCLES, contact.circle), click: onClick('people.focus', 'circle', contact.circle, labelOf(CIRCLES, contact.circle)) })}
            ${roleOf(contact) ? Chip({ label: roleLabel(contact), click: onClick('people.focus', 'role', `${contact.circle}:${roleOf(contact)}`, roleLabel(contact)) }) : ''}
            ${contact.closeness ? Chip({ label: labelOf(CLOSENESS, contact.closeness), click: onClick('people.focus', 'closeness', contact.closeness, labelOf(CLOSENESS, contact.closeness)) }) : ''}
            ${contact.energy ? Chip({ label: labelOf(ENERGIES, contact.energy) }) : ''}
            ${contact.pipeline ? Chip({ label: labelOf(PIPELINES, contact.pipeline) }) : ''}
          </div>
        </div>
      </div>

      ${contact.deceased
        ? Card(
            { className: 'mb-6 border-l-2 border-l-muted' },
            html`<p class="text-xs leading-relaxed text-muted">
              In memory${contact.deceased_date ? ` · ${formatDate(contact.deceased_date)}` : ''}. Their
              profile stays here, untouched and editable. Racine will not suggest reaching out.
            </p>`,
          )
        : ''}

      ${!contact.deceased && (!hidesSensitive || revealSensitive) ? Reach(contact) : ''}

      <div class="mb-7 grid grid-cols-3 gap-2">
        <button type="button" ${onClick('detail.log', contact.id)} class="rounded-lg bg-ink py-2.5 text-xs font-medium text-page">Log</button>
        <button type="button" ${onClick('detail.prepare', contact.id)} class="rounded-lg border border-line py-2.5 text-xs">Prepare</button>
        <button type="button" ${onClick('detail.ideas', index)} class="rounded-lg border border-line py-2.5 text-xs" ${contact.deceased ? raw('disabled') : ''}>Ideas</button>
      </div>

      ${staleDays > 180 && !contact.deceased
        ? Card(
            { className: 'mb-6 border-l-2 border-l-warn' },
            html`<div class="text-sm">This profile has not changed in ${Math.floor(staleDays / 30)} months. Still accurate?</div>
              <div class="mt-3 flex gap-2">
                <button type="button" ${onClick('detail.stillAccurate', contact.id)} class="rounded-md border border-line px-3 py-1.5 text-2xs">Still accurate</button>
                <button type="button" ${onClick('detail.edit', contact.id)} class="rounded-md border border-line px-3 py-1.5 text-2xs">Update</button>
              </div>`,
          )
        : ''}

      ${Card(
        { className: 'mb-6 space-y-2.5' },
        html`<div class="text-2xs uppercase tracking-[0.1em] text-muted">What you think of them</div>
          ${Pills({ value: contact.opinion, options: OPINIONS, change: (v) => onClick('detail.opinion', contact.id, v) })}
          <textarea class="${inputCls} min-h-14" data-key="${key('impression')}" placeholder="In a few words: funny, generous, always late…" ${onInput('detail.impressionDraft', contact.id)} ${onChange('detail.impression', contact.id)}>\n${impressionDrafts.get(contact.id) ?? contact.impression ?? ''}</textarea>`,
      )}

      ${last
        ? Card(
            { className: 'mb-6' },
            html`<div class="text-2xs uppercase tracking-[0.1em] text-muted">Last exchange · ${timeAgo(last.date)}${last.mood ? ` · ${labelOf(MOODS, last.mood)}` : ''}</div>
              <div class="mt-1.5 text-sm">${last.summary || last.notes || interactionLabel(last.type)}</div>
              ${(contact.last_topic || last.summary) && !contact.deceased
                ? html`<div class="mt-2 text-2xs text-muted">
                    Next: ask how “${(last.summary || contact.last_topic).slice(0, 60)}” turned out.
                  </div>`
                : ''}`,
          )
        : ''}

      ${state.showSuggestions && !contact.deceased ? Suggestions(contact, last) : ''}

      ${sharedInterests.length > 0 || sameCity
        ? Section(
            { title: 'In common with you' },
            Card(
              {},
              html`<div class="flex flex-wrap gap-1">
                ${sameCity ? Chip({ label: `Both in ${contact.city}`, click: onClick('people.focus', 'city', contact.city, `Lives in ${contact.city}`) }) : ''}
                ${sharedInterests.map((i) => Chip({ label: i }))}
              </div>`,
            ),
          )
        : ''}

      ${details.length > 0 ||
      contact.links.length > 0 ||
      contact.interests.length > 0 ||
      contact.tags.length > 0 ||
      contact.notes
        ? Section(
            {
              title: 'Details',
              action: hidesSensitive
                ? html`<button type="button" ${onClick('detail.reveal', index)} class="text-2xs text-muted underline">
                    ${revealSensitive ? 'Hide sensitive details' : 'Show sensitive details'}
                  </button>`
                : '',
            },
            Card(
              {},
              html`<dl class="space-y-2.5">
                  ${visibleDetails.map(
                    ([label, value]) => html`<div class="flex items-baseline gap-3 text-sm">
                      <dt class="w-24 shrink-0 text-2xs uppercase tracking-[0.08em] text-muted">${label}</dt>
                      <dd class="min-w-0 flex-1">${value}</dd>
                    </div>`,
                  )}
                  ${contact.links.length > 0
                    ? html`<div class="flex gap-3 text-sm">
                        <dt class="w-24 shrink-0 text-2xs uppercase tracking-[0.08em] text-muted">Links</dt>
                        <dd class="flex min-w-0 flex-1 flex-wrap gap-2">
                          ${contact.links.map(
                            (l) => html`<a href="${l.url.startsWith('http') ? l.url : `https://${l.url}`}" target="_blank" rel="noreferrer" class="underline">${l.label}</a>`,
                          )}
                        </dd>
                      </div>`
                    : ''}
                </dl>
                ${contact.interests.length > 0 || contact.tags.length > 0
                  ? html`<div class="mt-4 flex flex-wrap gap-1 border-t border-line pt-3">
                      ${contact.interests.map((i) => Chip({ label: i, click: onClick('people.focus', 'interest', i, `Into ${i}`) }))}
                      ${contact.tags.map((t) => Chip({ label: `#${t}`, click: onClick('people.focus', 'tag', t, `#${t}`) }))}
                    </div>`
                  : ''}
                ${contact.notes && (!hidesSensitive || revealSensitive)
                  ? html`<p class="mt-4 whitespace-pre-wrap border-t border-line pt-3 text-sm leading-relaxed text-muted">${contact.notes}</p>`
                  : ''}
                ${hidesSensitive && !revealSensitive
                  ? html`<p class="mt-4 border-t border-line pt-3 text-2xs text-muted">
                      Notes, family, gift and contact details are hidden because this person is marked
                      sensitive.
                    </p>`
                  : ''}`,
            ),
          )
        : ''}

      ${reciprocity.me + reciprocity.them >= 3
        ? Section(
            { title: 'Reciprocity' },
            Card(
              {},
              html`<div class="flex h-1.5 overflow-hidden rounded-full bg-soft">
                  <div class="bg-ink" style="width: ${(reciprocity.me / (reciprocity.me + reciprocity.them)) * 100}%"></div>
                </div>
                <div class="mt-2 flex justify-between text-2xs text-muted">
                  <span>You reached out (${Math.round(reciprocity.me)})</span>
                  <span>They did (${Math.round(reciprocity.them)})</span>
                </div>
                ${reciprocity.balance < -0.6
                  ? html`<div class="mt-2 text-2xs text-muted">You are carrying this one — it is fine to let them come to you.</div>`
                  : ''}`,
            ),
          )
        : ''}

      <div class="masonry">
        ${Section(
          { title: 'Reminders' },
          html`<div class="space-y-1.5">
            ${reminders.map((r) =>
              Card(
                {},
                html`<div class="flex items-center gap-2">
                  <div class="min-w-0 flex-1">
                    <div class="truncate text-sm">${r.title}</div>
                    <div class="text-2xs text-muted">
                      ${r.kind.replace(/_/g, ' ')} · ${formatDate(r.due_date)}${r.repeat_days ? ` · every ${r.repeat_days} days` : ''}
                    </div>
                  </div>
                  <button type="button" ${onClick('detail.doneReminder', r.id)} class="rounded-md border border-line px-2.5 py-1 text-2xs">Done</button>
                  <button type="button" aria-label="Delete reminder" ${onClick('detail.removeReminder', r.id)} class="px-1 text-2xs text-muted">Remove</button>
                </div>`,
              ),
            )}
            ${Card(
              { className: 'space-y-2' },
              html`<input class="${inputCls}" data-key="${key('reminder')}" placeholder="New reminder…" value="${state.reminderDraft}" ${draft('reminderDraft', true)}>
                <div class="flex gap-2">
                  <input type="date" aria-label="Due date" class="${inputCls}" data-key="${key('reminder-due')}" value="${state.reminderDue}" ${onInput('detail.reminderDue', index)}>
                  <select aria-label="Repeat" class="${inputCls}" data-key="${key('reminder-repeat')}" ${onChange('detail.reminderRepeat', index)}>
                    ${REPEATS.map(([v, label]) => option(v, label, state.reminderRepeat))}
                  </select>
                  <button type="button" ${!state.reminderDraft.trim() ? raw('disabled') : ''} ${onClick('detail.addReminder', index, contact.id)} class="rounded-lg bg-ink px-4 text-sm text-page disabled:opacity-25">Add</button>
                </div>`,
            )}
          </div>`,
        )}

        ${Section(
          { title: 'Gifts' },
          Card(
            {},
            html`${contact.gifts.length > 0
                ? html`<ul class="mb-3 space-y-1.5 text-sm">
                    ${contact.gifts.map(
                      (g, i) => html`<li class="flex justify-between gap-2">
                        <span>
                          <span class="text-2xs uppercase tracking-[0.08em] text-muted">${g.direction === 'given' ? 'Gave' : 'Got'}</span>
                          ${g.what}
                        </span>
                        <span class="flex items-center gap-2 text-2xs text-muted">
                          ${formatDate(g.date)}
                          <button type="button" aria-label="Remove gift" ${onClick('detail.removeGift', contact.id, i)} class="underline">Remove</button>
                        </span>
                      </li>`,
                    )}
                  </ul>`
                : ''}
              <div class="flex gap-2">
                <input class="${inputCls}" data-key="${key('gift')}" placeholder="Gift…" value="${state.giftDraft}" ${draft('giftDraft')}>
                <button type="button" ${onClick('detail.addGift', index, contact.id, 'given')} class="whitespace-nowrap rounded-lg border border-line px-3 text-2xs">Gave</button>
                <button type="button" ${onClick('detail.addGift', index, contact.id, 'received')} class="whitespace-nowrap rounded-lg border border-line px-3 text-2xs">Got</button>
              </div>`,
          ),
        )}

        ${Section(
          { title: 'Value exchanged' },
          Card(
            {},
            html`${valueLogs.length > 0
                ? html`<ul class="mb-3 space-y-1.5 text-sm">
                    ${valueLogs.map(
                      (v) => html`<li class="flex justify-between gap-2">
                        <span>
                          <span class="text-2xs uppercase tracking-[0.08em] text-muted">${v.direction === 'given' ? 'Gave' : 'Received'}</span>
                          ${v.what}
                        </span>
                        <span class="text-2xs text-muted">${formatDate(v.date)}</span>
                      </li>`,
                    )}
                  </ul>`
                : ''}
              <div class="flex gap-2">
                <input class="${inputCls}" data-key="${key('value')}" placeholder="Intro, advice, referral…" value="${state.valueDraft}" ${draft('valueDraft')}>
                <button type="button" ${onClick('detail.addValue', index, contact.id, 'given')} class="whitespace-nowrap rounded-lg border border-line px-3 text-2xs">Gave</button>
                <button type="button" ${onClick('detail.addValue', index, contact.id, 'received')} class="whitespace-nowrap rounded-lg border border-line px-3 text-2xs">Got</button>
              </div>`,
          ),
        )}

        ${Section(
          { title: 'Opportunities' },
          Card(
            {},
            html`${opportunities.length > 0
                ? html`<ul class="mb-3 space-y-2 text-sm">
                    ${opportunities.map(
                      (o) => html`<li class="flex items-center justify-between gap-2">
                        <span class="min-w-0 flex-1 truncate">${o.title}</span>
                        <select aria-label="Opportunity type" class="rounded-md border border-line bg-transparent px-1.5 py-0.5 text-2xs" ${onChange('detail.oppField', o.id, 'opp_type')}>
                          ${OPP_TYPES.map(([v, label]) => option(v, label, o.opp_type))}
                        </select>
                        <select class="rounded-md border border-line bg-transparent px-1.5 py-0.5 text-2xs" ${onChange('detail.oppField', o.id, 'status')}>
                          ${['open', 'active', 'won', 'lost'].map((v) => option(v, v, o.status))}
                        </select>
                        <button type="button" aria-label="Remove opportunity" ${onClick('detail.removeOpp', o.id)} class="text-2xs text-muted">Remove</button>
                      </li>`,
                    )}
                  </ul>`
                : ''}
              <div class="flex flex-wrap gap-2 sm:flex-nowrap">
                <input class="${inputCls} basis-full sm:basis-auto" data-key="${key('opp')}" placeholder="Job, mission, client…" value="${state.oppDraft}" ${draft('oppDraft', true)}>
                <select aria-label="New opportunity type" class="${inputCls} flex-1 sm:w-auto sm:flex-none" data-key="${key('opp-type')}" ${onChange('detail.oppType', index)}>
                  ${OPP_TYPES.map(([v, label]) => option(v, label, state.oppType))}
                </select>
                <button type="button" ${!state.oppDraft.trim() ? raw('disabled') : ''} ${onClick('detail.addOpp', index, contact.id)} class="rounded-lg bg-ink px-4 text-sm text-page disabled:opacity-25">Add</button>
              </div>`,
          ),
        )}

        ${Section(
          { title: 'Knows' },
          Card(
            {},
            html`${connections.length > 0
                ? html`<ul class="mb-3 space-y-2 text-sm">
                    ${connections.map((cn) => {
                      const otherId = cn.contact_a === contact.id ? cn.contact_b : cn.contact_a;
                      const other = contacts.find((c) => c.id === otherId);
                      if (!other) return '';
                      return html`<li class="flex items-center justify-between gap-2">
                        <button type="button" class="min-w-0 flex-1 truncate text-left underline" ${onClick('detail.open', other.id)}>
                          ${contactDisplayName(other)}
                          <span class="ml-1.5 text-2xs text-muted no-underline">${cn.kind.replace(/_/g, ' ')}</span>
                        </button>
                        ${cn.kind === 'introduced' && !cn.followed_up
                          ? html`<button type="button" ${onClick('detail.followedUp', cn.id)} class="whitespace-nowrap rounded-md border border-line px-2 py-1 text-2xs">Intro follow-up</button>`
                          : ''}
                        <button type="button" aria-label="Remove link" ${onClick('detail.removeLink', cn.id)} class="text-2xs text-muted">Remove</button>
                      </li>`;
                    })}
                  </ul>`
                : ''}
              <div class="flex flex-wrap gap-2 sm:flex-nowrap">
                <select class="${inputCls} basis-full sm:basis-auto" data-key="${key('connect')}" ${onChange('detail.connectDraft', index)}>
                  ${option('', 'Link to another person…', state.connectDraft)}
                  ${contacts
                    .filter(
                      (c) =>
                        c.id !== contact.id &&
                        !connections.some((cn) => cn.contact_a === c.id || cn.contact_b === c.id),
                    )
                    .map((c) => option(c.id, contactDisplayName(c), state.connectDraft))}
                </select>
                <select aria-label="How they know each other" class="${inputCls} flex-1 sm:w-auto sm:flex-none" data-key="${key('connect-kind')}" ${onChange('detail.connectKind', index)}>
                  ${CONNECT_KINDS.map(([v, label]) => option(v, label, state.connectKind))}
                </select>
                <button type="button" ${!state.connectDraft ? raw('disabled') : ''} ${onClick('detail.link', index, contact.id)} class="rounded-lg bg-ink px-4 text-sm text-page disabled:opacity-25">Link</button>
              </div>`,
          ),
        )}

        ${Section(
          { title: 'Timeline' },
          interactions.length === 0
            ? Card({}, html`<div class="text-sm text-muted">No interactions logged yet.</div>`)
            : html`<div class="space-y-1.5">
                ${interactions.map((i) =>
                  Card(
                    {},
                    html`<div class="flex items-start gap-3">
                      <div class="min-w-0 flex-1">
                        <div class="text-sm">
                          ${i.summary || interactionLabel(i.type)}
                          ${i.planned ? html`<span class="ml-2 rounded border border-line px-1.5 py-0.5 text-2xs text-muted">planned</span>` : ''}
                          ${i.needs_reply ? html`<span class="ml-2 rounded border border-line px-1.5 py-0.5 text-2xs text-muted">awaiting reply</span>` : ''}
                        </div>
                        ${i.notes ? html`<div class="mt-1 whitespace-pre-wrap text-2xs leading-relaxed text-muted">${i.notes}</div>` : ''}
                        <div class="mt-1 text-2xs text-muted opacity-70">${[interactionLabel(i.type), i.mood ? labelOf(MOODS, i.mood) : null, formatDate(i.date)].filter(Boolean).join(' · ')}</div>
                      </div>
                      <button type="button" ${onClick('detail.removeInteraction', i.id)} class="text-2xs text-muted">Remove</button>
                    </div>`,
                  ),
                )}
              </div>`,
        )}
      </div>
    `,
  );
}

/** "Ideas": follow-up messages, pretexts and activities. */
function Suggestions(contact, last) {
  return Section(
    { title: 'Reach-out ideas' },
    html`<div class="space-y-1.5">
      ${followUpSuggestions(contact, last).map((s) =>
        Card(
          {},
          html`<div class="text-2xs text-muted">${s.reason}</div>
            <div class="mt-1.5 text-sm leading-relaxed">${s.message}</div>
            <button type="button" ${onClick('detail.copy', s.message)} class="mt-2 text-2xs text-muted underline">Copy</button>`,
        ),
      )}
      ${Card(
        {},
        html`<div class="text-2xs uppercase tracking-[0.1em] text-muted">Pretexts</div>
          <ul class="mt-1.5 space-y-1 text-sm">
            ${reconnectPretexts(contact).map((p) => html`<li class="text-muted">${p}</li>`)}
          </ul>`,
      )}
      ${Card(
        {},
        html`<div class="text-2xs uppercase tracking-[0.1em] text-muted">Activity ideas</div>
          <ul class="mt-1.5 space-y-1 text-sm">
            ${activityIdeas(contact).map((a) => html`<li class="text-muted">${a}</li>`)}
          </ul>`,
      )}
    </div>`,
  );
}

const REACH_BUTTON = 'flex items-center gap-1.5 rounded-lg border border-line px-3 py-2 text-xs transition-colors active:bg-soft lg:hover:bg-soft';

/** Every way to reach them, one tap each: call, text, email, and their apps. */
function Reach(contact) {
  const buttons = [];
  const tel = (v) => v.replace(/[^\d+]/g, '');
  if (contact.phone) {
    buttons.push(html`<a href="${`tel:${tel(contact.phone)}`}" class="${REACH_BUTTON}">${Icon('phone', { size: 14 })}${contact.phone}</a>`);
    buttons.push(html`<a href="${`sms:${tel(contact.phone)}`}" class="${REACH_BUTTON}">${Icon('message', { size: 14 })}Message</a>`);
  }
  for (const p of contact.extra_phones) {
    buttons.push(html`<a href="${`tel:${tel(p.value)}`}" class="${REACH_BUTTON}">${Icon('phone', { size: 14 })}${p.value}${p.label ? html`<span class="text-muted">${p.label}</span>` : ''}</a>`);
  }
  for (const e of [contact.email, ...contact.extra_emails.map((x) => x.value)].filter(Boolean)) {
    buttons.push(html`<a href="${`mailto:${e}`}" class="${REACH_BUTTON}">${Icon('mail', { size: 14 })}${e}</a>`);
  }
  for (const [kind, label] of SOCIALS) {
    // WhatsApp works on the phone number too, when no other one is saved.
    const value = contact.socials[kind] ?? (kind === 'whatsapp' && contact.phone?.trim().startsWith('+') ? contact.phone : null);
    const url = socialUrl(kind, value);
    if (url) buttons.push(html`<a href="${url}" target="_blank" rel="noreferrer" class="${REACH_BUTTON}">${Icon('link', { size: 14 })}${label}</a>`);
  }
  if (!buttons.length) return '';
  return html`<div class="mb-4 flex flex-wrap gap-2">${buttons}</div>`;
}
