import { useEffect, useRef, useState } from 'react';
import { countryName, searchCities, type City } from '../lib/geo';
import { LocationPicker } from '../features/map/LocationPicker';
import { inputCls } from './ui';

export type PlaceValue = {
  city: string | null;
  country: string | null;
  lat: number | null;
  lng: number | null;
};

/**
 * City autocomplete over the bundled world-cities dataset, with a way out
 * for anywhere it does not know: place the point on the globe by hand.
 */
export function CityPicker(props: {
  value: PlaceValue;
  onChange: (place: PlaceValue) => void;
  placeholder?: string;
}) {
  const [query, setQuery] = useState(props.value.city ?? '');
  const [options, setOptions] = useState<City[]>([]);
  const [open, setOpen] = useState(false);
  const [searched, setSearched] = useState(false);
  const [picking, setPicking] = useState(false);
  const seq = useRef(0);

  useEffect(() => {
    setQuery(props.value.city ?? '');
  }, [props.value.city]);

  const search = async (q: string) => {
    const mySeq = ++seq.current;
    const results = await searchCities(q);
    if (mySeq !== seq.current) return;
    setOptions(results);
    setSearched(q.trim().length >= 2);
  };

  const noMatch = open && searched && options.length === 0;
  const hasCoords = props.value.lat != null && props.value.lng != null;

  return (
    <div className="relative">
      <input
        className={inputCls}
        value={query}
        placeholder={props.placeholder ?? 'City'}
        onChange={(e) => {
          setQuery(e.target.value);
          setOpen(true);
          void search(e.target.value);
          if (e.target.value.trim() === '') {
            props.onChange({ city: null, country: null, lat: null, lng: null });
          }
        }}
        onBlur={() => {
          // Late blur so option taps register first.
          setTimeout(() => setOpen(false), 200);
          const q = query.trim();
          if (q && q !== props.value.city) {
            // Keep free text even without a dataset match — but drop the old
            // coordinates: retyping "Lyon" over "Paris" used to leave the pin
            // (and the country) in Paris.
            props.onChange({ city: q, country: null, lat: null, lng: null });
          }
        }}
      />

      <div className="mt-1 flex items-center justify-between gap-2">
        <span className="text-2xs text-muted">
          {hasCoords ? (
            <>
              On the map at {props.value.lat!.toFixed(2)}, {props.value.lng!.toFixed(2)}
              {props.value.country ? ` · ${countryName(props.value.country)}` : ''}
            </>
          ) : query.trim() ? (
            'Not on the map yet'
          ) : (
            ''
          )}
        </span>
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => setPicking(true)}
          className="shrink-0 text-2xs text-muted underline"
        >
          {hasCoords ? 'Move on globe' : 'Place on globe'}
        </button>
      </div>

      {open && (options.length > 0 || noMatch) && (
        <div className="absolute inset-x-0 top-full z-50 mt-1 max-h-56 overflow-y-auto rounded-lg border border-line bg-surface shadow-lg">
          {options.map((city) => (
            <button
              key={`${city.name}|${city.lat}|${city.lng}`}
              type="button"
              className="flex w-full items-baseline justify-between gap-2 px-3 py-2 text-left text-sm transition-colors hover:bg-soft"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                props.onChange({
                  city: city.name,
                  country: city.country,
                  lat: city.lat,
                  lng: city.lng,
                });
                setQuery(city.name);
                setOpen(false);
              }}
            >
              <span>{city.name}</span>
              <span className="text-2xs text-muted">{countryName(city.country)}</span>
            </button>
          ))}
          {noMatch && (
            <button
              type="button"
              className="flex w-full flex-col gap-0.5 px-3 py-2.5 text-left transition-colors hover:bg-soft"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                setOpen(false);
                setPicking(true);
              }}
            >
              <span className="text-sm">No match for “{query.trim()}”</span>
              <span className="text-2xs text-muted">Place the point on the globe yourself</span>
            </button>
          )}
        </div>
      )}

      {picking && (
        <LocationPicker
          initialName={query || props.value.city}
          initial={hasCoords ? { lat: props.value.lat!, lng: props.value.lng! } : null}
          onCancel={() => setPicking(false)}
          onConfirm={(place) => {
            props.onChange(place);
            setQuery(place.city ?? '');
            setPicking(false);
          }}
        />
      )}
    </div>
  );
}
