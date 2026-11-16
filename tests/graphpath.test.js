import { describe, it } from 'node:test';
import { expect } from './expect.js';
import { shortestPath } from '../js/lib/logic/graphpath.js';
const link = (a, b, deleted = false) => ({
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
