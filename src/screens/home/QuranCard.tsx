/**
 * Home's Quran card (design review 2b) — the doors back into the book.
 *
 * It never disappears: the khatmah's next page, the reading marker, both
 * when the reader keeps both (#41), or the way in when nothing has been
 * started. Which doors are drawn is `selectQuranCardState`'s decision and
 * the rows themselves are `ResumeDoors`, shared with the Qur'an tab, so
 * this file is the shell and nothing else.
 *
 * It no longer reads a verse. The ayah of the day was drawn here when
 * nothing had been started, and a card that is sometimes a shortcut and
 * sometimes a passage of scripture was two things on one spot; Today is
 * the times, and this is the door. The verse keeps its notification.
 *
 * Low, and one row per door: an icon, a line, a line under it, a bar when
 * there is a plan. It sits under a table that fills the screen, and every
 * point of height here is a point the hero gives up — which is why a
 * second door is a second row in the same card and not a second card.
 */
import { memo, useCallback, useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { afterFirstPaint } from '../../boot/firstPaint';
import { GlassSurface } from '../../components/GlassSurface';
import { useAppPalette } from '../../hooks/useAppPalette';
import { cardEdgeStyle } from '../../theme/chrome';
import { useQuranState } from '../../quran/quranState';
import type { LastRead, QuranBookmark } from '../../quran/quranTypes';
import { warmMushafLayout } from '../../quran/mushafLayout';
import { useIslamicDay } from '../../hijri/useIslamicDay';
import { selectQuranCardState } from '../../quran/quranCardState';
import { ResumeDoors } from '../../quran/ResumeDoors';
import type { KhatmahTarget } from '../../quran/khatmahTarget';
import { HOME_SCREEN_PADDING, HOME_TABLE_RADIUS } from './tokens';
import { tajweedColoursShown } from '../../quran/tajweed/tajweedSupport';
import { useRenderClock } from '../../hooks/useRenderClock';

type Props = {
  /** Open the reader at a place — surah, and the page or the ayah. */
  onOpenAt: (
    surah: number,
    page?: number,
    ayah?: number,
    /** This visit is the khatmah's — see `quran/readingSession`. */
    khatmah?: boolean,
    /** …or a bookmark's: the starred one in the khatmah's slot. */
    bookmarkId?: string,
  ) => void;
  /** Opens the Quran home (surah list, khatmah controls). */
  onOpenQuran: () => void;
  /** The day's hifz revision (#121). */
  onOpenHifz?: () => void;
  /**
   * No card: the door sits on the page under the table's last hairline,
   * edge to edge like the rows, in their grammar — the phone's full-bleed
   * page (docs/archive/home-layout-plan.md §5.6). The dashboard and the book keep
   * the card, where the page is a page of cards.
   */
  bare?: boolean;
  /** One line per door — the compact page (homeBudget.ts). */
  dense?: boolean;
};

function QuranCardImpl({ onOpenAt, onOpenQuran, onOpenHifz, bare = false, dense = false }: Props) {
  // The time as of this render, as a value the React Compiler sees change
  // (hooks/useRenderClock.ts): the clock read here directly is kept stale.
  const clock = useRenderClock();
  const { palette } = useAppPalette();
  const quran = useQuranState();
  // The day's portion is keyed on the Islamic day, so the card has to
  // hear the boundary pass — nothing in `quran` changes at maghrib.
  useIslamicDay();
  const card = selectQuranCardState(quran, clock);
  // A card that says "Continue" into the muṣḥaf is a reader about to open
  // it. Bring the page-layout data in now, after the home screen has
  // settled, rather than in the middle of the push transition when the
  // first page asks for it — see `warmMushafLayout`.
  const readsMushaf =
    quran.lastRead?.mode === 'mushaf' || card.khatmah != null || card.homeBookmark != null;
  const riwayah = quran.prefs.riwayah;
  const tajweed = tajweedColoursShown(riwayah, quran.prefs.tajweedColours);
  // After the first paint and the launch run (boot/firstPaint.ts): the
  // layout is 8 ms of bytecode to run, and it ran in the frame of the
  // first paint, where the run begins.
  useEffect(() => {
    if (!readsMushaf) return;
    let cancelled = false;
    void afterFirstPaint().then(() => {
      if (!cancelled) warmMushafLayout(riwayah, tajweed);
    });
    return () => {
      cancelled = true;
    };
  }, [readsMushaf, riwayah, tajweed]);

  // The khatmah is a muṣḥaf page: the reader lands on it whichever reader
  // they are in, and the translation reader takes the page's first ayah.
  const openKhatmah = useCallback(
    (target: KhatmahTarget) =>
      onOpenAt(target.surah, target.page, target.ayah, true),
    [onOpenAt],
  );
  // The marker is an ayah with the page it sits on; the route carries
  // both and each reader takes the one it is addressed by.
  const openReading = useCallback(
    (marker: LastRead) => onOpenAt(marker.surah, marker.page, marker.ayah),
    [onOpenAt],
  );
  const openBookmark = useCallback(
    (b: QuranBookmark) => onOpenAt(b.surah, b.page, b.ayah, undefined, b.id),
    [onOpenAt],
  );

  const doors = (
    <ResumeDoors
      state={card}
      onOpenKhatmah={openKhatmah}
      onOpenReading={openReading}
      onOpenBookmark={openBookmark}
      onOpenQuran={onOpenQuran}
      onOpenHifz={onOpenHifz}
      showStart
      layout="columns"
      dense={dense}
    />
  );
  if (bare) {
    return (
      <View style={[styles.bare, { borderTopColor: palette.border ?? palette.muted }]}>
        {doors}
      </View>
    );
  }
  return (
    <GlassSurface
      style={[
        styles.card,
        { borderRadius: HOME_TABLE_RADIUS, ...cardEdgeStyle(palette) },
      ]}>
      {doors}
    </GlassSurface>
  );
}

export const QuranCard = memo(QuranCardImpl);

const styles = StyleSheet.create({
  card: { overflow: 'hidden' },
  // Out to the page's edges, past the column's padding, with the table's
  // own hairline over it: a row of the page, not a card on it.
  bare: {
    marginHorizontal: -HOME_SCREEN_PADDING,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});
