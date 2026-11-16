// Navigation state: the current tab plus a stack of full-screen sheets
// (port of lib/nav.tsx). There are no URLs — like the React version.

import { render } from './core.js';

export const nav = {
  tab: 'map',
  /** { kind: 'contact', id } | { kind: 'edit-contact', id? } | { kind: 'capture' } | { kind: 'log', contactId } | { kind: 'prepare', id } */
  overlays: [],
  paletteOpen: false,
};

export function setTab(tab) {
  nav.tab = tab;
  nav.overlays = [];
  window.scrollTo(0, 0);
  render();
}

/** Each overlay gets a private `state` object its sheet can keep drafts in. */
export function push(overlay) {
  nav.overlays = [...nav.overlays, { state: {}, ...overlay }];
  render();
}

export function pop() {
  nav.overlays = nav.overlays.slice(0, -1);
  render();
}

/** Swaps the top overlay for another one in a single update. */
export function replace(overlay) {
  nav.overlays = [...nav.overlays.slice(0, -1), { state: {}, ...overlay }];
  render();
}

export function openContact(id) {
  push({ kind: 'contact', id });
}

export function topOverlay() {
  return nav.overlays[nav.overlays.length - 1];
}

export function setPaletteOpen(open) {
  nav.paletteOpen = open;
  render();
}
