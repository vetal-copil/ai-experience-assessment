export interface Difference {
  path: string;
  kind: 'missing' | 'unexpected' | 'mismatch';
  expected?: unknown;
  actual?: unknown;
}

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

/** Object key order is ignored; array order matters. */
export function diffJson(expected: unknown, actual: unknown, path = '$'): Difference[] {
  if (Array.isArray(expected) && Array.isArray(actual)) {
    const length = Math.max(expected.length, actual.length);
    return Array.from({ length }, (_, i) => {
      const at = `${path}[${i}]`;
      if (i >= actual.length) return [{ path: at, kind: 'missing' as const, expected: expected[i] }];
      if (i >= expected.length) return [{ path: at, kind: 'unexpected' as const, actual: actual[i] }];
      return diffJson(expected[i], actual[i], at);
    }).flat();
  }
  if (isObject(expected) && isObject(actual)) {
    const keys = [...new Set([...Object.keys(expected), ...Object.keys(actual)])].sort();
    return keys.flatMap((key): Difference[] => {
      const at = `${path}.${key}`;
      if (!Object.hasOwn(actual, key)) return [{ path: at, kind: 'missing', expected: expected[key] }];
      if (!Object.hasOwn(expected, key)) return [{ path: at, kind: 'unexpected', actual: actual[key] }];
      return diffJson(expected[key], actual[key], at);
    });
  }
  return Object.is(expected, actual) ? [] : [{ path, kind: 'mismatch', expected, actual }];
}
