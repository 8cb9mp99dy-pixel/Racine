import { describe, it } from 'node:test';
import { expect } from './expect.js';
import { addDays, ageFromBirthday, daysUntilBirthday, localMonthKey, timeAgo, toLocalInputValue, } from '../js/lib/dates.js';
describe('daysUntilBirthday', () => {
    const from = new Date(2024, 5, 1); // 1 June 2024
    it('counts forward to this year’s date', () => {
        expect(daysUntilBirthday('1990-06-05', from)).toBe(4);
    });
    it('rolls over to next year when already passed', () => {
        // 1 Jun 2024 -> 30 May 2025 (2024 is a leap year, so 363 days)
        expect(daysUntilBirthday('1990-05-30', from)).toBe(363);
    });
    it('returns 0 on the day itself', () => {
        expect(daysUntilBirthday('1990-06-01', from)).toBe(0);
    });
    it('accepts a year-less birthday', () => {
        expect(daysUntilBirthday('06-05', from)).toBe(4);
    });
    it('rejects garbage', () => {
        expect(daysUntilBirthday('nope', from)).toBeNull();
    });
});
describe('ageFromBirthday', () => {
    it('is null without a usable year', () => {
        expect(ageFromBirthday('0000-06-05')).toBeNull();
        expect(ageFromBirthday('06-05')).toBeNull();
    });
});
describe('addDays', () => {
    it('crosses month boundaries', () => {
        expect(addDays('2024-01-30', 3)).toBe('2024-02-02');
    });
});
describe('timeAgo', () => {
    it('reads naturally', () => {
        const days = (n) => new Date(Date.now() - n * 86_400_000).toISOString();
        expect(timeAgo(days(0))).toBe('today');
        expect(timeAgo(days(1))).toBe('yesterday');
        expect(timeAgo(days(5))).toBe('5 days ago');
        expect(timeAgo(days(70))).toBe('2 months ago');
    });
});
describe('toLocalInputValue', () => {
    it('shows local wall-clock time, not UTC', () => {
        const local = new Date(2026, 6, 14, 9, 5); // 14 Jul 2026, 09:05 local
        expect(toLocalInputValue(local.toISOString())).toBe('2026-07-14T09:05');
    });
    it('round-trips through the input', () => {
        const iso = new Date(2026, 0, 2, 23, 45).toISOString();
        expect(new Date(toLocalInputValue(iso)).toISOString()).toBe(iso);
    });
});
describe('localMonthKey', () => {
    it('keeps a plain date as it is', () => {
        expect(localMonthKey('2026-03-01')).toBe('2026-03');
    });
    it('uses the local month for a datetime', () => {
        expect(localMonthKey(new Date(2026, 9, 1, 0, 30).toISOString())).toBe('2026-10');
    });
});
