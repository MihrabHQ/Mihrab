/**
 * Whether logging is paused for a prayer — the rule every Log widget
 * decides by at draw time (docs/ramadan-excused-plan.md, T16).
 */
import type { WidgetContractLogPause } from './contract.generated';

/** The five in their order: what a `LogSlot` is ordered by after its date. */
const LOG_SLOT_ORDER = ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'];

/**
 * Whether logging is paused for `prayer` on `date` (T16): a pause covers
 * it when `from ≤ (date, prayer) < to`, by the date and then the prayer's
 * place among the five — `compareSlots` in src/excused/excused.ts. A null
 * `to` is still on. A slot naming no prayer of the five pauses nothing.
 *
 * The widget decides this at draw time, so a Today block it rolls onto the
 * next day by itself keeps a pause that is still on. The same rule
 * natively — `logPaused` in WidgetPayloadV1.kt and WidgetPayloadV1.swift —
 * held to these answers by the `pause` fixtures.
 */
export function logPaused(
  date: string,
  prayer: string,
  pauses: readonly WidgetContractLogPause[] | null | undefined,
): boolean {
  const at = LOG_SLOT_ORDER.indexOf(prayer);
  if (at < 0) return false;
  for (const p of pauses ?? []) {
    const from = LOG_SLOT_ORDER.indexOf(p.from.prayer);
    if (from < 0) continue;
    if (date < p.from.date || (date === p.from.date && at < from)) continue;
    if (p.to == null) return true;
    const to = LOG_SLOT_ORDER.indexOf(p.to.prayer);
    if (to < 0) continue;
    if (date < p.to.date || (date === p.to.date && at < to)) return true;
  }
  return false;
}
