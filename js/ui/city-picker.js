// City autocomplete (port of CityPicker.tsx). Reports a new place
// { city, country, lat, lng } to the owner's handler as its last argument:
//   CityPicker({ key: 'form-city', value, change: ['form.place', 'home'], placeholder })
// Its state (query, suggestions, the hand-placing sheet) is kept here,
// keyed by `key`.

import { html, invoke, on, onClick, onInput, render } from './core.js';
import { inputCls } from './components.js';
import { countryName, searchCities } from '../lib/geo.js';
import { LocationPicker } from '../sheets/location-picker.js';

/** key -> { query, lastCity, options, open, searched, picking, seq, value, change } */
const pickers = new Map();

function stateOf(key, value) {
  let state = pickers.get(key);
  // Not on screen in the last redraw: its form was closed and opened again,
  // so start clean, as a fresh React mount would (no stale dropdown).
  if (state && !document.querySelector(`[data-city-input="${CSS.escape(key)}"]`)) state = null;
  if (!state) {
    state = { query: value.city ?? '', lastCity: value.city, options: [], open: false, searched: false, picking: false, seq: 0 };
    pickers.set(key, state);
  }
  return state;
}

function report(state, event, el, place) {
  const [name, ...args] = state.change;
  return invoke(name, event, el, ...args, place);
}

async function search(state, q) {
  const mySeq = ++state.seq;
  const results = await searchCities(q);
  if (mySeq !== state.seq) return;
  state.options = results;
  state.searched = q.trim().length >= 2;
  render();
}

on('city.input', (event, el, key) => {
  const state = pickers.get(key);
  if (!state) return;
  state.query = el.value;
  state.open = true;
  search(state, el.value).catch((error) => console.error(error));
  if (el.value.trim() === '') report(state, event, el, { city: null, country: null, lat: null, lng: null });
  render();
});

on('city.option', (event, el, key, city) => {
  const state = pickers.get(key);
  if (!state) return;
  report(state, event, el, { city: city.name, country: city.country, lat: city.lat, lng: city.lng });
  state.query = city.name;
  state.open = false;
  render();
});

/** `close` also shuts the suggestions, as the "No match" row does. */
on('city.place', (_e, _el, key, close) => {
  const state = pickers.get(key);
  if (!state) return;
  if (close) state.open = false;
  state.picking = true;
  render();
});

on('city.pickCancel', (_e, _el, key) => {
  const state = pickers.get(key);
  if (!state) return;
  state.picking = false;
  render();
});

on('city.pickConfirm', (event, el, key, place) => {
  const state = pickers.get(key);
  if (!state) return;
  report(state, event, el, place);
  state.query = place.city ?? '';
  state.picking = false;
  render();
});

function onBlur(event, key) {
  const state = pickers.get(key);
  if (!state) return;
  // Late blur so option taps register first.
  setTimeout(() => {
    state.open = false;
    render();
  }, 200);
  const q = state.query.trim();
  if (q && q !== state.value.city) {
    // Keep free text even without a dataset match — but drop the old
    // coordinates: retyping "Lyon" over "Paris" used to leave the pin
    // (and the country) in Paris.
    report(state, event, event.target, { city: q, country: null, lat: null, lng: null });
  }
}

if (typeof document !== 'undefined') {
  // Option and "place on globe" taps must not take the focus from the field
  // (React's onMouseDown preventDefault).
  document.addEventListener('mousedown', (event) => {
    if (event.target instanceof Element && event.target.closest('[data-city-keep-focus]')) event.preventDefault();
  });
  // No delegated blur in core. A redraw replaces the focused field (some
  // browsers fire focusout for that) and puts the focus back on its twin,
  // so wait a tick and only treat it as a blur when the focus really left.
  // A field removed with its form (sheet closed) is not a blur either, as
  // in React.
  document.addEventListener(
    'focusout',
    (event) => {
      const el = event.target;
      if (!(el instanceof HTMLInputElement) || !el.hasAttribute('data-city-input')) return;
      const key = el.getAttribute('data-city-input');
      setTimeout(() => {
        const twin = document.querySelector(`[data-city-input="${CSS.escape(key)}"]`);
        if (!twin) return;
        if (document.activeElement === twin) return;
        onBlur(event, key);
      }, 0);
    },
    true,
  );
}

/**
 * City autocomplete over the bundled world-cities dataset, with a way out
 * for anywhere it does not know: place the point on the globe by hand.
 */
export function CityPicker({ key, value, change, placeholder = 'City' }) {
  const state = stateOf(key, value);
  state.value = value;
  state.change = change;
  // Follows the owner's value when it changes (useEffect on value.city).
  if (value.city !== state.lastCity) {
    state.lastCity = value.city;
    state.query = value.city ?? '';
  }
  const { query, options, open, searched, picking } = state;

  const noMatch = open && searched && options.length === 0;
  const hasCoords = value.lat != null && value.lng != null;

  return html`<div class="relative">
    <input class="${inputCls}" data-key="${key}" data-city-input="${key}" value="${query}" placeholder="${placeholder}" ${onInput('city.input', key)}>

    <div class="mt-1 flex items-center justify-between gap-2">
      <span class="text-2xs text-muted">${hasCoords
        ? `On the map at ${value.lat.toFixed(2)}, ${value.lng.toFixed(2)}${value.country ? ` · ${countryName(value.country)}` : ''}`
        : query.trim()
          ? 'Not on the map yet'
          : ''}</span>
      <button type="button" data-city-keep-focus ${onClick('city.place', key)} class="shrink-0 text-2xs text-muted underline">
        ${hasCoords ? 'Move on globe' : 'Place on globe'}
      </button>
    </div>

    ${open && (options.length > 0 || noMatch)
      ? html`<div class="absolute inset-x-0 top-full z-50 mt-1 max-h-56 overflow-y-auto rounded-lg border border-line bg-surface shadow-lg">
          ${options.map(
            (city) => html`<button type="button" data-city-keep-focus ${onClick('city.option', key, city)} class="flex w-full items-baseline justify-between gap-2 px-3 py-2 text-left text-sm transition-colors hover:bg-soft">
              <span>${city.name}</span>
              <span class="text-2xs text-muted">${countryName(city.country)}</span>
            </button>`,
          )}
          ${noMatch
            ? html`<button type="button" data-city-keep-focus ${onClick('city.place', key, true)} class="flex w-full flex-col gap-0.5 px-3 py-2.5 text-left transition-colors hover:bg-soft">
                <span class="text-sm">No match for “${query.trim()}”</span>
                <span class="text-2xs text-muted">Place the point on the globe yourself</span>
              </button>`
            : ''}
        </div>`
      : ''}

    ${picking
      ? LocationPicker({
          key,
          initialName: query || value.city,
          initial: hasCoords ? { lat: value.lat, lng: value.lng } : null,
          cancel: ['city.pickCancel', key],
          confirm: ['city.pickConfirm', key],
        })
      : ''}
  </div>`;
}
