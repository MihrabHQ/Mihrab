/**
 * Surah / Juz / Bookmarks on the Qur'an tab are a pager of cards: a swipe
 * drags the next page in, the pages set back and dim while they move.
 */
import { sourceOf } from '../jest/sourceOf';

const screen = sourceOf('src/screens/QuranScreen.tsx');

describe('the pager', () => {
  it('is a horizontal paging scroll view, one page per tab', () => {
    expect(screen).toMatch(/<Animated\.ScrollView[\s\S]*?horizontal\s+pagingEnabled/);
    expect(screen).toContain('{order.map((pageTab, slot) => {');
    expect(screen).toContain('{renderPage(pageTab, inFront)}');
    // No more swapping one list for another on a pan.
    expect(screen).not.toMatch(/tabAfterSwipe/);
  });

  it('draws the pages as cards that set back and dim off-centre, on the native driver', () => {
    expect(screen).toMatch(/outputRange: \[CARD_SCALE, 1, CARD_SCALE\]/);
    expect(screen).toMatch(/outputRange: \[CARD_DIM, 1, CARD_DIM\]/);
    expect(screen).toMatch(/contentOffset: \{ x: scrollX \} \} \}\], \{ useNativeDriver: true \}/);
    // Square when settled; the rounded corners and edge fade in only while moving.
    expect(screen).toMatch(/page: \{ flex: 1, overflow: 'hidden' \}/);
    expect(screen).toMatch(/styles\.pageChrome,\s*\{\s*opacity: scrollX\.interpolate\(\{\s*inputRange: range,\s*outputRange: \[1, 0, 1\]/);
    expect(screen).toContain('<CardCorners bg={palette.bg} gap={gapColour} />');
  });

  it('settles the tab where the swipe lands, and a tap on the control slides there', () => {
    expect(screen).toContain('onMomentumScrollEnd={e => onPagerSettled(e.nativeEvent.contentOffset.x)}');
    expect(screen).toMatch(/value=\{tab\}\s*onChange=\{\s*dock\s*\? next => \{\s*goToTab\(next\);\s*reveal\(next\);\s*\}\s*: goToTab\s*\}/);
    expect(screen).toMatch(/pagerRef\.current\?\.scrollTo\(\{ x: order\.indexOf\(next\) \* pageW/);
  });

  it('keeps Surah at the start of the row in a mirrored layout', () => {
    expect(screen).toContain("layoutRtl ? [...TABS].reverse() : TABS");
    expect(screen).toMatch(/pager: \{ flex: 1, direction: 'ltr' \}/);
    expect(screen).toContain("direction: layoutRtl ? 'rtl' : 'ltr'");
  });

  it('locks while searching, with one search field', () => {
    // …and under Minimal, where a sideways drag turns the tab (MinimalSwipe).
    expect(screen).toContain('scrollEnabled={!searching && !minimal}');
    expect(screen).toContain('const listHeader = inFront || !searching ? headerFor(pageTab) : undefined;');
  });

  it('moves only what is under the selector: the top is shared, laid over the cards', () => {
    // The selector and everything above it is one view, outside the pages…
    const top = screen.slice(screen.indexOf('const topHeader = ('), screen.indexOf('const headerFor = ('));
    expect(top).toContain('{tabsRow(false)}');
    // …with what is worth having there, which a wide window has beside the list instead.
    expect(top).toContain('{searchOpen || split.on ? null : cards}');
    expect(screen.slice(screen.indexOf('const cards = ('), screen.indexOf('const topHeader = ('))).toContain('<TodayCard');
    expect(top).not.toContain('OFTEN_READ');
    // …drawn over the pager, following the list in front up and away…
    expect(screen).toMatch(/<GestureDetector gesture=\{topDrag\}>\s*<Animated\.View/);
    expect(screen).toContain('transform: [{ translateY: topShift }]');
    expect(screen).toMatch(/scrollYs\[tab\]\.interpolate\(\{ inputRange: \[0, h\], outputRange: \[0, -h\], extrapolate: 'clamp' \}\)/);
    // …and each list leaves room for it, and lines up with the others first.
    expect(screen).toContain('{ paddingTop: topH, paddingBottom: tabBarInset, minHeight: pagerH + topH }');
    expect(screen).toContain('onScrollBeginDrag={alignPages}');
    expect(screen).toContain('const target = y < h ? y : Math.max(lastY.current[p], h);');
  });
});
