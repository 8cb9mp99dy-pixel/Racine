// Light, dark, or whatever the system says. A per-device choice (one phone
// can be dark while the Mac stays light), kept with the other device
// settings and applied as data-theme on <html> — index.html applies it
// before the first paint, so the page never flashes the wrong colours.

import { getMeta, setMeta } from '../store.js';

export const THEMES = [
  ['system', 'Automatic'],
  ['light', 'Light'],
  ['dark', 'Dark'],
];

const media = typeof window !== 'undefined' ? window.matchMedia('(prefers-color-scheme: dark)') : null;

export function themeChoice() {
  const value = getMeta('theme');
  return value === 'light' || value === 'dark' ? value : 'system';
}

/** Whether the page is drawn dark right now — canvases pick their palette with it. */
export function isDark() {
  const forced = typeof document !== 'undefined' ? document.documentElement.dataset.theme : undefined;
  if (forced === 'dark') return true;
  if (forced === 'light') return false;
  return !!media?.matches;
}

function apply(choice) {
  const root = document.documentElement;
  if (choice === 'system') delete root.dataset.theme;
  else root.dataset.theme = choice;
  const color = isDark() ? '#0c0c0d' : '#ffffff';
  for (const meta of document.querySelectorAll('meta[name="theme-color"]')) meta.setAttribute('content', color);
}

export function setTheme(choice) {
  setMeta('theme', choice === 'system' ? null : choice);
  apply(choice);
}

/** At boot, and whenever the system flips while on Automatic. */
export function startTheme(onChange) {
  apply(themeChoice());
  media?.addEventListener('change', () => {
    apply(themeChoice());
    onChange();
  });
}
