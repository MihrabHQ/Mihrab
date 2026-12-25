/**
 * How large the letters of a page set as text may be: the sums, and none of the drawing.
 */
import { Platform } from 'react-native';
import { FONTS } from '../theme/typography';
import { WORD_SPACE_EM, WORD_SPACE_MAX_EM, WORD_SPACE_MIN_EM } from './mushafLayout';
import { ayahCountForRiwayah, pageMetaIn } from './pages';
import { loadRiwayahText } from './riwayahData';
import { type RiwayahId } from './riwayat';
import { skeleton } from './juzCheck';
import type { AyahRef } from './MushafTextPage';

/**
 * Line height as a multiple of the font size.
 *
 * Fully-vocalised Qur'anic Arabic is not ordinary Arabic: the marks stack
 * well above the ascender and the tails drop well below the baseline, and
 * `typography.ts` already warns that Amiri needs ≈2.1× or diacritics
 * clip. The Warsh orthography leans on marks Hafs does not use, so this
 * is the wrong number to economise on.
 */
export const UNICODE_LINE_HEIGHT_EM = 2.05;

/** Surah-band and basmalah rows, in units of a text line. */
export const BAND_ROWS = 1.75;

export const BASMALAH_ROWS = 1.3;

/**
 * How far a line may be STRETCHED to reach the measure.
 *
 * With the words the print puts on it a line lands within a few per cent
 * of the measure and the scaling is imperceptible. The ceiling is for the
 * line that does not — a hair of distortion beats a hole — and past it
 * the line is left short and centred, which is the honest end of it.
 *
 * ── AND WHY THERE IS NO FLOOR TO MATCH IT ─────────────────────────────
 *
 * Because the two directions are not symmetric. A line that falls SHORT
 * has somewhere to stop: centre it, and it reads as a short line. A line
 * that runs LONG has nowhere — the measure is the edge of the page, and
 * past the ceiling of a squeeze there is nothing to catch it, so it is
 * simply drawn into the margin.
 *
 * There used to be a floor at 0.8, and it bound: the second line from the
 * foot of Shuʿbah page 30 carries 21.7 em of words against an 18.2 em
 * measure, needs 0.754 with its gaps already shut, got 0.8, and hung 6%
 * past the margin. Eight lines in Shuʿbah and seven in Warsh did the
 * same. Lowering the floor to clear them would have been fitting a
 * constant to two editions and calling it a rule; a third edition, or a
 * wider phone, would find the next one.
 *
 * So the squeeze is not bounded. Whatever the line is, it is drawn inside
 * the measure — `riwayahUnicodePage` asserts that for every shape of line
 * there is, not for the ones we happen to have. What a squeeze costs is
 * condensed letterforms, and over both editions the worst any line asks
 * for is 0.754 with 14 of 8,807 below 0.8 at all, so what it costs in
 * practice is nothing anyone will see.
 */
const MAX_PRINTED_SCALE = 1.25;

/** Below this a page is unreadable and should scroll instead. */
export const MIN_PRINTED_SIZE = 9;

/** Rows on a full page of the printed muṣḥafs; fewer means a framed plate. */
export const PRINTED_ROWS_PER_PAGE = 15;

/**
 * How much wider than its widest line a plate's measure is set: the
 * nominal word gaps the measurement took out, and a little air so the
 * widest line is not drawn hard against the frame.
 */
export const PLATE_LINE_SLACK = 1.12;

/**
 * The open dammatan, where the face draws it — the web only.
 *
 * The KFGQPC texts (Warsh, Qālūn, Shuʿbah) write the open dammatan as
 * U+065E, the code their own faces put it at, 1,815 times in Warsh alone.
 * Amiri Quran, which draws those texts here, has the mark at its standard
 * place, U+08F1, and nothing at U+065E. A phone finds U+065E in a system
 * face; a desktop browser often finds nothing and draws a box after the
 * word. So the web hands the face the mark at the code it has. Only what is
 * drawn: the stored, copied and shared text keeps U+065E.
 */
export function openDammatanForFace(
  word: string,
  fontFamily: string,
  os: string = Platform.OS,
): string {
  if (os !== 'web' || fontFamily !== FONTS.arabicQuran) return word;
  return word.includes('\u065E') ? word.replace(/\u065E/g, '\u08F1') : word;
}

/**
 * A word gap on Apple's platforms is a spacer of the gap's width, not a
 * space with letter spacing.
 *
 * The gaps are what justify a printed line: each is set to the width that
 * brings the line to the measure (`fitPrintedLine`), and `gapMetrics` gets
 * there by shrinking the space glyph for a tight gap and adding letter
 * spacing for a wide one. Android honours that letter spacing. CoreText
 * does not, in Arabic: it switches tracking off for a script whose letters
 * join, so on every iPhone, iPad and Mac a gap could only ever shrink. A
 * line measured at 15.4 em and set to fill 18.2 grew by a third of an em,
 * the scale that is the last resort was computed as if the gaps had done
 * their part, and every line stopped short of the margin — the void at
 * the end of each. An inline view has exactly the width it is given on
 * every platform; Apple's gets one, and Android and the web keep the
 * space they already draw correctly.
 */
export const GAP_AS_SPACER = Platform.OS === 'ios';

/** The web measures a printed line by its box — see the line's `onLayout`. */
export const MEASURE_BY_LAYOUT = Platform.OS === 'web';

/** What one line's justification comes to, in ems of the type size. */
export type FittedLine = {
  /** The word gap to set this line's spaces at. */
  spaceEm: number;
  /** What is left for the letters after the gaps have done what they can. */
  scaleX: number;
  /** The width the line will actually be drawn at. */
  drawnEm: number;
};

/**
 * Fit one line to the measure: gaps first, then the letters.
 *
 * ── WHY THE GAPS GO FIRST ─────────────────────────────────────────────
 *
 * A line used to reach the measure by scaling, and scaling is the wrong
 * instrument: it is the letterforms that stretch, so a page whose lines
 * needed 18% came out in visibly heavier type than the page beside it —
 * which is what page 5 was. And it has a ceiling, so the lines that
 * needed more than the ceiling simply did not reach the margin, which is
 * the void.
 *
 * The print does not stretch letters. It opens the word gaps, and
 * `mushafLayout` already has the band they may move inside and the exact
 * advance of the bundled space to compute them with — the Hafs pages have
 * justified this way since they were written. `natural` is what the line
 * is with no gap at all, so the gap that closes it is arithmetic rather
 * than a search, and the scaling that remains is the few per cent the
 * band could not take.
 *
 * It is a pure function of three numbers so that the one property that
 * matters can be asserted rather than hoped for: whatever comes in, the
 * line does not come out wider than the measure.
 */
export function fitPrintedLine(
  natural: number,
  gaps: number,
  rowEm: number,
  /**
   * A line the print leaves short — the one that closes a surah in an
   * edition whose tables say so. Its gaps open as any line's do, but the
   * letters are never stretched to reach the margin: a two-word line
   * drawn a quarter wider reads as a mistake, and centred it reads as
   * what it is. Squeezing a long line still happens.
   */
  closes = false,
): FittedLine {
  if (natural <= 0) {
    return { spaceEm: WORD_SPACE_EM, scaleX: 1, drawnEm: 0 };
  }
  const spaceEm =
    gaps > 0
      ? Math.min(
          // A closing line keeps the nominal gap and is centred; it is
          // only ever squeezed, never opened up, to meet the margin.
          closes ? WORD_SPACE_EM : WORD_SPACE_MAX_EM,
          Math.max(WORD_SPACE_MIN_EM, (rowEm - natural) / gaps),
        )
      : WORD_SPACE_EM;
  const justifiedEm = natural + spaceEm * gaps;
  const scaleX = Math.min(closes ? 1 : MAX_PRINTED_SCALE, rowEm / justifiedEm);
  return { spaceEm, scaleX, drawnEm: justifiedEm * scaleX };
}

/**
 * How far short of the measure a line has to fall before it is centred
 * rather than left hanging off the margin. Two per cent is under a
 * letter — below it the line looks flush and dragging it would be fussier
 * than leaving it.
 */
export const PRINTED_CENTRE_BELOW = 0.02;

/** Corrections attempted before the page settles for what it has. */
export const MAX_FIT_PASSES = 4;

/** A fit is good enough once it fills this much of the box without spilling. */
export const FIT_FLOOR = 0.93;

/**
 * Justification is the Hafs pages' own, not a second answer to the same
 * question.
 *
 * `mushafLayout.ts` solved this once, and the reasoning it carries was
 * paid for: the nominal space, the band a solved space may fall in, the
 * slack reserved out of the block so a flush line cannot lose its last
 * word to Android's single-line break, and above all `gapMetrics` — which
 * shrinks the space GLYPH for a tight line rather than asking the platform
 * for negative letter spacing, because that is where issue #6's missing
 * words came from. Importing it means a fix to any of that reaches both
 * renderers, and that the two pages are set to the same measure.
 */

/**
 * The row height of a printed page, as a multiple of the type size.
 *
 * This is the whole of the size decision: fifteen rows divide the box,
 * and the type is the row divided by this. It is deliberately ONE number
 * for the book — see the size comment in `PrintedPageBody` for why a
 * per-page size is the wrong shape of answer — so this is the only place
 * the printed muṣḥaf's type size can be tuned.
 *
 * It is `UNICODE_LINE_HEIGHT_EM` and not less because that is the leading
 * fully-vocalised Qur'anic Arabic needs: `typography.ts` warns that Amiri
 * clips below ≈2.1×, and the Warsh orthography leans on marks Hafs does
 * not use. Anything tighter buys width by cutting the marks off.
 */
export const PRINTED_LINE_HEIGHT_EM = UNICODE_LINE_HEIGHT_EM;

/**
 * The width of a typical line of the printed muṣḥaf, in ems of its own
 * type size — the horizontal half of the size decision.
 *
 * Sizing from the row height alone is right only while the box keeps the
 * print's proportions, and full screen does not: it gives the page more
 * height at the same width, which made the type grow until the lines were
 * wider than the measure and every one of them had to be squeezed back.
 * Page 50 full screen was that. So the size is the SMALLER of what the row
 * allows and what the measure allows, and the page is centred in whatever
 * height is left over — a muṣḥaf page has proportions, and a taller window
 * gives it margins, not bigger letters.
 *
 * The number is measured, not chosen: 1,146 lines were laid out on a real
 * device and their drawn widths recorded, a width model fitted to them
 * (chars, gaps and medallions; rms 1.2 em), and every one of the book's
 * 8,807 lines predicted from it. Sized against 18.2, 98.9% of them reach
 * the measure inside the word-space band, which is the flat top of that
 * curve — 17.5 and 19.0 are both worse, and either side of them worse
 * again. `docs/design/riwayat-plan.md` §7 records the sweep and what
 * the finished layout then measured over all 602 pages.
 */
export const PRINTED_TYPICAL_LINE_EM = 18.2;

/**
 * How far apart the rows may be set, as a multiple of the leading the type
 * actually needs — the height the page uses when it cannot use it for
 * bigger letters.
 *
 * Full screen on a phone wants about 1.23 to fill exactly. A little over
 * that so it fills rather than nearly fills, and not much over: past about
 * a third again, fifteen lines stop reading as a page and start reading as
 * a list. Whatever a very tall box still cannot use stays as margin, split
 * evenly, which is the honest end of it.
 */
export const MAX_PRINTED_LEADING = 1.3;

/**
 * Average advance per base character, in ems — the one guess in the size
 * prediction, and the one thing measurement can teach.
 *
 * It starts at a naskh-ish 0.42 and is corrected towards what the device's
 * own shaper actually produced, which folds in the real font, the real
 * kerning and the real justification without any of them being known here.
 */
let calibratedAdvanceEm = 0.42;
/** A line was measured: the estimate moves a third of the way to it. */
export const learnAdvance = (advance: number): void => {
  calibratedAdvanceEm = calibratedAdvanceEm * 0.7 + advance * 0.3;
};

/** Fitted font sizes, keyed by riwayah, page and the box it was fitted to. */
export const FIT_CACHE = new Map<string, number>();

/**
 * Combining marks: drawn, but they take no horizontal room.
 *
 * Written as escapes rather than as the marks themselves. An isolated
 * combining character in source pastes, diffs and greps unpredictably —
 * it attaches itself to whatever precedes it — and a range that quietly
 * lost an endpoint would surface only as pages that fit slightly wrong.
 *
 * U+064B–U+0652 the ḥarakāt, U+0653–U+065F the Qur’anic annotation
 * marks, U+0670 the dagger alif, U+06D6–U+06ED the waqf and sajdah
 * signs, and U+08D3–U+08FF the extended marks Warsh reaches for.
 */
const MARKS =
  /[\u064B-\u065F\u0670\u06D6-\u06ED\u08D3-\u08FF]/g;

/** Characters that actually advance the pen, for the size prediction. */
export function advancingLength(text: string): number {
  return text.replace(MARKS, '').length;
}

const squeeze = (text: string) => skeleton(text).replace(/\s+/g, '');

// "In the name of Allah": enough to tell it from "al-ḥamdu li-llāh", and
// short of al-Raḥmān, whose alif some spellings write and some do not.
const BASMALAH_SKELETON = squeeze('بسم الله');

/** Whether an ayah's text begins with the basmalah, however it is spelled. */
export function opensWithBasmalah(text: string | undefined): boolean {
  return !!text && squeeze(text).startsWith(BASMALAH_SKELETON);
}

export type UnicodePageBlock =
  | { kind: 'surah'; surah: number }
  | { kind: 'basmalah' }
  | { kind: 'text'; ayahs: Array<AyahRef & { text: string }> };

/**
 * What a page holds, in drawing order.
 *
 * Exported and pure so the page's structure can be asserted in a test
 * without rendering anything: the surah bands, the basmalahs that follow
 * them and the ayahs in between are the page, and getting one of them
 * wrong is a scripture bug, not a layout one.
 */
export function unicodePageBlocks(
  page: number,
  riwayah: RiwayahId,
): UnicodePageBlock[] {
  const text = loadRiwayahText(riwayah);
  if (!text) return [];
  const meta = pageMetaIn(page, riwayah);
  if (!meta) return [];

  // ── Walk this riwayah's OWN numbering ────────────────────────────────
  //
  // This used to step through the Ḥafṣ ayah index, converting the page's
  // bounds with `ayahIndexOf` and reading each ref back with
  // `ayahAtIndex`. Both are Ḥafṣ tables. For a riwayah that divides the
  // text differently they walk the wrong space: Warsh's al-Māʾidah has 122
  // ayahs and Ḥafṣ has 120, so the walk turned to al-Anʿām after 5:120 and
  // 5:121 and 5:122 were never emitted at all. About two dozen ayahs
  // across the muṣḥaf simply were not on any page, and nothing said so —
  // the page before was a little short and that was all a reader saw.
  const stop = meta.end ?? { surah: 114, ayah: Number.MAX_SAFE_INTEGER };
  const blocks: UnicodePageBlock[] = [];
  let run: Array<AyahRef & { text: string }> | null = null;

  for (
    let surah = meta.start.surah, ayah = meta.start.ayah;
    surah < stop.surah || (surah === stop.surah && ayah < stop.ayah);

  ) {
    if (ayah === 1) {
      run = null;
      blocks.push({ kind: 'surah', surah });
      // Al-Tawbah has no basmalah. Al-Fātiḥah has one in every reading,
      // but only some counts number it: where its first ayah IS the
      // basmalah (Ḥafṣ, Shuʿbah, Ibn Kathīr's two) drawing another above
      // it would print it twice; where the first ayah is "al-ḥamdu
      // li-llāh" (Warsh, Qālūn, Abū ʿAmr's two) the print sets it
      // unnumbered under the band like any other surah's. Every other
      // surah opens with it, unnumbered, under the band.
      if (surah !== 9 && (surah !== 1 || !opensWithBasmalah(text['1:1']))) {
        blocks.push({ kind: 'basmalah' });
      }
    }
    const body = text[`${surah}:${ayah}`];
    if (body) {
      if (!run) {
        run = [];
        blocks.push({ kind: 'text', ayahs: run });
      }
      run.push({ surah, ayah, text: body });
    }
    if (ayah >= ayahCountForRiwayah(riwayah, surah)) {
      surah += 1;
      ayah = 1;
      if (surah > 114) break;
    } else {
      ayah += 1;
    }
  }
  return blocks;
}

/** What a page costs to draw, in the units the size prediction works in. */
export type PageExtent = {
  /** Advancing characters in the page's ayah text. */
  chars: number;
  /** Bands and basmalahs, in units of one text line. */
  extraRows: number;
};

export function pageExtent(blocks: UnicodePageBlock[]): PageExtent {
  let chars = 0;
  let extraRows = 0;
  for (const block of blocks) {
    if (block.kind === 'surah') extraRows += BAND_ROWS;
    else if (block.kind === 'basmalah') extraRows += BASMALAH_ROWS;
    else {
      for (const a of block.ayahs) {
        // +4 for the ayah mark and the space that separates it from what
        // follows; it is small and it is on every ayah, so it is not noise.
        chars += advancingLength(a.text) + 4;
      }
    }
  }
  return { chars, extraRows };
}

/**
 * The font size at which a page should just fill its box.
 *
 * Lines grow with the size (a bigger face fits fewer characters per line)
 * and each line is itself that much taller, so height goes as the SQUARE
 * of the size. Written out:
 *
 *   height = (chars·adv·size/width + rows) · size · LINE
 *
 * which is a quadratic in `size`, and the positive root is the answer.
 * Solving it rather than iterating from a guess is what keeps the
 * correction pass below to one round, usually none.
 */
export function predictFontSize(
  extent: PageExtent,
  width: number,
  height: number,
  advanceEm: number = calibratedAdvanceEm,
): number {
  const { min, max } = fontBounds(width);
  if (extent.chars <= 0 || width <= 0 || height <= 0) return min;
  const a = (extent.chars * advanceEm * UNICODE_LINE_HEIGHT_EM) / width;
  const b = extent.extraRows * UNICODE_LINE_HEIGHT_EM;
  if (a <= 0) return max;
  const size = (-b + Math.sqrt(b * b + 4 * a * height)) / (2 * a);
  return Math.min(max, Math.max(min, size));
}

/**
 * Bounds on the fitted size.
 *
 * The floor stops a dense page from shrinking to something nobody can
 * read — better that it scrolls. The ceiling stops a short page from
 * being set at a size that would look like a mistake; the print enlarges
 * them, but not without limit. `width / 15.75` is the Madinah page's own
 * measure, so the ceiling is comfortably over what the fifteen-line pages
 * next door are set at.
 *
 * It was `width / 13`, and on the only two pages that still reflow it was
 * the binding constraint rather than the box: al-Fātiḥah and the opening
 * of al-Baqarah were set at the ceiling and left a third of the frame
 * empty under them, while every page from 3 on comes off the printed line
 * table and fills. `width / 8` lets those two grow until the BOX stops
 * them, which is what the print does with them too — pages 1 and 2 carry
 * seven and nine lines where the rest carry fifteen, and are set larger
 * to match. Nothing dense reaches the ceiling: the fit settles as soon as
 * it fills `FIT_FLOOR` of the box, so a full page never sees it.
 */
export function fontBounds(width: number): { min: number; max: number } {
  return { min: Math.max(9, width / 44), max: Math.max(12, width / 8) };
}

/** What a measurement says the advance really was, for the next page. */
export function impliedAdvanceEm(
  extent: PageExtent,
  width: number,
  size: number,
  measuredHeight: number,
): number | null {
  if (extent.chars <= 0 || size <= 0 || measuredHeight <= 0) return null;
  const rows = measuredHeight / (size * UNICODE_LINE_HEIGHT_EM);
  const textRows = rows - extent.extraRows;
  if (textRows <= 0) return null;
  const advance = (textRows * width) / (extent.chars * size);
  // A wild value means the assumptions did not hold on this page — a page
  // of two short surahs, say, where the last line of each is half empty.
  // Ignore it rather than let it poison every page after.
  return advance > 0.2 && advance < 1.2 ? advance : null;
}
