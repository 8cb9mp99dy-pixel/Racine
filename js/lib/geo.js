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
/** Every ISO 3166 country, for the origins picker. Names come from the browser, in English. */
const COUNTRY_CODES = (
    'AD AE AF AG AI AL AM AO AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BW BY BZ ' +
    'CA CD CF CG CH CI CK CL CM CN CO CR CU CV CW CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR ' +
    'GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GT GU GW GY HK HN HR HT HU ID IE IL IM IN IQ IR IS IT JE JM JO JP ' +
    'KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ ' +
    'MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PR PS PT PW PY QA ' +
    'RE RO RS RU RW SA SB SC SD SE SG SH SI SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TG TH TJ TK TL TM TN TO TR ' +
    'TT TV TW TZ UA UG US UY UZ VA VC VE VG VI VN VU WF WS XK YE YT ZA ZM ZW').split(' ');
let countryList = null;
/** [{ code, name }] sorted by name. */
export function countries() {
    if (!countryList) {
        countryList = COUNTRY_CODES.map((code) => ({ code, name: countryName(code) })).sort((a, b) => a.name.localeCompare(b.name));
    }
    return countryList;
}
export function searchCountries(query, limit = 8) {
    const q = query.trim().toLowerCase();
    if (!q)
        return [];
    const all = countries();
    const starts = all.filter((c) => c.name.toLowerCase().startsWith(q) || c.code.toLowerCase() === q);
    const contains = all.filter((c) => !starts.includes(c) && c.name.toLowerCase().includes(q));
    return [...starts, ...contains].slice(0, limit);
}
/** The two regional-indicator letters a system draws as that country's flag. */
export function flagGlyph(code) {
    if (!code || !/^[A-Za-z]{2}$/.test(code))
        return '';
    return String.fromCodePoint(...[...code.toUpperCase()].map((ch) => 0x1f1a5 + ch.charCodeAt(0)));
}
