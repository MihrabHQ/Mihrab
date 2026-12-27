/**
 * What TodayCard is given, and the small drawings of its day bar.
 */
import type { ToggleSpot } from './tilawah/TilawahToggle';
import { type ReactNode } from 'react';
import { View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import type { TimingsMap } from '../../types/prayer';
import { type SkyInkColors } from './skyModel';
import { type WidePage } from './widePage';
import { type HomeTier } from './homeBudget';
import type { HeroNight } from './HeroNightChip';
import { styles } from './todayCardStyles';

/**
 * The day bar's step arrow: a stroked chevron, drawn rather than typed.
 *
 * It was the typographic ‹ › in a filled circle, which is two dated
 * idioms at once — a glyph whose weight and vertical placement belong to
 * a quotation mark, inside a button-shaped container the rest of this
 * screen stopped using in the redesign (redesign-plan P4: a control is
 * ink, not a box). This is the same 1.75pt round-capped stroke as the
 * check beside a prayer and the marks on the compass, with nothing behind
 * it and a generous hit slop instead.
 */
const CHEVRON_SIZE = 20;

export function Chevron({ back, color }: { back: boolean; color: string }) {
  return (
    <Svg width={CHEVRON_SIZE} height={CHEVRON_SIZE} viewBox="0 0 20 20">
      <Path
        d={back ? 'M12.25 4.25 L6.5 10 L12.25 15.75' : 'M7.75 4.25 L13.5 10 L7.75 15.75'}
        stroke={color}
        strokeWidth={1.75}
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
    </Svg>
  );
}

/**
 * A door's room on the day bar with no door in it: the glyphs' 20 dp in
 * the steps' padding. It stands opposite a lone door (the calendar, or
 * the switch to Minimal) so the day between them sits in the middle.
 */
export function DayBarSlot() {
  return (
    <View style={styles.dayStep} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      <View style={styles.dayStepGlyph} />
    </View>
  );
}

/**
 * The month's glyph: a calendar's leaf — two rings, a frame, a rule — in
 * the chevrons' stroke, so the three controls on the bar read as one set.
 */
export function MonthGlyph({ color }: { color: string }) {
  return (
    <Svg width={20} height={20} viewBox="0 0 20 20" accessibilityElementsHidden importantForAccessibility="no">
      <Path
        d="M4 5.5h12a1.5 1.5 0 0 1 1.5 1.5v8A1.5 1.5 0 0 1 16 16.5H4A1.5 1.5 0 0 1 2.5 15V7A1.5 1.5 0 0 1 4 5.5zM2.5 9.5h15M7 3.5v3.5M13 3.5v3.5"
        stroke={color}
        strokeWidth={1.6}
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
    </Svg>
  );
}

export type TodayCardProps = {
  /** Today first, then the next six days. */
  week: TimingsMap[];
  /**
   * The days before today, nearest first — `past[0]` is yesterday — as
   * far back as the cache reaches. The table turns back through these
   * (a prayer missed on the day is logged where it happened, not on a
   * strip that only looked forward); the hero, the countdown and the
   * alerts never read them.
   */
  past?: TimingsMap[];
  /**
   * Today's times UNFILTERED — with Sunrise whatever the rows setting
   * says — for the sky, which needs the sunrise to know where dawn ends.
   * The rows themselves come from `week`, which carries only what is
   * drawn. Optional; the sky falls back to `week[0]`.
   */
  skyTimings?: TimingsMap;
  /** The reader's coordinates, for the moon's tilt — see skyFrame. */
  latitude?: number;
  longitude?: number;
  /**
   * The clock the days are written on — a zone, or absent for the phone's
   * (`DEVICE_CLOCK`). A saved place in another zone shows its own clock's
   * times, and every instant here is read on it.
   */
  dayClock?: string;
  nextInfo: { name: string; at: Date } | null;
  /** Changing this returns the strip to today (e.g. the user moved city). */
  resetKey: string;
  /** "Today", "Tomorrow", "Yesterday", else the weekday — for a11y. */
  getDayLabel: (dayOffset: number) => string;
  getDayDate: (dayOffset: number) => string;
  getHijriDate?: (dayOffset: number) => string;
  /** The weekday's name, whatever day it is — the line over the table. */
  getWeekday: (dayOffset: number) => string;
  onOpenMonth?: () => void;
  /**
   * Qibla bearing in degrees from true north, or null when there is no
   * fix yet. Passed in rather than computed here because this card is
   * presentational and the coordinates live in settings.
   */
  qiblaBearing?: number | null;
  /** Opens the compass screen from the hero chip. */
  onOpenQibla?: () => void;
  /**
   * Opens Settings → About → Help Mihrab from the chip above the
   * countdown. Phone hero only (it rides in the full-bleed top row's
   * props); absent, there is no chip.
   */
  onHelpMihrab?: () => void;
  /** Turns Today to its Tilawah side, from the headphones on the hero, whose place it is told. Absent (the setting), there are none. */
  onTilawah?: (spot: ToggleSpot | null) => void;
  /**
   * Opens Settings, from the cog at the trailing end of the phone hero's
   * top row. The dashboard and the Mac carry it in their header instead.
   */
  onOpenSettings?: () => void;
  /**
   * The phone layout: the hero runs to the top edge of the screen, under
   * the status bar, and carries the location chip and the Qibla chip in
   * its top row — the screen's own header is hidden. The day strip and
   * the rows sit on the page beneath it, not in a card.
   */
  fullBleed?: boolean;
  /**
   * Something is drawn above the hero — a permission banner (HomeScreen).
   * The hero is then not under the status bar: it neither pads for it nor
   * paints its glyphs, and the notice above does both.
   */
  bannerAbove?: boolean;
  /**
   * A tablet held upright (see `HOME_ROOMY_MIN_HEIGHT`): full-bleed, but
   * the hero does NOT grow into the page's slack.
   *
   * On a phone the hero takes whatever the table leaves, because that is
   * a few dozen points and the alternative is a band of nothing under the
   * rows. Here the slack is most of the screen: the same rule gave the
   * sky six hundred points of empty middle, sank the countdown to the
   * waist of the page, and left the hero's white status-bar ink over the
   * cream margin beside the column, where it cannot be read. So the hero
   * takes a measured height, keeps its corners, stays clear of the status
   * bar, and the column centres itself in the page instead.
   */
  roomy?: boolean;
  /**
   * The wide page (`widePage.ts`): the sky a panel the width of the page
   * and the times a card under it, with `sides` — the page's columns of
   * cards — beside the times, and `under`, those that follow the times in
   * their own column. The sky takes the height the window leaves
   * (`page.room`), or stands beside the times in a low window.
   */
  wide?: { page: WidePage; sides: ReactNode; under: ReactNode };
  /**
   * The page's size — roomy, comfortable or compact — picked by the
   * budget (homeBudget.ts) for every segment at once. Comfortable where
   * nobody budgets (the dashboard, the book, a roomy tablet).
   */
  tier?: HomeTier;
  /** The Mālikī tags under the names, not beside them: see HomeScreen. */
  daruriBelow?: boolean;
  /** A row's tag did not fit beside its name. */
  onDaruriWrap?: () => void;
  /**
   * The hero's height, given — a foldable standing in tabletop posture,
   * where the hero fills the upright half down to the hinge and the table
   * lies on the flat one (HomeScreen). Absent, the hero sizes itself.
   */
  heroHeight?: number;
  /**
   * A wide Android screen (a foldable open): the card runs the screen's
   * full width so the sky reaches both edges, and the hero's content and
   * the table keep to the phone's measure in the middle — this much in
   * from each side. Zero everywhere else.
   */
  sideInset?: number;
  /** The location chip for the hero's top row, drawn in the sky's ink. */
  renderLocation?: (ink: SkyInkColors, column?: boolean) => ReactNode;
  /**
   * Minimal (settings.minimalUi), on the phone: the hero is the whole
   * card — no chips, no day bar, no rows, no month link — and a drag up on it
   * opens the day's times (`onOpenTimes`). `footer` is its last line.
   */
  minimal?: boolean;
  footer?: string;
  /** Minimal: the tab bar's inset, which the sky runs on under. */
  footInset?: number;
  /** Minimal: the place, named in the times sheet, and where a tap on it goes. */
  placeLabel?: string;
  onOpenPlace?: () => void;
  /** Minimal: whose times these are, said once under the sheet's rows. */
  timesSource?: string;
  /** Minimal: the footer takes a tap (a Ramadan question is on it). */
  onFooterPress?: () => void;
  /** Minimal, in Ramadan: "Iftar" / "Imsak" before the prayer's name (HeroToday). */
  captionLead?: Readonly<Record<string, string | undefined>>;
  /** An odd night of the last ten: the hero's chip (HeroNightChip). The full page only. */
  heroNight?: HeroNight | null;
  /**
   * Ramadan, with Suhoor ending before Fajr: that moment, epoch ms. While
   * it is ahead and Fajr is what the hero would count to, the hero counts
   * to it instead (`ramadan/minimalRamadan.ts`).
   */
  suhoorEndsAt?: number;
  /**
   * The wait for the iqamah that is on now (`prayer/useIqamahWait.ts`):
   * from a prayer's adhan to its iqamah the hero counts to the iqamah,
   * named ("Dhuhr iqamah"), then on to the next prayer. Not over a row
   * the reader aimed at.
   */
  iqamahWait?: { at: number; label: string } | null;
  /** Minimal: rows under today's times in the sheet (Ramadan's); given the sheet's close. */
  timesSheetExtra?: (close: () => void) => ReactNode;
};
