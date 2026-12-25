/**
 * Today's budget: which size the page is drawn at, decided before layout.
 *
 * The page is six segments in one column, and the column is the viewport
 * (docs/archive/home-layout-plan.md). Every segment has three sizes — roomy,
 * comfortable, compact — and the page picks ONE tier for all of them by
 * arithmetic from what it already knows: the viewport, the status bar,
 * the text size, the number of rows, what is under the table. Not by
 * laying out and measuring: a page that tries a size, sees it does not
 * fit and tries a smaller one draws the wrong page for a frame, every
 * time it opens.
 *
 * The numbers here are the styles' numbers (`homeBudget.test.ts` pins
 * each to the style it mirrors), at a text size of 1.0; the text parts
 * scale with the size the texts themselves cap at. They do not have to be
 * exact to the point — a tier is picked when its sum fits with the slack
 * below — but they have to move when the styles move, which the test is
 * for.
 */
import { PixelRatio } from 'react-native';
import { SPACING } from '../../theme/tokens';
import { TABULAR_MAX_FONT_SCALE, TITLE_BAND_MAX_FONT_SCALE } from '../../theme/textScale';
import { TYPE } from '../../theme/typography';
import { HOME_ROW_PADDING_V } from './tokens';

export type HomeTier = 'roomy' | 'comfortable' | 'compact';

/** The tiers from the largest down: the first that fits is the page's. */
export const HOME_TIERS: readonly HomeTier[] = ['roomy', 'comfortable', 'compact'];

export type HomeBudgetInput = {
  /** The height the page has: the screen's root view, above the tab bar. */
  viewport: number;
  /** The status bar, which the hero clears on a full-bleed page. */
  topInset: number;
  /** The system's text size (`PixelRatio.getFontScale()`), 1.0 = default. */
  fontScale: number;
  /** Rows on today's table — six with Sunrise; more with the extra times. */
  rows: number;
  /**
   * Strips of optional times (Sunrise, the night marks): `groupDayRows`.
   * Each is a thin line; a strip of three counts twice, for the second
   * line it usually takes.
   */
  stripRows: number;
  /**
   * Rows carrying a second line: the Mālikī tag, where it does not fit
   * beside the name and sits under it (a narrow phone, a large text
   * size). Zero while the tags are on the rows' own lines.
   */
  sublineRows: number;
  /** Whatever else is on the page at its own height: a banner, Ramadan. */
  extra: number;
};

/* ── The hero ─────────────────────────────────────────────────────────── */

/** The room the sun and the moon move in, at the least (HeroToday.heroScene).
 *  Compact stays over HeroSky's SKY_CRAMPED_BELOW, so the sun and the moon
 *  are drawn on every tier; a hero without its sky is not the hero. */
export const HERO_SCENE_MIN: Record<HomeTier, number> = { roomy: 64, comfortable: 64, compact: 44 };
/** The countdown's figures (HeroToday.heroCountdown). */
export const HERO_COUNTDOWN_SIZE: Record<HomeTier, number> = { roomy: 60, comfortable: 60, compact: 52 };
/** The hero's seconds (HeroToday.heroSeconds). */
export const HERO_SECONDS_SIZE: Record<HomeTier, number> = { roomy: 24, comfortable: 24, compact: 22 };
/** Under the rail's labels, before the day bar (TodayCard.heroWrap). */
export const HERO_FOOT_PAD: Record<HomeTier, number> = { roomy: SPACING.lg, comfortable: SPACING.lg, compact: SPACING.md };
/** At and past this text size the Help Mihrab heart is not on the hero. */
export const HELP_CHIP_MAX_FONT_SCALE = 1.3;
/** Past this the sky stops taking the slack first (docs §4.5). */
export const HERO_SCENE_CEILING = 160;

/* ── The table ────────────────────────────────────────────────────────── */

/** A row's vertical padding (PrayerRow.row / rowRoomy / rowCompact). */
export const ROW_PAD: Record<HomeTier, number> = {
  roomy: HOME_ROW_PADDING_V + 2,
  comfortable: HOME_ROW_PADDING_V,
  compact: SPACING.sm,
};
/** A strip of optional times: its padding, and its line (footnote). */
export const STRIP_PAD: Record<HomeTier, number> = { roomy: 8, comfortable: 6, compact: 4 };
const STRIP_LINE = Math.round(TYPE.footnote.fontSize * 1.172);
/** The Mālikī tag under a name (PrayerRow.daruriBelow: caption + 2). */
const ROW_SUBLINE = TYPE.caption.lineHeight + 2;
/** A row's name line (TYPE.title3). */
const ROW_LINE = TYPE.title3.lineHeight;

/* ── The day bar ──────────────────────────────────────────────────────── */

/** Two lines: weekday + date, and the Hijri date (TodayCard.dayBar / dayHijri). */
const DAY_BAR_TEXT: Record<HomeTier, number> = {
  roomy: TYPE.callout.lineHeight + TYPE.caption.lineHeight + 2,
  comfortable: TYPE.callout.lineHeight + TYPE.caption.lineHeight + 2,
  compact: TYPE.callout.lineHeight + TYPE.caption.lineHeight,
};
/** Its air (TodayCard.dayBar / dayBarCompact). */
const DAY_BAR_PAD: Record<HomeTier, number> = {
  roomy: SPACING.md + SPACING.sm,
  comfortable: SPACING.md + SPACING.sm,
  compact: SPACING.sm + SPACING.xs,
};

/* ── Under the table ──────────────────────────────────────────────────── */

/** The Quran door (ResumeDoors.door / doorDense): two lines, or the dense one. */
const QURAN_TEXT: Record<HomeTier, number> = {
  roomy: TYPE.callout.lineHeight + TYPE.caption.lineHeight + 1,
  comfortable: TYPE.callout.lineHeight + TYPE.caption.lineHeight + 1,
  compact: TYPE.footnote.lineHeight,
};
const QURAN_PAD: Record<HomeTier, number> = { roomy: SPACING.md, comfortable: SPACING.md, compact: SPACING.sm + 2 };
/**
 * Between the table and the door: nothing since 2026-11-26 (the door's
 * hairline sits under the last row's own padding — HomeScreen's
 * `belowHeroFlush`). It was: between the table and the door, and under the door — the page's own
 * foot (HomeScreen's scroll padding on a budgeted page reads this). The
 * page padded its foot by 24 whatever the tier while the sum counted 12
 * or 8: a page the budget called fitting was 12 to 16 dp too tall, and
 * scrolled by that for nothing.
 */
export const BELOW_GAP: Record<HomeTier, number> = { roomy: 0, comfortable: 0, compact: 0 };
/**
 * Under the door: nothing. The door pads its own text top and bottom
 * (`QURAN_PAD`), and a foot gap on top of that put twice the space under
 * its words as over them, above the tab bar — space the hero had a use for.
 */
export const FOOT_GAP: Record<HomeTier, number> = { roomy: 0, comfortable: 0, compact: 0 };

/* ── Ramadan's rows ───────────────────────────────────────────────────── */

/**
 * The rows Ramadan adds under the Quran door on the phone's page, at their
 * own heights, for `extra`. They were not in the budget at all: the page
 * was sized as if they were not there, so on a small phone or a large text
 * size the hero kept its comfortable size and the Suhoor row went under
 * the fold. Counted, the page drops a tier — the hero's scene, the
 * countdown and the rows' padding all give — before anything scrolls.
 *
 *  - `question`: "Has Ramadan been announced?" / "Eid, or the 30th day?",
 *    and the offer of the odd-nights reminder — one line, 44 at least;
 *  - `countdown`: Suhoor / Iftar — a name and a line under it;
 *  - `night`: an odd night — on this page it is the countdown's own row
 *    under another name, so it adds nothing; alone, a name and a line.
 */
export type RamadanRowsShown = { question: number; countdown: boolean; night: boolean };

const RAMADAN_ROW_PAD = SPACING.md * 2;
const NAME_LINE = TYPE.callout.lineHeight;
const SECOND_LINE = TYPE.caption.lineHeight + 1;

export function ramadanRowsHeight(shown: RamadanRowsShown, fontScale: number): number {
  const scale = Math.max(fontScale, 1);
  const question = Math.max(44, RAMADAN_ROW_PAD + NAME_LINE * scale);
  const countdown = RAMADAN_ROW_PAD + (NAME_LINE + SECOND_LINE) * scale;
  return Math.round(
    shown.question * question + (shown.countdown || shown.night ? countdown : 0),
  );
}

/* ── The sum ──────────────────────────────────────────────────────────── */

/** The hero's parts that are text, which scale, and those that are not. */
const HERO_FIXED =
  SPACING.md + // top padding under the status bar (TodayCard.heroTop)
  40 + // the top row: the location chip's height
  SPACING.md + // its margin below
  SPACING.md + // rail: margin above
  2 + // the rail's thread
  SPACING.sm + 2; // the labels' margin
const HERO_TEXT = TYPE.footnote.lineHeight + TYPE.label.lineHeight; // eyebrow, rail labels
/** The figures' line, over its size: ascent and descent the font adds. */
const COUNTDOWN_LINE = 1.25;

export type HomeSegmentHeights = {
  hero: number;
  dayBar: number;
  table: number;
  below: number;
  total: number;
};

const cap = (scale: number, max: number) => Math.min(Math.max(scale, 1), max);

/** Each segment's height at a tier, and their sum with the status bar. */
export function homeSegmentHeights(tier: HomeTier, input: HomeBudgetInput): HomeSegmentHeights {
  const tabular = cap(input.fontScale, TABULAR_MAX_FONT_SCALE);
  const band = cap(input.fontScale, TITLE_BAND_MAX_FONT_SCALE);
  const hero =
    HERO_FIXED +
    HERO_SCENE_MIN[tier] +
    HERO_FOOT_PAD[tier] +
    HERO_TEXT * tabular +
    Math.round(HERO_COUNTDOWN_SIZE[tier] * COUNTDOWN_LINE) * tabular;
  const dayBar = DAY_BAR_PAD[tier] + DAY_BAR_TEXT[tier] * band;
  // Every row that has a tag under its name is a line taller, in every
  // tier: compact no longer folds them onto the current row.
  const sublines = input.sublineRows;
  const table =
    input.rows * (ROW_PAD[tier] * 2 + ROW_LINE * tabular) +
    input.stripRows * (STRIP_PAD[tier] * 2 + STRIP_LINE * tabular) +
    sublines * ROW_SUBLINE * tabular;
  const below =
    BELOW_GAP[tier] +
    QURAN_PAD[tier] * 2 +
    QURAN_TEXT[tier] * tabular +
    FOOT_GAP[tier] +
    input.extra;
  const total = input.topInset + hero + dayBar + table + below;
  return { hero, dayBar, table, below, total };
}

/**
 * The slack a tier needs under its sum before it is chosen: a few points
 * for rounding and a hairline here and there. Roomy also needs the sky to
 * have something to grow into, or it is comfortable with wider rows and
 * no more sky — docs §4.5 gives the sky the first 160 dp.
 */
const TIER_SLACK: Record<HomeTier, number> = { roomy: HERO_SCENE_CEILING, comfortable: 4, compact: 4 };

/** The largest tier whose page fits the viewport; compact when none does. */
export function pickHomeTier(input: HomeBudgetInput): HomeTier {
  for (const tier of HOME_TIERS) {
    if (homeSegmentHeights(tier, input).total + TIER_SLACK[tier] <= input.viewport) return tier;
  }
  return 'compact';
}

/** The system's text size, for the budget — 1 where nobody can say. */
export function currentFontScale(): number {
  const s = PixelRatio.getFontScale();
  return Number.isFinite(s) && s > 0 ? s : 1;
}
