// City lookup over a bundled GeoNames extract (cities with population
// ≥ 20k), lazy-loaded so it never weighs on app start.
let citiesPromise = null;
// A plain static file next to the app; the tests read it from disk.
async function readCities() {
    const url = new URL('../../assets/data/cities.json', import.meta.url);
    if (typeof window === 'undefined') {
        const { readFile } = await import('node:fs/promises');
        return JSON.parse(await readFile(url, 'utf8'));
    }
    const response = await fetch(url);
    if (!response.ok)
        throw new Error('Could not load the city list');
    return response.json();
}
export function loadCities() {
    if (!citiesPromise) {
        citiesPromise = readCities().then((rows) => rows.map(([name, country, lat, lng, pop]) => ({
            name,
            country,
            lat,
            lng,
            pop,
        })));
    }
    return citiesPromise;
}
export async function searchCities(query, limit = 8) {
    const q = query.trim().toLowerCase();
    if (q.length < 2)
        return [];
    const cities = await loadCities();
    const starts = [];
    const contains = [];
    for (const city of cities) {
        const name = city.name.toLowerCase();
        if (name.startsWith(q))
            starts.push(city);
        else if (name.includes(q))
            contains.push(city);
        if (starts.length >= limit)
            break;
    }
    return [...starts, ...contains].slice(0, limit);
}
/**
 * Closest city in the bundled dataset to an arbitrary point, used to label
 * and country-code a pin the user dropped by hand. Distance is the
 * equirectangular approximation — plenty at city scale.
 */
export async function nearestCity(lat, lng) {
    const cities = await loadCities();
    let best = null;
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
    if (!best)
        return null;
    return { city: best, km: Math.sqrt(bestScore) * 111.32 };
}
const regionNames = typeof Intl !== 'undefined' ? new Intl.DisplayNames(['en'], { type: 'region' }) : null;
export function countryName(code) {
    if (!code)
        return '';
    try {
        return regionNames?.of(code.toUpperCase()) ?? code;
    }
    catch {
        return code;
    }
}
