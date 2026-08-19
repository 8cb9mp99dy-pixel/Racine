import { useEffect, useRef, useState } from 'react';
import { countryName, searchCities, type City } from '../lib/geo';
import { inputCls } from './ui';

export type PlaceValue = {
  city: string | null;
  country: string | null;
  lat: number | null;
  lng: number | null;
};

/** City autocomplete over the bundled world-cities dataset. */
export function CityPicker(props: {
  value: PlaceValue;
  onChange: (place: PlaceValue) => void;
  placeholder?: string;
}) {
  const [query, setQuery] = useState(props.value.city ?? '');
  const [options, setOptions] = useState<City[]>([]);
  const [open, setOpen] = useState(false);
  const seq = useRef(0);

  useEffect(() => {
    setQuery(props.value.city ?? '');
  }, [props.value.city]);

  const search = async (q: string) => {
    const mySeq = ++seq.current;
    const results = await searchCities(q);
    if (mySeq === seq.current) setOptions(results);
  };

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
            // Keep free text even without a dataset match.
            props.onChange({ ...props.value, city: q });
          }
        }}
      />
      {open && options.length > 0 && (
        <div className="absolute inset-x-0 top-full z-50 mt-1 max-h-56 overflow-y-auto rounded-lg border border-gray-200 bg-white shadow-lg dark:border-gray-700 dark:bg-gray-900">
          {options.map((city) => (
            <button
              key={`${city.name}|${city.lat}|${city.lng}`}
              type="button"
              className="flex w-full items-baseline justify-between gap-2 px-3 py-2 text-left text-sm hover:bg-gray-50 dark:hover:bg-gray-800"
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
              <span className="text-xs text-gray-500">{countryName(city.country)}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
