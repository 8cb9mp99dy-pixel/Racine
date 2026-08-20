import { useMemo, useState } from 'react';
import { GlobeCanvas, type MapPoint } from './GlobeCanvas';
import { useContacts } from '../../lib/hooks';
import { countryName } from '../../lib/geo';
import {
  Avatar,
  Card,
  Chip,
  EmptyState,
  Section,
  Segmented,
  contactDisplayName,
} from '../../components/ui';
import { useNav } from '../../lib/nav';
import type { ContactRow } from '../../lib/db';
import { SyncBadge } from '../review/SyncBadge';

type Placed = {
  contact: ContactRow;
  lat: number;
  lng: number;
  city: string;
  country: string | null;
  kind: 'home' | 'origin';
};

export function MapScreen() {
  const contacts = useContacts();
  const { openContact, push } = useNav();
  const [mode, setMode] = useState<'globe' | 'flat'>('globe');
  const [view, setView] = useState<'pins' | 'heat'>('pins');
  const [includeOrigins, setIncludeOrigins] = useState(true);
  const [selected, setSelected] = useState<string | null>(null);

  // A person can appear twice: where they live and where they're from.
  const placed: Placed[] = useMemo(() => {
    const out: Placed[] = [];
    for (const c of contacts) {
      if (c.lat != null && c.lng != null) {
        out.push({
          contact: c,
          lat: c.lat,
          lng: c.lng,
          city: c.city ?? '',
          country: c.country,
          kind: 'home',
        });
      }
      if (includeOrigins && c.origin_lat != null && c.origin_lng != null) {
        out.push({
          contact: c,
          lat: c.origin_lat,
          lng: c.origin_lng,
          city: c.origin_city ?? '',
          country: c.origin_country,
          kind: 'origin',
        });
      }
    }
    return out;
  }, [contacts, includeOrigins]);

  const clusters = useMemo(() => {
    const map = new Map<
      string,
      { lat: number; lng: number; label: string; country: string | null; items: Placed[] }
    >();
    for (const p of placed) {
      const key = `${p.lat.toFixed(1)},${p.lng.toFixed(1)}`;
      const entry = map.get(key);
      if (entry) entry.items.push(p);
      else map.set(key, { lat: p.lat, lng: p.lng, label: p.city, country: p.country, items: [p] });
    }
    return map;
  }, [placed]);

  const points: MapPoint[] = useMemo(
    () =>
      [...clusters.entries()].map(([key, c]) => ({
        key,
        lat: c.lat,
        lng: c.lng,
        count: c.items.length,
        label: c.label,
      })),
    [clusters],
  );

  const byCountry = useMemo(() => {
    const map = new Map<string, Set<string>>();
    for (const p of placed) {
      if (!p.country) continue;
      const set = map.get(p.country) ?? new Set<string>();
      set.add(p.contact.id);
      map.set(p.country, set);
    }
    return [...map.entries()]
      .map(([code, ids]) => ({ code, count: ids.size }))
      .sort((a, b) => b.count - a.count);
  }, [placed]);

  const topCities = useMemo(
    () =>
      [...clusters.values()]
        .map((c) => ({ label: c.label, count: new Set(c.items.map((i) => i.contact.id)).size }))
        .filter((c) => c.label)
        .sort((a, b) => b.count - a.count)
        .slice(0, 8),
    [clusters],
  );

  const selectedCluster = selected ? clusters.get(selected) : null;
  const unplaced = contacts.filter((c) => c.lat == null && c.origin_lat == null);

  const controls = (
    <div className="flex flex-wrap items-center gap-2">
      <Segmented
        value={mode}
        onChange={setMode}
        options={[
          ['globe', 'Globe'],
          ['flat', 'Flat'],
        ]}
      />
      <Segmented
        value={view}
        onChange={setView}
        options={[
          ['pins', 'Pins'],
          ['heat', 'Heatmap'],
        ]}
      />
    </div>
  );

  const hometowns = (
    <label className="flex shrink-0 items-center gap-1.5 text-2xs text-muted">
      <input
        type="checkbox"
        checked={includeOrigins}
        onChange={(e) => setIncludeOrigins(e.target.checked)}
        className="h-3.5 w-3.5 accent-black dark:accent-white"
      />
      Hometowns
    </label>
  );

  return (
    // Desktop: one screenful, no page scroll — the globe fills the pane and
    // the breakdown scrolls inside its own rail. Mobile keeps the stack.
    <div className="lg:flex lg:h-[calc(100vh-5.5rem)] lg:flex-col lg:overflow-hidden">
      <header className="mb-2 flex items-start justify-between gap-4 px-0.5 lg:mb-3 lg:items-center">
        <div>
          <h1 className="text-xl font-semibold tracking-tight lg:text-2xl">Racine</h1>
          <p className="text-xs text-muted">
            {contacts.length} {contacts.length === 1 ? 'person' : 'people'} · {byCountry.length}{' '}
            {byCountry.length === 1 ? 'country' : 'countries'} · {placed.length}{' '}
            {placed.length === 1 ? 'pin' : 'pins'}
          </p>
        </div>
        <div className="hidden items-center gap-4 lg:flex">
          {controls}
          {hometowns}
        </div>
        <div className="lg:hidden">
          <SyncBadge />
        </div>
      </header>

      <div className="lg:flex lg:min-h-0 lg:flex-1 lg:gap-8">
        <div className="relative -mx-1 lg:mx-0 lg:min-h-0 lg:flex-1">
          <GlobeCanvas
            fill
            mode={mode}
            view={view}
            points={points}
            selectedKey={selected}
            onSelect={setSelected}
          />
        </div>

        <div className="lg:min-h-0 lg:w-[19rem] lg:shrink-0 lg:overflow-y-auto lg:pr-1">
          <div className="mb-5 mt-1 flex items-center justify-between gap-3 px-0.5 lg:hidden">
            {controls}
            {hometowns}
          </div>

      {placed.length === 0 ? (
        <>
          <EmptyState
            title="Your world is empty for now"
            hint="Add someone and give them a city — they will appear here."
          />
          <div className="flex justify-center">
            <button
              type="button"
              onClick={() => push({ kind: 'capture' })}
              className="rounded-lg bg-ink px-5 py-2.5 text-sm font-medium text-page"
            >
              Add your first person
            </button>
          </div>
        </>
      ) : (
          <div>
          {selectedCluster && (
            <Section title={selectedCluster.label || 'Selected location'}>
              <div className="space-y-1.5">
                {selectedCluster.items.map((p, i) => (
                  <Card key={`${p.contact.id}-${i}`} onClick={() => openContact(p.contact.id)}>
                    <div className="flex items-center gap-3">
                      <Avatar contact={p.contact} size="sm" />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm">{contactDisplayName(p.contact)}</div>
                        <div className="text-2xs text-muted">
                          {p.kind === 'origin' ? 'Originally from' : 'Lives in'} {p.city}
                        </div>
                      </div>
                    </div>
                  </Card>
                ))}
              </div>
            </Section>
          )}

          {topCities.length > 0 && (
            <Section title="Where your people are">
              <Card>
                <ul className="space-y-2">
                  {topCities.map((city) => (
                    <li key={city.label} className="flex items-center gap-3">
                      <span className="w-24 shrink-0 truncate text-xs">{city.label}</span>
                      <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-line">
                        <span
                          className="block h-full rounded-full bg-ink"
                          style={{ width: `${(city.count / topCities[0].count) * 100}%` }}
                        />
                      </span>
                      <span className="w-5 text-right text-2xs tabular-nums text-muted">
                        {city.count}
                      </span>
                    </li>
                  ))}
                </ul>
              </Card>
            </Section>
          )}

          <Section title="Countries">
            <Card>
              <div className="flex flex-wrap gap-1.5">
                {byCountry.map((c) => (
                  <Chip key={c.code} label={`${countryName(c.code)} · ${c.count}`} />
                ))}
              </div>
            </Card>
          </Section>

          {unplaced.length > 0 && (
            <Section title={`No location yet (${unplaced.length})`}>
              <Card>
                <div className="flex flex-wrap gap-1.5">
                  {unplaced.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => openContact(c.id)}
                      className="rounded-full border border-line px-2.5 py-1 text-xs text-muted"
                    >
                      {contactDisplayName(c)}
                    </button>
                  ))}
                </div>
              </Card>
            </Section>
          )}
          </div>
      )}
        </div>
      </div>
    </div>
  );
}
