/**
 * What a card says, in one place for the editor and the fit sweep
 * (docs/daily-cards-plan.md §3, §12.6 step 11): the sweep measures exactly
 * what the editor would show, or it proves nothing.
 *
 * Two halves, because the editor reloads text only when the subject or
 * the editions change, and recomposes on every toggle:
 *   - `loadCardBase` reads the text (Arabic in the reader's riwāyah,
 *     falling back to Ḥafṣ with `missing` when that muṣḥaf is not on the
 *     device; the translation and tafsir over the Ḥafṣ span);
 *   - `composeCard` applies the toggles and writes the credits.
 */
import HADITH_DAILY from '../../hadith/daily-list.json';
import { resolveRiwayah, riwayahById, riwayahTextFontFamily, type RiwayahId } from '../../quran/riwayat';
import type { TafsirEdition } from '../../quran/tafsir';
import { findTranslationEdition } from '../../quran/translations';
import { FONTS } from '../../theme/typography';
import type { CardSubject } from '../types';
import { loadAyahCardText, loadHadithCardText } from './cardText';
import type { CardContent } from './CardView';
import { cardCredits } from './credits';

const RTL_LANGS = new Set(['ar', 'ur', 'fa', 'he', 'ps', 'ku']);

export type CardBase = Omit<CardContent, 'credits'> & {
  /** The riwāyah the Arabic is really in (Ḥafṣ where the reader's was missing). */
  riwayah: RiwayahId | null;
  missing?: boolean;
  hadith?: { reference: string; grade: string | null; version: string | null };
  /**
   * What the editor says when a switch has nothing behind it, instead of
   * a switch that turns on and shows nothing: no translation of these
   * āyahs on the device (or only some of them), or none of this hadith in
   * the hadith language; no tafsir or explanation.
   */
  translationMissing?: 'none' | 'partial' | null;
  tafsirMissing?: boolean;
};


/** Picks whose explanation is too long for a card (scripts/hadith/daily-list.ts, D42). */
const NO_EXPLANATION: ReadonlySet<string> = new Set(HADITH_DAILY.noExplanation ?? []);

export async function loadCardBase(
  subject: CardSubject,
  opts: { riwayah: RiwayahId; translationId: string; tafsir: TafsirEdition; language: string },
): Promise<CardBase | null> {
  if (subject.kind === 'ayah') {
    let r = resolveRiwayah(opts.riwayah);
    const read = (riwayah: RiwayahId) =>
      loadAyahCardText({ surah: subject.surah, from: subject.from, to: subject.to, riwayah, translation: opts.translationId, tafsir: opts.tafsir.id });
    let text = await read(r);
    let missing = false;
    if (text.missing && r !== 'hafs') {
      missing = true;
      r = 'hafs';
      text = await read(r);
    }
    // Not even Ḥafṣ's (Mihrab Web before its texts are fetched, with no
    // network): the editor says so. Never a card with its ayah left out.
    if (text.missing) return null;
    const tr = findTranslationEdition(opts.translationId);
    return {
      surah: subject.surah,
      arabic: text.arabic,
      arabicFont: r === 'hafs' ? null : riwayahTextFontFamily(r),
      faceMark: riwayahById(r).render === 'unicode-lines',
      translation: text.translation ? { text: text.translation, rtl: !!tr?.rtl } : null,
      tafsir: text.tafsir ? { text: text.tafsir, rtl: opts.tafsir.rtl } : null,
      riwayah: r,
      missing,
      translationMissing: text.translationMissing,
      tafsirMissing: !text.tafsir,
    };
  }
  const h = await loadHadithCardText(subject.id, opts.language);
  if (!h) return null;
  return {
    arabic: [{ ayah: 0, text: h.arabic }],
    arabicFont: FONTS.arabicBody,
    // Who reported it, over the hadith as a surah's name is over an ayah.
    heading: h.attribution || undefined,
    translation: h.translation ? { text: h.translation, rtl: RTL_LANGS.has((h.textLang ?? '').slice(0, 2)) } : null,
    // D42: a hadith of the day whose explanation does not fit a card has none on it.
    tafsir: h.explanation && !NO_EXPLANATION.has(subject.id.replace(/^h:/, '')) ? { text: h.explanation, rtl: RTL_LANGS.has((h.textLang ?? 'ar').slice(0, 2)) } : null,
    riwayah: null,
    hadith: { reference: h.attribution ?? '', grade: h.grade, version: h.version },
    translationMissing: h.translation ? null : 'none',
    tafsirMissing: !h.explanation || NO_EXPLANATION.has(subject.id.replace(/^h:/, '')),
  };
}

export function composeCard(
  subject: CardSubject,
  base: CardBase,
  opts: {
    translation: boolean;
    tafsir: boolean;
    translationId: string;
    tafsirEdition: TafsirEdition;
    language: string;
    /** A video's credits add the reciter, and quran-align where words are lit (§3). */
    video?: { reciter: string; wordTimings: boolean };
  },
): CardContent {
  const translation = opts.translation ? base.translation ?? null : null;
  const tafsir = opts.tafsir ? base.tafsir ?? null : null;
  const credits =
    subject.kind === 'ayah'
      ? cardCredits(
          {
            kind: 'ayah',
            surah: subject.surah,
            from: subject.from,
            to: subject.to,
            riwayah: base.riwayah ?? 'hafs',
            translation: translation ? findTranslationEdition(opts.translationId) ?? null : null,
            tafsir: tafsir ? opts.tafsirEdition : null,
            reciter: opts.video?.reciter ?? null,
            wordTimings: opts.video?.wordTimings ?? false,
          },
          { language: opts.language },
        )
      : cardCredits({ kind: 'hadith', reference: base.hadith?.reference ?? '', grade: base.hadith?.grade ?? null, version: base.hadith?.version }, { language: opts.language });
  const { riwayah: _r, missing: _m, hadith: _h, translationMissing: _tm, tafsirMissing: _tf, ...rest } = base;
  return { ...rest, translation, tafsir, credits };
}
