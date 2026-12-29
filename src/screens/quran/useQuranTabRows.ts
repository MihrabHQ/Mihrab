import type { RiwayahId } from '../../quran/riwayat';
import type { QuranState } from '../../quran/quranTypes';
import { useMemo } from 'react';
import { SURAHS, findSurah } from '../../quran/quran';
import type { JuzRow } from './quranScreenParts';
import { pagesForRiwayah } from '../../quran/pages';
import { useIslamicDay } from '../../hijri/useIslamicDay';
import { selectQuranCardState } from '../../quran/quranCardState';
import { activeKhatmah } from '../../quran/khatmahProgress';
import { surahMeaning } from '../../quran/surahName';
import { useLayoutRtl } from '../../i18n/useLayoutRtl';

/** The tab's rows: the surahs that match, the juz, the doors to where one was reading. */
export function useQuranTabRows({
  query,
  listRiwayah,
  quran,
  clock,
}: {
  query: string;
  listRiwayah: RiwayahId;
  quran: QuranState;
  clock: number;
}) {
  // Left as written, as the screen it was part of is (babel.reactCompiler.js).
  'use no memo';
  // ── Surah tab data (name filter applies instantly) ──────────────────
  const filteredSurahs = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return SURAHS;
    return SURAHS.filter(
      s =>
        s.romanized.toLowerCase().includes(q) ||
        s.english.toLowerCase().includes(q) ||
        surahMeaning(s).toLowerCase().includes(q) ||
        s.arabic.includes(query.trim()) ||
        String(s.number) === q,
    );
  }, [query]);

  // ── Juz tab data ────────────────────────────────────────────────────
  const juzRows: JuzRow[] = useMemo(() => {
    const rows: JuzRow[] = [];
    for (let j = 1; j <= 30; j++) {
      const firstPage = pagesForRiwayah(listRiwayah).find(p => p.juz === j);
      if (!firstPage) continue;
      rows.push({
        juz: j,
        page: firstPage.page,
        startSurah: findSurah(firstPage.start.surah),
      });
    }
    return rows;
  }, [listRiwayah]);

  /**
   * The Juz tab answers the search field too.
   *
   * It ignored it: "Kahf" typed on the Juz tab left all thirty parts
   * standing under "0 ayah matches", which reads as "no part holds
   * al-Kahf". A part is kept when its number is the query, or when any
   * of its pages carries a surah the name filter kept.
   */
  const shownJuz: JuzRow[] = useMemo(() => {
    const q = query.trim();
    if (!q) return juzRows;
    const wanted = new Set(filteredSurahs.map(s => s.number));
    return juzRows.filter(row => {
      if (String(row.juz) === q) return true;
      return pagesForRiwayah(listRiwayah).some(p => {
        if (p.juz !== row.juz) return false;
        const last = p.end == null ? 114 : p.end.ayah === 1 ? p.end.surah - 1 : p.end.surah;
        for (let s = p.start.surah; s <= last; s++) if (wanted.has(s)) return true;
        return false;
      });
    });
  }, [query, filteredSurahs, juzRows, listRiwayah]);

  // ── Header (cards + tabs + search) ──────────────────────────────────
  // The two doors, from the selector Home's card uses (#41). Subscribed
  // to the boundary because the day's portion turns at maghrib and no
  // state this screen holds turns with it.
  useIslamicDay();
  const doors = selectQuranCardState(quran, clock);
  const plan = activeKhatmah(quran);
  // Bar widths. Clamped because a plan synced from another device can
  // claim more read than the book holds, and a negative width crashes.

  /**
   * An honest scroll indicator — v2.14.5.
   *
   * Without `getItemLayout` a virtualised list can only report the height
   * of what it has actually measured, and it says so: the tail spacer is
   * capped at the highest measured frame. So the content starts out
   * looking about a dozen rows long, the indicator is drawn huge, and it
   * shrinks all the way down the surah list as the real height arrives —
   * which means its POSITION was lying too, from the top, where it
   * matters most.
   *
   * Both numbers are measured rather than assumed, because both move
   * with the user's font-size setting: the header once (it holds the
   * search box, the tabs and the continue-reading card), and the first
   * row once. Until both have arrived `getItemLayout` is undefined and
   * the list behaves exactly as it did before.
   *
   * The rows are separated by the content container's `gap`, and it sits
   * inside its `padding`, so both belong in the offset — hence the two
   * named constants shared with the stylesheet rather than two numbers
   * typed twice.
   */
  /**
   * THE PAGER — Surah, Juz and Bookmarks side by side.
   *
   * A swipe drags the next page in under the finger, and the pages read
   * as CARDS while they move: the one leaving sinks back and dims, the one
   * arriving rises to full size, with a darker gap between them. Release
   * past half way (or flick) and it settles on the next; otherwise it
   * springs back. The segmented control drives the same pager, so a tap
   * slides the cards too, rather than swapping the list out from under.
   *
   * The pager itself is pinned left-to-right and, in a mirrored layout,
   * takes its pages in reverse — Surah stays at the start of the row and
   * a swipe towards the end of the row is still "next". Each page then
   * lays itself out in the app's own direction.
   */
  const layoutRtl = useLayoutRtl();
  return { filteredSurahs, shownJuz, doors, plan, layoutRtl };
}
