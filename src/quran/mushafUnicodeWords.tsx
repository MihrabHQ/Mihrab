/**
 * What a page set as text is given, and its words in their colours.
 */
import { shapedRuns, type WarshTajweedWord } from './tajweed/warshTajweed';
import { tajweedInk } from './tajweed/rules';
import { Platform, StyleSheet, Text } from 'react-native';
import { type AyahEndInk, type AyahTint } from './ayahMarks';
import { type RiwayahId } from './riwayat';
import type { AyahRef } from './MushafTextPage';

export type MushafUnicodePageProps = {
  page: number;
  riwayah: RiwayahId;
  /** Width of the page's text block in dp. */
  width: number;
  /** Height the page should fill. It may exceed it; the column scrolls. */
  height: number;
  colors: {
    text: string;
    accent: string;
    heading: string;
    selection: string;
    muted: string;
  };
  selected?: AyahRef | null;
  /** Ayah currently being recited — highlighted while audio plays. */
  playing?: AyahRef | null;
  /**
   * Bookmarks and khatmah marks, as a colour per ayah (`ayahMarks.ts`).
   * Absent falls back to tinting `selected ?? playing` in the page's own
   * neutral selection wash, which is all this renderer showed before.
   */
  tint?: AyahTint;
  /** The reading marker's ink on an ayah's medallion (`ayahMarks.ts`, #41). */
  endInk?: AyahEndInk;
  onAyahPress?: (ref: AyahRef) => void;
  onAyahLongPress?: (ref: AyahRef) => void;
  /**
   * The box is the whole page and nothing scrolls it: the printed rows
   * are pulled so the first row's ink starts at the top and the last
   * row's ends at the bottom, rather than at the font's metrics — see
   * `fitPrintedRows`. Off where the column scrolls.
   */
  tight?: boolean;
  /**
   * The surah the page opens with has its name drawn already, in the arch of
   * an opening plate (`mushafOpeningPlate`): its band is left out here, and
   * `height` is what the rows under the arch have.
   */
  headless?: boolean;
};

/**
 * Android justified its first line only below API 26, so a page there was
 * one justified line above fourteen ragged ones — worse than not
 * justifying at all. Above it, and on iOS, `justify` is honoured.
 */
export const TEXT_ALIGN: 'justify' | 'right' =
  Platform.OS === 'android' && Number(Platform.Version) < 26
    ? 'right'
    : 'justify';

/** The words of one āyah with their tajwīd runs, or null for plain ink. */
export type WarshTajweedLookup = (surah: number, ayah: number) => WarshTajweedWord[] | null;

export const NO_TAJWEED: WarshTajweedLookup = () => null;

/**
 * Whether a printed page is drawn in colour right now: the colours are on
 * AND every ayah on it has its runs (#159 — see `PrintedPageBody`).
 */
export function pageIsColoured(
  tajweed: WarshTajweedLookup,
  rows: ReadonlyArray<{ ayahs: ReadonlyArray<{ surah: number; ayah: number }> }>,
): boolean {
  return (
    tajweed !== NO_TAJWEED &&
    rows.every(row => row.ayahs.every(part => tajweed(part.surah, part.ayah) != null))
  );
}

/** A word drawn in its tajwīd runs — nested Text, so it stays one shaped word. */
export function WordRuns({ word, darkPage }: { word: WarshTajweedWord; darkPage: boolean }) {
  return (
    <>
      {shapedRuns(word.runs).map((run, i) =>
        run.rule ? (
          <Text key={i} style={{ color: tajweedInk(run.rule, darkPage) }}>
            {run.text}
          </Text>
        ) : (
          run.text
        ),
      )}
    </>
  );
}

export const styles = StyleSheet.create({
  printedBox: {
    position: 'absolute',
    top: 0,
  },
  printedLine: {
    // Anchored to the right, which is where an Arabic line begins, and
    // scaled about that same edge so the text lands on the margin. Its
    // width is set per platform — see the line's `onLayout`.
    position: 'absolute',
    top: 0,
    right: 0,
    textAlign: 'right',
    transformOrigin: 'right center',
  },
  body: {
    // ALWAYS rtl — never I18nManager.isRTL. That flag follows the UI
    // language, and the muṣḥaf is right-to-left in every locale.
    writingDirection: 'rtl',
    includeFontPadding: false,
  },
});
