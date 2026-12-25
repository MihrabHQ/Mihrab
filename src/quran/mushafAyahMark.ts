/**
 * The mark at the end of an ayah, as each script's font writes it.
 */
import { Platform } from 'react-native';
import { FONTS } from '../theme/typography';
import { easternNumerals } from './pages';

/** The ayah-end mark; the digits that follow it are drawn inside it. */
const END_OF_AYAH = '\u06DD';

/** No-break space — keeps an ayah and its number on the same line. */
export const NBSP = '\u00A0';

/**
 * The medallion and its number, as one run of text.
 *
 * THE LEADING NO-BREAK SPACE IS LOAD-BEARING — it is not decoration and
 * it is not the gap before the mark.
 *
 * The number is drawn inside the rosette by a `rlig` lookup in
 * AmiriQuran: U+06DD followed by Arabic-Indic digits shapes to the
 * rosette plus a small digit of zero advance, positioned within it. That
 * is one shaping run's work. A nested `Text` that changes the FONT is a
 * metric span, and Android opens a new shaping run at one — and a run
 * that OPENS on U+06DD does not get the lookup. The rosette then came out
 * empty with a full-size digit sitting beside it, which is issue #16.
 *
 * Verified on an emulator, both directions: moving this space inside the
 * span fixed it, and the same span with only a colour — no font change,
 * so no new run — was never broken to begin with. The printed body has
 * always had the space inside, which is why pages 3 and up were right
 * while pages 1 and 2 were not.
 *
 * So: whatever else changes here, this string must not begin with the
 * medallion. `riwayahUnicodePage.test.ts` holds that.
 */
export function ayahMarkText(ayah: number): string {
  // 0 is a medallion with no number in it — the IndoPak print's basmalah
  // of al-Fātiḥah, which it sets unnumbered.
  return `${NBSP}${END_OF_AYAH}${ayah > 0 ? easternNumerals(ayah) : ''}`;
}

/**
 * THE MEDALLION ON ANDROID IS ONE GLYPH, NOT A SHAPED PAIR — issue #16.
 *
 * Everything above is about keeping Android's shaper happy, and on a stock
 * phone it is. On a Huawei nova running EMUI 14 — its own font engine, Bold
 * text on — it was not, with the 2.14.1 fix in place: an empty rosette and
 * the number beside it. Nothing an app sets reaches below an OEM's font
 * engine, so the medallion stops depending on shaping at all.
 *
 * `MihrabMedallion.ttf` (scripts/gen-medallion-font.py) holds one finished
 * glyph per ayah number, 1 to 286: AmiriQuran's own rosette with the
 * font's own small digits placed inside it, mapped at U+E000 + n in the
 * Private Use Area. Drawing one is a cmap lookup — no ligature, no
 * positioning, nothing for an engine to get wrong — and no system font
 * has a glyph there to substitute. The advance is the rosette's, so a line
 * measures and justifies exactly as it did.
 *
 * Android only. CoreText and Chromium shape the pair correctly, and the
 * shaped text is what those platforms have always drawn.
 */
export const MEDALLION_FONT = 'MihrabMedallion';

const MEDALLION_PUA = 0xe000;

const MEDALLION_MAX = 286;

export function ayahMark(
  ayah: number,
  os: string = Platform.OS,
): { text: string; fontFamily: string } {
  if (os === 'android' && ayah >= 1 && ayah <= MEDALLION_MAX) {
    return {
      // The no-break space is in the medallion font too, at AmiriQuran's
      // width, so the gap before the mark is unchanged.
      text: `${NBSP}${String.fromCharCode(MEDALLION_PUA + ayah)}`,
      fontFamily: MEDALLION_FONT,
    };
  }
  return { text: ayahMarkText(ayah), fontFamily: FONTS.arabicQuran };
}

/**
 * A printed ayah-end mark, ready to draw in the page's own face — every one
 * of them shaped right to left.
 *
 * The face builds its marks in GSUB: U+06DD and the digits after it become
 * one numbered medallion, a stop sign or rukūʿ ʿayn after the digits is set
 * on it, and the disputed end (al-Fātiḥah's printed 6) is a digit with the
 * U+08E2 sign over it. It builds them when the run is shaped right to left.
 * But U+06DD and the Arabic-Indic digits are Arabic Numbers in the bidi
 * algorithm, a run the platform lays out — and shapes — LEFT to right.
 *
 * Newer shapers build the medallion either way. HarfBuzz 2.3 and 2.6, the
 * ones Android 10, 11 and 12 ship, do not once a sign follows the number:
 * shaped left to right they leave a bare medallion, the digits beside it and
 * the sign floating, which is what an Android 12 phone drew at al-Baqarah 7
 * and 8. Over the 1,137 distinct marks of the IndoPak book, 871 came out
 * that way left to right, and none right to left (`tools/indopak`'s
 * research, 25 Oct 2026: every mark shaped with HarfBuzz 2.3, 2.6, 3.1 and
 * 10.2 in both directions). CoreText draws all 1,137 the same either way.
 *
 * So every mark goes in an RLO … PDF pair: the run is right to left on every
 * platform, as the publisher's own file already writes the disputed end.
 * Both controls are default-ignorable and draw nothing.
 */
export function printedMarkText(mark: string): string {
  return /^[\u06DD\u0660-\u0669]/.test(mark) ? `\u202E${mark}\u202C` : mark;
}
