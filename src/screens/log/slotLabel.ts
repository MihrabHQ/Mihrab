/**
 * A slot in words — "Tuesday, 3 November, Asr" — with the language's own
 * comma (`excused.slot`: "،" in Arabic and Urdu, "，" in Chinese). Used by
 * the excused rows in the Log's options, the period sheet and the picker
 * (docs/ramadan-excused-plan.md §4.6).
 */
import type { Slot } from '../../excused/excused';
import { formatCivilDay } from '../../ramadan/formatDay';

export function slotLabel(
  slot: Slot,
  t: (k: string, d?: string | Record<string, unknown>) => string,
  language: string,
): string {
  return t('excused.slot', {
    day: formatCivilDay(slot.date, language),
    prayer: t(`prayer.${slot.prayer}`, slot.prayer),
    defaultValue: '{{day}}, {{prayer}}',
  });
}
