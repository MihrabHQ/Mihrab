import { useAfterFirstPaint } from '../../boot/firstPaint';
import { useCallback, useState, useMemo, useEffect } from 'react';
import type { LayoutChangeEvent } from 'react-native';
import { rememberedTodayLayout, rememberTodayLayout } from './todayLayoutMemory';

/**
 * The height the pager holds a page at, given the height the page has
 * just measured.
 *
 * The two feed each other. The pager is held to the page's height; the
 * hero above fills what the pager leaves; so a change in the pager's
 * height moves every row by a fraction of a point, the pixel grid rounds
 * each row at its new place, and the page measures a fraction different
 * (331.43, then 331.05, on a Pixel 10 Pro). It was `Math.round` of the
 * measure, which is steady until two such measures fall either side of a
 * half: then 331 and 332 answer each other without end, and React stops
 * the app ("Maximum update depth exceeded") — the crash at launch on
 * 2026-11-27, once rows with a line under them brought the heights there.
 *
 * So the held height only moves for a real change: it stays while it is
 * at least the measure and less than a point and a half above it, and
 * otherwise becomes the measure rounded UP — never shorter than the page,
 * so nothing is cut, and never chasing a fraction.
 */
export function settledPageHeight(held: number | undefined, measured: number): number {
  if (held != null && held >= measured - 0.01 && held - measured < 1.5) return held;
  return Math.ceil(measured - 0.01);
}

/** The table's height, from its pages as they are laid out. */
export function useTableHeight({
  setPageWidth,
  layoutKey,
  landedAtMount,
}: {
  setPageWidth: React.Dispatch<React.SetStateAction<number>>;
  layoutKey: string | undefined;
  landedAtMount: number;
}) {
  // Left as written, as the screen it was part of is (babel.reactCompiler.js).
  'use no memo';
  // After the launch's first paint: the pager and the hero's twin wait for it.
  const paintedOnce = useAfterFirstPaint();
  /**
   * The day pager: its two weeks of pages — eighty-odd rows — were
   * mounted the frame after the first paint, under the launch run, and
   * were the run's one stall (65 ms on a Pixel 10 Pro, 2.35). The plain
   * day stands in, the same height to the pixel, until the run is over;
   * a return (no run) mounts it at once, as before.
   */
  const pagerMayMount = paintedOnce;
  const onTableLayout = useCallback((e: LayoutChangeEvent) => {
    const w = Math.round(e.nativeEvent.layout.width);
    setPageWidth(prev => (prev === w ? prev : w));
  }, [setPageWidth]);
  /**
   * ── EVERY DAY IS ONE HEIGHT ──────────────────────────────────────────
   *
   * What follows was the rule before, and it is why each page still
   * reports its height. It left the table a different size on different
   * days — a few dp for a pill, a line for a tag, forty for the carried
   * fast — and the table changed size, and the hero with it, every time
   * the days were swiped. Now every page is LAID OUT as today's is
   * (`renderDay`: the check column, the bells' room and the room of a tag
   * that has gone are held on every day; the carried fast is above the
   * pages), so the pages measure the same and the launch does not settle;
   * and the list is held to the tallest of them, so the one line that can
   * still be on a single day — an alert overridden "just this once" —
   * holds its room on the other thirteen instead of moving them.
   *
   * ── (AS IT WAS) THE PAGER IS AS TALL AS THE DAY ON SHOW ──────────────
   *
   * A horizontal list is as tall as its tallest page, and the pages are
   * not all one height: a row with a line under it — an alert overridden
   * "just this once", a Mālikī second time — is a line taller, and that
   * line can be on any day of the two weeks. So the whole table, today's
   * included, took the tallest day's height, and the hero above it (which
   * fills what the table leaves) gave up that line; and since the lines
   * come with what loads after the first frame (the journal, the
   * override), the table grew and the hero shrank half a second into
   * every launch — the page settling in front of the reader, 19dp on a
   * Pixel 10 Pro (2.35). Each page reports its height, and the list is
   * held to the height of the page on show; a taller day gets its height
   * as it is turned to.
   */
  const [pageHeights, setPageHeights] = useState<Record<number, number>>(() => {
    const kept = layoutKey ? rememberedTodayLayout(layoutKey)?.table : undefined;
    return kept ? { [landedAtMount]: kept } : {};
  });
  const onPageLayout = useCallback((offset: number, e: LayoutChangeEvent) => {
    const raw = e.nativeEvent.layout.height;
    setPageHeights(prev => {
      const h = settledPageHeight(prev[offset], raw);
      return prev[offset] === h ? prev : { ...prev, [offset]: h };
    });
  }, []);
  /** The tallest page: the height every day's table is held to. */
  const tableHeight = useMemo(() => {
    const all = Object.values(pageHeights);
    return all.length ? Math.max(...all) : undefined;
  }, [pageHeights]);
  useEffect(() => {
    if (layoutKey && tableHeight) rememberTodayLayout(layoutKey, { table: tableHeight });
  }, [layoutKey, tableHeight]);
  return { paintedOnce, pagerMayMount, onTableLayout, onPageLayout, tableHeight };
}
