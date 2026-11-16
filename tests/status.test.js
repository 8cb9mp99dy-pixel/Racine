import { describe, it } from 'node:test';
import { expect } from './expect.js';
import { contactStatus, daysOverdue, effectiveFrequencyDays, shouldNudge } from '../js/lib/logic/status.js';
const base = {
    id: 'c1',
    created_at: '2024-01-01T00:00:00.000Z',
    updated_at: '2024-01-01T00:00:00.000Z',
    deleted: false,
    first_name: 'Test',
    last_name: null,
    nickname: null,
    photo: null,
    phone: null,
    email: null,
    birthday: null,
    circle: 'friends',
    family_role: null,
    tags: [],
    interests: [],
    occupation: null,
    job: null,
    company: null,
    education: null,
    education_level: null,
    family_notes: null,
    city: null,
    country: null,
    lat: null,
    lng: null,
    origin_city: null,
    origin_country: null,
    origin_lat: null,
    origin_lng: null,
    met_date: null,
    met_place: null,
    met_context: null,
    introduced_by: null,
    links: [],
    link_type: null,
    energy: null,
    goal_type: null,
    goal: null,
    frequency_days: null,
    pipeline: null,
    last_topic: null,
    notes: null,
    gifts: [],
    gift_notes: null,
    privacy: 'normal',
    to_meet_again: false,
    deceased: false,
    deceased_date: null,
};
const now = new Date('2024-06-01T00:00:00.000Z');
const daysBefore = (n) => new Date(now.getTime() - n * 86_400_000).toISOString();
describe('effectiveFrequencyDays', () => {
    it('uses the explicit override first', () => {
        expect(effectiveFrequencyDays({ ...base, frequency_days: 10, energy: 'casual' })).toBe(10);
    });
    it('falls back to the tightest of circle and energy defaults', () => {
        expect(effectiveFrequencyDays(base)).toBe(45); // friends
        expect(effectiveFrequencyDays({ ...base, energy: 'close' })).toBe(21);
        expect(effectiveFrequencyDays({ ...base, circle: 'acquaintances' })).toBe(180);
    });
});
describe('contactStatus', () => {
    it('is active inside the cadence', () => {
        expect(contactStatus(base, daysBefore(10), now)).toBe('active');
    });
    it('is drifting up to 2.5x the cadence', () => {
        expect(contactStatus(base, daysBefore(60), now)).toBe('drifting');
    });
    it('is lost beyond 2.5x the cadence', () => {
        expect(contactStatus(base, daysBefore(200), now)).toBe('lost');
    });
    it('falls back to the met date when nothing was ever logged', () => {
        expect(contactStatus({ ...base, met_date: '2024-05-25' }, null, now)).toBe('active');
        expect(contactStatus({ ...base, met_date: '2023-01-01' }, null, now)).toBe('lost');
    });
});
describe('daysOverdue', () => {
    it('is positive only past the cadence', () => {
        expect(daysOverdue(base, daysBefore(50), now)).toBe(5);
        expect(daysOverdue(base, daysBefore(10), now)).toBeLessThan(0);
    });
});
describe('someone who has passed away', () => {
    const gone = { ...base, deceased: true, deceased_date: '2023-11-02' };
    it('rests at "memory" instead of drifting or being lost', () => {
        expect(contactStatus(gone, daysBefore(400), now)).toBe('memory');
        expect(contactStatus(gone, daysBefore(1), now)).toBe('memory');
    });
    it('never counts as overdue, so no screen nudges about them', () => {
        expect(daysOverdue(gone, daysBefore(400), now)).toBe(-Infinity);
    });
});
describe('shouldNudge', () => {
    const longAgo = { ...base, met_date: '2019-01-01' };
    it('nudges about someone past their rhythm', () => {
        expect(shouldNudge(longAgo, daysBefore(400), 0, now)).toBe(true);
    });
    it('respects a grace period', () => {
        const friend = { ...base, circle: 'friends' };
        expect(shouldNudge(friend, daysBefore(50), 0, now)).toBe(true);
        expect(shouldNudge(friend, daysBefore(50), 30, now)).toBe(false);
    });
    it('leaves never-contacted imports alone, however old', () => {
        expect(shouldNudge({ ...longAgo, tags: ['linkedin'] }, null, 0, now)).toBe(false);
        expect(shouldNudge({ ...longAgo, tags: ['imported'] }, null, 0, now)).toBe(false);
    });
    it('starts nudging about an import once you have talked', () => {
        expect(shouldNudge({ ...longAgo, tags: ['linkedin'] }, daysBefore(400), 0, now)).toBe(true);
    });
    it('never nudges about someone who has passed away', () => {
        expect(shouldNudge({ ...longAgo, deceased: true }, daysBefore(400), 0, now)).toBe(false);
    });
});
