// Shared building blocks, ported one for one from the React components
// (ui.tsx, Icon.tsx, Logo.tsx, TagInput.tsx). Same markup, same classes.
// Callbacks become handler names: pass `onClick('name', ...args)` etc.

import { cls, html, invoke, on, onClick, onInput, onKeydown, raw } from './core.js';
import { ICON_PATHS } from './icon-paths.js';
import { LOGO_PATH } from './logo-path.js';
import { STATUS_LABELS } from '../lib/labels.js';
import { countryName } from '../lib/geo.js';

export { STATUS_LABELS };

/** Minimal 24px line icons — the app's only iconography, no emoji. */
export function Icon(name, { size = 20, className = '', strokeWidth = 1.6 } = {}) {
  return html`<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="${strokeWidth}" stroke-linecap="round" stroke-linejoin="round" class="${className}" aria-hidden="true"><path d="${ICON_PATHS[name]}"/></svg>`;
}

/** The Racine tree, in currentColor so it follows the ink token into dark mode. */
export function Logo({ size = 28, title = '', className = '' } = {}) {
  return html`<svg width="${size}" height="${size}" viewBox="0 0 100 100" fill="currentColor" class="${className}" ${title ? html`role="img" aria-label="${title}"` : raw('aria-hidden="true"')}><path d="${LOGO_PATH}"/></svg>`;
}

/** Round flags (circle-flags by HatScripts, MIT — assets/flags/LICENSE.md). */
const FLAGS_BASE = new URL('../../assets/flags/', import.meta.url).href;

/** A country as a small round flag (title = its name). */
export function Flag(code, size = 16) {
  if (!code || !/^[A-Za-z]{2}$/.test(code)) return '';
  const name = countryName(code);
  return html`<img class="flag" src="${FLAGS_BASE}${code.toLowerCase()}.svg" width="${size}" height="${size}" alt="${name}" title="${name}" loading="lazy" decoding="async" draggable="false">`;
}

export function Section({ title, action = '' }, children) {
  // break-inside-avoid keeps a section whole when a screen lays its
  // sections out in desktop columns (see .masonry in app.css).
  return html`<section class="mb-7 break-inside-avoid">
    <div class="mb-2 flex items-center justify-between px-0.5">
      <h2 class="text-2xs font-semibold uppercase tracking-[0.14em] text-muted">${title}</h2>
      ${action}
    </div>
    ${children}
  </section>`;
}

/** `click` is an `onClick(...)` binding; without it the card is static. */
export function Card({ click = null, className = '' } = {}, children) {
  return html`<div ${click ?? ''} class="${cls(
    'rounded-xl border border-line bg-surface p-3.5',
    click && 'cursor-pointer transition-colors active:bg-soft',
    className,
  )}">${children}</div>`;
}

export function Chip({ label, active = false, click = null }) {
  return html`<button type="button" ${click ?? ''} class="${cls(
    'whitespace-nowrap rounded-full border px-2.5 py-1 text-xs transition-colors',
    active ? 'border-ink bg-ink text-page font-medium' : 'border-line bg-surface text-muted',
  )}">${label}</button>`;
}

const STATUS_COLORS = { active: 'bg-ok', drifting: 'bg-warn', lost: 'bg-alert', memory: 'bg-muted' };

export function StatusDot(status) {
  return html`<span class="${cls('inline-block h-1.5 w-1.5 shrink-0 rounded-full', STATUS_COLORS[status])}" title="${STATUS_LABELS[status]}"></span>`;
}

export function contactDisplayName(c) {
  const full = [c.first_name, c.last_name].filter(Boolean).join(' ');
  if (!full) return c.nickname ?? 'Unnamed';
  return c.nickname ? `${full} (${c.nickname})` : full;
}

export function Avatar(contact, size = 'md') {
  const sizeCls = size === 'sm' ? 'h-8 w-8 text-2xs' : size === 'lg' ? 'h-16 w-16 text-lg' : 'h-10 w-10 text-xs';
  // A '@photo:…' marker is a photo still on its way from the cloud: initials until then.
  if (typeof contact.photo === 'string' && contact.photo.startsWith('data:')) {
    return html`<img src="${contact.photo}" alt="" class="${cls(sizeCls, 'shrink-0 rounded-full object-cover', contact.deceased && 'grayscale')}">`;
  }
  const initials = (contact.first_name?.[0] ?? '?') + (contact.last_name?.[0] ?? '');
  return html`<div class="${cls(
    sizeCls,
    'flex shrink-0 items-center justify-center rounded-full border border-line bg-soft font-medium tracking-wide text-muted',
  )}">${initials.toUpperCase()}</div>`;
}

export function EmptyState({ title, hint = '' }) {
  return html`<div class="flex flex-col items-center gap-1.5 py-12 text-center">
    ${Logo({ size: 48, className: 'mb-2 text-muted/50' })}
    <div class="text-sm font-medium">${title}</div>
    ${hint ? html`<div class="max-w-xs text-xs leading-relaxed text-muted">${hint}</div>` : ''}
  </div>`;
}

/**
 * Full-screen sheet on a phone; a centred panel over a dimmed page on
 * desktop. `close` is an onClick binding. Escape presses the close button
 * of the last sheet in the page, so the topmost one closes first.
 */
export function Sheet({ title, close, action = '', wide = false, elevated = false, scrollKey = '', footer = '' }, children) {
  return html`<div class="${cls(
    'fixed inset-0 flex flex-col bg-page lg:items-center lg:justify-center lg:bg-ink/25 lg:p-8 lg:backdrop-blur-sm',
    elevated ? 'z-50' : 'z-40',
  )}" data-sheet>
    <div class="${cls(
      'flex min-h-0 flex-1 flex-col lg:h-auto lg:max-h-[88vh] lg:w-full lg:flex-none lg:overflow-hidden lg:rounded-2xl lg:border lg:border-line lg:bg-page lg:shadow-2xl',
      wide ? 'lg:max-w-5xl' : 'lg:max-w-3xl',
    )}">
      <header class="grid grid-cols-[minmax(3.5rem,1fr)_minmax(0,auto)_minmax(3.5rem,1fr)] items-center gap-2 border-b border-line bg-surface/90 px-2 py-2 backdrop-blur-xl lg:px-4 lg:py-3" style="padding-top: max(env(safe-area-inset-top), 0.5rem)">
        <button type="button" data-sheet-close ${close} class="flex items-center gap-0.5 justify-self-start rounded-lg px-1.5 py-1 text-sm text-muted">
          ${Icon('chevron-left', { size: 18 })}
          <span class="lg:hidden">Back</span>
          <span class="hidden lg:inline">Close</span>
        </button>
        <div class="flex min-w-0 flex-col items-center gap-0.5">
          ${Logo({ size: 24 })}
          <h1 class="w-full truncate text-center text-sm font-semibold">${title}</h1>
        </div>
        <div class="text-right text-sm">${action}</div>
      </header>
      <div class="${cls('mx-auto min-h-0 w-full max-w-lg flex-1 overflow-y-auto px-3 pt-4 lg:max-w-none lg:px-6 lg:pb-8', footer ? 'pb-6' : 'pb-28')}" data-scroll-key="${scrollKey || `sheet:${title}`}">
        ${children}
      </div>
      ${footer
        ? html`<footer class="border-t border-line bg-surface/90 px-3 pt-3 backdrop-blur-xl lg:px-6" style="padding-bottom: max(env(safe-area-inset-bottom), 0.75rem)">
            <div class="mx-auto w-full max-w-lg lg:max-w-none">${footer}</div>
          </footer>`
        : ''}
    </div>
  </div>`;
}

export const inputCls =
  'w-full rounded-lg border border-line bg-surface px-3 py-2.5 text-sm text-ink placeholder-muted outline-none transition-colors focus:border-ink';

export function Field({ label, hint = '' }, children) {
  return html`<label class="block">
    <span class="mb-1.5 block text-2xs font-medium uppercase tracking-[0.1em] text-muted">${label}</span>
    ${children}
    ${hint ? html`<span class="mt-1 block text-2xs text-muted">${hint}</span>` : ''}
  </label>`;
}

export function PrimaryButton({ click = '', type = 'button', disabled = false, className = '' }, children) {
  return html`<button type="${type}" ${click} ${disabled ? raw('disabled') : ''} class="${cls(
    'rounded-lg bg-ink px-4 py-2.5 text-sm font-medium text-page transition-opacity active:opacity-80 disabled:opacity-25',
    className,
  )}">${children}</button>`;
}

export function GhostButton({ click = '', className = '' }, children) {
  return html`<button type="button" ${click} class="${cls(
    'rounded-lg border border-line py-2.5 text-sm text-ink transition-colors active:bg-soft',
    /\bpx-/.test(className) ? '' : 'px-4',
    className,
  )}">${children}</button>`;
}

/**
 * Small inline segmented control. `change(value)` must return the
 * binding for that option: Segmented({ value, options, change: (v) => onClick('x', v) }).
 */
export function Segmented({ value, options, change, className = '' }) {
  return html`<div class="${cls('inline-flex rounded-lg border border-line p-0.5', className)}">
    ${options.map(
      ([v, label]) => html`<button type="button" ${change(v)} class="${cls(
        'rounded-[7px] px-3 py-1.5 text-xs transition-colors',
        value === v ? 'bg-ink font-medium text-page' : 'text-muted',
      )}">${label}</button>`,
    )}
  </div>`;
}

/**
 * Choice grid used across the capture and edit forms. `change(next)` gets
 * the new value (null when an active choice is tapped again).
 */
/**
 * A wrapping row of pills, for short lists of choices (roles, closeness,
 * contexts). `change(next)` gets the new value, null when the active one
 * is tapped again.
 */
export function Pills({ value, options, change, clearable = true }) {
  return html`<div class="flex flex-wrap gap-1.5">
    ${options.map(([v, label]) => {
      const active = value === v;
      return html`<button type="button" ${change(active && clearable ? null : v)} class="${cls(
        'rounded-full border px-3 py-1.5 text-xs transition-colors',
        active ? 'border-ink bg-ink font-medium text-page' : 'border-line text-ink active:bg-soft',
      )}">${label}</button>`;
    })}
  </div>`;
}

export function ChoiceGrid({ value, options, change, columns = 2, clearable = true }) {
  return html`<div class="grid gap-1.5" style="grid-template-columns: repeat(${columns}, minmax(0,1fr))">
    ${options.map(([v, label]) => {
      const active = value === v;
      return html`<button type="button" ${change(active && clearable ? null : v)} class="${cls(
        'rounded-lg border px-3 py-2.5 text-sm transition-colors',
        active ? 'border-ink bg-ink font-medium text-page' : 'border-line text-ink active:bg-soft',
      )}">${label}</button>`;
    })}
  </div>`;
}

/**
 * Free tags editor: type + Enter (or comma) to add, tap a tag to remove.
 * Reports the new list to the handler `change` as its last argument:
 * TagInput({ key: 'form-tags', value, change: ['form.set', 'tags'] }).
 */
export function TagInput({ key, value, change, placeholder = 'Add and press Enter', suggestions = [] }) {
  const [name, ...args] = change;
  const meta = JSON.stringify({ name, args, value });
  const offered = suggestions.filter((t) => !value.includes(t)).slice(0, 14);
  return html`<div data-tags="${meta}">
    <div class="mb-1.5 flex flex-wrap gap-1.5">
      ${value.map(
        (tag) => html`<button type="button" aria-label="Remove ${tag}" ${onClick('tags.remove', tag)} class="flex items-center gap-1 rounded-full border border-line bg-soft px-2.5 py-1 text-xs text-ink transition-colors hover:border-ink">
          ${tag}${Icon('close', { size: 11, strokeWidth: 2, className: 'text-muted' })}
        </button>`,
      )}
    </div>
    <input class="${inputCls}" data-key="${key}" placeholder="${placeholder}" enterkeyhint="done" autocapitalize="none" ${onKeydown('tags.key')} ${onInput('tags.input')} data-tags-input>
    ${offered.length
      ? html`<div class="mt-2 flex flex-wrap gap-1.5">
          ${offered.map(
            (tag) => html`<button type="button" ${onClick('tags.add', tag)} class="flex items-center gap-1 rounded-full border border-dashed border-line px-2.5 py-1 text-xs text-muted transition-colors hover:border-ink hover:text-ink">
              ${Icon('plus', { size: 11, strokeWidth: 2 })}${tag}
            </button>`,
          )}
        </div>`
      : ''}
  </div>`;
}

function tagsOwner(el) {
  const root = el.closest('[data-tags]');
  return { root, ...JSON.parse(root.getAttribute('data-tags')) };
}

function addTag(event, input) {
  const owner = tagsOwner(input);
  const tag = input.value.trim().replace(/,+$/, '');
  input.value = '';
  if (tag && !owner.value.includes(tag)) invoke(owner.name, event, input, ...owner.args, [...owner.value, tag]);
}

on('tags.add', (event, el, tag) => {
  const owner = tagsOwner(el);
  if (!owner.value.includes(tag)) invoke(owner.name, event, el, ...owner.args, [...owner.value, tag]);
});
on('tags.remove', (event, el, tag) => {
  const owner = tagsOwner(el);
  invoke(owner.name, event, el, ...owner.args, owner.value.filter((t) => t !== tag));
});
on('tags.key', (event, el) => {
  if (event.key === 'Enter') {
    event.preventDefault();
    addTag(event, el);
  }
});
on('tags.input', (event, el) => {
  if (el.value.endsWith(',')) addTag(event, el);
});
// A typed tag left in the field when it loses focus is kept, as before.
if (typeof document !== 'undefined') {
  document.addEventListener(
    'focusout',
    (event) => {
      const el = event.target;
      if (!(el instanceof HTMLInputElement) || !el.hasAttribute('data-tags-input')) return;
      // A redraw replaces the field and some browsers report that as a blur:
      // only a field still on the page, and really left, keeps its text as a tag.
      setTimeout(() => {
        if (el.isConnected && document.activeElement !== el && el.value.trim()) addTag(event, el);
      }, 0);
    },
    true,
  );
}
