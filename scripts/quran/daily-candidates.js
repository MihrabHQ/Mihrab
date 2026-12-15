#!/usr/bin/env node
/**
 * The ayah of the day: the mechanical half of choosing (docs/daily-cards-plan.md §1.4).
 *
 *   node scripts/quran/daily-candidates.js           # writes scripts/quran/daily-candidates.json
 *   node scripts/quran/daily-candidates.js --check   # exits 1 if what is written is not what this writes
 *
 * Every ayah of the 6,236 is a candidate unless it is
 *   • longer than a card holds: more than ARABIC_WORDS words of Arabic, or
 *     more than TRANSLATION_WORDS words of Sahih International (the plan's
 *     §12.2 caps; the fit sweep on a device has the last word, §12.6),
 *   • one of the muqaṭṭaʿāt, or opens with them ("Ṣād. By the Qur'an…"),
 *     which no card can explain.
 *
 * Ayat inside the ranges of `daily-excluded.json` (rulings, fighting, named
 * groups, specific events) stay candidates but carry the range's reason.
 * Those ranges are broad on purpose — 2:186 ("I am near") sits inside the
 * fasting rulings — so a range is a flag for the reviewer, never a silent
 * drop. What decides is `daily-picks.json`, and only that.
 *
 * Nothing here is a judgement about an ayah's meaning. It only says what is
 * too long or cannot stand on a card at all.
 */
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..', '..');
const OUT = path.join(__dirname, 'daily-candidates.json');
const EXCLUDED = path.join(__dirname, 'daily-excluded.json');
const ARABIC_WORDS = 60;
const TRANSLATION_WORDS = 90;

const BASMALAH = 'بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ';
const LETTERS = /^(?:(?:Alif|Lam|Meem|Ra|Kaf|Ha|Ya|'Ayn|Sad|Ta|Seen|Qaf|Nun)[,.]\s*)+/;

const words = s => s.trim().split(/\s+/).filter(Boolean).length;

/** The bundled Arabic, with the basmalah taken off ayah 1 where the files put it in front. */
function arabicOf(surah) {
  const file = path.join(ROOT, 'assets', 'quran', 'surahs', `${String(surah).padStart(3, '0')}.json`);
  const ayat = JSON.parse(fs.readFileSync(file, 'utf8')).arabic.slice();
  if (surah !== 1 && surah !== 9 && ayat[0].startsWith(BASMALAH)) ayat[0] = ayat[0].slice(BASMALAH.length).trim();
  return ayat;
}

function main() {
  const sahih = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets', 'quran', 'translations', 'en.sahih.json'), 'utf8'));
  const excluded = JSON.parse(fs.readFileSync(EXCLUDED, 'utf8')).ranges;
  const flagOf = (s, a) => excluded.find(r => r.s === s && a >= r.from && a <= r.to);
  const out = [];
  const dropped = { long: 0, letters: 0 };
  for (let s = 1; s <= 114; s++) {
    const ar = arabicOf(s);
    ar.forEach((text, i) => {
      const a = i + 1;
      const en = sahih[String(s)][String(a)];
      if (LETTERS.test(en)) return void dropped.letters++;
      const aw = words(text);
      const ew = words(en);
      if (aw > ARABIC_WORDS || ew > TRANSLATION_WORDS) return void dropped.long++;
      const flag = flagOf(s, a);
      out.push(flag ? { s, a, aw, ew, flag: flag.why } : { s, a, aw, ew });
    });
  }
  const file = {
    note: 'Ayat a card can hold, by the caps in scripts/quran/daily-candidates.js. Written by that script; do not edit.',
    caps: { arabicWords: ARABIC_WORDS, translationWords: TRANSLATION_WORDS },
    dropped,
    count: out.length,
    candidates: out,
  };
  const text = `${JSON.stringify(file)}\n`;
  if (process.argv.includes('--check')) {
    const same = fs.existsSync(OUT) && fs.readFileSync(OUT, 'utf8') === text;
    if (!same) {
      console.error('daily-candidates.json is stale: run node scripts/quran/daily-candidates.js');
      process.exit(1);
    }
    return;
  }
  fs.writeFileSync(OUT, text);
  console.log(`${out.length} candidates; dropped ${dropped.long} as too long, ${dropped.letters} muqaṭṭaʿāt; ${out.filter(c => c.flag).length} flagged by a range`);
}

main();
