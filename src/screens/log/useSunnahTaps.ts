import { type SunnahDay, type SunnahLog, fieldFor, SUNNAH_UNITS, setSunnah, cycleSunnah } from '../../journal/sunnah';
import type { JournalEntry, JournalPrayer } from '../../journal/journal';
import { useCallback, useEffect } from 'react';
import { PRAYERS } from './logScreenParts';

/** The sunnah prayers' own buttons. */
export function useSunnahTaps({
  sunnahToday,
  persistSunnah,
  sunnah,
  selected,
  hydrated,
  entries,
  setDraftNotes,
  setOpenNote,
}: {
  sunnahToday: SunnahDay;
  /** `prayer`: whose sunnah it was, for what is said of it; null for Duha, Witr and the night prayer. */
  persistSunnah: (next: SunnahLog, prayer: JournalPrayer | null) => Promise<void>;
  sunnah: SunnahLog;
  selected: string;
  hydrated: boolean;
  entries: JournalEntry[];
  setDraftNotes: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  setOpenNote: React.Dispatch<React.SetStateAction<JournalPrayer | null>>;
}) {
  /**
   * One tile per prayer, cycling. The count is the tile's whole state, so
   * tapping past the last one returns to nothing rather than needing a
   * second control to undo it — the row already carries four buttons.
   */
  const onSunnahTap = useCallback(
    (prayer: JournalPrayer) => {
      const field = fieldFor(prayer);
      // Asr, whose tile is not pressable. Belt and braces.
      if (!field) return;
      const max = SUNNAH_UNITS[prayer];
      const current = sunnahToday[field] as number;
      void persistSunnah(
        setSunnah(sunnah, selected, { [field]: cycleSunnah(current, max) }),
        prayer,
      );
    },
    [sunnah, selected, sunnahToday, persistSunnah],
  );

  const onToggleWitr = useCallback(() => {
    void persistSunnah(
      setSunnah(sunnah, selected, { witr: !sunnahToday.witr }),
      null,
    );
  }, [sunnah, selected, sunnahToday.witr, persistSunnah]);

  const onToggleDuha = useCallback(() => {
    void persistSunnah(
      setSunnah(sunnah, selected, { duha: !sunnahToday.duha }),
      null,
    );
  }, [sunnah, selected, sunnahToday.duha, persistSunnah]);

  const onAddQiyam = useCallback(() => {
    void persistSunnah(
      setSunnah(sunnah, selected, { qiyam: sunnahToday.qiyam + 1 }),
      null,
    );
  }, [sunnah, selected, sunnahToday.qiyam, persistSunnah]);

  const onResetQiyam = useCallback(() => {
    if (sunnahToday.qiyam === 0) return;
    void persistSunnah(setSunnah(sunnah, selected, { qiyam: 0 }), null);
  }, [sunnah, selected, sunnahToday.qiyam, persistSunnah]);

  /**
   * Note drafts belong to the day on screen, so they are re-read whenever
   * the day changes — not once on hydrate. Getting this wrong would carry
   * one day's private note onto another and save it there.
   */
  useEffect(() => {
    if (!hydrated) return;
    const next: Record<string, string> = {};
    for (const p of PRAYERS) {
      const e = entries.find(x => x.date === selected && x.prayer === p);
      next[p] = e?.note ?? '';
    }
    setDraftNotes(next);
    setOpenNote(null);
    // Deliberately not keyed on `entries`: re-running on every save would
    // wipe whatever the user has typed since.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated, selected]);
  return { onSunnahTap, onToggleWitr, onToggleDuha, onAddQiyam, onResetQiyam };
}
