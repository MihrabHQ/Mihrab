/**
 * A value the lines before it have made certain, where a type cannot say so:
 * the first of a list never empty, the row whose place was just found.
 * Should they be wrong, this stops there and says what was missing, and no
 * `undefined` travels on into a time or a text.
 *
 * Where a missing value means something (no next prayer, a text without a
 * number), write what it means instead.
 */
export function sure<T>(value: T | null | undefined, what: string): T {
  if (value == null) throw new Error(`missing: ${what}`);
  return value;
}
