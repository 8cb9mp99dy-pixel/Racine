// The kinds of interaction you log (Message, Coffee, Party…): the starting
// list until you change it in Settings → Interactions, then yours. Kept with
// the synced settings, so every device shows the same list.

import { getMeta, setMeta } from '../store.js';
import { INTERACTION_TYPES } from './labels.js';

export function interactionTypes() {
  const custom = getMeta('interaction_types');
  return Array.isArray(custom) && custom.length ? custom : INTERACTION_TYPES;
}

/** A type's wording — also for a type since removed, so old entries still read well. */
export function interactionLabel(value) {
  if (!value) return '';
  const found = [...interactionTypes(), ...INTERACTION_TYPES].find(([v]) => v === value);
  if (found) return found[1];
  return String(value).charAt(0).toUpperCase() + String(value).slice(1).replace(/[-_]/g, ' ');
}

/** id from a label: "Board games" → "board-games", unique in the list. */
export function typeId(label, list) {
  const base =
    String(label)
      .trim()
      .toLowerCase()
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'type';
  let id = base;
  for (let n = 2; list.some(([v]) => v === id); n++) id = `${base}-${n}`;
  return id;
}

export function addInteractionType(label) {
  const clean = String(label ?? '').trim();
  if (!clean) return null;
  const list = interactionTypes();
  const same = list.find(([, l]) => l.toLowerCase() === clean.toLowerCase());
  if (same) return same[0];
  const id = typeId(clean, list);
  setMeta('interaction_types', [...list, [id, clean]]);
  return id;
}

export function renameInteractionType(id, label) {
  const clean = String(label ?? '').trim();
  if (!clean) return;
  setMeta('interaction_types', interactionTypes().map(([v, l]) => [v, v === id ? clean : l]));
}

export function removeInteractionType(id) {
  const next = interactionTypes().filter(([v]) => v !== id);
  if (next.length) setMeta('interaction_types', next);
}

export function resetInteractionTypes() {
  setMeta('interaction_types', null);
}
