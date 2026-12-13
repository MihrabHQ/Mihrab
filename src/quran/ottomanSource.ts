/**
 * Where the Ottoman / Turkish Diyanet Ḥafṣ muṣḥaf comes from, pinned to
 * exact bytes.
 *
 * Text: `alperenugus/Kuran` (CC BY 4.0) — Diyanet İşleri Başkanlığı's
 * Turkish mushaf orthography (605 pages, 6,236 Kufan ayahs, `text_unicode`).
 * Face: Scheherazade New (SIL OFL 1.1) — full support for the Ottoman/Turkish
 * vowel and stop marks (U+0656 subscript alef, U+06CC, U+06D9, U+0615).
 * Tajwīd: Mihrab's 18 Ḥafṣ tajwīd rules projected letter-by-letter onto
 * `text_unicode` by `scripts/mushaf/build_ottoman_tajweed.py`, hosted on
 * `data-ottoman-v1` so it adds zero bytes to the app binary.
 */
import { mirrorUrl, MIRROR_TAGS } from '../config/mirrors';
import type { PinnedFile } from './pinnedDownload';
import type { RiwayahFontFile } from './riwayahFonts';

export const OTTOMAN_COMMIT = 'ccc6caa2a1f7cf213b84a5b6b86a4a337105f6b8';

export const OTTOMAN_TEXT: PinnedFile & { original: string } = {
  name: 'ottoman.json',
  bytes: 3895424,
  sha256: 'af68060a3e517b15be8ac9a601594429a3f67e52034efa9d26e50d402fa35fda',
  original: `https://raw.githubusercontent.com/alperenugus/Kuran/${OTTOMAN_COMMIT}/kuran.json`,
};

export const OTTOMAN_FONT: RiwayahFontFile = {
  name: 'ScheherazadeNew-Regular.ttf',
  bytes: 331504,
  sha256: '794bac8dc9e83d1d620bc471ea694f5f31d0965ce8006490a79dfc51a2d283b3',
  original:
    'https://raw.githubusercontent.com/google/fonts/main/ofl/scheherazadenew/ScheherazadeNew-Regular.ttf',
  metrics: {
    typicalLineEm: 18.2,
    lineHeightEm: 2.05,
    ascentEm: 1.343,
    descentEm: 0.697,
  },
};

export const OTTOMAN_TAJWEED: PinnedFile = {
  name: 'tajweed-ottoman.json',
  bytes: 1901580,
  sha256: 'efc63e98c7c13dfc33691e6d82e10fc5b50166d0e8430fb53a6bc2146f995301',
};

/** GitHub Release mirror first, upstream backup second. */
export function ottomanTextUrls(): [mirror: string, original: string] {
  return [mirrorUrl(MIRROR_TAGS.ottoman, OTTOMAN_TEXT.name), OTTOMAN_TEXT.original];
}

export function ottomanFontUrls(): [mirror: string, original: string] {
  return [mirrorUrl(MIRROR_TAGS.ottoman, OTTOMAN_FONT.name), OTTOMAN_FONT.original];
}

export function ottomanTajweedUrl(): string {
  return mirrorUrl(MIRROR_TAGS.ottoman, OTTOMAN_TAJWEED.name);
}
