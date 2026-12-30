/**
 * A horizontal record that opens on today and reaches back on request.
 *
 * The scrolling rules the old day grid (PracticeHeatmap) learned the hard way, as a hook, so
 * the strip (PracticeStrip) scrolls exactly as the grid does:
 *
 * - it opens parked on today, and keeps re-asserting that until a finger
 *   has moved it — Android re-anchors a right-to-left scroll view on every
 *   content change and tells nobody;
 * - dragging to the oldest column asks the owner for more history, and the
 *   dates under the thumb stay where they were when it arrives;
 * - a record that fits its card grows until it can be dragged at all.
 *
 * The heatmap keeps its own copy of this logic for now (its tests pin it);
 * the two should converge on this hook.
 */
import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';
import type {
  LayoutChangeEvent,
  NativeScrollEvent,
  NativeSyntheticEvent,
  ScrollViewInstance,
} from 'react-native';
import { fromLeft, maxOffset, offsetAfterGrowth, shouldLoadOlder, todayOffset, toScroller } from './heatmapScroll';

const WEB = Platform.OS === 'web';

/** How many times the record may grow only because it still fits the card. */
const GROWTH_ASKS = 3;

export function useHistoryScroll({
  columns,
  columnWidth,
  rtl,
  onReachOldest,
}: {
  /** How many columns are drawn now. */
  columns: number;
  /** One column, including the gap that follows it. */
  columnWidth: number;
  rtl: boolean;
  onReachOldest?: () => void;
}) {
  const scrollRef = useRef<ScrollViewInstance>(null);
  const parked = useRef(false);
  const drawn = useRef(0);
  const offset = useRef(0);
  const asking = useRef(false);
  const contentWidth = useRef(0);
  const viewportWidth = useRef(0);
  const touched = useRef(false);
  const growthAsks = useRef(0);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  const restingOffset = (content = contentWidth.current, view = viewportWidth.current) =>
    todayOffset(rtl, maxOffset(content, view));

  const go = (x: number, content = contentWidth.current, view = viewportWidth.current) =>
    scrollRef.current?.scrollTo({ x: toScroller(x, maxOffset(content, view), rtl, WEB), animated: false });

  const parkOnToday = () => {
    const apply = () => go(restingOffset());
    apply();
    for (const delay of [0, 120, 600]) {
      timers.current.push(
        setTimeout(() => {
          if (!touched.current) apply();
        }, delay),
      );
    }
  };
  useEffect(
    () => () => {
      timers.current.forEach(clearTimeout);
      timers.current = [];
    },
    [],
  );

  const growIfItFits = () => {
    if (!onReachOldest || asking.current) return;
    if (growthAsks.current >= GROWTH_ASKS) return;
    if (viewportWidth.current <= 0 || contentWidth.current <= 0) return;
    if (contentWidth.current > viewportWidth.current + columnWidth) return;
    growthAsks.current += 1;
    onReachOldest();
  };

  const onSized = () => {
    if (columns === 0) return;
    if (!parked.current) {
      if (contentWidth.current <= 0) return;
      parked.current = true;
      drawn.current = columns;
      parkOnToday();
      growIfItFits();
      return;
    }
    if (columns === drawn.current) {
      if (!touched.current) parkOnToday();
      growIfItFits();
      return;
    }
    const added = columns - drawn.current;
    drawn.current = columns;
    if (added > 0 && asking.current) {
      go(offsetAfterGrowth(rtl, offset.current, added, columnWidth));
      asking.current = false;
      return;
    }
    parkOnToday();
    growIfItFits();
  };
  useEffect(() => {
    if (parked.current) return;
    onSized();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [columns]);

  const onContentSizeChange = (w: number) => {
    contentWidth.current = w;
    onSized();
  };
  const onLayout = (e: LayoutChangeEvent) => {
    const width = e.nativeEvent.layout.width;
    const changed = width !== viewportWidth.current;
    viewportWidth.current = width;
    // The page found its width after the record was parked (the iPhone Duo opened on the Log): today is further on.
    if (changed && parked.current && !touched.current) parkOnToday();
  };
  const onScrollBeginDrag = () => {
    touched.current = true;
  };
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;
    const x = fromLeft(contentOffset.x, maxOffset(contentSize.width, layoutMeasurement.width), rtl, WEB);
    offset.current = x;
    // The sizes are the layout's to say (onContentSizeChange, onLayout). An
    // event can arrive after them and describe the row as it was before: the
    // Log on a 411 dp Android phone drew its days a little wider once it knew
    // its width, the old width came back with the last event, and the graph
    // was parked at the old end, nine days short of today.
    if (contentWidth.current <= 0) contentWidth.current = contentSize.width;
    if (viewportWidth.current <= 0) viewportWidth.current = layoutMeasurement.width;
    if (parked.current && !touched.current) {
      const want = restingOffset(contentSize.width, layoutMeasurement.width);
      if (Math.abs(x - want) > columnWidth / 2) {
        go(want, contentSize.width, layoutMeasurement.width);
        return;
      }
    }
    if (!parked.current || !onReachOldest || !touched.current) return;
    if (
      !shouldLoadOlder({
        rtl,
        offset: x,
        contentWidth: contentSize.width,
        viewportWidth: layoutMeasurement.width,
        columnWidth,
      })
    ) {
      return;
    }
    if (asking.current) return;
    asking.current = true;
    onReachOldest();
  };

  return { scrollRef, onContentSizeChange, onLayout, onScrollBeginDrag, onScroll };
}
