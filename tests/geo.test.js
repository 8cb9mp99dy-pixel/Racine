import { describe, it } from 'node:test';
import { expect } from './expect.js';
import { countryName, nearestCity, searchCities } from '../js/lib/geo.js';
describe('searchCities', () => {
    it('ranks a prefix match first', async () => {
        const results = await searchCities('berl');
        expect(results[0].name.toLowerCase().startsWith('berl')).toBe(true);
    });
    it('ignores queries that are too short to be useful', async () => {
        expect(await searchCities('b')).toEqual([]);
    });
});
describe('nearestCity', () => {
    it('labels a hand-placed point with the closest known place', async () => {
        // A point dropped just outside Paris.
        const found = await nearestCity(48.86, 2.34);
        expect(found?.city.country).toBe('FR');
        expect(found.km).toBeLessThan(20);
    });
    it('works in the middle of nowhere, just further away', async () => {
        // Deep in the Pacific: still resolves, but not to anything nearby.
        const found = await nearestCity(-30, -140);
        expect(found).not.toBeNull();
        expect(found.km).toBeGreaterThan(1000);
    });
});
describe('countryName', () => {
    it('expands ISO codes and tolerates junk', () => {
        expect(countryName('FR')).toBe('France');
        expect(countryName(null)).toBe('');
    });
});
