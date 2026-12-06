import { describe, it } from 'node:test';
import { expect } from './expect.js';
import { makeContact } from './test-utils.js';
import { circleHint, inboxQueue, keepPatch, lastTalkDate, lastTalkInteraction, setAsidePatch } from '../js/lib/logic/inbox.js';

describe('inbox', () => {
  it('keeping someone takes them out of the inbox with your answers', () => {
    const c = makeContact({ triage: 'inbox', circle: 'acquaintances' });
    const kept = keepPatch(c, { circle: 'love', role: 'girlfriend', closeness: 5, met_context: 'Party' });
    expect(kept.triage).toBeNull();
    expect(kept.circle).toBe('love');
    expect(kept.role).toBe('girlfriend');
    expect(kept.closeness).toBe(5);
  });
  it('drops a role that does not belong to the chosen circle', () => {
    const c = makeContact({ triage: 'inbox', circle: 'love', role: 'girlfriend' });
    const kept = keepPatch(c, { circle: 'work' });
    expect(kept.role).toBeNull();
    const family = keepPatch(c, { circle: 'family', family_role: 'cousin' });
    expect(family.family_role).toBe('cousin');
    expect(family.role).toBeNull();
  });
  it('setting aside never deletes', () => {
    const c = setAsidePatch(makeContact({ triage: 'inbox' }));
    expect(c.triage).toBe('archived');
    expect(c.deleted).toBe(false);
  });
  it('puts people left for later at the back', () => {
    const a = makeContact({ id: 'a' });
    const b = makeContact({ id: 'b' });
    const c = makeContact({ id: 'c' });
    expect(inboxQueue([a, b, c], new Set(['a'])).map((x) => x.id)).toEqual(['b', 'c', 'a']);
  });
  it('hints family for a shared last name', () => {
    expect(circleHint(makeContact({ last_name: 'Martin' }), 'Sam Martin')).toBe('family');
    expect(circleHint(makeContact({ last_name: 'Doe' }), 'Sam Martin')).toBeNull();
    expect(circleHint(makeContact({ last_name: 'Doe' }), '')).toBeNull();
  });
});

describe('inbox — last time you talked', () => {
  const now = new Date(2026, 11, 6, 9);
  it('turns a rough answer into a date in the past', () => {
    const d = new Date(lastTalkDate('month', now));
    expect(d.getDate()).toBe(22);
    expect(d.getMonth()).toBe(10);
    expect(new Date(lastTalkDate('years', now)) < new Date(lastTalkDate('year', now))).toBe(true);
  });
  it('logs nothing for "never" or no answer', () => {
    expect(lastTalkDate('never', now)).toBeNull();
    expect(lastTalkInteraction('c1', {}, now)).toBeNull();
    expect(lastTalkInteraction('c1', { when: 'never', type: 'call' }, now)).toBeNull();
  });
  it('carries type, mood and topic into the interaction', () => {
    const row = lastTalkInteraction('c1', { when: 'week', type: 'coffee', mood: 'great', summary: '  New job ' }, now);
    expect(row.contact_id).toBe('c1');
    expect(row.type).toBe('coffee');
    expect(row.mood).toBe('great');
    expect(row.summary).toBe('New job');
    expect(row.planned).toBe(false);
  });
});
