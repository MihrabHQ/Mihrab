/**
 * The Quran tab's styles, a card's corners and the line between rows.
 */
import { NO_TEXT_SELECTION } from '../../quran/noTextSelection';
import { type ColorValue, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import type { AppPalette } from '../../theme/appPalette';
import { type SurahIndex } from '../../quran/quran';
import { TYPE, arabicTextStyle } from '../../theme/typography';
import { surahHeaderStyle, SURAH_ROW_DIRECTION } from '../../quran/surahHeaderGlyph';
import { RADIUS, SPACING } from '../../theme/tokens';

/**
 * The surahs with a standing appointment — issue #23.
 *
 * Al-Kahf on Friday and Al-Mulk before sleep, both named in well-known
 * ḥadīth, are the two people open on a schedule rather than look up.
 * Deliberately just the two: a shortcut row grows into a second list the
 * moment it tries to be a favourites feature, and this one is meant to
 * cost nothing to skip.
 */

export type JuzRow = { juz: number; page: number; startSurah: SurahIndex | undefined };

/** The gap between cards on a light page: the page's colour, a shade deeper. */
export const GAP_SHADE = 'rgba(0,0,0,0.07)';

/**
 * The four rounded corners of a moving card, as masks: each is the square
 * outside a quarter circle, painted the colour of the gap behind the card
 * (the page colour with the light shade over it, or the dark gap), so the
 * square page reads as a rounded card.
 */
export function CardCorners({ bg, gap }: { bg: ColorValue; gap: ColorValue }) {
  const r = RADIUS.xl;
  const d = `M0 0 H${r} A${r} ${r} 0 0 0 0 ${r} Z`;
  const shade = gap === GAP_SHADE;
  const corner = (
    <Svg width={r} height={r}>
      <Path d={d} fill={shade ? bg : gap} />
      {shade ? <Path d={d} fill={GAP_SHADE} /> : null}
    </Svg>
  );
  return (
    <>
      <View style={[styles.corner, { top: 0, left: 0 }]}>{corner}</View>
      <View style={[styles.corner, { top: 0, right: 0, transform: [{ rotate: '90deg' }] }]}>{corner}</View>
      <View style={[styles.corner, { bottom: 0, right: 0, transform: [{ rotate: '180deg' }] }]}>{corner}</View>
      <View style={[styles.corner, { bottom: 0, left: 0, transform: [{ rotate: '270deg' }] }]}>{corner}</View>
    </>
  );
}

/** The inset hairline under a surah or juz row. Nothing under flat chrome. */
export function RowLine({ palette }: { palette: AppPalette }) {
  if (palette.flatChrome) return null;
  return (
    <View
      pointerEvents="none"
      style={[styles.rowLine, { backgroundColor: palette.border }]}
    />
  );
}

/**
 * The content container's own padding and the gap between its children.
 *
 * Named because `getItemLayout` has to add both to every offset — the
 * rows sit inside the padding and are separated by the gap — and a
 * stylesheet and an offset formula disagreeing about them is a scroll
 * indicator that lies by exactly one gap per row.
 */
export const LIST_PADDING = 16;

/**
 * Zero: the surah, juz and bookmark rows are ROWS now, separated by an inset
 * hairline, not 114 cards separated by air (redesign-plan B.3.5). The
 * header keeps its own gap below (`HEADER_GAP`), which `itemLayoutFor`
 * accounts for since `onLayout` heights exclude margins.
 */
export const LIST_GAP = 0;

export const HEADER_GAP = 12;

export const styles = StyleSheet.create({
  root: { flex: 1 },
  pagerArea: { flex: 1 },
  pagerGap: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0 },
  // Pinned left-to-right; each page sets the app's own direction.
  pager: { flex: 1, direction: 'ltr' },
  page: { flex: 1, overflow: 'hidden' },
  pageChrome: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0 },
  corner: { position: 'absolute', width: RADIUS.xl, height: RADIUS.xl },
  // Over the pager, full width so the cards slide out from under it.
  topOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    paddingHorizontal: LIST_PADDING,
    paddingBottom: SPACING.md,
  },
  topWrap: { gap: SPACING.md },
  pageEdge: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    right: 0,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
  },
  list: { padding: LIST_PADDING, gap: LIST_GAP },
  // Center + cap the index column on iPad/Mac so surah rows stay readable.
  // Cap+center applied to the header and to EVERY row — NOT to the
  // FlatList contentContainerStyle. `alignSelf`/`maxWidth` on the content
  // container are ignored/pin to the flow-start edge, which under RTL
  // shoved the whole 720pt column against the RIGHT edge of a wide
  // window and left the other half empty (Mac audit, 2026-07-16).
  listWide: { maxWidth: 720, width: '100%', alignSelf: 'center' as const },
  headerWrap: { gap: SPACING.md, marginBottom: HEADER_GAP },
  doorsCard: { borderRadius: RADIUS.md, overflow: 'hidden' },
  khatmahCard: { padding: SPACING.lg, borderRadius: RADIUS.md, gap: SPACING.sm },
  khatmahTop: { flexDirection: 'row', justifyContent: 'space-between' },
  khatmahTitle: { fontSize: TYPE.callout.fontSize, fontWeight: '500' },
  khatmahMeta: { fontSize: TYPE.label.fontSize, fontVariant: ['tabular-nums'] },
  // A row, because a track carries TWO fills: the reading itself, and
  // the gold that is reading done past the day's portion.
  khatmahTrack: {
    flexDirection: 'row',
    height: 6,
    borderRadius: RADIUS.xs,
    overflow: 'hidden',
  },
  khatmahFill: { height: '100%' },
  khatmahFillExtra: { opacity: 0.45 },
  khatmahMore: {
    width: 40,
    height: 40,
    borderRadius: RADIUS.full,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  khatmahMoreGlyph: { fontSize: TYPE.title3.fontSize, fontWeight: '500', lineHeight: 20 },
  khatmahDayRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 2,
  },
  khatmahDayLabel: { fontSize: TYPE.footnote.fontSize, fontWeight: '500' },
  // Five chips — three durations, a date, custom — and a phone's card is
  // not five chips wide: "Custom…" ran off the right edge of the card
  // (reported 2026-09-25). They wrap onto a second line instead.
  khatmahChips: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.sm },
  chip: {
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
  },
  votdCard: { padding: SPACING.md, borderRadius: RADIUS.md, gap: SPACING.sm },
  votdLabel: {
    fontSize: TYPE.label.fontSize,
    fontWeight: '400',
  },
  votdArabic: {
    fontSize: TYPE.title3.fontSize,
    lineHeight: 40,
    textAlign: 'right',
    writingDirection: 'rtl',
    ...arabicTextStyle('quran'),
    ...NO_TEXT_SELECTION,
  },
  votdTranslation: { fontSize: TYPE.footnote.fontSize, lineHeight: 19 },
  votdShowMore: { fontSize: TYPE.label.fontSize, fontWeight: '500', marginTop: SPACING.xs },
  votdRef: { fontSize: TYPE.label.fontSize, fontWeight: '500' },
  /** The reference and the chevron travel together on the trailing edge. */
  votdHeaderEnd: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm },
  votdChevron: { fontSize: TYPE.callout.fontSize, fontWeight: '500' },
  companionCard: {
    padding: SPACING.lg,
    borderRadius: RADIUS.md,
  },
  companionCardRow: {
    marginTop: SPACING.sm,
  },
  votdEdition: { fontSize: TYPE.caption.fontSize, fontWeight: '400', flexShrink: 1 },
  votdCompanionBar: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    maxWidth: '100%',
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: RADIUS.md,
    overflow: 'hidden',
  },
  votdBarDivider: {
    width: StyleSheet.hairlineWidth,
    alignSelf: 'stretch',
  },
  votdEditionSeg: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.xs,
    flexShrink: 1,
  },
  votdHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  votdToggle: {
    flexDirection: 'row',
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: RADIUS.md,
    overflow: 'hidden',
  },
  votdToggleSeg: { paddingHorizontal: SPACING.md, paddingVertical: SPACING.xs },
  customDaysInput: {
    borderWidth: 1,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    fontSize: TYPE.title3.fontSize,
    fontVariant: ['tabular-nums'],
    marginTop: SPACING.xs,
  },
  customFieldLabel: {
    fontSize: TYPE.label.fontSize,
    fontWeight: '400',
    marginTop: SPACING.md,
  },
  customDaysRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: SPACING.lg,
    marginTop: SPACING.sm,
  },
  search: {
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md,
    fontSize: TYPE.callout.fontSize,
  },
  searchRow: { flexDirection: 'row', alignItems: 'stretch', gap: SPACING.sm },
  searchGrow: { flex: 1 },
  pageJumpBtn: {
    width: 44,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pageJumpGlyph: { fontSize: TYPE.title2.fontSize, fontWeight: '500' },
  /** The three tabs, then the two glyphs that open a field. */
  tabsRow: { flexDirection: 'row', alignItems: 'stretch', gap: SPACING.sm },
  tabsGrow: { flex: 1 },
  resultsWrap: { gap: SPACING.sm },
  resultsLabel: { fontSize: TYPE.label.fontSize, fontWeight: '400', marginTop: 2 },
  resultRow: { padding: SPACING.md, borderRadius: RADIUS.md, gap: SPACING.xs },
  resultRef: { fontSize: TYPE.label.fontSize, fontWeight: '500' },
  rootRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  rootRowLabel: { fontSize: TYPE.callout.fontSize, fontWeight: '500', flexShrink: 1 },
  resultArabic: {
    fontSize: TYPE.body.fontSize,
    lineHeight: 36,
    textAlign: 'right',
    writingDirection: 'rtl',
    ...arabicTextStyle('quran'),
    ...NO_TEXT_SELECTION,
  },
  resultTranslation: { fontSize: TYPE.label.fontSize, lineHeight: 17 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: SPACING.md,
    borderRadius: RADIUS.md,
    gap: SPACING.md,
    position: 'relative',
  },
  // The inset hairline under a list row: starts where the text does.
  rowLine: {
    position: 'absolute',
    bottom: 0,
    start: 12 + 36 + 12,
    end: 0,
    height: StyleSheet.hairlineWidth,
  },
  numberBadge: {
    width: 36,
    height: 36,
    borderRadius: RADIUS.xl,
    alignItems: 'center',
    justifyContent: 'center',
  },
  numberText: { fontSize: TYPE.callout.fontSize, fontWeight: '500', fontVariant: ['tabular-nums'] },
  rowText: { flex: 1 },
  romanized: { fontSize: TYPE.body.fontSize, fontWeight: '400' },
  english: { fontSize: TYPE.label.fontSize, marginTop: 2 },
  pageHint: { fontSize: TYPE.caption.fontSize, marginTop: 2, fontVariant: ['tabular-nums'] },
  /**
   * The name as the muṣḥaf writes it — see surahHeaderGlyph.ts. Not text:
   * one drawn glyph per surah, at one size everywhere, and never shrunk
   * to fit.
   *
   * `adjustsFontSizeToFit` used to sit on both rows that draw this, as a
   * net for extreme font-scale settings. On iOS it turned two of the 114
   * names — Maryam and Al-Qāri'ah — into a 4pt speck, the same names on
   * every launch, while their neighbours drew correctly. Android and Mac
   * Catalyst were both fine.
   *
   * Why 4pt: on the new architecture that prop sends the text through
   * `NSTextStorage+FontScaling`, which binary-searches a scale and, when
   * the search ends without one, applies its initial
   * `lastRatioWhichFits = 0.02` — clamped to a hard-coded 4pt floor.
   * 34pt × 0.02 is 0.68pt, so 4pt is exactly what a name that "never fit"
   * comes out at, and `minimumFontScale` cannot raise that floor: iOS
   * reads `minimumFontSize` out of the paragraph attributes and only
   * Android forwards the scale prop (see BaseParagraphProps and
   * HostPlatformParagraphProps). The net had no floor on iOS at all.
   *
   * Why those two names and not the other 112 is a matter of the width
   * Yoga hands the view against what that file measures — a port of the
   * search run outside the app, over all 114 glyphs at the pixel-rounded
   * width, does NOT collapse any of them, so the trigger lives in the
   * real row and not in the glyphs. Which is the argument for not running
   * the search at all rather than for tuning its inputs.
   *
   * The drawing does not need the net. `flexShrink: 0` keeps its measured
   * width and the flexible left column gives way — which is what made the
   * multi-word names ("آل عمران") whole again — and `allowFontScaling`
   * off keeps a 310% text setting from growing a decorative glyph out of
   * its row while the row's own words, the ones being read, still grow.
   */
  /** Surah and juz rows are never mirrored — see SURAH_ROW_DIRECTION. */
  nameRow: SURAH_ROW_DIRECTION,
  arabic: {
    flexShrink: 0,
    ...surahHeaderStyle(),
  },
  bookmarkDot: { width: 14, height: 14, borderRadius: RADIUS.sm },
  deleteBtn: { paddingHorizontal: SPACING.sm, paddingVertical: SPACING.sm },
  bookmarkCard: { borderRadius: RADIUS.md },
  bookmarkHead: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: SPACING.md,
    gap: SPACING.md,
  },
  bookmarkControls: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: SPACING.lg,
    paddingHorizontal: SPACING.md,
    paddingBottom: SPACING.md,
    paddingTop: SPACING.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  bookmarkControlsSpacer: { flex: 1 },
  starBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
    borderWidth: 1,
    borderRadius: RADIUS.full,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.xs,
  },
  starDisabled: { opacity: 0.4 },
  starGlyph: { fontSize: TYPE.callout.fontSize, fontWeight: '500' },
  bookmarksHelp: { fontSize: TYPE.caption.fontSize, lineHeight: 17, paddingHorizontal: SPACING.xs },
  followSwitch: { marginStart: SPACING.xs },
  followControl: { alignItems: 'center' },
  followLabel: {
    fontSize: TYPE.caption.fontSize,
    fontWeight: '400',
    letterSpacing: 0.3,
    marginBottom: 1,
  },
  deleteGlyph: { fontSize: TYPE.callout.fontSize, fontWeight: '500' },
  khatmahActions: { flexDirection: 'row', gap: SPACING.sm, marginTop: SPACING.xs },
  khatmahBtn: {
    flex: 1,
    minHeight: 40,
    paddingHorizontal: SPACING.md,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  khatmahBtnLabel: { fontWeight: '500', fontSize: TYPE.footnote.fontSize },
  menuBackdrop: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
  menuCard: {
    position: 'absolute',
    // rtl-safe: a dialog pinned to both edges — symmetric, direction-agnostic
    left: 24,
    right: 24,
    borderRadius: RADIUS.lg,
    padding: SPACING.lg,
    gap: SPACING.md,
  },
  // The vertical anchor is a style of its own, and the card takes exactly
  // one of the two. It cannot live in `menuCard` and be cancelled with
  // `{top: undefined}` when the keyboard lifts the card: an undefined
  // value is dropped rather than applied, so `top` survived, the card
  // was pinned at both edges, and it stretched into a tall pale box with
  // its buttons floating in the middle of it.
  menuCardResting: { top: '25%' },
  // The Khatmah options dialog: centred between the insets rather than
  // pinned — see its render site.
  menuCentre: {
    ...StyleSheet.absoluteFill,
    justifyContent: 'center',
    // rtl-safe: symmetric on both edges, the same 24 the pinned cards use
    paddingHorizontal: 24,
  },
  menuCardCentred: {
    maxHeight: '100%',
    borderRadius: RADIUS.lg,
    padding: SPACING.lg,
    gap: SPACING.md,
  },
  // Shrinks to its rows, and scrolls only when they outgrow the screen.
  menuRows: { flexGrow: 0, flexShrink: 1 },
  menuRowsContent: { gap: SPACING.md },
  menuTitle: { fontSize: TYPE.title3.fontSize, fontWeight: '500', marginBottom: SPACING.xs },
  menuRow: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: RADIUS.md,
    paddingVertical: SPACING.md,
    paddingHorizontal: SPACING.lg,
  },
  menuCancel: { alignItems: 'center', paddingVertical: SPACING.sm },
  downloadsLink: { paddingVertical: 2 },
  /** Tilāwah leads as a chip; the two plain links trail behind it. */
  downloadsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-end',
    alignItems: 'center',
    gap: SPACING.md,
  },
  starredHeading: {
    fontSize: TYPE.label.fontSize,
    fontWeight: '400',
    marginTop: SPACING.sm,
  },
});
