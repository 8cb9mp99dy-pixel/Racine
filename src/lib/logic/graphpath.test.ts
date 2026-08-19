import { describe, expect, it } from 'vitest';
import { shortestPath } from './graphpath';
import type { ConnectionRow } from '../db';

const link = (a: string, b: string, deleted = false): ConnectionRow => ({
  id: `${a}-${b}`,
  created_at: '',
  updated_at: '',
  deleted,
  contact_a: a,
  contact_b: b,
  kind: 'know_each_other',
  notes: null,
  intro_date: null,
  followed_up: false,
});

describe('shortestPath', () => {
  const graph = [link('a', 'b'), link('b', 'c'), link('c', 'd'), link('a', 'e')];

  it('finds the shortest chain', () => {
    expect(shortestPath(graph, 'a', 'd')).toEqual(['a', 'b', 'c', 'd']);
  });

  it('returns null when disconnected', () => {
    expect(shortestPath(graph, 'a', 'zz')).toBeNull();
  });

  it('ignores soft-deleted links', () => {
    expect(shortestPath([link('a', 'b', true)], 'a', 'b')).toBeNull();
  });

  it('handles the trivial case', () => {
    expect(shortestPath(graph, 'a', 'a')).toEqual(['a']);
  });
});
