import { describe, it } from 'node:test';
import { expect } from './expect.js';
import { computeReciprocity, warmthScore } from '../js/lib/logic/warmth.js';
import { makeContact } from './test-utils.js';
const now = new Date('2026-06-01T12:00:00.000Z');
function interaction(daysAgo, direction = 'me') {
    return {
        id: `i${daysAgo}${direction}`,
        created_at: '',
        updated_at: '',
        deleted: false,
        contact_id: 'c1',
        date: new Date(now.getTime() - daysAgo * 86_400_000).toISOString(),
        type: 'coffee',
        direction,
        summary: null,
        notes: null,
        needs_reply: false,
        planned: false,
    };
}
describe('warmthScore', () => {
    it('is zero for someone you have never exchanged with', () => {
        expect(warmthScore(makeContact(), [], [], now)).toBe(0);
    });
    it('counts shared interests even before any exchange', () => {
        const contact = makeContact({ interests: ['climbing', 'Jazz', 'chess'] });
        expect(warmthScore(contact, [], ['jazz ', 'climbing', 'chess'], now)).toBe(15);
    });
    it('is high for frequent, recent, balanced contact', () => {
        const history = [1, 20, 40, 60, 80, 100].map((d, i) => interaction(d, i % 2 ? 'them' : 'me'));
        expect(warmthScore(makeContact(), history, [], now)).toBeGreaterThan(80);
    });
    it('ignores planned meetings and the future', () => {
        const planned = { ...interaction(-3), planned: true };
        expect(warmthScore(makeContact(), [planned], [], now)).toBe(0);
    });
    it('cools off as the last exchange recedes', () => {
        const recent = warmthScore(makeContact(), [interaction(2)], [], now);
        const old = warmthScore(makeContact(), [interaction(200)], [], now);
        expect(recent).toBeGreaterThan(old);
    });
});
describe('computeReciprocity', () => {
    it('reads -1 when I always reach out', () => {
        expect(computeReciprocity([interaction(1), interaction(2)]).balance).toBe(-1);
    });
    it('splits mutual exchanges evenly', () => {
        expect(computeReciprocity([interaction(1, 'mutual')]).balance).toBe(0);
    });
});
