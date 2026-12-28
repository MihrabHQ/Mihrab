/**
 * Muṣḥaf page metadata — task #111.
 *
 * Bundled JSON (~50 KB) describing the standard 604-page Madinah
 * muṣḥaf split: each page's start (surah, ayah), end (exclusive
 * surah, ayah), and the juz it belongs to. Plus a 114-surah index
 * for header rendering.
 *
 * Source: alquran.cloud /v1/meta (Tanzil-derived, CC BY 3.0).
 *
 * ── ONE TABLE PER RIWAYAH ─────────────────────────────────────────────
 *
 * This file used to export a single global pagination, which was correct
 * while there was one muṣḥaf. There is now a riwayah dimension: a Warsh
 * print does not break its pages where a Hafs print does, so "which page
 * is 2:142 on" has no answer until you say which muṣḥaf.
 *
 * `MUSHAF_PAGES` and the one-argument `findPageForAyah` remain, meaning
 * Hafs, because they are correct for every caller that has not been told
 * about riwayat and because a default that silently switched under them
 * would be worse than one that stays put.
 */
import { ayahCount } from './ayahIndex';
import { loadRiwayahPages } from './riwayahData';
import { DEFAULT_RIWAYAH, readingOf as readingOfRiwayah, type RiwayahId } from './riwayat';

const data = require('./data/pages.json') as {
  pages: Array<{
    page: number;
    juz: number;
    start: { surah: number; ayah: number };
    end: { surah: number; ayah: number } | null;
  }>;
  surahs: Array<{ number: number; name: string; englishName: string }>;
};

export type MushafPageRange = {
  page: number;
  juz: number;
  start: { surah: number; ayah: number };
  end: { surah: number; ayah: number } | null;
};

export const MUSHAF_PAGES: ReadonlyArray<MushafPageRange> = data.pages;

export type SurahMeta = { number: number; name: string; englishName: string };
export const MUSHAF_SURAHS: ReadonlyArray<SurahMeta> = data.surahs;

/**
 * The pagination for a riwayah, falling back to Hafs.
 *
 * Falls back rather than throwing: a stored riwayah id this build cannot
 * draw should put the reader on a muṣḥaf, not on an error screen.
 */
export function pagesForRiwayah(
  riwayah: RiwayahId = DEFAULT_RIWAYAH,
): ReadonlyArray<MushafPageRange> {
  if (riwayah === DEFAULT_RIWAYAH) return MUSHAF_PAGES;
  return loadRiwayahPages(riwayah)?.pages ?? MUSHAF_PAGES;
}

/** The surah index for a riwayah — names can differ in spelling. */
export function surahsForRiwayah(
  riwayah: RiwayahId = DEFAULT_RIWAYAH,
): ReadonlyArray<SurahMeta> {
  if (riwayah === DEFAULT_RIWAYAH) return MUSHAF_SURAHS;
  return loadRiwayahPages(riwayah)?.surahs ?? MUSHAF_SURAHS;
}

/**
 * Ayahs in a surah, IN THIS RIWAYAH.
 *
 * `ayahCount` is the Ḥafṣ table, and for a riwayah that divides the text
 * differently it is the wrong answer in fifty surahs. Warsh's al-Māʾidah
 * has 122 ayahs where Ḥafṣ has 120, so anything walking the Ḥafṣ counts
 * stops two ayahs early and drops them off the page without a word.
 *
 * Falls back to the Ḥafṣ count when a stored muṣḥaf predates `ayahCounts`
 * or is not installed — the caller is then reading Ḥafṣ anyway.
 */
export function ayahCountForRiwayah(
  riwayah: RiwayahId = DEFAULT_RIWAYAH,
  surah: number,
): number {
  if (riwayah === DEFAULT_RIWAYAH) return ayahCount(surah);
  const counts = loadRiwayahPages(riwayah)?.ayahCounts;
  const own = counts?.[surah - 1];
  return own && own > 0 ? own : ayahCount(surah);
}

/**
 * The ayah one step before or after this one, in this riwayah's own
 * numbering — over a surah's end into the next, and null past either end
 * of the Qur'an. The ayah sheet's ‹ › walk with it.
 *
 * Counted with `ayahCountForRiwayah`, not the Ḥafṣ table: in Warsh,
 * al-Māʾidah runs to 122, and stepping by Ḥafṣ's 120 would jump from
 * 5:120 to 6:1 over two ayahs.
 */
export function adjacentAyah(
  surah: number,
  ayah: number,
  step: 1 | -1,
  riwayah: RiwayahId = DEFAULT_RIWAYAH,
): { surah: number; ayah: number } | null {
  if (step === 1) {
    if (ayah < ayahCountForRiwayah(riwayah, surah)) {
      return { surah, ayah: ayah + 1 };
    }
    return surah < 114 ? { surah: surah + 1, ayah: 1 } : null;
  }
  if (ayah > 1) return { surah, ayah: ayah - 1 };
  return surah > 1
    ? { surah: surah - 1, ayah: ayahCountForRiwayah(riwayah, surah - 1) }
    : null;
}

/** Pages in this riwayah's muṣḥaf — not assumed to be 604. */
export function totalPagesForRiwayah(
  riwayah: RiwayahId = DEFAULT_RIWAYAH,
): number {
  return pagesForRiwayah(riwayah).length;
}

/** Find the page that contains a given surah/ayah, in a given riwayah. */
export function findPageForAyah(
  surah: number,
  ayah: number,
  riwayah: RiwayahId = DEFAULT_RIWAYAH,
): number {
  const pages = pagesForRiwayah(riwayah);
  let lo = 0;
  let hi = pages.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const p = pages[mid];
    if (!p) break;
    const startCmp = compare(p.start, { surah, ayah });
    const endCmp = p.end ? compare(p.end, { surah, ayah }) : 1;
    if (startCmp <= 0 && endCmp > 0) return p.page;
    if (startCmp > 0) hi = mid - 1;
    else lo = mid + 1;
  }
  return 1;
}

/**
 * The first ayah of a page — the inverse of `findPageForAyah`.
 *
 * This is what makes a riwayah switch keep your place: the page you were
 * on becomes an ayah, and the ayah becomes whatever page holds it in the
 * other muṣḥaf.
 */
/**
 * The page's own row — by index, not by scanning for it.
 *
 * The table is page-ordered and one-based, so the row for page N is at
 * N-1 and the scan was only ever confirming that. It matters because
 * this is the bottom of everything hot: `ayahsThroughPage` asks for a
 * row, `isKhatmahPageDone` asks for two, and the khatmah's gap scan asks
 * for twelve hundred — which was seven hundred thousand comparisons over
 * a six-hundred-entry array to answer one question about one plan.
 *
 * The guard is not ceremony. A riwayah's table is loaded from disk and
 * this file does not own its shape (`pagesForRiwayah`), so a dataset that
 * is short, sparse or out of order falls back to the scan rather than
 * quietly returning the wrong page's first ayah.
 */
export function pageMetaIn(
  page: number,
  riwayah: RiwayahId = DEFAULT_RIWAYAH,
): MushafPageRange | undefined {
  const pages = pagesForRiwayah(riwayah);
  const at = pages[page - 1];
  if (at && at.page === page) return at;
  return pages.find(p => p.page === page);
}

/** A page's first āyah and its last, which may be in different surahs. */
export function pageAyahSpan(
  page: number,
  riwayah: RiwayahId = DEFAULT_RIWAYAH,
): { from: { surah: number; ayah: number }; to: { surah: number; ayah: number } } | null {
  const meta = pageMetaIn(page, riwayah);
  if (!meta) return null;
  // `end` is where the next page begins; the last page has none.
  const next = meta.end;
  if (next && next.ayah > 1) return { from: meta.start, to: { surah: next.surah, ayah: next.ayah - 1 } };
  const surah = next ? next.surah - 1 : 114;
  return { from: meta.start, to: { surah, ayah: ayahCountForRiwayah(riwayah, surah) } };
}

/**
 * Where the verse list opens for a muṣḥaf page: the surah, and the āyah to
 * land on.
 *
 * The reader is opened on a surah and the muṣḥaf then goes wherever the hand
 * takes it — the rail reaches any of the 604 pages. Turned into the list,
 * the visit has to follow, or the list opens on the surah the visit began
 * with, pages away from what was on screen.
 *
 * `surah` is the one the visit is on. A page it still has a line on keeps
 * it (a surah that begins mid-page is not handed to the one above it);
 * otherwise the page's own first āyah decides. The āyah is given only where
 * the muṣḥaf's numbering is the list's (see `resolveOpenPage`).
 */
export function listPlaceOfPage(
  riwayah: RiwayahId,
  page: number,
  surah: number,
): { surah: number; ayah?: number } {
  const meta = pageMetaIn(page, riwayah);
  if (!meta) return { surah };
  const sameKeys = riwayah === DEFAULT_RIWAYAH || readingOfRiwayah(riwayah) === 'hafs';
  const lastSurah = meta.end?.surah ?? 114;
  if (surah >= meta.start.surah && surah <= lastSurah) {
    return { surah, ...(sameKeys ? { ayah: surah === meta.start.surah ? meta.start.ayah : 1 } : null) };
  }
  return { surah: meta.start.surah, ...(sameKeys ? { ayah: meta.start.ayah } : null) };
}

export function firstAyahOfPage(
  page: number,
  riwayah: RiwayahId = DEFAULT_RIWAYAH,
): { surah: number; ayah: number } {
  return pageMetaIn(page, riwayah)?.start ?? { surah: 1, ayah: 1 };
}

/** The juz a page belongs to, in a given riwayah. */
export function juzForPageIn(
  page: number,
  riwayah: RiwayahId = DEFAULT_RIWAYAH,
): number {
  return pageMetaIn(page, riwayah)?.juz ?? 1;
}

/**
 * The page a reader should OPEN at, from what a caller knows.
 *
 * ── WHY THE PAGE NUMBER ALONE CANNOT BE TRUSTED ───────────────────────
 *
 * Callers hand the reader a page they computed or stored: a bookmark's
 * page, the reading marker's, the khatmah's next portion, a notification
 * link, a juz row. None of them says WHICH muṣḥaf that page counts in,
 * and the Madinah 604 and the IndoPak 610 put the same ayah on different
 * pages — Yā-Sīn opens on 440 in one and 440 is the end of Fāṭir in the
 * other. Opened as given, the reader shows a page the reader did not ask
 * for, and in scripture "nearly the right page" is the wrong page.
 *
 * The AYAH is the coordinate every print of a reading agrees on. So for
 * a print of Ḥafṣ (the Madinah pages and IndoPak share Ḥafṣ's ayah keys)
 * an ayah, when the caller has one, decides the page in the print on
 * screen. A page without an ayah is kept only if it holds part of the
 * surah the route names; otherwise the surah's first page is opened —
 * the one place the route unambiguously means.
 *
 * Other readings (Warsh, Qālūn) number their ayahs differently and keep
 * the behaviour they had: the page as given.
 */
export function resolveOpenPage(
  riwayah: RiwayahId,
  surah: number,
  ayah?: number,
  page?: number,
): number | undefined {
  const sameKeys = riwayah === DEFAULT_RIWAYAH || readingOfRiwayah(riwayah) === 'hafs';
  if (!sameKeys) return page;
  if (ayah != null && ayah >= 1 && ayah <= ayahCount(surah)) {
    return findPageForAyah(surah, ayah, riwayah);
  }
  if (page == null) return undefined;
  const meta = pageMetaIn(page, riwayah);
  const holdsSurah =
    meta != null &&
    compare(meta.start, { surah, ayah: ayahCount(surah) }) <= 0 &&
    (meta.end == null || compare(meta.end, { surah, ayah: 1 }) > 0);
  return holdsSurah ? page : findPageForAyah(surah, 1, riwayah);
}

function compare(
  a: { surah: number; ayah: number },
  b: { surah: number; ayah: number },
): number {
  if (a.surah !== b.surah) return a.surah - b.surah;
  return a.ayah - b.ayah;
}

/** Convert a Western-Arabic numeral string to Eastern-Arabic. */
export function easternNumerals(n: number | string): string {
  return String(n).replace(/[0-9]/g, d =>
    String.fromCharCode('٠'.charCodeAt(0) + Number(d)),
  );
}

