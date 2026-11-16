// Message templates editor, Review → Templates (port of Templates.tsx).

import { html, on, onClick, onInput, render } from '../ui/core.js';
import { Card, PrimaryButton, Section, inputCls } from '../ui/components.js';
import { db } from '../lib/db.js';
import { newId } from '../lib/id.js';
import { templates as storedTemplates } from '../selectors.js';

export const TEMPLATES_KEY = 'templates';
const KEY = TEMPLATES_KEY;

/** Id of the template whose body was just copied, for the "Copied" label. */
const state = { copied: null };

const persist = async (next) => {
  await db.meta.put({ key: KEY, value: JSON.stringify(next) });
};

on('templates.edit', async (_e, el, id, field) => {
  const templates = storedTemplates();
  const i = templates.findIndex((t) => t.id === id);
  if (i < 0) return;
  const next = [...templates];
  next[i] = { ...templates[i], [field]: el.value };
  await persist(next);
});
on('templates.copy', async (_e, _el, id) => {
  const t = storedTemplates().find((x) => x.id === id);
  if (!t) return;
  await navigator.clipboard?.writeText(t.body);
  state.copied = t.id;
  render();
  setTimeout(() => {
    state.copied = null;
    render();
  }, 1500);
});
on('templates.delete', async (_e, _el, id) => {
  await persist(storedTemplates().filter((x) => x.id !== id));
});
on('templates.add', async () => {
  await persist([...storedTemplates(), { id: newId(), name: 'New template', body: 'Hi {name}, …' }]);
});

export function Templates() {
  const templates = storedTemplates();
  return Section(
    { title: 'Message templates' },
    html`<p class="mb-2.5 px-0.5 text-2xs leading-relaxed text-muted">
        Placeholders: {name}, {place}, {topic}, {company}, {city}. On
        someone's profile, Ideas shows each template already filled in for them.
      </p>
      <div class="space-y-2">
        ${templates.map((t) =>
          Card(
            {},
            html`<input class="${inputCls} mb-2" data-key="template-name-${t.id}" value="${t.name}" ${onInput('templates.edit', t.id, 'name')}>
              <textarea class="${inputCls} min-h-20" data-key="template-body-${t.id}" ${onInput('templates.edit', t.id, 'body')}>${t.body}</textarea>
              <div class="mt-2 flex gap-3">
                <button type="button" ${onClick('templates.copy', t.id)} class="text-2xs text-muted underline">${state.copied === t.id ? 'Copied' : 'Copy'}</button>
                <button type="button" ${onClick('templates.delete', t.id)} class="text-2xs text-muted">Delete</button>
              </div>`,
          ),
        )}
      </div>
      ${PrimaryButton({ className: 'mt-3 w-full', click: onClick('templates.add') }, '+ Add template')}`,
  );
}
