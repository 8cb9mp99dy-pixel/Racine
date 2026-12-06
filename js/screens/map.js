// The Globe tab, the home screen (port of MapScreen.tsx): everyone placed
// on a globe or a flat map, with a breakdown by city and country.

import { cls, html, on, onChange, onClick, raw, render } from '../ui/core.js';
import { Avatar, EmptyState, Flag, Icon, Segmented, contactDisplayName } from '../ui/components.js';
import { openContact, push } from '../ui/nav.js';
import { contacts as allContacts } from '../selectors.js';
import { countryName } from '../lib/geo.js';
import { GLOBE_LAYOUTS, globeLayout, setGlobeLayout } from '../lib/globe-layout.js';
import { GlobeCanvas } from '../ui/globe.js';

const state = {
  /** 'globe' | 'flat' */
  mode: 'globe',
  /** 'pins' | 'heat' */
  view: 'pins',
  includeOrigins: true,
  /** Cluster key of the selected pin, or null. */
  selected: null,
  /** Layout B on a phone: whether the list is open. */
  panelOpen: false,
};

on('map.layout', (_e, _el, value) => {
  setGlobeLayout(value);
  render();
});

on('map.mode', (_e, _el, mode) => {
  state.mode = mode;
  render();
});
on('map.view', (_e, _el, view) => {
  state.view = view;
  render();
});
on('map.origins', (_e, el) => {
  state.includeOrigins = el.checked;
  render();
});
on('map.select', (_e, _el, key) => {
  state.selected = key;
  render();
});
on('map.open', (_e, _el, id) => openContact(id));
on('map.capture', () => push({ kind: 'capture' }));

export function MapScreen() {
  const contacts = allContacts();
  const { mode, view, includeOrigins, selected } = state;

  // A person can appear twice: where they live and where they're from.
  const placed = [];
  for (const c of contacts) {
    if (c.lat != null && c.lng != null) {
      placed.push({ contact: c, lat: c.lat, lng: c.lng, city: c.city ?? '', country: c.country, kind: 'home' });
    }
    if (includeOrigins && c.origin_lat != null && c.origin_lng != null) {
      placed.push({
        contact: c,
        lat: c.origin_lat,
        lng: c.origin_lng,
        city: c.origin_city ?? '',
        country: c.origin_country,
        kind: 'origin',
      });
    }
  }

  const clusters = new Map();
  for (const p of placed) {
    const key = `${p.lat.toFixed(1)},${p.lng.toFixed(1)}`;
    const entry = clusters.get(key);
    if (entry) entry.items.push(p);
    else clusters.set(key, { lat: p.lat, lng: p.lng, label: p.city, country: p.country, items: [p] });
  }

  const points = [...clusters.entries()].map(([key, c]) => ({
    key,
    lat: c.lat,
    lng: c.lng,
    count: c.items.length,
    label: c.label,
  }));

  const countryMap = new Map();
  for (const p of placed) {
    if (!p.country) continue;
    const set = countryMap.get(p.country) ?? new Set();
    set.add(p.contact.id);
    countryMap.set(p.country, set);
  }
  const byCountry = [...countryMap.entries()]
    .map(([code, ids]) => ({ code, count: ids.size }))
    .sort((a, b) => b.count - a.count);

  const topCities = [...clusters.entries()]
    .map(([key, c]) => ({ key, label: c.label, country: c.country, count: new Set(c.items.map((i) => i.contact.id)).size }))
    .filter((c) => c.label)
    .sort((a, b) => b.count - a.count)
    .slice(0, 8);

  const selectedCluster = selected ? clusters.get(selected) : null;
  const unplaced = contacts.filter((c) => c.lat == null && c.origin_lat == null);

  const layout = globeLayout();
  const ctx = { contacts, placed, byCountry, topCities, selected, selectedCluster, unplaced, mode, view, includeOrigins };
  const globe = (inset) =>
    GlobeCanvas({
      key: 'map-globe',
      cover: true,
      mode,
      view,
      points,
      selectedKey: selected,
      select: ['map.select'],
      inset,
    });

  if (layout === 'immersive') return Immersive(ctx, globe);
  if (layout === 'dock') return Dock(ctx, globe);
  return Float(ctx, globe);
}

// ---------------------------------------------------------------------------
// Pieces shared by the three layouts.

/** Below the phone header (logo row), which floats over the globe. */
const PHONE_TOP = 'top: calc(max(env(safe-area-inset-top), 0.75rem) + 3.75rem)';
/** Just above the bottom tab bar. */
const PHONE_BOTTOM = 'bottom: calc(env(safe-area-inset-bottom) + 4.5rem)';

function statsLine({ contacts, byCountry, placed }) {
  return `${contacts.length} ${contacts.length === 1 ? 'person' : 'people'} · ${byCountry.length} ${
    byCountry.length === 1 ? 'country' : 'countries'
  } · ${placed.length} ${placed.length === 1 ? 'pin' : 'pins'}`;
}

function TitleCard(ctx, className = '') {
  return html`<div class="${cls('glass pointer-events-auto rounded-2xl px-4 py-2.5', className)}">
    <h1 class="text-lg font-semibold tracking-tight">Racine</h1>
    <p class="text-2xs text-muted">${statsLine(ctx)}</p>
  </div>`;
}

function Controls({ mode, view }, compact = false) {
  const seg = 'seg-glass';
  return html`${Segmented({
      value: mode,
      className: seg,
      change: (v) => onClick('map.mode', v),
      options: [
        ['globe', 'Globe'],
        ['flat', 'Flat'],
      ],
    })}
    ${Segmented({
      value: view,
      className: seg,
      change: (v) => onClick('map.view', v),
      options: [
        ['pins', 'Pins'],
        ['heat', compact ? 'Heat' : 'Heatmap'],
      ],
    })}`;
}

function Hometowns({ includeOrigins }) {
  return html`<label class="flex shrink-0 items-center gap-1.5 px-1 text-2xs text-muted">
    <input type="checkbox" ${includeOrigins ? raw('checked') : ''} ${onChange('map.origins')} class="h-3.5 w-3.5 accent-ink">
    Hometowns
  </label>`;
}

/** Temporary: flips between the three layouts on trial. */
function TrialSwitch(className = '') {
  const current = globeLayout();
  return html`<div class="${cls('glass pointer-events-auto items-center gap-1 rounded-full p-1', className)}">
    <span class="hidden pl-2 pr-1 text-2xs text-muted lg:inline">Layout</span>
    ${GLOBE_LAYOUTS.map(
      ([value, label]) => html`<button type="button" ${onClick('map.layout', value)} aria-label="Layout ${label}" class="${cls(
        'h-7 w-7 rounded-full text-xs transition-colors',
        current === value ? 'bg-ink font-semibold text-page' : 'text-muted',
      )}">${label}</button>`,
    )}
  </div>`;
}

function PanelTitle(title, action = '') {
  return html`<div class="mb-2 flex items-center justify-between">
    <h2 class="text-2xs font-semibold uppercase tracking-[0.14em] text-muted">${title}</h2>
    ${action}
  </div>`;
}

function SelectedList({ selectedCluster }) {
  if (!selectedCluster) return '';
  return html`<div>
    ${PanelTitle(
      selectedCluster.label || 'Selected location',
      html`<span class="flex items-center gap-3">
        ${selectedCluster.label
          ? html`<button type="button" ${onClick('people.focus', 'place', selectedCluster.label, selectedCluster.label)} class="text-2xs text-muted underline-offset-2 hover:underline">See all</button>`
          : ''}
        <button type="button" ${onClick('map.select', null)} aria-label="Close" class="text-muted">${Icon('close', { size: 14 })}</button>
      </span>`,
    )}
    <div class="space-y-0.5">
      ${selectedCluster.items.map(
        (p) => html`<button type="button" ${onClick('map.open', p.contact.id)} class="flex w-full items-center gap-3 rounded-lg px-1.5 py-1.5 text-left transition-colors hover:bg-ink/5 active:bg-ink/5">
          ${Avatar(p.contact, 'sm')}
          <span class="min-w-0 flex-1">
            <span class="block truncate text-sm">${contactDisplayName(p.contact)}</span>
            <span class="flex items-center gap-1 text-2xs text-muted">
              ${p.country ? Flag(p.country, 11) : ''}${p.kind === 'origin' ? 'Grew up in' : 'Lives in'} ${p.city}
            </span>
          </span>
        </button>`,
      )}
    </div>
  </div>`;
}

function CityBars({ topCities, selected }) {
  if (topCities.length === 0) return '';
  return html`<div>
    ${PanelTitle('Where your people are')}
    <ul class="space-y-2">
      ${topCities.map(
        (city) => html`<li><button type="button" ${onClick('map.select', selected === city.key ? null : city.key)} class="${cls('flex w-full items-center gap-3 rounded-md text-left', selected === city.key && 'font-medium')}">
          <span class="flex w-28 shrink-0 items-center gap-1.5 truncate text-xs">${city.country ? Flag(city.country, 14) : ''}<span class="truncate">${city.label}</span></span>
          <span class="h-1.5 flex-1 overflow-hidden rounded-full bg-ink/10">
            <span class="block h-full rounded-full bg-ink" style="width: ${(city.count / topCities[0].count) * 100}%"></span>
          </span>
          <span class="w-5 text-right text-2xs tabular-nums text-muted">${city.count}</span>
        </button></li>`,
      )}
    </ul>
  </div>`;
}

function CountryChip(c) {
  return html`<button type="button" ${onClick('people.focus', 'country', c.code, `In ${countryName(c.code)}`)} class="flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-ink/5 py-1 pl-1 pr-2.5 text-xs transition-colors hover:bg-ink/10 active:bg-ink/10">
    ${Flag(c.code, 18)}${countryName(c.code)}<span class="tabular-nums text-muted">${c.count}</span>
  </button>`;
}

function CityChip(city, selected) {
  return html`<button type="button" ${onClick('map.select', selected === city.key ? null : city.key)} class="${cls(
    'flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full py-1 pl-1 pr-2.5 text-xs transition-colors',
    selected === city.key ? 'bg-ink text-page' : 'bg-ink/5 hover:bg-ink/10 active:bg-ink/10',
  )}">
    ${city.country ? Flag(city.country, 18) : ''}${city.label}<span class="${cls('tabular-nums', selected === city.key ? 'text-page/70' : 'text-muted')}">${city.count}</span>
  </button>`;
}

function Countries({ byCountry }) {
  if (byCountry.length === 0) return '';
  return html`<div>
    ${PanelTitle('Countries')}
    <div class="flex flex-wrap gap-1.5">${byCountry.map(CountryChip)}</div>
  </div>`;
}

function Unplaced({ unplaced }) {
  if (unplaced.length === 0) return '';
  return html`<div>
    ${PanelTitle(`No location yet (${unplaced.length})`)}
    <div class="flex flex-wrap gap-1.5">
      ${unplaced.slice(0, 40).map(
        (c) => html`<button type="button" ${onClick('map.open', c.id)} class="rounded-full bg-ink/5 px-2.5 py-1 text-xs text-muted">${contactDisplayName(c)}</button>`,
      )}
      ${unplaced.length > 40 ? html`<span class="px-1 py-1 text-xs text-muted">+${unplaced.length - 40}</span>` : ''}
    </div>
  </div>`;
}

function EmptyWorld() {
  return html`<div class="glass pointer-events-auto rounded-2xl px-6 pb-6">
    ${EmptyState({
      title: 'Your world is empty for now',
      hint: 'Add someone and give them a city — they will appear here.',
    })}
    <div class="flex justify-center">
      <button type="button" ${onClick('map.capture')} class="rounded-lg bg-ink px-5 py-2.5 text-sm font-medium text-page">Add your first person</button>
    </div>
  </div>`;
}

/** The globe layer: fixed behind everything, edge to edge. */
function Stage(globe, inset, overlay, className = 'lg:left-60') {
  return html`<div class="${cls('fixed inset-0 z-0', className)}">
    ${globe(inset)}
    <div class="pointer-events-none absolute inset-0">${overlay}</div>
  </div>`;
}

const PANEL = 'glass pointer-events-auto rounded-2xl p-4';

// ---------------------------------------------------------------------------
// A — Floating cards: separate glass cards on the right, title and controls
// as floating chips. On a phone, one glass sheet above the tab bar.

function Float(ctx, globe) {
  const empty = ctx.placed.length === 0;
  const inset = (w, h, desktop) =>
    desktop ? { top: 64, right: 360, bottom: 8 } : { top: 118, bottom: empty ? 90 : Math.min(h * 0.34, 300) + 84 };
  return Stage(
    globe,
    inset,
    html`
      ${TitleCard(ctx, 'absolute left-5 top-5 hidden lg:block')}
      ${TrialSwitch('absolute left-5 top-[5.6rem] hidden lg:flex')}
      <div class="glass pointer-events-auto absolute right-5 top-5 hidden items-center gap-1.5 rounded-2xl p-1.5 lg:flex">
        ${Controls(ctx)}${Hometowns(ctx)}
      </div>
      <div class="pointer-events-auto absolute right-5 top-[4.6rem] hidden w-[20rem] space-y-3 overflow-y-auto no-scrollbar lg:block" style="max-height: calc(100% - 5.85rem)" data-scroll-key="map-rail">
        ${empty
          ? EmptyWorld()
          : html`${ctx.selectedCluster ? html`<div class="${PANEL}">${SelectedList(ctx)}</div>` : ''}
            ${ctx.topCities.length ? html`<div class="${PANEL}">${CityBars(ctx)}</div>` : ''}
            <div class="${PANEL}">${Countries(ctx)}</div>
            ${ctx.unplaced.length ? html`<div class="${PANEL}">${Unplaced(ctx)}</div>` : ''}`}
      </div>

      ${PhoneControls(ctx)}
      <div class="glass pointer-events-auto absolute inset-x-3 space-y-5 overflow-y-auto rounded-2xl p-4 no-scrollbar lg:hidden" style="${PHONE_BOTTOM}; max-height: 34vh" data-scroll-key="map-sheet-${ctx.selected ?? ''}">
        ${empty
          ? html`<div class="text-center text-xs text-muted">Add someone with a city — they will appear on the globe.</div>`
          : html`${SelectedList(ctx)}${CityBars(ctx)}${Countries(ctx)}`}
      </div>
    `,
  );
}

function PhoneControls(ctx) {
  return html`<div class="pointer-events-none absolute inset-x-3 flex items-center justify-between gap-2 lg:hidden" style="${PHONE_TOP}">
    <div class="glass pointer-events-auto flex items-center gap-1 rounded-2xl p-1">${Controls(ctx, true)}</div>
    ${TrialSwitch('flex')}
  </div>`;
}

// ---------------------------------------------------------------------------
// B — Immersive: the globe runs under the sidebar too, which floats as
// glass; one tall glass panel on the right holds everything. On a phone the
// globe is alone, the list behind one button.

on('map.panel', () => {
  state.panelOpen = !state.panelOpen;
  render();
});

function Immersive(ctx, globe) {
  const empty = ctx.placed.length === 0;
  const open = state.panelOpen;
  const inset = (w, h, desktop) =>
    desktop ? { left: 264, right: 372, top: 8, bottom: 8 } : { top: 118, bottom: open ? Math.min(h * 0.5, 420) + 84 : 130 };
  return Stage(
    globe,
    inset,
    html`
      ${TrialSwitch('absolute left-[17.5rem] top-5 hidden lg:flex')}
      <div class="glass pointer-events-auto absolute bottom-3 right-3 top-3 hidden w-[22rem] flex-col rounded-[1.4rem] lg:flex">
        <div class="border-b border-ink/10 px-5 pb-4 pt-5">
          <h1 class="text-2xl font-semibold tracking-tight">Racine</h1>
          <p class="mt-0.5 text-xs text-muted">${statsLine(ctx)}</p>
          <div class="mt-4 flex flex-wrap items-center gap-1.5">${Controls(ctx)}${Hometowns(ctx)}</div>
        </div>
        <div class="min-h-0 flex-1 space-y-6 overflow-y-auto px-5 py-5 no-scrollbar" data-scroll-key="map-rail">
          ${empty
            ? html`<div class="py-10 text-center text-xs text-muted">Add someone with a city — they will appear on the globe.</div>`
            : html`${SelectedList(ctx)}${CityBars(ctx)}${Countries(ctx)}${Unplaced(ctx)}`}
        </div>
      </div>

      ${PhoneControls(ctx)}
      ${open || ctx.selectedCluster
        ? html`<div class="glass pointer-events-auto absolute inset-x-3 space-y-5 overflow-y-auto rounded-2xl p-4 no-scrollbar lg:hidden" style="${PHONE_BOTTOM}; max-height: 50vh" data-scroll-key="map-sheet-${ctx.selected ?? ''}">
            ${ctx.selectedCluster && !open ? '' : html`<div class="flex items-center justify-between">
              <p class="text-xs text-muted">${statsLine(ctx)}</p>
              <button type="button" ${onClick('map.panel')} aria-label="Close" class="text-muted">${Icon('close', { size: 16 })}</button>
            </div>`}
            ${SelectedList(ctx)}${open ? html`${CityBars(ctx)}${Countries(ctx)}` : ''}
          </div>`
        : html`<button type="button" ${onClick('map.panel')} class="glass pointer-events-auto absolute left-1/2 flex -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-full px-4 py-2.5 text-xs font-medium lg:hidden" style="${PHONE_BOTTOM}">
            ${Icon('people', { size: 15 })}${statsLine(ctx)}
          </button>`}
    `,
    'lg:left-0',
  );
}

// ---------------------------------------------------------------------------
// C — Dock: everything in one glass bar along the bottom, scrolling
// sideways (countries, then cities); the selection floats above it.

function Dock(ctx, globe) {
  const empty = ctx.placed.length === 0;
  const inset = (w, h, desktop) =>
    desktop ? { top: 64, bottom: 132 } : { top: 118, bottom: (ctx.selectedCluster ? 330 : 190) };
  const rows = html`
    <div class="flex items-center gap-3">
      <span class="w-16 shrink-0 text-2xs font-semibold uppercase tracking-[0.12em] text-muted">Countries</span>
      <div class="flex min-w-0 flex-1 gap-1.5 overflow-x-auto no-scrollbar">${ctx.byCountry.map(CountryChip)}</div>
    </div>
    <div class="flex items-center gap-3">
      <span class="w-16 shrink-0 text-2xs font-semibold uppercase tracking-[0.12em] text-muted">Cities</span>
      <div class="flex min-w-0 flex-1 gap-1.5 overflow-x-auto no-scrollbar">${ctx.topCities.map((c) => CityChip(c, ctx.selected))}</div>
    </div>`;
  return Stage(
    globe,
    inset,
    html`
      ${TitleCard(ctx, 'absolute left-5 top-5 hidden lg:block')}
      ${TrialSwitch('absolute left-5 top-[5.6rem] hidden lg:flex')}
      <div class="glass pointer-events-auto absolute right-5 top-5 hidden items-center gap-1.5 rounded-2xl p-1.5 lg:flex">
        ${Controls(ctx)}${Hometowns(ctx)}
      </div>
      ${ctx.selectedCluster
        ? html`<div class="${PANEL} absolute bottom-[8.5rem] left-5 hidden max-h-[50%] w-[20rem] overflow-y-auto no-scrollbar lg:block" data-scroll-key="map-sel-${ctx.selected}">${SelectedList(ctx)}</div>`
        : ''}
      <div class="glass pointer-events-auto absolute bottom-5 left-5 right-5 hidden space-y-2.5 rounded-2xl px-4 py-3.5 lg:block">
        ${empty ? html`<div class="py-2 text-center text-xs text-muted">Add someone with a city — they will appear on the globe.</div>` : rows}
      </div>

      ${PhoneControls(ctx)}
      <div class="glass pointer-events-auto absolute inset-x-3 space-y-3 rounded-2xl p-3 lg:hidden" style="${PHONE_BOTTOM}">
        ${ctx.selectedCluster ? html`<div class="max-h-36 overflow-y-auto no-scrollbar" data-scroll-key="map-sel-${ctx.selected}">${SelectedList(ctx)}</div>` : ''}
        <p class="text-2xs text-muted">${statsLine(ctx)}</p>
        ${empty ? '' : rows}
      </div>
    `,
  );
}
