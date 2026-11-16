// ⌘K palette (port of CommandPalette.tsx). The shell renders it only while
// `nav.paletteOpen`; ⌘K and Escape are handled globally in main.js.

import { afterRender, cls, html, on, onClick, onInput, onKeydown, render } from './core.js';
import { Avatar, Icon, contactDisplayName } from './components.js';
import { allInteractions, contacts } from '../selectors.js';
import { searchContacts } from '../lib/logic/search.js';
import { nav, openContact, push, setPaletteOpen, setTab } from './nav.js';

const state = { query: '', active: 0 };

let byContactCache = { source: null, map: new Map() };
function interactionsByContact() {
  const interactions = allInteractions();
  if (byContactCache.source === interactions) return byContactCache.map;
  const map = new Map();
  for (const i of interactions) {
    const list = map.get(i.contact_id) ?? [];
    list.push(i);
    map.set(i.contact_id, list);
  }
  byContactCache = { source: interactions, map };
  return map;
}

function close() {
  setPaletteOpen(false);
}

/** Item: { kind: 'action' | 'person', id, label, hint, run } */
function buildItems() {
  const all = contacts();
  const actions = [
    { kind: 'action', id: 'add', label: 'Add a person', hint: 'New', run: () => push({ kind: 'capture' }) },
    { kind: 'action', id: 'globe', label: 'Go to Globe', hint: 'Tab', run: () => setTab('map') },
    { kind: 'action', id: 'today', label: 'Go to Today', hint: 'Tab', run: () => setTab('today') },
    { kind: 'action', id: 'people', label: 'Go to People', hint: 'Tab', run: () => setTab('people') },
    { kind: 'action', id: 'network', label: 'Go to Network', hint: 'Tab', run: () => setTab('network') },
    { kind: 'action', id: 'review', label: 'Go to Review and settings', hint: 'Tab', run: () => setTab('review') },
  ].map((a) => ({
    ...a,
    run: () => {
      close();
      a.run();
    },
  }));

  const q = state.query.trim();
  const people = (
    q
      ? searchContacts(all, interactionsByContact(), q)
          .slice(0, 8)
          .map((r) => all.find((c) => c.id === r.contactId))
          .filter(Boolean)
      : all.slice(0, 6)
  ).map((c) => ({
    kind: 'person',
    id: c.id,
    label: contactDisplayName(c),
    hint: [c.job, c.city].filter(Boolean).join(' · '),
    run: () => {
      close();
      openContact(c.id);
    },
  }));

  const matchingActions = q ? actions.filter((a) => a.label.toLowerCase().includes(q.toLowerCase())) : actions;
  return [...people, ...matchingActions];
}

on('palette.query', (_e, el) => {
  state.query = el.value;
  state.active = 0;
  render();
});
on('palette.key', (event) => {
  const items = buildItems();
  if (event.key === 'ArrowDown') {
    event.preventDefault();
    state.active = Math.min(state.active + 1, items.length - 1);
    render();
  } else if (event.key === 'ArrowUp') {
    event.preventDefault();
    state.active = Math.max(state.active - 1, 0);
    render();
  } else if (event.key === 'Enter') {
    event.preventDefault();
    items[state.active]?.run();
  } else if (event.key === 'Escape') {
    event.preventDefault();
    if (nav.paletteOpen) close();
  }
});
on('palette.run', (_e, _el, index) => buildItems()[index]?.run());
on('palette.backdrop', (event, el) => {
  if (event.target === el) close();
});

// Hovering a row makes it the active one, as with the keyboard. There is no
// delegated mouseenter, so the palette listens for mouseover itself.
if (typeof document !== 'undefined') {
  document.addEventListener('mouseover', (event) => {
    const row = event.target instanceof Element ? event.target.closest('[data-palette-index]') : null;
    if (!row) return;
    const index = Number(row.getAttribute('data-palette-index'));
    if (index !== state.active) {
      state.active = index;
      render();
    }
  });
}

/**
 * ⌘K: jump straight to a person or an action from anywhere. Search is the
 * same weighted search as the People tab, so "fintech Berlin" works here too.
 */
export function CommandPalette() {
  // Freshly opened (the page being replaced has no palette): start empty
  // and focus the field once the panel is painted.
  if (!document.querySelector('[data-palette]')) {
    state.query = '';
    state.active = 0;
    afterRender((root) => root.querySelector('[data-key="palette-input"]')?.focus());
  }

  const all = contacts();
  const items = buildItems();
  if (state.active >= items.length) state.active = Math.max(0, items.length - 1);
  const active = state.active;

  return html`<div data-palette ${onClick('palette.backdrop')} class="fixed inset-0 z-[60] flex items-start justify-center bg-ink/25 px-4 pt-[12vh] backdrop-blur-sm">
    <div class="w-full max-w-xl overflow-hidden rounded-2xl border border-line bg-page shadow-2xl">
      <div class="flex items-center gap-2.5 border-b border-line px-4">
        ${Icon('search', { size: 17, className: 'text-muted' })}
        <input data-key="palette-input" value="${state.query}" ${onInput('palette.query')} ${onKeydown('palette.key')} placeholder="Search people, or type an action…" class="w-full bg-transparent py-3.5 text-sm outline-none placeholder:text-muted">
        <kbd class="rounded border border-line px-1.5 py-0.5 text-2xs text-muted">esc</kbd>
      </div>
      <ul class="max-h-[50vh] overflow-y-auto py-1.5" role="listbox" data-scroll-key="palette-list">
        ${items.length === 0 ? html`<li class="px-4 py-6 text-center text-xs text-muted">No match.</li>` : ''}
        ${items.map((item, index) => {
          const contact = item.kind === 'person' ? all.find((c) => c.id === item.id) : null;
          return html`<li role="option" aria-selected="${String(index === active)}">
            <button type="button" data-palette-index="${index}" ${onClick('palette.run', index)} class="${cls(
              'flex w-full items-center gap-3 px-4 py-2 text-left',
              index === active && 'bg-soft',
            )}">
              ${contact
                ? Avatar(contact, 'sm')
                : html`<span class="flex h-8 w-8 items-center justify-center rounded-full border border-line text-muted">
                    ${Icon(item.id === 'add' ? 'plus' : 'chevron-right', { size: 14 })}
                  </span>`}
              <span class="min-w-0 flex-1">
                <span class="block truncate text-sm">${item.label}</span>
                ${item.hint ? html`<span class="block truncate text-2xs text-muted">${item.hint}</span>` : ''}
              </span>
            </button>
          </li>`;
        })}
      </ul>
    </div>
  </div>`;
}
