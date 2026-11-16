import { describe, it } from 'node:test';
import { expect } from './expect.js';
import { completeness, findDuplicates, missingFields } from '../js/lib/logic/quality.js';
import { makeContact } from './test-utils.js';
const withCity = (over = {}) => makeContact({ city: 'Paris', birthday: '1990-01-01', occupation: 'employed', ...over });
describe('missingFields', () => {
    it('never asks family how you met', () => {
        const sister = makeContact({ circle: 'family', family_role: 'sibling' });
        expect(missingFields(sister)).not.toContain('how_we_met');
    });
    it('asks everyone else', () => {
        expect(missingFields(makeContact({ circle: 'friends' }))).toContain('how_we_met');
    });
    it('is empty for a filled-in profile', () => {
        const full = withCity({
            met_place: 'Climbing gym',
            interests: ['climbing'],
            phone: '+33 6 12 34 56 78',
        });
        expect(missingFields(full)).toEqual([]);
        expect(completeness(full)).toBe(1);
    });
});
describe('findDuplicates', () => {
    it('matches on the full name', () => {
        const pairs = findDuplicates([
            makeContact({ id: 'a', first_name: 'Léa', last_name: 'Bernard' }),
            makeContact({ id: 'b', first_name: 'lea', last_name: 'BERNARD' }),
        ]);
        expect(pairs).toHaveLength(1);
        expect(pairs[0].reason).toBe('Same full name');
    });
    it('matches a first name plus a shared company', () => {
        const pairs = findDuplicates([
            makeContact({ id: 'a', first_name: 'Anna', company: 'Cherry' }),
            makeContact({ id: 'b', first_name: 'Anna', last_name: 'Weber', company: 'cherry' }),
        ]);
        expect(pairs[0].reason).toContain('Cherry');
    });
    it('leaves distinct people alone', () => {
        expect(findDuplicates([
            makeContact({ id: 'a', first_name: 'Anna', last_name: 'Weber', city: 'Berlin' }),
            makeContact({ id: 'b', first_name: 'Anna', last_name: 'Schmidt', city: 'Munich' }),
        ])).toEqual([]);
    });
});
