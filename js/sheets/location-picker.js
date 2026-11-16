// Port of LocationPicker.tsx. It opens above a form (from CityPicker), so
// its Sheet is elevated. State lives here, keyed by the picker's `key`,
// and is dropped when the picker reports cancel or confirm:
//   LocationPicker({ key, initialName, initial, cancel: ['h', ...args], confirm: ['h', ...args] })
// `confirm` gets the place { city, country, lat, lng } as its last argument.

import { html, invoke, on, onClick, onInput, render } from '../ui/core.js';
import { Field, GhostButton, PrimaryButton, Segmented, Sheet, inputCls } from '../ui/components.js';
import { GlobeCanvas } from '../ui/globe.js';
import { countryName, nearestCity } from '../lib/geo.js';

/** key -> { mode, point, name, nearby, looking, seq, cancel, confirm } */
const pickers = new Map();

/** Looks up the nearest known city whenever the point moves; stale answers are dropped. */
function setPoint(state, point) {
  state.point = point;
  const mySeq = ++state.seq;
  if (!point) {
    state.nearby = null;
    state.looking = false;
    return;
  }
  state.looking = true;
  nearestCity(point.lat, point.lng)
    .then((found) => {
      if (mySeq !== state.seq) return;
      state.looking = false;
      state.nearby = found ? { label: found.city.name, country: found.city.country, km: Math.round(found.km) } : null;
      render();
    })
    .catch((error) => console.error(error));
}

function call(binding, event, el, ...extra) {
  const [name, ...args] = binding;
  return invoke(name, event, el, ...args, ...extra);
}

on('loc.mode', (_e, _el, key, mode) => {
  const state = pickers.get(key);
  if (!state) return;
  state.mode = mode;
  render();
});
on('loc.pick', (_e, _el, key, coords) => {
  const state = pickers.get(key);
  if (!state) return;
  setPoint(state, coords);
  render();
});
on('loc.name', (_e, el, key) => {
  const state = pickers.get(key);
  if (state) state.name = el.value;
});
on('loc.cancel', (event, el, key) => {
  const state = pickers.get(key);
  if (!state) return;
  pickers.delete(key);
  call(state.cancel, event, el);
});
on('loc.confirm', (event, el, key) => {
  const state = pickers.get(key);
  if (!state?.point) return;
  const { point, name, nearby } = state;
  pickers.delete(key);
  call(state.confirm, event, el, {
    city: name.trim() || nearby?.label || 'Custom location',
    country: nearby?.country ?? null,
    lat: Number(point.lat.toFixed(4)),
    lng: Number(point.lng.toFixed(4)),
  });
});

/**
 * Drop a point by hand, for the places the bundled city list does not know:
 * a village, a campus, a boat. Tap the globe (or the flat map) to place it,
 * name it whatever you call it, and the nearest known city supplies the
 * country so the map's country counts still work.
 */
export function LocationPicker({ key, initialName = null, initial = null, cancel, confirm }) {
  let state = pickers.get(key);
  // Not on screen in the last redraw (its form closed under it): start clean.
  if (state && !document.querySelector(`[data-location-picker="${CSS.escape(key)}"]`)) state = null;
  if (!state) {
    state = { mode: 'flat', point: null, name: initialName?.trim() ?? '', nearby: null, looking: false, seq: 0 };
    pickers.set(key, state);
    setPoint(state, initial ?? null);
  }
  state.cancel = cancel;
  state.confirm = confirm;
  const { mode, point, name, nearby, looking } = state;

  return Sheet(
    { title: 'Place it yourself', close: onClick('loc.cancel', key), elevated: true },
    html`<div class="space-y-4" data-location-picker="${key}">
      <div class="flex items-center justify-between gap-3">
        <p class="text-xs leading-relaxed text-muted">
          ${point
            ? 'Tap again to move the point.'
            : mode === 'flat'
              ? 'Tap the map where they are. Drag to pan, use + to zoom in first.'
              : 'Rotate the globe, then tap where they are.'}
        </p>
        ${Segmented({
          value: mode,
          change: (v) => onClick('loc.mode', key, v),
          options: [
            ['flat', 'Map'],
            ['globe', 'Globe'],
          ],
        })}
      </div>

      <div class="relative -mx-1">
        ${GlobeCanvas({
          key: `location-globe:${key}`,
          mode,
          view: 'pins',
          points: [],
          selectedKey: null,
          pick: point,
          pickTo: ['loc.pick', key],
        })}
      </div>

      ${point
        ? html`<div class="rounded-lg border border-line px-3 py-2.5">
              <div class="font-mono text-xs tabular-nums">${point.lat.toFixed(3)}, ${point.lng.toFixed(3)}</div>
              <div class="mt-0.5 text-2xs text-muted">
                ${looking
                  ? 'Looking up the nearest known place…'
                  : nearby
                    ? `Nearest known place: ${nearby.label}${
                        nearby.country ? `, ${countryName(nearby.country)}` : ''
                      } · about ${nearby.km} km away`
                    : 'No known place nearby.'}
              </div>
            </div>

            ${Field(
              { label: 'What do you call this place?' },
              html`<input class="${inputCls}" data-key="location-name:${key}" value="${name}" placeholder="${nearby?.label ?? 'Place name'}" ${onInput('loc.name', key)}>`,
            )}`
        : html`<p class="text-2xs text-muted">Nothing placed yet.</p>`}

      <div class="flex gap-2 pt-1">
        ${GhostButton({ className: 'flex-1', click: onClick('loc.cancel', key) }, 'Cancel')}
        ${PrimaryButton({ className: 'flex-1', disabled: !point, click: onClick('loc.confirm', key) }, 'Use this point')}
      </div>
    </div>`,
  );
}
