/**
 * HomeScreen's styles.
 */
import { StyleSheet } from 'react-native';
import { HOME_SCREEN_PADDING } from './tokens';
import { SPACING } from '../../theme/tokens';

export const styles = StyleSheet.create({
  // The notices over the page (the phone): under the status bar, clear of the edges, above everything on the page.
  floatingNotices: {
    position: 'absolute',
    left: HOME_SCREEN_PADDING,
    right: HOME_SCREEN_PADDING,
    gap: SPACING.sm,
    zIndex: 30,
    elevation: 30,
  },
  // The wide page's columns of cards, beside the times or under them.
  wideColumn: { flex: 1, minWidth: 0 },
  wideStack: { gap: SPACING.md },
  wideBelow: { flexDirection: 'row', alignItems: 'flex-start' },
  // A foldable held as a book — see `book` above.
  bookRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  monthBelow: { paddingHorizontal: HOME_SCREEN_PADDING, paddingTop: SPACING.md },
  scrollContentTop: { justifyContent: 'flex-start' },
  dashSide: {
    flex: 1,
    gap: SPACING.md,
  },
  homeRoot: { flex: 1 },
  // Mac Catalyst top bar (see the render site). `row` + `space-between`
  // rather than fixed corners, so Arabic and the other right-to-left
  // languages get the mirror of this and not the same arrangement: the
  // wordmark takes the leading edge either way.
  //
  // It spans the WINDOW, not the card column: this is the navigation bar's
  // job, and a bar that stops where the cards stop is a row, not chrome.
  // Padded to the screen's own gutter so the wordmark lines up with the
  // left edge of the cards underneath it at the widths where they meet it.
  activityAnchor: { height: 0, zIndex: 3 },
  macTopBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: HOME_SCREEN_PADDING,
    // paddingTop is `macTopBarInset`, applied at the render site: it depends
    // on the window's title-bar band, which is not a constant.
    paddingBottom: SPACING.sm,
    minHeight: 34,
  },
  scroll: { flex: 1 },
  // Inter-card rhythm for BOTH CenteredColumn variants (compact uses the
  // outer `style`, wide uses the capped inner column).
  homeColumn: { gap: SPACING.md },
  scrollContent: {
    padding: HOME_SCREEN_PADDING,
    paddingBottom: SPACING.xxl,
    gap: SPACING.md,
  },
  // The phone: the page is the viewport. The column grows to fill it and
  // the hero takes whatever the table and the shortcut leave, so the sky
  // ends where the tab bar begins rather than above a band of nothing.
  scrollContentBleed: { paddingTop: 0, paddingHorizontal: 0, flexGrow: 1 },
  // Ramadan's rows in Minimal's times sheet: their own edge-to-edge margin
  // was cut for the page's padding, and the sheet's is wider.
  // Grow, never shrink under the content — see TodayCard's `cardBleed`.
  fillColumn: { flexGrow: 1, flexShrink: 0, flexBasis: 'auto' },
  belowHero: { paddingHorizontal: HOME_SCREEN_PADDING, gap: SPACING.md },
  belowHeroCompact: { marginTop: -SPACING.xs, gap: SPACING.sm },
  // The phone's page: the door's hairline closes the table the way a row's
  // does, directly under the last row's own padding. The scroll content's
  // gap between its children put a second, empty 12 under Isha.
  // …and no gap between the door and the Ramadan rows under it: each is a
  // row with its own hairline, and a gap would float them apart.
  belowHeroFlush: { marginTop: -SPACING.md, gap: 0 },
  // Dashboard: let the content grow to the viewport and center it
  // vertically when shorter (§B1 — kills the dead bottom half).
  scrollContentDash: {
    flexGrow: 1,
    justifyContent: 'center',
  },
  // Same idea as the dashboard's, for a tablet held upright: the day is a
  // block centred in the page, with air above and below it.
  scrollContentRoomy: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingVertical: SPACING.xl,
  },
});
