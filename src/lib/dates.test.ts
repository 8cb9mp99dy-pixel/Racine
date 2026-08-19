import { describe, expect, it } from 'vitest';
import { addDays, ageFromBirthday, daysUntilBirthday, timeAgo } from './dates';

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
    const days = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString();
    expect(timeAgo(days(0))).toBe('today');
    expect(timeAgo(days(1))).toBe('yesterday');
    expect(timeAgo(days(5))).toBe('5 days ago');
    expect(timeAgo(days(70))).toBe('2 months ago');
  });
});
