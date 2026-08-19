import { useMemo, useState } from 'react';
import { GlobeCanvas, type MapPoint } from './GlobeCanvas';
import { useContacts } from '../../lib/hooks';
import { countryName } from '../../lib/geo';
import { Avatar, Card, Chip, EmptyState, Section, contactDisplayName } from '../../components/ui';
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
  const [includeOrigins, setIncludeOrigins] = useState(true);
  const [selected, setSelected] = useState<string | null>(null);

  // A person can appear twice: where they live and where they're from.
  const placed: Placed[] = useMemo(() => {
    const out: Placed[] = [];
    for (const c of contacts) {
      if (c.lat != null && c.lng != null) {
        out.push({ contact: c, lat: c.lat, lng: c.lng, city: c.city ?? '', country: c.country, kind: 'home' });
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

  const selectedCluster = selected ? clusters.get(selected) : null;
  const unplaced = contacts.filter((c) => c.lat == null && c.origin_lat == null);

  return (
    <div>
      <header className="mb-3 flex items-end justify-between px-1">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Racine</h1>
          <p className="text-sm text-gray-500">
            {contacts.length} people · {byCountry.length}{' '}
            {byCountry.length === 1 ? 'country' : 'countries'}
          </p>
        </div>
        <SyncBadge />
      </header>

      {placed.length === 0 ? (
        <>
          <div className="mb-3 overflow-hidden rounded-3xl bg-gradient-to-b from-slate-800 to-slate-950 p-2 shadow-lg">
            <GlobeCanvas mode="globe" points={[]} selectedKey={null} onSelect={() => {}} />
          </div>
          <EmptyState
            icon="🌍"
            title="Your world is empty for now"
            hint="Add someone and give them a city — they'll light up here."
          />
          <div className="flex justify-center">
            <button
              type="button"
              onClick={() => push({ kind: 'capture' })}
              className="rounded-xl bg-accent-600 px-5 py-2.5 text-sm font-semibold text-white shadow"
            >
              + Add your first person
            </button>
          </div>
        </>
      ) : (
        <>
          <div className="relative mb-3 overflow-hidden rounded-3xl bg-gradient-to-b from-slate-800 to-slate-950 p-2 shadow-lg">
            <GlobeCanvas
              mode={mode}
              points={points}
              selectedKey={selected}
              onSelect={setSelected}
            />
            <div className="absolute left-3 top-3 flex gap-1.5">
              <button
                type="button"
                onClick={() => setMode('globe')}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold backdrop-blur ${
                  mode === 'globe' ? 'bg-white text-slate-900' : 'bg-white/20 text-white'
                }`}
              >
                Globe
              </button>
              <button
                type="button"
                onClick={() => setMode('flat')}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold backdrop-blur ${
                  mode === 'flat' ? 'bg-white text-slate-900' : 'bg-white/20 text-white'
                }`}
              >
                Flat
              </button>
            </div>
            <div className="pointer-events-none absolute bottom-3 left-3 text-[11px] font-medium text-white/70">
              {placed.length} pins · drag to spin, tap a dot
            </div>
          </div>

          <div className="mb-3 flex items-center justify-end px-1 text-xs text-gray-500">
            <label className="flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={includeOrigins}
                onChange={(e) => setIncludeOrigins(e.target.checked)}
                className="h-3.5 w-3.5 accent-indigo-600"
              />
              Show hometowns too
            </label>
          </div>

          {selectedCluster && (
            <Section title={selectedCluster.label || 'Selected location'}>
              <div className="space-y-1.5">
                {selectedCluster.items.map((p, i) => (
                  <Card key={`${p.contact.id}-${i}`} onClick={() => openContact(p.contact.id)}>
                    <div className="flex items-center gap-3">
                      <Avatar contact={p.contact} size="sm" />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-medium">
                          {contactDisplayName(p.contact)}
                        </div>
                        <div className="text-xs text-gray-500">
                          {p.kind === 'origin' ? 'Originally from' : 'Lives in'} {p.city}
                        </div>
                      </div>
                    </div>
                  </Card>
                ))}
              </div>
            </Section>
          )}

          <Section title="Countries where you know people">
            <Card>
              <div className="flex flex-wrap gap-1.5">
                {byCountry.map((c) => (
                  <Chip key={c.code} label={`${countryName(c.code)} · ${c.count}`} />
                ))}
              </div>
            </Card>
          </Section>
        </>
      )}

      {unplaced.length > 0 && (
        <Section title={`No location yet (${unplaced.length})`}>
          <Card>
            <div className="flex flex-wrap gap-1.5">
              {unplaced.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => openContact(c.id)}
                  className="rounded-full bg-gray-100 px-2.5 py-1 text-xs dark:bg-gray-800"
                >
                  {contactDisplayName(c)}
                </button>
              ))}
            </div>
          </Card>
        </Section>
      )}
    </div>
  );
}
