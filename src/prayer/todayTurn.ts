/**
 * When the Today page moves on to tomorrow's times — the ids alone.
 *
 * Apart from `dayRollover.ts`, which says what each means and works out the
 * moment, so the settings' types and storage can name a choice without
 * loading the prayer-time arithmetic behind it.
 *
 *   'isha-done'   — once Ishāʾ is logged (prayed or missed, or inside an
 *                   excused period), or once its chosen time is over:
 *                   Islamic midnight, or the end of its first time where
 *                   the Mālikī second times are on. The default.
 *   'isha-begins' — the moment the day's last time comes, as the page did
 *                   before this choice existed.
 *   'midnight'    — not before the calendar day ends.
 *
 * None of them moves the page before the last row on it has come (the
 * First Third of the night, when it is on).
 */
export const TODAY_TURNS = ['isha-done', 'isha-begins', 'midnight'] as const;
export type TodayTurn = (typeof TODAY_TURNS)[number];

export const DEFAULT_TODAY_TURN: TodayTurn = 'isha-done';

/** Storage hands us whatever was on disk. */
export function coerceTodayTurn(value: unknown): TodayTurn {
  return (TODAY_TURNS as readonly unknown[]).includes(value) ? (value as TodayTurn) : DEFAULT_TODAY_TURN;
}
