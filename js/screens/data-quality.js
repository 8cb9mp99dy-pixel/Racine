// Profile completeness and possible duplicates, shown in Review → Stats
// (port of DataQuality.tsx).

import { html, on, onClick, render } from '../ui/core.js';
import { Avatar, Card, Section, contactDisplayName } from '../ui/components.js';
import { contacts as allContacts } from '../selectors.js';
import { completeness, findDuplicates, missingFieldLabel, missingFields } from '../lib/logic/quality.js';
import { deleteContact } from '../lib/api.js';
import { openContact } from '../ui/nav.js';

const FIELDS = ['reach', 'city', 'birthday', 'occupation', 'how_we_met', 'interests'];

/** The missing field whose people are listed, or null. */
const state = { field: null };

on('quality.field', (_e, _el, f) => {
  state.field = state.field === f ? null : f;
  render();
});
on('quality.open', (_e, _el, id) => openContact(id));
on('quality.delete', async (_e, _el, id) => {
  const c = allContacts().find((x) => x.id === id);
  if (!c) return;
  if (window.confirm(`Delete ${contactDisplayName(c)}? Merge anything you want to keep first.`)) {
    await deleteContact(c.id);
  }
});

/** Housekeeping: what is missing, and who looks entered twice. */
export function DataQuality() {
  const contacts = allContacts();
  const field = state.field;

  const gaps = new Map();
  for (const c of contacts) {
    for (const f of missingFields(c)) {
      gaps.set(f, [...(gaps.get(f) ?? []), c.id]);
    }
  }

  const duplicates = findDuplicates(contacts);
  const average = contacts.length ? contacts.reduce((sum, c) => sum + completeness(c), 0) / contacts.length : 0;
  const shown = field ? contacts.filter((c) => missingFields(c).includes(field)) : [];

  if (contacts.length === 0) return '';

  return html`${Section(
    { title: 'Profile completeness' },
    Card(
      {},
      html`<div class="flex items-baseline gap-2">
          <span class="text-2xl font-semibold tabular-nums">${Math.round(average * 100)}%</span>
          <span class="text-2xs text-muted">of profile fields filled in, on average</span>
        </div>
        <div class="mt-3 space-y-2">
          ${FIELDS.filter((f) => (gaps.get(f)?.length ?? 0) > 0).map((f) => {
            const count = gaps.get(f).length;
            return html`<button type="button" ${onClick('quality.field', f)} class="flex w-full items-center gap-3 text-left">
              <span class="w-32 shrink-0 text-xs">${missingFieldLabel(f)}</span>
              <span class="h-1.5 flex-1 overflow-hidden rounded-full bg-soft">
                <span class="block h-full rounded-full bg-ink" style="width: ${(count / contacts.length) * 100}%"></span>
              </span>
              <span class="w-6 text-right text-2xs tabular-nums text-muted">${count}</span>
            </button>`;
          })}
        </div>
        ${shown.length > 0 &&
        html`<div class="mt-4 flex flex-wrap gap-1.5 border-t border-line pt-3">
          ${shown.map(
            (c) => html`<button type="button" ${onClick('quality.open', c.id)} class="rounded-full border border-line px-2.5 py-1 text-2xs">${contactDisplayName(c)}</button>`,
          )}
        </div>`}`,
    ),
  )}

  ${duplicates.length > 0 &&
  Section(
    { title: `Possible duplicates · ${duplicates.length}` },
    html`<div class="space-y-1.5">
      ${duplicates.map((pair) =>
        Card(
          {},
          html`<div class="mb-2 text-2xs text-muted">${pair.reason}</div>
            ${[pair.a, pair.b].map(
              (c) => html`<div class="flex items-center gap-3 py-1">
                ${Avatar(c, 'sm')}
                <button type="button" ${onClick('quality.open', c.id)} class="min-w-0 flex-1 truncate text-left text-sm">
                  ${contactDisplayName(c)}
                  <span class="ml-2 text-2xs text-muted">${[c.job, c.city].filter(Boolean).join(' · ')}</span>
                </button>
                <button type="button" ${onClick('quality.delete', c.id)} class="text-2xs text-muted">Delete</button>
              </div>`,
            )}`,
        ),
      )}
    </div>`,
  )}`;
}
