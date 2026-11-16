import { describe, it } from 'node:test';
import { expect } from './expect.js';
import { digestBody } from '../js/lib/notify.js';
const empty = { overdueNames: [], overdueHidden: 0, birthdayNames: [], birthdayHidden: 0 };
describe('digestBody', () => {
    it('says nothing when there is nothing to say', () => {
        expect(digestBody(empty)).toBeNull();
    });
    it('names at most three people, then counts the rest', () => {
        expect(digestBody({ ...empty, overdueNames: ['Léa', 'Tom', 'Anna', 'Yuki', 'Marc'] })).toBe('It has been a while with Léa, Tom, Anna and 2 more.');
    });
    it('never names private or sensitive people, only counts them', () => {
        const body = digestBody({ ...empty, overdueNames: ['Léa'], overdueHidden: 2 });
        expect(body).toBe('It has been a while with Léa and 2 more.');
    });
    it('stays readable when everyone overdue is hidden', () => {
        expect(digestBody({ ...empty, overdueHidden: 1 })).toBe('It has been a while with 1 person.');
        expect(digestBody({ ...empty, overdueHidden: 3 })).toBe('It has been a while with 3 people.');
    });
    it('leads with birthdays', () => {
        expect(digestBody({ ...empty, birthdayNames: ['Marc'], overdueNames: ['Léa'] })).toBe('Birthday today: Marc. It has been a while with Léa.');
    });
});
