/**
 * Told when what computes a place's times has changed under an open screen
 * — a newer correction list put in force, a method pack come into use or
 * gone out of it (`methodCurrency.ts`, `methodPackUse.ts`).
 *
 * `key` is `computedByKey` for the place on show (`prayerStorage.ts`).
 * Only a change after the stored state has been read counts: that read
 * announces a change at every start, and the screen's first load already
 * waits for it — answering it too would load every cold start twice.
 */
import { methodCurrencyReady, onMethodCurrencyChange } from '../providers/methodCurrency';

export function watchComputedBy(key: () => string, onChange: () => void): () => void {
  let shown: string | null = null;
  let live = true;
  void methodCurrencyReady().then(
    () => {
      if (live) shown = key();
    },
    () => {},
  );
  const off = onMethodCurrencyChange(() => {
    if (!live || shown === null) return;
    const next = key();
    if (next === shown) return;
    shown = next;
    onChange();
  });
  return () => {
    live = false;
    off();
  };
}
