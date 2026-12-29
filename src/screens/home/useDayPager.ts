import type { TimingsMap } from '../../types/prayer';
import { useRef, useCallback, useMemo, useEffect } from 'react';
import { FlatList } from 'react-native';
import { pagerPosition } from './pagerPosition';
import { useKeepLatest } from '../../hooks/useLatest';

/** How long a new width has to stand before the pager is put right. */
const RESIZE_REST_MS = 250;

/** The pager of the days: where it stands, and how it is turned to one. */
export function useDayPager({
  pages,
  rtl,
  pageWidth,
  todayIndex,
  selected,
  pagerMayMount,
}: {
  pages: TimingsMap[];
  rtl: boolean;
  pageWidth: number;
  todayIndex: number;
  selected: number;
  pagerMayMount: boolean;
}) {
  // Left as written, as the screen it was part of is (babel.reactCompiler.js).
  'use no memo';
  const pagerRef = useRef<FlatList<TimingsMap>>(null);
  /** Where a page sits along the scroll axis — see `pagerPosition`. */
  const pagePosition = useCallback(
    (index: number) => pagerPosition(index, pages.length, rtl),
    [rtl, pages.length],
  );
  const scrollToDay = useCallback(
    (offset: number, animated: boolean) => {
      if (pageWidth <= 0) return;
      pagerRef.current?.scrollToIndex({
        index: pagePosition(offset + todayIndex),
        animated,
      });
    },
    [pageWidth, todayIndex, pagePosition],
  );
  /**
   * ── WHERE THE PAGER OPENS, AND ONLY THAT ─────────────────────────────
   *
   * `contentOffset` is for the pager's first frame (see the FlatList). It
   * must not follow the day: Fabric writes a changed `contentOffset` onto
   * the scroll view at once, and a chevron or "Back to today" changes the
   * day in the same breath as it starts the animated `scrollToDay`. On the
   * Mac (Catalyst) that animation then carries on its full page from where
   * the jump put it, so the table settled a day past the one pressed and
   * the settle (`onPageSettled`) took that day as the reader's: every press
   * moved two days, and after the night's last time — the card on
   * Tomorrow — today could not be reached at all (2.38.2, Nov 17).
   * So the offset is worked out from the day on show only when the pages'
   * width or layout changes — a resized window, the days behind arriving —
   * never because the day did.
   *
   * UNTIL THE PAGER IS THERE, though, where it opens IS the day on show.
   * The pager is mounted after the launch's first paint (`pagerMayMount`),
   * and the day can turn before that: the place kept from the last launch
   * is drawn first, and a start in another town whose night has already
   * begun turns the card to Tomorrow a few hundred milliseconds in. The
   * offset stayed where it was worked out — today's page — while the list
   * was told to start at tomorrow's (`initialScrollIndex`) and so drew no
   * page before it: the pager opened on the gap where today's page would
   * have been, a bar saying "Tomorrow" over an empty table, until the day
   * was turned by hand or the app started again (iPhone 13, Nov 2026 —
   * São Paulo in the afternoon, then London in the evening). So before
   * the pager is mounted the offset follows the day; from then on it does
   * not, as above.
   */
  const selectedNow = useRef(selected);
  useKeepLatest(selectedNow, selected);
  const pagerUp = pageWidth > 0 && pagerMayMount;
  const openingDay = pagerUp ? null : selected;
  const openingOffset = useMemo(
    () => ({
      x: pagePosition(todayIndex + (openingDay ?? selectedNow.current)) * pageWidth,
      y: 0,
    }),
    [pageWidth, todayIndex, pagePosition, openingDay],
  );
  // And the pager, once there, is put on the day on show — nothing moves
  // when it opened there, which is every time but a day that turned in
  // the very render that mounted it.
  useEffect(() => {
    if (pagerUp) scrollToDay(selectedNow.current, false);
    // Only as the pager arrives: `scrollToDay` is new with every layout,
    // and the layout's own changes are followed below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pagerUp]);
  /**
   * ── THE PAGES MOVE UNDER A PAGER THAT DOES NOT ──────────────────────
   *
   * The pager is told where to open once, at mount (`initialScrollIndex`),
   * and after that keeps its scroll offset. But the pages are the days
   * behind us THEN today and the week, and the days behind arrive late: the
   * first paint (the on-device week, or a cache read) can have none, the
   * real load a week of them. Every page index then moves by that many while
   * the offset stays put, and the page on screen is another day's — seen on
   * a device as yesterday's rows, with yesterday's log, under a bar saying
   * "Tomorrow", until the day was turned by hand. (Right to left the pages
   * are counted from the other end, so a week that grows moves them too.)
   * So whenever the layout of pages changes, put the pager back on the day
   * the card is on — without animation: nothing moved for the reader.
   */
  const pagesLayoutKey = `${todayIndex}:${pages.length}`;
  const laidOutAs = useRef(pagesLayoutKey);
  useEffect(() => {
    if (laidOutAs.current === pagesLayoutKey) return;
    laidOutAs.current = pagesLayoutKey;
    scrollToDay(selected, false);
  }, [pagesLayoutKey, selected, scrollToDay]);
  /**
   * ── A WINDOW BEING RESIZED TURNS NO DAY ──────────────────────────────
   *
   * As the pages take a new width the pager comes to rest somewhere between
   * the old place and the new, and that rest was read as a day turned to: a
   * window made wider left the card on yesterday (the Mac, Dec 2026). So a
   * rest that comes with a new width says nothing, and once the width has
   * stood for a moment the pager is put back on the day on show.
   */
  const resizedAt = useRef(0);
  const widthWas = useRef(0);
  useEffect(() => {
    const first = widthWas.current === 0;
    if (pageWidth === widthWas.current) return undefined;
    widthWas.current = pageWidth;
    if (first || !pagerUp) return undefined;
    resizedAt.current = Date.now();
    const timer = setTimeout(() => scrollToDay(selectedNow.current, false), RESIZE_REST_MS);
    return () => clearTimeout(timer);
  }, [pageWidth, pagerUp, scrollToDay]);
  const beingResized = useCallback(() => Date.now() - resizedAt.current < 2 * RESIZE_REST_MS, []);
  return { pagerRef, pagePosition, scrollToDay, openingOffset, beingResized };
}
