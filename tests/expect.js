// The handful of Vitest-style matchers the tests use, on node:assert, so
// `node --test` runs them with no dependency.
import assert from 'node:assert/strict';

function matchers(actual, negate) {
  const check = (pass, message) => {
    if (pass === negate) assert.fail(negate ? `Expected not: ${message}` : message);
  };
  const show = (v) => {
    try {
      return JSON.stringify(v);
    } catch {
      return String(v);
    }
  };
  return {
    toBe: (expected) => check(Object.is(actual, expected), `${show(actual)} to be ${show(expected)}`),
    toEqual: (expected) => {
      let pass = true;
      try {
        assert.deepStrictEqual(actual, expected);
      } catch {
        pass = false;
      }
      check(pass, `${show(actual)} to equal ${show(expected)}`);
    },
    toBeNull: () => check(actual === null, `${show(actual)} to be null`),
    toContain: (item) =>
      check(
        typeof actual === 'string' ? actual.includes(item) : [...actual].some((x) => Object.is(x, item)),
        `${show(actual)} to contain ${show(item)}`,
      ),
    toHaveLength: (n) => check(actual?.length === n, `length ${actual?.length} to be ${n}`),
    toBeGreaterThan: (n) => check(actual > n, `${actual} > ${n}`),
    toBeLessThan: (n) => check(actual < n, `${actual} < ${n}`),
    toMatchObject: (subset) => {
      let pass = true;
      for (const [k, v] of Object.entries(subset)) {
        try {
          assert.deepStrictEqual(actual?.[k], v);
        } catch {
          pass = false;
        }
      }
      check(pass, `${show(actual)} to match ${show(subset)}`);
    },
  };
}

export function expect(actual) {
  return { ...matchers(actual, false), not: matchers(actual, true) };
}
