/**
 * Starting a khatmah: the pacing sheet over the Qur'an tab, asked for a plan
 * that does not exist yet.
 *
 * It says in a line what a khatmah is and asks one question, a length or a
 * date, with the pages a day it comes to; and the page to start at, for
 * someone already reading. Started, the tab draws the plan's card where the
 * button was (`KhatmahEntry`). It was a page of its own, nearly empty, whose
 * chips opened two more dialogs.
 */
import { startKhatmah } from '../../quran/khatmahActions';
import { KhatmahPacingSheet } from '../../quran/KhatmahPacingSheet';
import { totalPagesForRiwayah } from '../../quran/pages';
import { useQuranState } from '../../quran/quranState';

export function StartKhatmahSheet({ onClose }: { onClose: () => void }) {
  // Left as written, not compiled: while rendering this reads what React
  // cannot see change — totalPagesForRiwayah() (pageCache)
  // (tools/compiler-impure.ts; babel.reactCompiler.js has why that matters).
  'use no memo';
  const { riwayah } = useQuranState().prefs;
  return (
    <KhatmahPacingSheet
      visible
      mode="start"
      // The muṣḥaf the plan will be read in — 610 for IndoPak.
      unreadPages={totalPagesForRiwayah(riwayah)}
      onClose={onClose}
      onChoose={choice => {
        onClose();
        // A plan made from a date still carries the LENGTH the date implies:
        // the outgrown-pace line is measured against it, and it is what is
        // left if the date is taken off.
        startKhatmah(
          choice.days,
          choice.fromPage ? { page: choice.fromPage, riwayah } : undefined,
          choice.kind === 'date' ? choice.deadline : undefined,
        );
      }}
    />
  );
}
