/**
 * F-Droid, phone, English only: thirteen panels for the thirteen file names
 * F-Droid serves for en-US. It never deletes a screenshot, and en-US still
 * holds four names from before 2.36 (2_quran, 3_duas, 4_tasbih, 5_fasting)
 * beside the nine every language has. So every one of those names carries a
 * current panel, and the listing — sorted by file name — reads in order.
 * publish.py pairs these with FDROID_EN_NAMES, in this order.
 */
import path from 'node:path';
import { ROOT } from '../kit.mjs';
import { phonePanels } from './_phone.mjs';

export const W = 1080;
export const H = 1920;
export const face = 'roboto';
export const out = path.join(ROOT, 'branding/store-panels/fdroid-en');

const P = phonePanels({ kind: 'android', raw: 'android', tabletKind: 'tab', tabletRaw: 'android-tablet', lift: 12 });
export const panels = [
  P.hero, P.accuracy, P.mushaf, P.recite, P.verses, P.tilawah, P.understand,
  P.hifz, P.hadith, P.remember, P.month, P.day, P.devices,
];
