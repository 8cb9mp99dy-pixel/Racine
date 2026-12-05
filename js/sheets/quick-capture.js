// Add a person in three short steps (port of QuickCapture.tsx).
// Overlay: { kind: 'capture', state }.

import { afterRender, cls, html, on, onChange, onClick, onInput, render } from '../ui/core.js';
import { ChoiceGrid, Field, GhostButton, Icon, Pills, PrimaryButton, Sheet, TagInput, inputCls } from '../ui/components.js';
import { allTags, metPlaces } from '../selectors.js';
import { CityPicker } from '../ui/city-picker.js';
import { VoiceNoteButton, stopVoice } from '../ui/voice-note.js';
import { nav, pop, replace } from '../ui/nav.js';
import { blankContact, blankReminder, saveContact, saveReminder } from '../lib/api.js';
import { addDays, todayYmd } from '../lib/dates.js';
import { detectPromises } from '../lib/logic/promises.js';
import { resizeToDataUrl } from '../lib/media.js';
import { CIRCLES, CIRCLE_ROLES, CLOSENESS, EDUCATION_LEVELS, MET_CONTEXTS, OCCUPATIONS, roleField } from '../lib/labels.js';

const CONTEXTS = MET_CONTEXTS;

const VOICE_KEY = 'capture-notes';

/** The open capture sheet (there is at most one). */
function current() {
  return nav.overlays.findLast((o) => o.kind === 'capture');
}

function patch(p) {
  const overlay = current();
  if (overlay?.state.contact) overlay.state.contact = { ...overlay.state.contact, ...p };
}

// Text fields: `nullable` turns an empty field into null, as before. Only
// the first name re-renders — Continue depends on it.
on('capture.text', (_e, el, field, nullable) => {
  patch({ [field]: nullable ? el.value || null : el.value });
  if (field === 'first_name') render();
});
/** Choice grids, checkboxes and shared components: the value comes last. */
on('capture.set', (_e, _el, field, value) => {
  patch({ [field]: value });
  render();
});
on('capture.check', (_e, el, field) => {
  patch({ [field]: el.checked });
  render();
});
on('capture.circle', (_e, _el, v) => {
  const c = current()?.state.contact;
  if (!v || !c) return;
  patch({
    circle: v,
    // A role belongs to its circle: switching circle clears it.
    family_role: v === 'family' ? c.family_role : null,
    role: v === c.circle ? c.role : null,
  });
  render();
});
on('capture.context', (_e, _el, ctx) => {
  const c = current()?.state.contact;
  if (!c) return;
  patch({ met_context: c.met_context === ctx ? null : ctx });
  render();
});
on('capture.place', (_e, _el, p) => {
  patch({ city: p.city, country: p.country, lat: p.lat, lng: p.lng });
  render();
});
on('capture.step', (_e, _el, step) => {
  const overlay = current();
  if (!overlay) return;
  overlay.state.step = step;
  render();
});
on('capture.notes', (_e, el) => {
  const overlay = current();
  if (!overlay) return;
  overlay.state.notes = el.value;
  render(); // the promise count below the note follows the text
});
on('capture.voice', (_e, _el, t) => {
  const overlay = current();
  if (!overlay) return;
  const n = overlay.state.notes;
  overlay.state.notes = n ? `${n} ${t}` : t;
  render();
});
on('capture.photo-pick', (_e, el) => {
  el.parentElement.querySelector('input[type="file"]')?.click();
});
on('capture.photo', async (_e, el) => {
  const overlay = current();
  const file = el.files?.[0];
  if (!file || !overlay) return;
  const photo = await resizeToDataUrl(file);
  overlay.state.contact = { ...overlay.state.contact, photo };
  render();
});
on('capture.close', () => {
  stopVoice(VOICE_KEY);
  pop();
});
on('capture.finish', async () => {
  const overlay = current();
  if (!overlay || overlay.state.saving) return;
  // A double tap used to file every detected promise twice.
  overlay.state.saving = true;
  const { contact, notes } = overlay.state;
  const row = { ...contact, notes: notes.trim() || null };
  await saveContact(row, true);
  // Promises hiding in the note become reminders automatically.
  for (const promise of detectPromises(notes)) {
    await saveReminder(
      blankReminder({
        contact_id: row.id,
        title: promise,
        kind: 'promise',
        due_date: addDays(todayYmd(), 3),
        source: promise,
      }),
      true,
    );
  }
  stopVoice(VOICE_KEY);
  replace({ kind: 'contact', id: row.id });
});

function TextInput(contact, field, { type = 'text', nullable = true, placeholder = '' } = {}) {
  return html`<input type="${type}" class="${inputCls}" data-key="capture-${field}" ${placeholder ? html`placeholder="${placeholder}"` : ''} value="${contact[field] ?? ''}" ${onInput('capture.text', field, nullable)}>`;
}

const set = (field) => (v) => onClick('capture.set', field, v);

function StepOne(contact) {
  const isFamily = contact.circle === 'family';
  return html`<div class="space-y-6">
    <div class="flex items-center gap-3">
      <button type="button" ${onClick('capture.photo-pick')} class="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-full border border-line bg-soft text-muted">
        ${contact.photo?.startsWith?.('data:') ? html`<img src="${contact.photo}" alt="" class="h-full w-full object-cover">` : Icon('camera', { size: 22 })}
      </button>
      <input type="file" accept="image/*" capture="environment" class="hidden" ${onChange('capture.photo')}>
      <div class="flex-1 space-y-2">
        ${TextInput(contact, 'first_name', { nullable: false, placeholder: 'First name' })}
        ${TextInput(contact, 'last_name', { placeholder: 'Last name' })}
      </div>
    </div>

    ${Field(
      { label: 'Who are they to you?' },
      html`<div class="space-y-2">
        ${Pills({ value: contact.circle, clearable: false, options: CIRCLES, change: (v) => onClick('capture.circle', v) })}
        ${Pills({ value: contact[roleField(contact.circle)], options: CIRCLE_ROLES[contact.circle] ?? [], change: set(roleField(contact.circle)) })}
      </div>`,
    )}

    ${Field({ label: 'How close?' }, Pills({ value: contact.closeness, options: CLOSENESS, change: set('closeness') }))}

    ${isFamily
      ? ''
      : html`${Field({ label: 'Where did you meet?' }, html`${TextInput(contact, 'met_place', { placeholder: 'Place, school, event' })}
          ${metPlaces().filter((p) => p !== contact.met_place).length
            ? html`<div class="mt-1.5 flex flex-wrap gap-1.5">
                ${metPlaces()
                  .filter((p) => p !== contact.met_place)
                  .slice(0, 6)
                  .map((p) => html`<button type="button" ${onClick('capture.set', 'met_place', p)} class="rounded-full border border-dashed border-line px-2.5 py-1 text-2xs text-muted">${p}</button>`)}
              </div>`
            : ''}`)}
          ${Field(
            { label: 'Context' },
            html`<div class="flex flex-wrap gap-1.5">
              ${CONTEXTS.map(
                (ctx) => html`<button type="button" ${onClick('capture.context', ctx)} class="${cls(
                  'rounded-full border px-3 py-1.5 text-xs transition-colors',
                  contact.met_context === ctx ? 'border-ink bg-ink font-medium text-page' : 'border-line text-muted',
                )}">${ctx}</button>`,
              )}
            </div>`,
          )}
          <div class="grid grid-cols-2 gap-3">
            ${Field({ label: 'When' }, TextInput(contact, 'met_date', { type: 'date' }))}
            ${Field({ label: 'Introduced by' }, TextInput(contact, 'introduced_by'))}
          </div>`}

    ${PrimaryButton(
      { className: 'w-full', disabled: !contact.first_name.trim(), click: onClick('capture.step', 2) },
      'Continue',
    )}
  </div>`;
}

function StepTwo(contact) {
  const isFamily = contact.circle === 'family';
  const o = contact.occupation;
  return html`<div class="space-y-6">
    ${Field(
      { label: 'What do they do?' },
      ChoiceGrid({ value: contact.occupation, options: OCCUPATIONS, columns: 3, change: set('occupation') }),
    )}

    ${o === 'employed' || o === 'self_employed' || o === 'retired' || o === 'other' || o === null
      ? html`<div class="grid grid-cols-2 gap-3">
          ${Field({ label: o === 'retired' ? 'Former job' : 'Job title' }, TextInput(contact, 'job'))}
          ${Field({ label: 'Company' }, TextInput(contact, 'company'))}
        </div>`
      : ''}

    ${o === 'student' || o === 'minor'
      ? html`${Field(
          { label: 'Studying at what level?' },
          ChoiceGrid({ value: contact.education_level, options: EDUCATION_LEVELS, columns: 3, change: set('education_level') }),
        )}
        ${Field({ label: 'School or university' }, TextInput(contact, 'education'))}`
      : ''}

    ${Field(
      { label: 'Where do they live?' },
      CityPicker({
        key: 'capture-city',
        value: { city: contact.city, country: contact.country, lat: contact.lat, lng: contact.lng },
        change: ['capture.place'],
      }),
    )}

    <div class="grid grid-cols-2 gap-3">
      ${Field({ label: 'Phone' }, TextInput(contact, 'phone', { type: 'tel' }))}
      ${Field({ label: 'Email' }, TextInput(contact, 'email', { type: 'email' }))}
    </div>

    ${Field({ label: 'Birthday' }, TextInput(contact, 'birthday', { type: 'date' }))}

    ${Field({ label: 'Tags' }, TagInput({ key: 'capture-tags', value: contact.tags, change: ['capture.set', 'tags'], suggestions: allTags() }))}

    ${!isFamily
      ? html`<label class="flex items-center gap-2.5 text-sm">
          <input type="checkbox" ${contact.to_meet_again ? html`checked` : ''} ${onChange('capture.check', 'to_meet_again')} class="h-4 w-4 accent-ink">
          Brief encounter, but worth meeting again
        </label>`
      : ''}

    <div class="flex gap-2">
      ${GhostButton({ className: 'flex-1', click: onClick('capture.step', 1) }, 'Back')}
      ${PrimaryButton({ className: 'flex-1', click: onClick('capture.step', 3) }, 'Continue')}
    </div>
  </div>`;
}

function StepThree(notes) {
  const promises = detectPromises(notes).length;
  return html`<div class="space-y-6">
    ${Field(
      {
        label: 'Quick note',
        hint: 'Anything you talked about, details worth remembering, or something you promised — promises become reminders on their own.',
      },
      // The leading newline is eaten by the HTML parser, so a note that starts with one survives.
      html`<textarea class="${inputCls} min-h-40" data-key="capture-notes-text" placeholder="Just moved from Lyon, into climbing, I need to send them that article…" ${onInput('capture.notes')}>\n${notes}</textarea>
        <div class="mt-2 flex items-center justify-between">
          ${promises > 0
            ? html`<span class="text-2xs text-ok">${promises} promise${promises > 1 ? 's' : ''} detected</span>`
            : html`<span></span>`}
          ${VoiceNoteButton({ key: VOICE_KEY, change: ['capture.voice'] })}
        </div>`,
    )}

    <div class="flex gap-2">
      ${GhostButton({ className: 'flex-1', click: onClick('capture.step', 2) }, 'Back')}
      ${PrimaryButton({ className: 'flex-1', click: onClick('capture.finish') }, 'Save')}
    </div>
  </div>`;
}

const TITLES = { 1: 'Who is this?', 2: 'A few details', 3: 'Anything to remember?' };

// Fields that took autofocus when their step appeared.
const AUTOFOCUS = { 1: '[data-key="capture-first_name"]', 3: '[data-key="capture-notes-text"]' };

/**
 * Capture in three steps: who they are to you (family first — asking a
 * cousin "where did you meet?" makes no sense), then the facts, then the
 * free note last, once everything structured is already down.
 */
export function QuickCapture(overlay) {
  const state = overlay.state;
  state.step ??= 1;
  state.contact ??= blankContact({ met_date: null });
  state.notes ??= '';
  const { step, contact } = state;

  if (state.shownStep !== step) {
    state.shownStep = step;
    const selector = AUTOFOCUS[step];
    if (selector) afterRender((root) => root.querySelector(selector)?.focus());
  }

  return Sheet(
    { title: TITLES[step], close: onClick('capture.close') },
    step === 1 ? StepOne(contact) : step === 2 ? StepTwo(contact) : StepThree(state.notes),
  );
}
