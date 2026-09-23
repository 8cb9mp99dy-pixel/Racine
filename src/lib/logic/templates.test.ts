import { describe, expect, it } from 'vitest';
import { fillTemplate } from './templates';
import { makeContact } from '../test-utils';

describe('fillTemplate', () => {
  it('fills every placeholder the profile can answer', () => {
    const contact = makeContact({
      first_name: 'Léa',
      met_place: 'the climbing gym',
      last_topic: 'Her new role',
      company: 'Doctolib',
    });
    const { text, missing } = fillTemplate('Hi {name}, at {place} — {topic} at {company}', contact, null);
    expect(text).toBe('Hi Léa, at the climbing gym — Her new role at Doctolib');
    expect(missing).toEqual([]);
  });

  it('prefers the nickname and the latest interaction topic', () => {
    const contact = makeContact({ first_name: 'Thomas', nickname: 'Tom', last_topic: 'old' });
    const last = {
      id: 'i1',
      created_at: '',
      updated_at: '',
      deleted: false,
      contact_id: 'c1',
      date: '2026-01-01T00:00:00Z',
      type: 'coffee' as const,
      direction: 'me' as const,
      summary: 'the marathon',
      notes: null,
      needs_reply: false,
      planned: false,
    };
    expect(fillTemplate('{name}: {topic}', contact, last).text).toBe('Tom: the marathon');
  });

  it('leaves unknown values visible instead of blank', () => {
    const { text, missing } = fillTemplate('Hi {name}, at {place}', makeContact({ first_name: 'Anna' }), null);
    expect(text).toBe('Hi Anna, at [place]');
    expect(missing).toEqual(['place']);
  });

  it('ignores braces that are not placeholders', () => {
    expect(fillTemplate('{unknown} {name}', makeContact({ first_name: 'A' }), null).text).toBe('{unknown} A');
  });
});
