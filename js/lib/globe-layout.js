// Which home-screen layout this device shows around the full-screen globe.
// A trial while the design is chosen: the three are compared on the real
// globe, then the losers go. Kept per device, like the theme.

import { getMeta, setMeta } from '../store.js';

export const GLOBE_LAYOUTS = [
  ['float', 'A'],
  ['immersive', 'B'],
  ['dock', 'C'],
];

export function globeLayout() {
  const value = getMeta('globe_layout');
  return GLOBE_LAYOUTS.some(([v]) => v === value) ? value : 'float';
}

export function setGlobeLayout(value) {
  setMeta('globe_layout', value === 'float' ? null : value);
}
