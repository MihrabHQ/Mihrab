/**
 * The Today card's styles and the rail's measures — shared by the card
 * (TodayCard.tsx) and its hero (HeroToday.tsx), which were one file.
 */
import { Platform, StyleSheet } from 'react-native';
import { HOME_SCREEN_PADDING, HOME_TABLE_RADIUS } from './tokens';
import { PLAIN_PAD } from './plainHero';
import { SPACING } from '../../theme/tokens';
import { TYPE, labelLine } from '../../theme/typography';

/** The rail's thread, its head, and the soft ring round the head (dp). */
export const RAIL_LINE = 2;
export const RAIL_HEAD = 9;
export const RAIL_RING = 19;
/** The same on the block without a sky (plainHero.ts). */
const RAIL_BLOCK_LINE = 4;
const RAIL_BLOCK_HEAD = 14;
/** Minimal: the day rail's marks — one a prayer — and the target's, a step larger (dp). */
export const RAIL_TICK = 4;
export const RAIL_TICK_TARGET = 6;


export const styles = StyleSheet.create({
  // Over the twin's sky, which runs on under the column.
  twinColumn: { position: 'absolute', alignItems: 'center', zIndex: 1 },
  card: { overflow: 'hidden' },
  // Full-bleed: no radius — the sky meets the day bar as one plane, not
  // a card foot over the page. Grow to fill the page; never shrink under
  // the content. `flex: 1` would set flexBasis 0 and let a long table
  // (extra times, the Mālikī boundaries) squash the hero to nothing;
  // with basis auto the hero keeps its own height and the page scrolls
  // the little it then has to.
  cardBleed: { overflow: 'hidden', flexGrow: 1, flexShrink: 0, flexBasis: 'auto' },
  // Roomy: natural height, and the page centres it — see `roomy`.
  cardRoomy: { overflow: 'hidden' },
  heroWrap: { paddingHorizontal: SPACING.xl },
  heroWrapBleed: {
    flexGrow: 1,
    flexShrink: 0,
    flexBasis: 'auto',
    overflow: 'hidden',
  },
  // No side padding: the rows are the page's now, edge to edge, and they
  // carry the hero's own inset (`SPACING.xl`) themselves — see PrayerRow.
  // The 16dp this used to add kept the table inside the ghost of the
  // card it once sat in, a step in from where the hero's text begins.
  // Roomy: a panel with all four corners, inset from the page's edges
  // like the cards on every other tab.
  heroWrapRoomy: {
    flexGrow: 0,
    flexShrink: 0,
    borderRadius: HOME_TABLE_RADIUS,
    overflow: 'hidden',
    marginHorizontal: HOME_SCREEN_PADDING,
  },
  // The wide page (widePage.ts): the sky a panel, the day a card under it
  // with the page's cards beside; in a low window the two side by side.
  widePage: {},
  wideBeside: { flexDirection: 'row' },
  wideRow: { flexDirection: 'row', alignItems: 'flex-start', flexGrow: 1, flexShrink: 1 },
  wideRowBeside: { flexBasis: 0 },
  wideDayAlone: { flex: 1 },
  wideDayOfTwo: { flex: 1.25 },
  wideDayOfThree: { flex: 1.2 },
  heroWrapWide: { flexGrow: 0, flexShrink: 0, borderRadius: HOME_TABLE_RADIUS, overflow: 'hidden' },
  heroWrapBeside: { flexGrow: 1, flexShrink: 1, flexBasis: 0 },
  tableBleed: {},
  /**
   * The day bar: a chevron at each edge and the day between them.
   * Same solid ground as the prayer table — sky and page are two surfaces;
   * they meet with a clean cut, not a blend.
   */
  dayBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.md,
    paddingBottom: SPACING.sm,
  },
  /** The same two lines with less air round them: the compact page
   *  (homeBudget.ts). One line was tried and cut the Hijri date short on
   *  a narrow phone; the date is why the bar is there. */
  dayBarCompact: { paddingTop: SPACING.sm, paddingBottom: SPACING.xs },
  dayHijriCompact: { marginTop: 0 },
  /** Ink with a hit slop, not a button with a fill. */
  // The day pager scrolls left to right in every language — see `pagerPosition`.
  pager: { direction: 'ltr' },
  // Each page its own height, not stretched to the list's: a day held
  // to today's height is cut at its foot, not squashed, until it is on show.
  pagerContent: { alignItems: 'flex-start' },
  pageLtr: { direction: 'ltr' },
  pageRtl: { direction: 'rtl' },
  dayStep: { padding: SPACING.xs, alignItems: 'center', justifyContent: 'center' },
  /** The glyphs' box, for the empty slot that balances the bar. */
  dayStepGlyph: { width: 20, height: 20 },
  /** At either end of the record there is nowhere to step. */
  dayStepOff: { opacity: 0.25 },
  dayStepPressed: { opacity: 0.55 },
  /** The day itself — the bar's middle, and the way back to today. */
  dayFace: {
    flexGrow: 1,
    flexShrink: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: SPACING.sm,
  },
  dayFaceLine: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm },
  todayDot: { width: 5, height: 5, borderRadius: 2.5 },
  // One line each, on the Latin line in every script (`labelLineHeight`).
  dayWeekday: { fontSize: TYPE.callout.fontSize, ...labelLine(TYPE.callout.fontSize), fontWeight: '400' },
  dayDate: { fontWeight: '400' },
  dayHijri: { fontSize: TYPE.caption.fontSize, ...labelLine(TYPE.caption.fontSize, 2) },
  dayBack: { fontWeight: '500' },
  /**
   * THE TOP ROW IS PHYSICAL: left to right in every language. The place
   * (Minimal: the heart) is on the left and the Qibla and the cog on the
   * right in Arabic and Urdu as in English — where Settings is does not
   * move with the language. Its chips are laid out the same way:
   * the pin and the compass on the left of their words in every language.
   */
  /** Find and the cog, a pair at the row's end. */
  heroDoors: { flexDirection: 'row', alignItems: 'center', gap: SPACING.md },
  heroTopRow: {
    flexDirection: 'row',
    direction: 'ltr',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.md,
    marginBottom: SPACING.md,
  },
  /**
   * The location chip, ON the hero's content edge.
   *
   * The chip is a pressable with its own touch padding, and it fills a
   * flexible slot — so it stretched across the room between the edge and
   * the Qibla chip and centred its pin inside that, leaving a void to the
   * chip's left and putting the city out of line with the countdown and
   * the date beneath it. `flex-start` sizes the slot's child to its
   * content, and the negative start margin cancels the chip's padding so
   * the pin's own edge lands where the hero's text begins; the tap target
   * keeps its full size.
   */
  heroTopLeading: {
    flexShrink: 1,
    flexGrow: 1,
    alignItems: 'flex-start',
    marginStart: -SPACING.sm,
  },
  /**
   * Minimal's cog, at the row's right-hand end (the row is left to
   * right, so `end` is the right): its glyph ON the hero's content edge,
   * as the location's pin is on the full page — the chip pads its glyph
   * by `xs`, which the margin takes back.
   */
  heroTopCog: { marginEnd: -SPACING.xs },
  /**
   * Minimal's heart, at the left-hand end, as far from its edge as the
   * cog is from the other. Not the glyph's box on the edge (that would
   * be 6, the heart being the cog's 18 in a square of 30): the heart
   * fills its box from side to side and the cog does not, so box on edge
   * put the heart a point and a half nearer its edge than the cog is to
   * its own. A point less, and the two are drawn as far in — measured on
   * a Pixel, 4 px and 5 px.
   */
  heroTopHeart: { marginStart: -(SPACING.xs + 1) },
  /** Between Minimal's heart and its cog: the row's whole middle, which the heart's line opens across. */
  heroTopSpacer: { flexGrow: 1, flexShrink: 1 },
  hero: {},
  heroExpanded: { paddingVertical: SPACING.md },
  heroFill: { flexGrow: 1, flexShrink: 0, flexBasis: 'auto' },
  // Minimal: the foreground fills the hero as the hero fills the page,
  // so the spacers inside it share the height as before.
  heroFore: { flexGrow: 1, flexShrink: 0, flexBasis: 'auto' },
  /** Grows; the sun and moon cross it — and gives way first when the
   *  table needs the room (the sky then hides its bodies, see HeroSky). */
  // Never below a moon's worth of sky: the table may push the page into
  // a scroll, but it may not take the night out of the hero.
  heroScene: { flexGrow: 1, flexShrink: 1, flexBasis: 0 },
  // Minimal: the figures stand at the OPTICAL centre, a little above the
  // geometric one — the eye reads a thing dead-centre as sitting low, as
  // every typesetter who has centred a title on a page knows. Nine parts
  // of sky above the block, eleven below.
  heroSceneAbove: { flexGrow: 9 },
  heroSceneBelow: { flexGrow: 11 },
  // Minimal under the Track: the chart takes the room the rail left — three
  // parts of four above the figures, the horizon at the page's middle.
  heroSceneAboveTrack: { flexGrow: 15 },
  heroSceneBelowTrack: { flexGrow: 5 },
  // Sentence case, quiet: the countdown is the thing the eye lands on and
  // the eyebrow only names what it counts to. It was an uppercase,
  // letterspaced overline — the 2016 idiom (docs/design/redesign-plan.md
  // §2.1, the `label` token).
  heroEyebrow: {
    fontSize: TYPE.footnote.fontSize,
    ...labelLine(TYPE.footnote.fontSize),
    fontWeight: '400',
  },
  heroEyebrowRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  heroEyebrowText: { flex: 1 },
  // The Help Mihrab heart on an odd night: a line above the eyebrow's end.
  heroHeartRaised: { position: 'absolute', end: 0, bottom: '100%', marginBottom: SPACING.sm + 6 },
  heroSceneFill: { position: 'absolute', top: 0, bottom: 0, start: 0, end: 0 },
  // The hero without a sky (plainHero.ts): the words in from the block's edge. And the hero's corner: the Qibla and the headphones.
  heroOnBlock: { paddingHorizontal: PLAIN_PAD },
  heroCorner: { position: 'absolute', flexDirection: 'row', alignItems: 'center', gap: SPACING.sm, zIndex: 1 },
  heroCornerRight: { direction: 'ltr' },
  heroCountdownRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: SPACING.sm,
    marginTop: 2,
  },
  // Shrinks before the time does; one line, never wrapped.
  heroCountdownLine: { flexShrink: 1 },
  // The question the app is opened to answer, at the size that says so —
  // and in the light weight, as a clock on a lock screen is: the figures
  // are large enough to carry a thin stroke, the size does the work and
  // the weight gets out of its way, and the sky shows between the strokes.
  // Bold at this size was a headline; light is a time. Tracked tight, as
  // light figures want to be. Android's default face carries no Light
  // below API 28, so the family is named there.
  // The size is the tier's (HERO_COUNTDOWN_SIZE); this is the face.
  heroCountdown: {
    fontWeight: '300',
    letterSpacing: -1.5,
    ...Platform.select({ android: { fontFamily: 'sans-serif-light' }, default: {} }),
  },
  heroCountdownExpanded: { fontSize: 84, letterSpacing: -2.5 }, // tokens-ok-line: display or Arabic scale, sized by hand
  // Lighter than the figures and a third of their size, in the muted ink:
  // present, readable, and never the thing the eye lands on first.
  heroSeconds: {
    fontWeight: '300',
    letterSpacing: 0,
    ...Platform.select({ android: { fontFamily: 'sans-serif-light' }, default: {} }),
  },
  heroSecondsExpanded: { fontSize: 30 }, // tokens-ok-line: display or Arabic scale, sized by hand
  // The unit letters: plain weight and untracked, the small caps beside
  // the figures (sized from them: UNIT_EM, SECONDS_UNIT_EM).
  heroUnit: {
    fontWeight: '400',
    letterSpacing: 0,
    ...Platform.select({ android: { fontFamily: 'sans-serif' }, default: {} }),
  },
  heroAt: { fontSize: TYPE.title3.fontSize, fontWeight: '400' },
  /**
   * The rail: a hairline of the interval with a lit head where now is.
   *
   * It was a 5 dp bar, a progress bar from a settings page, drawn under
   * the one line of the app that is meant to be quiet. A thread does the
   * same job at a third of the ink, and the head — a dot on the thread
   * with a soft ring of the same ink — is what the eye reads the progress
   * from, the way a slider's thumb is read; the fill behind it is a trace.
   * The ring is a view, not a shadow: a shadow is drawn differently on
   * every platform and clipped by some.
   */
  railWrap: { marginTop: SPACING.md },
  railTrack: { height: RAIL_LINE, borderRadius: RAIL_LINE / 2 },
  railFill: { height: '100%', borderRadius: RAIL_LINE / 2 },
  railHead: {
    position: 'absolute',
    end: -RAIL_HEAD / 2,
    top: (RAIL_LINE - RAIL_HEAD) / 2,
    width: RAIL_HEAD,
    height: RAIL_HEAD,
    borderRadius: RAIL_HEAD / 2,
  },
  // The breath: the head's own size, swelling past the ring and fading.
  railBreath: {
    position: 'absolute',
    end: -RAIL_HEAD / 2,
    top: (RAIL_LINE - RAIL_HEAD) / 2,
    width: RAIL_HEAD,
    height: RAIL_HEAD,
    borderRadius: RAIL_HEAD / 2,
  },
  // On the block without a sky the rail is a line and a plain round head, drawn
  // to be read on a solid colour. As tall in all as the thread and its margin.
  railWrapBlock: { marginTop: SPACING.md - (RAIL_BLOCK_LINE - RAIL_LINE) },
  railTrackBlock: { height: RAIL_BLOCK_LINE, borderRadius: RAIL_BLOCK_LINE / 2 },
  railFillBlock: { borderRadius: RAIL_BLOCK_LINE / 2 },
  railHeadBlock: {
    end: -RAIL_BLOCK_HEAD / 2,
    top: (RAIL_BLOCK_LINE - RAIL_BLOCK_HEAD) / 2,
    width: RAIL_BLOCK_HEAD,
    height: RAIL_BLOCK_HEAD,
    borderRadius: RAIL_BLOCK_HEAD / 2,
  },
  railRing: {
    position: 'absolute',
    end: -RAIL_RING / 2,
    top: (RAIL_LINE - RAIL_RING) / 2,
    width: RAIL_RING,
    height: RAIL_RING,
    borderRadius: RAIL_RING / 2,
  },
  // Minimal: a prayer's mark on the day rail, placed by its fraction of the day.
  railTick: { position: 'absolute' },
  railLabels: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: SPACING.sm + 2,
  },
  railLabel: { fontSize: TYPE.label.fontSize, ...labelLine(TYPE.label.fontSize), fontWeight: '400' },
  // Minimal: the figures in the middle of the line, the name and time
  // under them in the muted ink, and the footer a label at the foot —
  // every line centred, nothing at the edges, the way a clock face is.
  heroCountdownRowMinimal: { justifyContent: 'center' },
  // Larger figures want tighter tracking still: light strokes set loose
  // read as separate marks rather than one number.
  heroCountdownLineMinimal: { textAlign: 'center' },
  heroCountdownMinimal: { letterSpacing: -2.2 },
  heroCaption: {
    textAlign: 'center',
    fontSize: TYPE.body.fontSize,
    fontWeight: '400',
    marginTop: SPACING.sm,
    letterSpacing: 0.2,
  },
  heroHandle: { alignItems: 'center', opacity: 0.5 },
  heroFooter: {
    textAlign: 'center',
    fontSize: TYPE.label.fontSize,
    fontWeight: '400',
    marginTop: SPACING.xs,
    letterSpacing: 0.3,
  },
});

