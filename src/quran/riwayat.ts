/**
 * Which reading tradition the muṣḥaf is drawn in.
 *
 * ── A TABLE, NOT AN `if (warsh)` ──────────────────────────────────────
 *
 * Sweden was the only regional prayer-times source until Morocco arrived,
 * and the `if (isCoordinateInSweden(...))` that had been honest for a year
 * became a liability in an afternoon — every call site hardcoded the same
 * country and would have needed editing in step for the next one
 * (`settings/regionalProviders.ts`). The same shape is waiting here: QUL
 * publishes QPC fonts for Warsh, Qālūn, al-Dūrī, al-Sūsī and Shuʿbah, and
 * the only reason four of them are not in this table today is that nobody
 * has published their TEXT. When one appears it should be a row here and a
 * data file, not a search for every place that assumed two riwayat.
 *
 * ── WHY `available` IS COMPUTED, NOT DECLARED ─────────────────────────
 *
 * A riwayah's data is a separate artefact with its own provenance, and
 * Mihrab does not ship it — nobody publishes a Warsh text under terms the
 * app could redistribute under, so the reader obtains it from whoever
 * does (`riwayahStore.ts`, `docs/design/riwayat-plan.md` §0). The table
 * therefore describes what the app knows how to DRAW; what this device
 * actually HAS is a question for `riwayahData.ts`, and it can change
 * while the app is running.
 *
 * That is why there is no `totalPages` here either. A muṣḥaf's page count
 * is a fact about the print that arrives WITH the data — inheriting the
 * Madinah Hafs 604 and hoping is exactly how a second riwayah would
 * silently mis-paginate — so it is derived from the pagination itself
 * (`totalPagesForRiwayah`) and never declared.
 */
import { FONTS } from '../theme/typography';
import type { RiwayahPageTable } from './riwayahData';
import { loadRiwayahPages, loadedRiwayahFontFamily } from './riwayahData';
import { INDOPAK_TEXT, indopakUrls } from './indopakSource';
import { OTTOMAN_FONT, ottomanTextUrls } from './ottomanSource';
import { RIWAYAH_FONTS, type RiwayahFontFile } from './riwayahFonts';

/**
 * Where a riwayah's muṣḥaf can be obtained, and by whom it is published.
 *
 * Shown to the reader, not just recorded: someone about to put scripture
 * on their device is entitled to know whose edition it is and what the
 * publisher says about using it, and "the app got it from somewhere" is
 * not an answer.
 */
export type RiwayahSource = {
  /** Who publishes the dataset. */
  publisher: string;
  /** The page a reader goes to in order to get it. */
  page: string;
  /**
   * A direct link, when the publisher offers a stable one.
   *
   * Present means the app can simply fetch the muṣḥaf and the screen
   * offers a button. Absent means the publisher generates its download
   * URLs per request — QUL does — so there is nothing honest to hardcode,
   * and a URL guessed from a rendered page is one that breaks silently
   * later; the screen then asks for a link or a file instead.
   */
  direct?: string;
  /** Whom the publisher credits upstream. */
  credits: string;
};

/**
 * A row of the table: a muṣḥaf the app can draw.
 *
 * ── A RIWAYAH IS A READING; A ROW IS A PRINT ──────────────────────────
 *
 * The id names what the reader picks, and until IndoPak every pick was a
 * different READING — Warsh's text is not Ḥafṣ's. IndoPak is not: it is
 * the Ḥafṣ reading set in the Indo-Pakistani script on the Taj Company's
 * 610 pages. The same ayahs, the same recitations, the same tajwīd; a
 * different book. So every row now says which reading it carries
 * (`reading`) beside which print it is, and code that cares about the
 * TEXT — audio, tajwīd, translations — asks the reading, while code that
 * cares about the PAGE asks the id.
 */
export type RiwayahId =
  | 'hafs'
  | 'warsh'
  | 'qalun'
  | 'shubah'
  | 'duri'
  | 'susi'
  | 'bazzi'
  | 'qunbul'
  | 'indopak'
  | 'ottoman';

/** The transmissions whose text differs; what audio and tajwīd ask. */
export type Reading =
  | 'hafs'
  | 'warsh'
  | 'qalun'
  | 'shubah'
  | 'duri'
  | 'susi'
  | 'bazzi'
  | 'qunbul';

/** The one every install has, and the one every default points at. */
export const DEFAULT_RIWAYAH: RiwayahId = 'hafs';

/**
 * How the type of a printed (`unicode-lines`) page is sized — see
 * `MushafUnicodePage`, where the Warsh figures were measured.
 */
export type PrintedTypeMetrics = {
  /**
   * The width of a typical full line in ems of its own type size; the
   * horizontal half of the size decision. Fitted on a device, never chosen.
   */
  typicalLineEm: number;
  /** Row height as a multiple of the type size: the leading the marks need. */
  lineHeightEm: number;
  /**
   * The face's vertical metrics, in ems — what the platform lays a row
   * out with. Absent means Amiri Quran's (`MushafUnicodePage`), which is
   * right for every print set in the fallback face and wrong for one set
   * in its own.
   */
  ascentEm?: number;
  descentEm?: number;
};

export type RiwayahDefinition = {
  id: RiwayahId;
  /** Which reading's text this is — `hafs` for IndoPak. */
  reading: Reading;
  /** i18n key for the display name. */
  nameKey: string;
  /** Arabic name — what the toggle actually shows. */
  arabic: string;
  /**
   * How a page is drawn.
   *
   * `glyph` is the Hafs pipeline: one downloaded font per page, private-use
   * codepoints, hand-justified from advance tables — exact printed lines
   * at the cost of ~188 MB.
   *
   * `unicode` is ordinary text in one bundled font. Exact text and exact
   * page boundaries; the LINES fall where the platform puts them, because
   * no open Warsh dataset carries line assignments — or, where a line
   * table exists (`mushafPrintedLines`), ayahs split by ratio. See the plan.
   *
   * `unicode-lines` is Unicode text whose dataset says which words are on
   * which line: the print's own lines, exactly, in a font that arrives
   * with the text. IndoPak.
   */
  render: 'glyph' | 'unicode' | 'unicode-lines';
  /**
   * Type metrics for a print drawn in the fallback face (Amiri Quran);
   * absent means Warsh's. A print set in its own face takes the metrics
   * from that face instead (`font.metrics`).
   */
  printed?: PrintedTypeMetrics;
  /** Where a `unicode` riwayah's data comes from; Hafs is in the build. */
  source?: RiwayahSource;
  /**
   * The publisher's own face for this print, fetched beside the text and
   * registered from the device — see `riwayahFonts.ts`.
   *
   * An improvement, not a requirement: until it is on the device (and on
   * a build that cannot register fonts at all) the page is drawn in the
   * bundled AmiriQuran, a Qur'anic face that shapes the marks correctly,
   * so the text is right before its own face arrives. Naming a family the
   * build does not carry would not be: Android silently substitutes
   * whatever it likes and iOS logs "Unrecognized font family" on every
   * page.
   */
  font?: RiwayahFontFile;
  /**
   * The font arrives WITH the dataset and is registered from the device.
   *
   * A row with this set never draws in the fallback face: the text leans
   * on marks the fallback cannot shape, and a line measured in the wrong
   * face is the fault that cost the Ḥafṣ pages the last word of page 49.
   * `riwayahFontFamily` answers null until the file is registered, and
   * the page waits.
   */
  fontDownloaded?: boolean;
};

/**
 * Every riwayah the app knows how to draw.
 *
 * Order is display order. Hafs first because it is the default and the one
 * most of the world reads.
 */
export const RIWAYAT: readonly RiwayahDefinition[] = [
  {
    id: 'hafs',
    reading: 'hafs',
    nameKey: 'quran.riwayahHafs',
    arabic: 'حفص',
    render: 'glyph',
  },
  {
    /**
     * IndoPak — Ḥafṣ again, as the subcontinent prints it.
     *
     * The 15-line Taj Company layout, 610 pages, in the Indo-Pakistani
     * naskh with its own stop signs and its own hamza and madd spellings.
     * Text and font come from DigitalKhatt (MIT and OFL), pinned in
     * `indopakSource.ts`, via this repository's mirror first; the font
     * is registered from the device once downloaded, so until then this
     * row is drawable but not drawn (`riwayahFontFamily`).
     *
     * It sits second because it is the first thing a reader from
     * Pakistan, India or Bangladesh looks for, and because the list is
     * grouped by reading: the two Ḥafṣ prints, then the other readings.
     */
    id: 'indopak',
    reading: 'hafs',
    nameKey: 'quran.riwayahIndopak',
    arabic: 'حفص · ہندی',
    render: 'unicode-lines',
    printed: {
      // Fitted, not chosen: every line of the book shaped in its own
      // face (tools: shape_lines.py), and the share of full lines that
      // reach the measure inside the word-gap band is flat-topped at
      // 18.0–18.5 — 77–78%, with the squeeze at the first percentile
      // 0.91 and the stretch at the 95th 1.06. The same figure Amiri
      // wanted on the Warsh print, by coincidence rather than design.
      typicalLineEm: 18.2,
      lineHeightEm: 2.05,
    },
    source: {
      publisher: 'DigitalKhatt',
      page: 'https://github.com/DigitalKhatt/digitalkhatt-js',
      direct: indopakUrls(INDOPAK_TEXT)[1],
      credits: 'DigitalKhatt contributors; font © Amine Anane and Tarteel Inc.',
    },
    fontDownloaded: true,
  },
  {
    /**
     * Ottoman / Turkish Diyanet — Ḥafṣ in the 605-page Diyanet orthography
     * (with Turkish vowel and stop marks), set in Scheherazade New (SIL OFL)
     * with Mihrab's 18 Ḥafṣ tajwīd rules projected onto its text.
     */
    id: 'ottoman',
    reading: 'hafs',
    nameKey: 'quran.riwayahOttoman',
    arabic: 'حفص · عثماني',
    render: 'unicode',
    source: {
      publisher: 'Diyanet (alperenugus/Kuran)',
      page: 'https://github.com/alperenugus/Kuran',
      direct: ottomanTextUrls()[1],
      credits:
        'Diyanet İşleri Başkanlığı orthography via alperenugus/Kuran (CC BY 4.0); Scheherazade New (SIL OFL 1.1)',
    },
    font: OTTOMAN_FONT,
  },
  {
    id: 'warsh',
    reading: 'warsh',
    nameKey: 'quran.riwayahWarsh',
    arabic: 'ورش',
    render: 'unicode',
    source: {
      publisher: 'Quranpedia',
      page: 'https://quranpedia.net',
      // ── WHY THERE IS A DIRECT LINK NOW ──────────────────────────────
      //
      // There was not one, and the comment on `direct` said why: QUL mints
      // its download URLs in the browser, so there was nothing honest to
      // hardcode and the screen had to ask the reader to paste a link or
      // find a file. That was the whole reason this feature was awkward.
      //
      // Quranpedia serves the muṣḥaf at a fixed path, so the app can
      // simply fetch it — one button, like the page fonts. It is the same
      // KFGQPC Warsh text: measured against QUL's own copy, all 114
      // surahs agree on their ayah counts and all 6,214 ayahs are
      // identical once the diacritics are normalised.
      //
      // And it carries what QUL's ayah export does not: page_number, juz,
      // and `number_in_hafs`, which is what lets `hafsAlignment.ts` read
      // every ayah against the Qur'an rather than sixty of them.
      direct: 'https://api.quranpedia.net/v1/mushafs/4',
      credits: 'King Fahd Glorious Quran Printing Complex',
    },
    font: RIWAYAH_FONTS.warsh,
  },
  {
    /**
     * Qālūn — the other transmission from Nāfiʿ, and Warsh's twin in
     * everything but orthography.
     *
     * KFGQPC sets the two from ONE typesetting: every one of the 6,214
     * ayahs falls on the same page in both, and the publisher's own line
     * geometry is byte-identical on 602 of the 604 pages. So Qālūn reads
     * the Warsh line table rather than a copy of it
     * (`mushafPrintedLines`), and the two cannot drift apart.
     */
    id: 'qalun',
    reading: 'qalun',
    nameKey: 'quran.riwayahQalun',
    arabic: 'قالون',
    render: 'unicode',
    source: {
      publisher: 'Quranpedia',
      page: 'https://quranpedia.net',
      direct: 'https://api.quranpedia.net/v1/mushafs/7',
      credits: 'King Fahd Glorious Quran Printing Complex',
    },
    font: RIWAYAH_FONTS.qalun,
  },
  {
    /**
     * Shuʿbah — the other transmission from ʿĀṣim, beside Ḥafṣ.
     *
     * Its ayah division is the Kufan one, so it counts 6,236 like Ḥafṣ
     * and needs none of the split/merge work Warsh did — the verifier
     * aligns it one to one. Its LAYOUT is its own, though: 375 ayahs sit
     * on a different page from Warsh's, and its text block runs seven
     * units lower, so it carries its own line table.
     */
    id: 'shubah',
    reading: 'shubah',
    nameKey: 'quran.riwayahShubah',
    arabic: 'شعبة',
    render: 'unicode',
    source: {
      publisher: 'Quranpedia',
      page: 'https://quranpedia.net',
      direct: 'https://api.quranpedia.net/v1/mushafs/9',
      credits: 'King Fahd Glorious Quran Printing Complex',
    },
    font: RIWAYAH_FONTS.shubah,
  },
  {
    /**
     * Al-Dūrī ʿan Abī ʿAmr al-Baṣrī — widely read across Sudan, Chad, parts
     * of Nigeria and East Africa. 604 pages, 6,218 ayahs (Quranpedia mushaf 6),
     * KFGQPC Uthmanic Douri v2.0 face.
     */
    id: 'duri',
    reading: 'duri',
    nameKey: 'quran.riwayahDuri',
    arabic: 'الدوري',
    render: 'unicode',
    source: {
      publisher: 'Quranpedia',
      page: 'https://quranpedia.net',
      direct: 'https://api.quranpedia.net/v1/mushafs/6',
      credits: 'King Fahd Glorious Quran Printing Complex',
    },
    font: RIWAYAH_FONTS.duri,
  },
  {
    /**
     * Al-Sūsī ʿan Abī ʿAmr al-Baṣrī — the companion transmission of Abū ʿAmr.
     * 604 pages, 6,218 ayahs (Quranpedia mushaf 10), KFGQPC Sousi v3.0 face.
     */
    id: 'susi',
    reading: 'susi',
    nameKey: 'quran.riwayahSusi',
    arabic: 'السوسي',
    render: 'unicode',
    source: {
      publisher: 'Quranpedia',
      page: 'https://quranpedia.net',
      direct: 'https://api.quranpedia.net/v1/mushafs/10',
      credits: 'King Fahd Glorious Quran Printing Complex',
    },
    font: RIWAYAH_FONTS.susi,
    // KFGQPC v3.0 text uses Unicode 14 Arabic Extended-B codepoints (U+0871–U+0888)
    // that Amiri Quran cannot shape, so wait for its own face before drawing.
    fontDownloaded: true,
  },
  {
    /**
     * Al-Bazzī ʿan Ibn Kathīr al-Makkī — 604 pages, 6,220 ayahs (Quranpedia
     * mushaf 5), KFGQPC Bazzi v3.0 face.
     */
    id: 'bazzi',
    reading: 'bazzi',
    nameKey: 'quran.riwayahBazzi',
    arabic: 'البزي',
    render: 'unicode',
    source: {
      publisher: 'Quranpedia',
      page: 'https://quranpedia.net',
      direct: 'https://api.quranpedia.net/v1/mushafs/5',
      credits: 'King Fahd Glorious Quran Printing Complex',
    },
    font: RIWAYAH_FONTS.bazzi,
    // KFGQPC v3.0 text uses Unicode 14 Arabic Extended-B codepoints (U+0876, U+0879,
    // U+0887) that Amiri Quran cannot shape, so wait for its own face before drawing.
    fontDownloaded: true,
  },
  {
    /**
     * Qunbul ʿan Ibn Kathīr al-Makkī — 604 pages, 6,221 ayahs (Quranpedia
     * mushaf 8), KFGQPC Qumbul face.
     */
    id: 'qunbul',
    reading: 'qunbul',
    nameKey: 'quran.riwayahQunbul',
    arabic: 'قنبل',
    render: 'unicode',
    source: {
      publisher: 'Quranpedia',
      page: 'https://quranpedia.net',
      direct: 'https://api.quranpedia.net/v1/mushafs/8',
      credits: 'King Fahd Glorious Quran Printing Complex',
    },
    font: RIWAYAH_FONTS.qunbul,
  },
];

export function riwayahById(id: RiwayahId): RiwayahDefinition {
  return RIWAYAT.find(r => r.id === id) ?? RIWAYAT[0];
}

/**
 * The face to draw a `unicode` riwayah in.
 *
 * Null for a `fontDownloaded` row whose font is not registered yet: the
 * page waits rather than draw in a face that cannot shape the text. A row
 * with an optional `font` is drawn in it once registered and in the
 * bundled face until then.
 */
export function riwayahFontFamily(def: RiwayahDefinition): string | null {
  if (def.fontDownloaded) return loadedRiwayahFontFamily(def.id);
  if (def.font) return loadedRiwayahFontFamily(def.id) ?? FONTS.arabicQuran;
  return FONTS.arabicQuran;
}

/** Is the page set in the print's own face right now, or in the fallback? */
export function riwayahOwnFaceLoaded(def: RiwayahDefinition): boolean {
  return (def.fontDownloaded || def.font != null) && loadedRiwayahFontFamily(def.id) !== null;
}

/**
 * The type metrics for a printed page of this riwayah AS DRAWN NOW: the
 * face's own when it is loaded, the fallback face's otherwise.
 */
export function riwayahPrintedMetrics(def: RiwayahDefinition): PrintedTypeMetrics | undefined {
  if (def.font && loadedRiwayahFontFamily(def.id) !== null) return def.font.metrics;
  return def.printed;
}

/**
 * The face an ayah's text must be shown in OUTSIDE the page — the sheet,
 * the share card — or null for the app's own Qur'anic face.
 *
 * A muṣḥaf whose font came with it answers because its text leans on
 * marks the bundled face cannot shape, so showing it in Amiri draws
 * boxes; one whose font is optional answers once it has it, so the sheet
 * matches the page.
 */
export function riwayahTextFontFamily(id: RiwayahId): string | null {
  const def = riwayahById(id);
  return def.fontDownloaded || def.font ? loadedRiwayahFontFamily(id) : null;
}

/** Which reading's text a row carries: what audio and tajwīd ask. */
export function readingOf(id: RiwayahId): Reading {
  return riwayahById(id).reading;
}

/** Is this the bundled glyph muṣḥaf — the one with page fonts of its own? */
export function isGlyphRiwayah(id: RiwayahId): boolean {
  return riwayahById(id).render === 'glyph';
}

/** Does this build actually carry this riwayah's pages (and its font)? */
export function riwayahAvailable(id: RiwayahId): boolean {
  if (id === DEFAULT_RIWAYAH) return true;
  if (loadRiwayahPages(id) === null) return false;
  const def = riwayahById(id);
  return def.fontDownloaded ? loadedRiwayahFontFamily(id) !== null : true;
}

/** The riwayat this build can actually offer, in display order. */
export function availableRiwayat(): RiwayahDefinition[] {
  return RIWAYAT.filter(r => riwayahAvailable(r.id));
}

/**
 * Is there a choice to offer at all?
 *
 * The toggle hides itself rather than showing a control with one option,
 * which is what every build looks like until the Warsh data lands.
 */
export function riwayahChoiceExists(): boolean {
  return availableRiwayat().length > 1;
}

/**
 * Falls back to Hafs for a riwayah this DEVICE cannot draw right now.
 *
 * Called where a riwayah is used, never where one is stored — see
 * `coerceRiwayahId`. The answer changes during a session now: a reader
 * who adds a muṣḥaf in Manage downloads has not changed their preference,
 * they have changed what this function is able to honour.
 */
export function resolveRiwayah(id: string | null | undefined): RiwayahId {
  const known = coerceRiwayahId(id);
  return riwayahAvailable(known) ? known : DEFAULT_RIWAYAH;
}

/**
 * The stored form of a riwayah preference: known ids survive, junk does
 * not, and AVAILABILITY IS NOT CONSULTED.
 *
 * This distinction is the whole reason there are two functions. The data
 * lives on the device and is read asynchronously, so for the first
 * moments of a cold start nothing is available yet. If loading a stored
 * `warsh` resolved to `hafs` at that instant, the next write of any
 * preference would persist `hafs` — and a reader would find their choice
 * quietly reverted every few launches, by a race they could never see.
 * Storage keeps the intent; `resolveRiwayah` decides what can be drawn.
 */
export function coerceRiwayahId(id: string | null | undefined): RiwayahId {
  return RIWAYAT.some(r => r.id === id) ? (id as RiwayahId) : DEFAULT_RIWAYAH;
}

export type { RiwayahPageTable };
