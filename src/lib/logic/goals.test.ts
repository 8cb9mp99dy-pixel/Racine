import { describe, expect, it } from 'vitest';
import { matchGoal } from './goals';
import { makeContact } from '../test-utils';

const none = new Map();

describe('matchGoal', () => {
  const people = [
    makeContact({ id: 'a', first_name: 'Anna', job: 'VC associate', tags: ['fintech'], link_type: 'mentor' }),
    makeContact({ id: 't', first_name: 'Tom', job: 'Backend engineer', company: 'Revolut', tags: ['fintech'], city: 'Lisbon' }),
    makeContact({ id: 'l', first_name: 'Léa', job: 'Product designer', city: 'Paris' }),
    makeContact({ id: 'm', first_name: 'Marc', job: 'Designer', deceased: true }),
  ];

  it('finds mentors by relationship, not by keyword', () => {
    expect(matchGoal('Find a mentor', people, none, '').map((m) => m.contact.id)).toEqual(['a']);
  });

  it('matches the target of the goal and ignores the intent words', () => {
    const ids = matchGoal('Explore fintech', people, none, '').map((m) => m.contact.id);
    expect(ids.sort()).toEqual(['a', 't']);
  });

  it('uses my city for a local-network goal', () => {
    expect(matchGoal('Grow my local network', people, none, 'Paris').map((m) => m.contact.id)).toEqual(['l']);
    expect(matchGoal('Grow my local network', people, none, '')).toEqual([]);
  });

  it('never suggests someone who has passed away', () => {
    const ids = matchGoal('Hire a designer', people, none, '').map((m) => m.contact.id);
    expect(ids).toEqual(['l']);
  });

  it('returns nothing for a goal made only of intent words', () => {
    expect(matchGoal('Find new people', people, none, '')).toEqual([]);
  });
});
