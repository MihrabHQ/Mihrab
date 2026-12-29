/**
 * The Log's styles, its measures, and how it reads and writes a day.
 */
import { SPLIT_GAP } from '../../responsive/wideLayout';
import { StyleSheet } from 'react-native';
import { isLogged, type JournalEntry, type JournalPrayer, type JournalStatus } from '../../journal/journal';
import { RADIUS, SPACING } from '../../theme/tokens';
import { dateLocale } from '../../i18n/dateLocale';
import { TYPE } from '../../theme/typography';

export const PRAYERS: JournalPrayer[] = ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'];

export const STATUSES: JournalStatus[] = ['on-time', 'late', 'missed', 'qadha'];

/** A prayer row's vertical padding: five of them and the day must fit a phone. */
const LOG_ROW_PAD = 6;

/** Under this window height the numbers over the graph give up a line — see `shortScreen`. */
export const LOG_DENSE_BELOW_HEIGHT = 760;


/**
 * A `YYYY-MM-DD` key back into a local Date, anchored at noon.
 *
 * Noon and not midnight: adding or subtracting a day around a DST boundary
 * can land on an hour that does not exist locally, and the resulting Date
 * rolls into the neighbouring day. The log would then skip 30 March or
 * repeat 26 October once a year, in exactly the countries that would never
 * think to report it.
 */
export function dateFromKey(key: string): Date {
  const [y = NaN, m, d] = key.split('-').map(Number);
  return new Date(y, (m ?? 1) - 1, d ?? 1, 12, 0, 0, 0);
}

/**
 * How many owed prayers get a chip of their own under the grid.
 *
 * Six fills about two rows on a narrow phone. Past that the shortcut turns
 * back into the scrolling wall of dates this screen deleted in review 2c —
 * the rest are still in the graph, and the counter says how many.
 */
export const OWED_CHIP_LIMIT = 6;

/** "2 Aug" — short enough for a chip, unambiguous inside a year. */
export function formatOwedDate(key: string, locale: string): string {
  return dateFromKey(key).toLocaleDateString(dateLocale(locale), {
    day: 'numeric',
    month: 'short',
  });
}

/** Oldest day with anything recorded, or null for an empty journal. */
export function earliestEntryOf(entries: JournalEntry[]): string | null {
  let first: string | null = null;
  // Cleared cells do not reach back: a day the user emptied is not a day
  // the record starts on.
  for (const e of entries) {
    if (isLogged(e) && (first === null || e.date < first)) first = e.date;
  }
  return first;
}

export const styles = StyleSheet.create({
  scroll: { padding: SPACING.lg, paddingBottom: SPACING.xxl },
  /** Space between every card on the page. 14 rather than 12: the day panel
   *  is now one tall card between two smaller ones, and at 12 the seams
   *  read as a rendering artefact rather than a deliberate gap. */
  stack: { gap: SPACING.md },
  // A wide window: the graph and the day beside each other.
  beside: { flexDirection: 'row', alignItems: 'flex-start', gap: SPLIT_GAP },
  half: { flex: 1, minWidth: 0 },
  card: { borderRadius: RADIUS.xl, padding: SPACING.lg },
  graphBlock: { gap: SPACING.md, paddingHorizontal: 2 },
  /**
   * The owed drawer, between the grid and "Fill in earlier days".
   *
   * It carries the same tint as the owed tile that opened it, so the two
   * read as one control that grew rather than two red things on a card,
   * and it sits UNDER the graph because its chips are shortcuts into the
   * days the graph is at that moment pointing at.
   */
  owedBar: {
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    marginTop: SPACING.sm,
    gap: SPACING.sm,
  },
  owedHint: { fontSize: TYPE.caption.fontSize, fontWeight: '500' },
  owedChips: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.sm, alignItems: 'center' },
  owedChip: {
    paddingHorizontal: SPACING.sm,
    paddingVertical: SPACING.xs,
    borderRadius: RADIUS.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
  owedChipText: { fontSize: TYPE.label.fontSize, fontWeight: '400' },
  owedMore: { fontSize: TYPE.caption.fontSize, alignSelf: 'center' },
  todayHeader: {
    // Inside the day card, so it carries the card's own side padding.
    paddingHorizontal: SPACING.sm,
    paddingTop: SPACING.xs,
  },
  backToToday: { alignSelf: 'center', paddingVertical: SPACING.xs, paddingHorizontal: SPACING.sm },
  backToTodayPressed: { opacity: 0.6 },
  backToTodayText: { fontSize: TYPE.footnote.fontSize, fontWeight: '500' },
  /** Tighter than the settings rows: five of these and the day must fit. */
  prayerRow: { paddingVertical: LOG_ROW_PAD },
  prayerHead: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: SPACING.sm, rowGap: SPACING.xs },
  prayerName: { fontSize: TYPE.callout.fontSize, fontWeight: '400' },
  prayerTime: { fontSize: TYPE.footnote.fontSize },
  /** Pushes the sunnah chip and the note toggle to the end of the header. */
  headSpacer: { flex: 1 },
  ramadanHead: { flexWrap: 'wrap', rowGap: SPACING.xs },
  ramadanLink: { marginStart: 'auto' },
  noteToggle: { padding: SPACING.xs },
  statusRow: { flexDirection: 'row', gap: SPACING.xs, marginTop: SPACING.xs, alignItems: 'stretch' },
  statusWrap: { flexWrap: 'wrap' },
  notYet: { fontSize: TYPE.footnote.fontSize, marginTop: SPACING.xs },
  /**
   * Two lines rather than an ellipsis.
   *
   * The chips say the whole word now that the sunnah tile is not taking 62pt
   * of the row, and the whole word is "С опозданием" in Russian and
   * "Kaçırılmış" in Turkish. A status truncated to "С опоз…" is worse than
   * one that wraps, and the row is `alignItems: 'stretch'` so a chip that
   * takes two lines lifts the other three with it rather than stepping out
   * of line.
   */
  noteRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: SPACING.sm,
    marginTop: SPACING.sm,
  },
  noteInput: {
    flex: 1,
    minHeight: 40,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    fontSize: TYPE.callout.fontSize,
  },
  saveNoteBtn: { paddingHorizontal: SPACING.md, paddingVertical: SPACING.sm, borderRadius: RADIUS.md },
  saveNoteLabel: { fontSize: TYPE.footnote.fontSize, fontWeight: '500' },
  fastRow: { flexDirection: 'row', alignItems: 'center', gap: SPACING.md },
  fastSection: { paddingVertical: SPACING.sm },
  fastState: { fontSize: TYPE.callout.fontSize, fontWeight: '400' },
  fastMeta: { fontSize: TYPE.footnote.fontSize, marginTop: 2 },
  fastCta: { paddingHorizontal: SPACING.lg, paddingVertical: SPACING.sm, borderRadius: RADIUS.md },
  fastCtaLabel: { fontSize: TYPE.footnote.fontSize, fontWeight: '500' },
  /** The swipeable day page: one card surface holding the whole day. */
  dayPanel: { borderRadius: RADIUS.xl, overflow: 'hidden', paddingBottom: SPACING.xs },
  /** Sections inside that card carry the padding the old separate cards
   *  did, so nothing shifted visually except the seams between them. */
  panelSection: { paddingHorizontal: SPACING.lg, paddingVertical: SPACING.md },
  // In line with the prayers below it, and no taller than its one line.
  panelDivider: { borderTopWidth: StyleSheet.hairlineWidth },
  hint: { fontSize: TYPE.footnote.fontSize, textAlign: 'center', marginTop: SPACING.sm },
});
