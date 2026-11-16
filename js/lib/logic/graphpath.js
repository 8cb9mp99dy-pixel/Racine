/**
 * Warm-intro path: shortest chain of known connections from one contact to
 * another (BFS). Returns the list of contact ids including both endpoints,
 * or null when no path exists.
 */
export function shortestPath(connections, fromId, toId) {
    if (fromId === toId)
        return [fromId];
    const adjacency = new Map();
    for (const c of connections) {
        if (c.deleted)
            continue;
        if (!adjacency.has(c.contact_a))
            adjacency.set(c.contact_a, new Set());
        if (!adjacency.has(c.contact_b))
            adjacency.set(c.contact_b, new Set());
        adjacency.get(c.contact_a).add(c.contact_b);
        adjacency.get(c.contact_b).add(c.contact_a);
    }
    const prev = new Map();
    const queue = [fromId];
    const seen = new Set([fromId]);
    while (queue.length > 0) {
        const current = queue.shift();
        for (const next of adjacency.get(current) ?? []) {
            if (seen.has(next))
                continue;
            seen.add(next);
            prev.set(next, current);
            if (next === toId) {
                const path = [toId];
                let node = toId;
                while (prev.has(node)) {
                    node = prev.get(node);
                    path.unshift(node);
                }
                return path;
            }
            queue.push(next);
        }
    }
    return null;
}
