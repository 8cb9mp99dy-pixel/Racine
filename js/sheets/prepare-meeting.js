// "Before you see them" (port of PrepareMeeting.tsx).
// Overlay: { kind: 'prepare', id, state }.

import { html, on, onClick, render } from '../ui/core.js';
import { Card, Chip, Section, Sheet, contactDisplayName } from '../ui/components.js';
import { nav, pop } from '../ui/nav.js';
import * as sel from '../selectors.js';
import { buildQuiz } from '../lib/logic/quiz.js';
import { formatDate, timeAgo } from '../lib/dates.js';
import { countryName } from '../lib/geo.js';
import { OCCUPATIONS, labelOf } from '../lib/labels.js';

on('prepare.close', () => pop());
on('prepare.reveal', (_e, _el, index, i) => {
  const overlay = nav.overlays[index];
  if (!overlay || overlay.kind !== 'prepare') return;
  overlay.state.revealed = [...(overlay.state.revealed ?? []), i];
  render();
});

/** "Before you see them": one screen — summary, open threads, guide questions, self-quiz. */
export function PrepareMeeting(overlay) {
  const id = overlay.id;
  const index = nav.overlays.indexOf(overlay);
  const contact = sel.contact(id);
  const interactions = sel.interactionsFor(id);
  const reminders = sel.reminders().filter((r) => r.contact_id === id && !r.done);
  const connections = sel.connections();
  const contacts = sel.contacts();
  const profile = sel.profile();
  const revealed = new Set(overlay.state.revealed ?? []);

  const past = interactions.filter((i) => !i.planned);
  const quiz = contact ? buildQuiz(contact, past) : [];

  if (!contact) return '';
  const last = past[0] ?? null;

  const mutuals = connections
    .filter((c) => c.contact_a === contact.id || c.contact_b === contact.id)
    .map((c) => contacts.find((p) => p.id === (c.contact_a === contact.id ? c.contact_b : c.contact_a)))
    .filter(Boolean);

  const sharedInterests = contact.interests.filter((i) =>
    profile.interests.some((mine) => mine.toLowerCase().trim() === i.toLowerCase().trim()),
  );

  const guideQuestions = [];
  if (last?.summary) guideQuestions.push(`How did “${last.summary}” go?`);
  if (contact.last_topic && contact.last_topic !== last?.summary) {
    guideQuestions.push(`Any news about ${contact.last_topic.toLowerCase()}?`);
  }
  for (const r of reminders) {
    guideQuestions.push(r.kind === 'promise' ? `You promised: ${r.title}` : `On your list: ${r.title}`);
  }
  if (contact.job) guideQuestions.push(`How are things at ${contact.company ?? 'work'}?`);
  if (contact.education && (contact.occupation === 'student' || contact.occupation === 'minor')) {
    guideQuestions.push(`How is it going at ${contact.education}?`);
  }
  if (contact.family_notes) guideQuestions.push(`Ask about family — you noted: ${contact.family_notes}`);
  if (guideQuestions.length === 0) guideQuestions.push('What have they been up to lately?');

  return Sheet(
    {
      title: `Before you see ${contact.nickname || contact.first_name}`,
      close: onClick('prepare.close'),
      wide: true,
      scrollKey: `prepare:${index}:${contact.id}`,
    },
    html`<div class="masonry">
      ${Section(
        { title: 'At a glance' },
        Card(
          {},
          html`<ul class="space-y-2 text-sm">
            <li>
              <span class="font-medium">${contactDisplayName(contact)}</span>${contact.job
                ? ` — ${contact.job}${contact.company ? ` at ${contact.company}` : ''}`
                : contact.occupation
                  ? ` — ${labelOf(OCCUPATIONS, contact.occupation)}`
                  : ''}
            </li>
            ${contact.city
              ? html`<li class="text-muted">${contact.city}${contact.country ? `, ${countryName(contact.country)}` : ''}${contact.origin_city ? ` · from ${contact.origin_city}` : ''}</li>`
              : ''}
            ${(contact.met_place || contact.met_context) && contact.circle !== 'family'
              ? html`<li class="text-muted">
                  Met: ${[contact.met_place, contact.met_context].filter(Boolean).join(' — ')}${contact.met_date ? ` (${formatDate(contact.met_date)})` : ''}
                </li>`
              : ''}
            ${last
              ? html`<li class="text-muted">Last exchange ${timeAgo(last.date)}: ${last.summary || last.notes || '—'}</li>`
              : ''}
            ${contact.interests.length > 0 ? html`<li class="text-muted">Into: ${contact.interests.join(', ')}</li>` : ''}
            ${contact.gift_notes ? html`<li class="text-muted">${contact.gift_notes}</li>` : ''}
          </ul>`,
        ),
      )}

      ${Section(
        { title: 'Questions to ask' },
        Card(
          {},
          html`<ul class="space-y-1.5 text-sm">
            ${guideQuestions.map((q) => html`<li>${q}</li>`)}
          </ul>`,
        ),
      )}

      ${sharedInterests.length > 0
        ? Section(
            { title: 'Common ground' },
            html`<div class="flex flex-wrap gap-1">${sharedInterests.map((i) => Chip({ label: i }))}</div>`,
          )
        : ''}

      ${mutuals.length > 0
        ? Section(
            { title: 'People in common' },
            Card({}, html`<div class="text-sm">${mutuals.map((m) => contactDisplayName(m)).join(', ')}</div>`),
          )
        : ''}

      ${quiz.length > 0
        ? Section(
            { title: 'Test yourself' },
            html`<div class="space-y-1.5">
              ${quiz.map((q, i) =>
                Card(
                  {},
                  html`<div class="text-sm">${q.question}</div>
                    ${revealed.has(i)
                      ? html`<div class="mt-1.5 text-sm text-muted">${q.answer}</div>`
                      : html`<button type="button" ${onClick('prepare.reveal', index, i)} class="mt-1.5 text-2xs text-muted underline">Reveal</button>`}`,
                ),
              )}
            </div>`,
          )
        : ''}
    </div>`,
  );
}
