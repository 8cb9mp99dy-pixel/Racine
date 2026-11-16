import { describe, it } from 'node:test';
import { expect } from './expect.js';
import { suggestIntros } from '../js/lib/logic/intros.js';
import { makeContact } from './test-utils.js';
describe('suggestIntros', () => {
    it('pairs people in the same field', () => {
        const pairs = suggestIntros([
            makeContact({ id: 'a', job: 'Product designer', interests: ['climbing'] }),
            makeContact({ id: 'b', job: 'Brand designer', interests: ['climbing'] }),
        ], []);
        expect(pairs).toHaveLength(1);
        expect(pairs[0].reasons.some((r) => r.startsWith('Similar field'))).toBe(true);
    });
    it('does not treat a shared seniority word as a shared field', () => {
        const pairs = suggestIntros([
            makeContact({ id: 'a', job: 'Senior designer', city: 'Paris' }),
            makeContact({ id: 'b', job: 'Senior accountant', city: 'Paris' }),
        ], []);
        expect(pairs).toEqual([]);
    });
    it('skips people who are already connected', () => {
        const a = makeContact({ id: 'a', company: 'Doctolib', interests: ['x', 'y'] });
        const b = makeContact({ id: 'b', company: 'Doctolib', interests: ['x', 'y'] });
        const link = {
            id: 'l', created_at: '', updated_at: '', deleted: false,
            contact_a: 'b', contact_b: 'a', kind: 'colleagues',
            notes: null, intro_date: null, followed_up: false,
        };
        expect(suggestIntros([a, b], [link])).toEqual([]);
    });
});
