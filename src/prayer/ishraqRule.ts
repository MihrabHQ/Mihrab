/**
 * Whose reading of "a spear's length" Ishrāq follows — the ids alone.
 *
 * Apart from `ishraqTime.ts`, which says what each means and computes it,
 * so the settings' types and storage can name a rule without loading the
 * solar engine behind it.
 */
export const ISHRAQ_RULES = ['altitude5', 'minutes20', 'minutes15'] as const;
export type IshraqRule = (typeof ISHRAQ_RULES)[number];

export const DEFAULT_ISHRAQ_RULE: IshraqRule = 'altitude5';

/** Storage hands us whatever was on disk. */
export function coerceIshraqRule(value: unknown): IshraqRule {
  return (ISHRAQ_RULES as readonly unknown[]).includes(value)
    ? (value as IshraqRule)
    : DEFAULT_ISHRAQ_RULE;
}
