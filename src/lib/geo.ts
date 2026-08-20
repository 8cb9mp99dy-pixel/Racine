// City lookup over a bundled GeoNames extract (cities with population
// ≥ 20k), lazy-loaded so it never weighs on app start.

export type City = { name: string; country: string; lat: number; lng: number; pop: number };

type RawCity = [string, string, number, number, number];

let citiesPromise: Promise<City[]> | null = null;

export function loadCities(): Promise<City[]> {
  if (!citiesPromise) {
    citiesPromise = import('../data/cities.json').then((mod) =>
      (mod.default as RawCity[]).map(([name, country, lat, lng, pop]) => ({
        name,
        country,
        lat,
        lng,
        pop,
      })),
    );
  }
  return citiesPromise;
}

export async function searchCities(query: string, limit = 8): Promise<City[]> {
  const q = query.trim().toLowerCase();
  if (q.length < 2) return [];
  const cities = await loadCities();
  const starts: City[] = [];
  const contains: City[] = [];
  for (const city of cities) {
    const name = city.name.toLowerCase();
    if (name.startsWith(q)) starts.push(city);
    else if (name.includes(q)) contains.push(city);
    if (starts.length >= limit) break;
  }
  return [...starts, ...contains].slice(0, limit);
}

/**
 * Closest city in the bundled dataset to an arbitrary point, used to label
 * and country-code a pin the user dropped by hand. Distance is the
 * equirectangular approximation — plenty at city scale.
 */
export async function nearestCity(
  lat: number,
  lng: number,
): Promise<{ city: City; km: number } | null> {
  const cities = await loadCities();
  let best: City | null = null;
  let bestScore = Infinity;
  const cosLat = Math.cos((lat * Math.PI) / 180);
  for (const city of cities) {
    const dy = city.lat - lat;
    const dx = (city.lng - lng) * cosLat;
    const score = dx * dx + dy * dy;
    if (score < bestScore) {
      bestScore = score;
      best = city;
    }
  }
  if (!best) return null;
  return { city: best, km: Math.sqrt(bestScore) * 111.32 };
}

const regionNames =
  typeof Intl !== 'undefined' ? new Intl.DisplayNames(['en'], { type: 'region' }) : null;

export function countryName(code: string | null): string {
  if (!code) return '';
  try {
    return regionNames?.of(code.toUpperCase()) ?? code;
  } catch {
    return code;
  }
}
