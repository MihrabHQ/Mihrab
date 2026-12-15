/**
 * The bundled Arabic, as the ayah-of-the-day scripts read it.
 *
 * Every surah but al-Fātiḥah and al-Tawbah carries the basmalah in front of
 * its first ayah in these files (src/quran/quran.ts says so). It is not part
 * of the ayah, so it is taken off — and taken off by its LETTERS, with the
 * vowel marks removed, never by an exact string: the files write shadda
 * before fatha where a typed copy puts them the other way round, and two
 * surahs carry a shadda on the bāʾ. An exact match failed silently on
 * 2026-12-15 and counted the basmalah into every first ayah's length.
 */
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..', '..');
const MARKS = /[ً-ٰٟۖ-ۭ]/g;
const BARE = 'بسم ٱلله ٱلرحمن ٱلرحيم';

/** The text with its first four words dropped when they are the basmalah. */
function withoutBasmalah(text) {
  const words = text.trim().split(/\s+/);
  if (words.length > 4 && words.slice(0, 4).join(' ').replace(MARKS, '') === BARE) return words.slice(4).join(' ');
  return text;
}

const cache = new Map();
/** A surah's ayat (index 0 = ayah 1), without the basmalah its first ayah carries in the files. */
function surahArabic(s) {
  if (!cache.has(s)) {
    const file = path.join(ROOT, 'assets', 'quran', 'surahs', `${String(s).padStart(3, '0')}.json`);
    const ayat = JSON.parse(fs.readFileSync(file, 'utf8')).arabic.slice();
    if (s !== 1 && s !== 9) ayat[0] = withoutBasmalah(ayat[0]);
    cache.set(s, ayat);
  }
  return cache.get(s);
}

module.exports = { surahArabic, withoutBasmalah };
