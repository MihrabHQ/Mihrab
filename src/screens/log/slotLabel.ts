/**
 * A slot in words — "Tuesday, 3 November, Asr" — with the language's own
 * comma (`excused.slot`: "،" in Arabic and Urdu, "，" in Chinese). Used by
 * the excused rows in the Log's options, the period sheet and the picker
 * (docs/ramadan-excused-plan.md §4.6).
 */
import type { ExcusedPeriod, ExcusedScope, Slot } from '../../excused/excused';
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

/** A period in words: "{{from}} – {{to}}", or "{{from}} – now" while on. */
export function periodLabel(
  p: Pick<ExcusedPeriod, 'from' | 'to'>,
  t: (k: string, d?: string | Record<string, unknown>) => string,
  language: string,
): string {
  const from = slotLabel(p.from, t, language);
  return p.to
    ? t('excused.periodRange', { from, to: slotLabel(p.to, t, language), defaultValue: '{{from}} – {{to}}' })
    : t('excused.periodOpen', { from, defaultValue: '{{from}} – now' });
}

/** What a period excuses, in words — the Ramadan question's answers. */
export function scopeLabel(
  scope: ExcusedScope,
  t: (k: string, d?: string | Record<string, unknown>) => string,
): string {
  return scope === 'prayer'
    ? t('excused.scopePrayer', 'Prayer only')
    : scope === 'fast'
      ? t('excused.scopeFast', 'Fasting only')
      : t('excused.scopeBoth', 'Prayer and fasting');
}
