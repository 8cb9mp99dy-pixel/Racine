// The Globe tab, the home screen (port of MapScreen.tsx): everyone placed
// on a globe or a flat map, with a breakdown by city and country.

import { cls, html, on, onChange, onClick, raw, render } from '../ui/core.js';
import { Avatar, Card, EmptyState, Flag, Section, Segmented, contactDisplayName } from '../ui/components.js';
import { openContact, push } from '../ui/nav.js';
import { contacts as allContacts } from '../selectors.js';
import { countryName } from '../lib/geo.js';
import { SyncBadge } from '../ui/sync-badge.js';
import { GlobeCanvas } from '../ui/globe.js';

const state = {
  /** 'globe' | 'flat' */
  mode: 'globe',
  /** 'pins' | 'heat' */
  view: 'pins',
  includeOrigins: true,
  /** Cluster key of the selected pin, or null. */
  selected: null,
};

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

  const controls = html`<div class="flex flex-wrap items-center gap-2">
    ${Segmented({
      value: mode,
      change: (v) => onClick('map.mode', v),
      options: [
        ['globe', 'Globe'],
        ['flat', 'Flat'],
      ],
    })}
    ${Segmented({
      value: view,
      change: (v) => onClick('map.view', v),
      options: [
        ['pins', 'Pins'],
        ['heat', 'Heatmap'],
      ],
    })}
  </div>`;

  const hometowns = html`<label class="flex shrink-0 items-center gap-1.5 text-2xs text-muted">
    <input type="checkbox" ${includeOrigins ? raw('checked') : ''} ${onChange('map.origins')} class="h-3.5 w-3.5 accent-ink">
    Hometowns
  </label>`;

  // Desktop: one screenful, no page scroll — the globe fills the pane and
  // the breakdown scrolls inside its own rail. Mobile keeps the stack.
  return html`<div class="lg:flex lg:h-[calc(100vh-5.5rem)] lg:flex-col lg:overflow-hidden">
    <header class="mb-2 flex items-start justify-between gap-4 px-0.5 lg:mb-3 lg:items-center">
      <div>
        <h1 class="text-xl font-semibold tracking-tight lg:text-2xl">Racine</h1>
        <p class="text-xs text-muted">
          ${contacts.length} ${contacts.length === 1 ? 'person' : 'people'} · ${byCountry.length}
          ${byCountry.length === 1 ? 'country' : 'countries'} · ${placed.length}
          ${placed.length === 1 ? 'pin' : 'pins'}
        </p>
      </div>
      <div class="hidden items-center gap-4 lg:flex">
        ${controls}
        ${hometowns}
      </div>
      <div class="lg:hidden">${SyncBadge()}</div>
    </header>

    <div class="lg:flex lg:min-h-0 lg:flex-1 lg:gap-8">
      <div class="relative -mx-1 lg:mx-0 lg:min-h-0 lg:flex-1">
        ${GlobeCanvas({
          key: 'map-globe',
          fill: true,
          mode,
          view,
          points,
          selectedKey: selected,
          select: ['map.select'],
        })}
      </div>

      <div class="lg:min-h-0 lg:w-[19rem] lg:shrink-0 lg:overflow-y-auto lg:pr-1" data-scroll-key="map-rail">
        <div class="mb-5 mt-1 flex items-center justify-between gap-3 px-0.5 lg:hidden">
          ${controls}
          ${hometowns}
        </div>

        ${placed.length === 0
          ? html`${EmptyState({
                title: 'Your world is empty for now',
                hint: 'Add someone and give them a city — they will appear here.',
              })}
              <div class="flex justify-center">
                <button type="button" ${onClick('map.capture')} class="rounded-lg bg-ink px-5 py-2.5 text-sm font-medium text-page">
                  Add your first person
                </button>
              </div>`
          : html`<div>
              ${selectedCluster
                ? Section(
                    {
                      title: selectedCluster.label || 'Selected location',
                      action: selectedCluster.label
                        ? html`<button type="button" ${onClick('people.focus', 'place', selectedCluster.label, selectedCluster.label)} class="text-2xs text-muted underline-offset-2 hover:underline">See all</button>`
                        : '',
                    },
                    html`<div class="space-y-1.5">
                      ${selectedCluster.items.map((p) =>
                        Card(
                          { click: onClick('map.open', p.contact.id) },
                          html`<div class="flex items-center gap-3">
                            ${Avatar(p.contact, 'sm')}
                            <div class="min-w-0 flex-1">
                              <div class="truncate text-sm">${contactDisplayName(p.contact)}</div>
                              <div class="flex items-center gap-1 text-2xs text-muted">
                                ${p.country ? Flag(p.country, 11) : ''}${p.kind === 'origin' ? 'Grew up in' : 'Lives in'} ${p.city}
                              </div>
                            </div>
                          </div>`,
                        ),
                      )}
                    </div>`,
                  )
                : ''}

              ${topCities.length > 0
                ? Section(
                    { title: 'Where your people are' },
                    Card(
                      {},
                      html`<ul class="space-y-2">
                        ${topCities.map(
                          (city) => html`<li><button type="button" ${onClick('map.select', selected === city.key ? null : city.key)} class="${cls('flex w-full items-center gap-3 rounded-md text-left', selected === city.key && 'font-medium')}">
                            <span class="flex w-28 shrink-0 items-center gap-1.5 truncate text-xs">${city.country ? Flag(city.country, 13) : ''}<span class="truncate">${city.label}</span></span>
                            <span class="h-1.5 flex-1 overflow-hidden rounded-full bg-line">
                              <span class="block h-full rounded-full bg-ink" style="width: ${(city.count / topCities[0].count) * 100}%"></span>
                            </span>
                            <span class="w-5 text-right text-2xs tabular-nums text-muted">${city.count}</span>
                          </button></li>`,
                        )}
                      </ul>`,
                    ),
                  )
                : ''}

              ${Section(
                { title: 'Countries' },
                Card(
                  {},
                  html`<div class="flex flex-wrap gap-1.5">
                    ${byCountry.map(
                      (c) => html`<button type="button" ${onClick('people.focus', 'country', c.code, `In ${countryName(c.code)}`)} class="flex items-center gap-1.5 rounded-full border border-line bg-surface py-1 pl-1 pr-2.5 text-xs transition-colors active:bg-soft lg:hover:bg-soft">
                        ${Flag(c.code, 18)}${countryName(c.code)}<span class="tabular-nums text-muted">${c.count}</span>
                      </button>`,
                    )}
                  </div>`,
                ),
              )}

              ${unplaced.length > 0
                ? Section(
                    { title: `No location yet (${unplaced.length})` },
                    Card(
                      {},
                      html`<div class="flex flex-wrap gap-1.5">
                        ${unplaced.map(
                          (c) => html`<button type="button" ${onClick('map.open', c.id)} class="rounded-full border border-line px-2.5 py-1 text-xs text-muted">${contactDisplayName(c)}</button>`,
                        )}
                      </div>`,
                    ),
                  )
                : ''}
            </div>`}
      </div>
    </div>
  </div>`;
}
