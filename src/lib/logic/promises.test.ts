import { describe, expect, it } from 'vitest';
import { detectPromises } from './promises';

describe('detectPromises', () => {
  it('catches English commitments', () => {
    expect(detectPromises('Great chat. I need to send him the deck.')).toEqual([
      'I need to send him the deck.',
    ]);
  });

  it('catches French commitments', () => {
    expect(detectPromises("Super soirée. Il faut que je lui envoie l'article.")).toEqual([
      "Il faut que je lui envoie l'article.",
    ]);
  });

  it('ignores plain notes', () => {
    expect(detectPromises('He works in fintech and lives in Berlin.')).toEqual([]);
  });

  it('returns each committing sentence', () => {
    const hits = detectPromises('I should call her. She likes climbing. Don\'t forget to reply.');
    expect(hits).toHaveLength(2);
  });

  it('handles empty input', () => {
    expect(detectPromises('')).toEqual([]);
  });
});
