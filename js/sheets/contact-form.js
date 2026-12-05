// Full edit form for a person (port of ContactForm.tsx). Overlay:
// { kind: 'edit-contact', id?, state } — no id means a new contact.

import { html, on, onChange, onClick, onInput, raw, render } from '../ui/core.js';
import { Card, ChoiceGrid, Field, Icon, PrimaryButton, Sheet, TagInput, inputCls } from '../ui/components.js';
import { CityPicker } from '../ui/city-picker.js';
import { nav, pop } from '../ui/nav.js';
import { contact as contactById } from '../selectors.js';
import { blankContact, deleteContact, saveContact } from '../lib/api.js';
import { resizeToDataUrl } from '../lib/media.js';
import {
  CIRCLES,
  EDUCATION_LEVELS,
  ENERGIES,
  FAMILY_ROLES,
  GOAL_TYPES,
  LINK_TYPES,
  OCCUPATIONS,
  PIPELINES,
  PRIVACIES,
} from '../lib/labels.js';

/** The open edit sheet (there is at most one). */
function current() {
  return nav.overlays.findLast((o) => o.kind === 'edit-contact');
}

function patch(p) {
  const overlay = current();
  if (overlay?.state.contact) overlay.state.contact = { ...overlay.state.contact, ...p };
}

function linksFromText(text) {
  return text
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean)
    .map((url) => {
      let label = 'link';
      try {
        label = new URL(url.startsWith('http') ? url : `https://${url}`).hostname.replace(/^www\./, '').split('.')[0];
      } catch {
        /* keep default label */
      }
      return { label, url };
    });
}

// Text fields: `nullable` turns an empty field into null, as before. Only
// the first name re-renders — the Save button depends on it.
on('form.text', (_e, el, field, nullable) => {
  patch({ [field]: nullable ? el.value || null : el.value });
  if (field === 'first_name') render();
});
on('form.number', (_e, el, field) => {
  patch({ [field]: el.value ? Number(el.value) : null });
});
on('form.links', (_e, el) => {
  const overlay = current();
  if (!overlay) return;
  overlay.state.linksText = el.value;
  patch({ links: linksFromText(el.value) });
});
on('form.select', (_e, el, field, allowNone) => {
  const v = el.value || null;
  if (!allowNone && !v) return;
  patch({ [field]: v });
  render();
});
/** Values reported by shared components (TagInput, CityPicker) arrive last. */
on('form.set', (_e, _el, field, value) => {
  patch({ [field]: value });
  render();
});
on('form.circle', (_e, _el, v) => {
  const c = current()?.state.contact;
  if (!v || !c) return;
  patch({ circle: v, family_role: v === 'family' ? c.family_role : null });
  render();
});
on('form.place', (_e, _el, prefix, p) => {
  patch({ [`${prefix}city`]: p.city, [`${prefix}country`]: p.country, [`${prefix}lat`]: p.lat, [`${prefix}lng`]: p.lng });
  render();
});
on('form.check', (_e, el, field) => {
  patch({ [field]: el.checked });
  render();
});
on('form.deceased', (_e, el) => {
  const c = current()?.state.contact;
  if (!c) return;
  patch({ deceased: el.checked, deceased_date: el.checked ? c.deceased_date : null });
  render();
});
on('form.photo-pick', (_e, el) => {
  el.parentElement.querySelector('input[type="file"]')?.click();
});
on('form.photo', async (_e, el) => {
  const overlay = current();
  const file = el.files?.[0];
  if (!file || !overlay) return;
  const photo = await resizeToDataUrl(file);
  if (overlay.state.contact) overlay.state.contact = { ...overlay.state.contact, photo };
  render();
});
on('form.save', async () => {
  const overlay = current();
  if (!overlay?.state.contact || !overlay.state.contact.first_name.trim()) return; // the header Save too
  await saveContact(overlay.state.contact, !overlay.id);
  pop();
});
on('form.delete', async () => {
  const overlay = current();
  if (!overlay?.id) return;
  if (!window.confirm('Delete this person? This can be undone only from a backup.')) return;
  await deleteContact(overlay.id);
  pop();
  pop(); // also close the detail view underneath
});
on('form.close', () => pop());

function Select({ field, value, options, allowNone = true }) {
  return html`<select class="${inputCls}" data-key="form-${field}" ${onChange('form.select', field, allowNone)}>
    ${allowNone ? html`<option value="" ${value == null ? html`selected` : ''}>—</option>` : ''}
    ${options.map(([v, label]) => html`<option value="${v}" ${value === v ? html`selected` : ''}>${label}</option>`)}
  </select>`;
}

function TextInput(contact, field, { type = 'text', nullable = true, placeholder = '' } = {}) {
  return html`<input type="${type}" class="${inputCls}" data-key="form-${field}" ${placeholder ? html`placeholder="${placeholder}"` : ''} value="${contact[field] ?? ''}" ${onInput('form.text', field, nullable)}>`;
}

function TextArea(contact, field, minHeight) {
  // The leading newline is eaten by the HTML parser, so text that starts with one survives.
  return html`<textarea class="${inputCls} ${minHeight}" data-key="form-${field}" ${onInput('form.text', field, true)}>\n${contact[field] ?? ''}</textarea>`;
}

function Checkbox({ checked, binding }) {
  return html`<input type="checkbox" ${checked ? html`checked` : ''} ${binding} class="h-4 w-4 accent-black dark:accent-white">`;
}

export function ContactForm(overlay) {
  const state = overlay.state;
  if (!state.contact) {
    if (overlay.id) {
      const existing = contactById(overlay.id);
      if (existing) state.contact = existing;
    } else {
      state.contact = blankContact();
    }
  }
  const contact = state.contact;
  if (!contact) return '';
  const isFamily = contact.circle === 'family';
  const studies = contact.occupation === 'student' || contact.occupation === 'minor';
  const linksText = state.linksText ?? contact.links.map((l) => l.url).join('\n');

  // Someone can be marked as having passed away — and unmarked, like
  // everything else here. The app then stops nudging about them.
  const passedAway = Card(
    { className: 'space-y-3' },
    html`<label class="flex items-center gap-2.5 text-sm">
        ${Checkbox({ checked: contact.deceased, binding: onChange('form.deceased') })}
        This person has passed away
      </label>
      ${contact.deceased
        ? html`${Field({ label: 'Date (optional)' }, TextInput(contact, 'deceased_date', { type: 'date' }))}
            <p class="text-2xs leading-relaxed text-muted">
              Their profile stays exactly as it is. Racine will stop suggesting follow-ups, and
              their birthday becomes a day of remembrance rather than a reminder.
            </p>`
        : ''}`,
  );

  return Sheet(
    {
      title: overlay.id ? 'Edit' : 'New person',
      close: onClick('form.close'),
      action: html`<button type="button" ${onClick('form.save')} ${contact.first_name.trim() ? '' : raw('disabled')} class="font-medium disabled:opacity-25">Save</button>`,
    },
    html`<div class="space-y-6">
      <div class="flex items-center gap-3">
        <button type="button" ${onClick('form.photo-pick')} class="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-full border border-line bg-soft text-muted">
          ${contact.photo?.startsWith?.('data:') ? html`<img src="${contact.photo}" alt="" class="h-full w-full object-cover">` : Icon('camera', { size: 22 })}
        </button>
        <input type="file" accept="image/*" class="hidden" ${onChange('form.photo')}>
        <div class="flex-1 space-y-2">
          ${TextInput(contact, 'first_name', { nullable: false, placeholder: 'First name' })}
          ${TextInput(contact, 'last_name', { placeholder: 'Last name' })}
        </div>
      </div>

      <div class="grid grid-cols-2 gap-3">
        ${Field({ label: 'Nickname' }, TextInput(contact, 'nickname'))}
        ${Field({ label: 'Birthday' }, TextInput(contact, 'birthday', { type: 'date' }))}
      </div>

      <div class="grid grid-cols-2 gap-3">
        ${Field({ label: 'Phone' }, TextInput(contact, 'phone', { type: 'tel' }))}
        ${Field({ label: 'Email' }, TextInput(contact, 'email', { type: 'email' }))}
      </div>

      ${Field(
        { label: 'Circle' },
        ChoiceGrid({ value: contact.circle, clearable: false, options: CIRCLES, change: (v) => onClick('form.circle', v) }),
      )}

      ${isFamily
        ? Field({ label: 'Relative' }, Select({ field: 'family_role', value: contact.family_role, options: FAMILY_ROLES }))
        : ''}

      ${Field({ label: 'Occupation' }, Select({ field: 'occupation', value: contact.occupation, options: OCCUPATIONS }))}

      <div class="grid grid-cols-2 gap-3">
        ${Field({ label: contact.occupation === 'retired' ? 'Former job' : 'Job' }, TextInput(contact, 'job'))}
        ${Field({ label: 'Company' }, TextInput(contact, 'company'))}
      </div>

      <div class="grid grid-cols-2 gap-3">
        ${Field(
          { label: 'Education level' },
          Select({ field: 'education_level', value: contact.education_level, options: EDUCATION_LEVELS }),
        )}
        ${Field({ label: studies ? 'School / university' : 'Studied at' }, TextInput(contact, 'education'))}
      </div>

      ${Field(
        { label: 'Lives in' },
        CityPicker({
          key: 'form-city',
          value: { city: contact.city, country: contact.country, lat: contact.lat, lng: contact.lng },
          change: ['form.place', ''],
        }),
      )}
      ${Field(
        { label: 'Originally from', hint: 'Shows as a second point on the map.' },
        CityPicker({
          key: 'form-origin',
          value: {
            city: contact.origin_city,
            country: contact.origin_country,
            lat: contact.origin_lat,
            lng: contact.origin_lng,
          },
          change: ['form.place', 'origin_'],
        }),
      )}

      ${Field(
        { label: 'Interests' },
        TagInput({ key: 'form-interests', value: contact.interests, change: ['form.set', 'interests'] }),
      )}
      ${Field({ label: 'Tags' }, TagInput({ key: 'form-tags', value: contact.tags, change: ['form.set', 'tags'] }))}

      ${!isFamily
        ? html`<div class="grid grid-cols-2 gap-3">
              ${Field({ label: 'Met on' }, TextInput(contact, 'met_date', { type: 'date' }))}
              ${Field({ label: 'Met at' }, TextInput(contact, 'met_place'))}
            </div>
            <div class="grid grid-cols-2 gap-3">
              ${Field({ label: 'Context' }, TextInput(contact, 'met_context'))}
              ${Field({ label: 'Introduced by' }, TextInput(contact, 'introduced_by'))}
            </div>`
        : ''}

      <div class="grid grid-cols-2 gap-3">
        ${Field({ label: 'Social energy' }, Select({ field: 'energy', value: contact.energy, options: ENERGIES }))}
        ${Field({ label: 'Link type' }, Select({ field: 'link_type', value: contact.link_type, options: LINK_TYPES }))}
        ${Field(
          { label: 'Relationship goal' },
          Select({ field: 'goal_type', value: contact.goal_type, options: GOAL_TYPES }),
        )}
        ${Field({ label: 'Pipeline stage' }, Select({ field: 'pipeline', value: contact.pipeline, options: PIPELINES }))}
      </div>

      ${Field({ label: 'Goal details' }, TextInput(contact, 'goal'))}

      ${Field(
        { label: 'Contact rhythm', hint: 'Days between touches. Empty uses the circle default.' },
        html`<input type="number" min="1" class="${inputCls}" data-key="form-frequency_days" value="${contact.frequency_days ?? ''}" ${onInput('form.number', 'frequency_days')}>`,
      )}

      ${Field({ label: 'Family notes' }, TextArea(contact, 'family_notes', 'min-h-16'))}
      ${Field({ label: 'Gift notes', hint: 'Sizes, allergies, ideas.' }, TextArea(contact, 'gift_notes', 'min-h-16'))}
      ${Field({ label: 'Notes' }, TextArea(contact, 'notes', 'min-h-24'))}
      ${Field(
        { label: 'Links', hint: 'One URL per line.' },
        html`<textarea class="${inputCls} min-h-16" data-key="form-links" ${onInput('form.links')}>\n${linksText}</textarea>`,
      )}

      ${Field(
        { label: 'Privacy' },
        Select({ field: 'privacy', value: contact.privacy, options: PRIVACIES, allowNone: false }),
      )}

      ${!isFamily
        ? html`<label class="flex items-center gap-2.5 text-sm">
            ${Checkbox({ checked: contact.to_meet_again, binding: onChange('form.check', 'to_meet_again') })}
            Worth meeting again
          </label>`
        : ''}

      ${passedAway}

      ${PrimaryButton({ className: 'w-full', disabled: !contact.first_name.trim(), click: onClick('form.save') }, 'Save')}

      ${overlay.id
        ? html`<button type="button" ${onClick('form.delete')} class="w-full rounded-lg border border-line py-2.5 text-sm text-alert">Delete person</button>`
        : ''}
    </div>`,
  );
}
