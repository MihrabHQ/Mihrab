/**
 * The credit lines at the foot of a card (docs/daily-cards-plan.md §3).
 *
 * Only what is showing is credited, and everything showing is: a card
 * shared outside the app carries its sources' own conditions with it,
 * since Settings → About is not there once the picture leaves. The same
 * lines go into the shared text.
 *
 *   ayah card        the reference, always; the reading tradition or script
 *                    where it is not Ḥafṣ in the bundled text
 *   translation      its name, and what its source asks: QuranEnc's site and
 *                    the version read; Tanzil's "Tanzil Project"
 *   tafsir           its name, its language where it is not the app's, and
 *                    Tanzil's or QuranEnc's line where it comes from them
 *   hadith           collection and number, grade, "Source: HadeethEnc.com"
 *                    and the version read, as HadeethEnc's terms ask
 *   video            the reciter; with word highlighting, quran-align (its
 *                    licence, CC BY 4.0, requires it)
 *
 * Site names, licence names and edition names are proper nouns and are
 * never translated.
 */
import type { TFunction } from 'i18next';

import i18n from '../../i18n';
import { languageLabel } from '../../i18n/languages';
import { SURAHS } from '../../quran/quran';
import { QURANENC_VERSIONS } from '../../quran/quranencVersions';
import { readingOf, riwayahById, type RiwayahId } from '../../quran/riwayat';
import { surahName } from '../../quran/surahName';
import type { TafsirEdition } from '../../quran/tafsir';
import type { QuranTranslationEdition } from '../../quran/translations';

export const QURANENC_SITE = 'QuranEnc.com';
export const TANZIL_CREDIT = 'Tanzil Project';
export const HADEETHENC_SITE = 'HadeethEnc.com';
export const QURAN_ALIGN_CREDIT = 'quran-align (CC BY 4.0)';

type Common = {
  /** The reciter's name, when the card is a video. */
  reciter?: string | null;
  /** Video with the words lit as they are recited. */
  wordTimings?: boolean;
};

export type AyahCredits = Common & {
  kind: 'ayah';
  surah: number;
  /** The reader's own numbering (§1.7). */
  from: number;
  to: number;
  riwayah: RiwayahId;
  /** The edition shown, or null when the translation is off. */
  translation: QuranTranslationEdition | null;
  /** The edition shown, or null when the tafsir is off. */
  tafsir: TafsirEdition | null;
};

export type HadithCredits = Common & {
  kind: 'hadith';
  /** Collection and number as the app names them ("Sahih al-Bukhari 1"). */
  reference: string;
  /** The grade as the app shows it, or null where there is none. */
  grade: string | null;
  /** HadeethEnc's version of the text shown (`hencVersion`): its terms ask that it be named. */
  version?: string | null;
};

export type CreditsInput = AyahCredits | HadithCredits;

type Options = { t?: TFunction; language?: string };

/** "Al-ʿAṣr · 103:1–3", in the app's own way of naming the surah. */
/**
 * A run of Latin digits and punctuation, isolated left-to-right (LRI … PDI,
 * §4.7). In an Arabic or Urdu line, "103:1–3" otherwise reorders to
 * "3–103:1" (the first iOS export showed it), and a date to its parts reversed.
 */
export function ltr(text: string): string {
  return `\u2066${text}\u2069`;
}

export function ayahReference(surah: number, from: number, to: number, language?: string): string {
  const meta = SURAHS[surah - 1];
  const name = meta ? surahName(meta, language) : String(surah);
  return `${name} · ${ltr(`${surah}:${from === to ? from : `${from}–${to}`}`)}`;
}

function translationLine(ed: QuranTranslationEdition, t: TFunction): string {
  if (ed.source === 'quranenc') {
    const version = QURANENC_VERSIONS[ed.sourceId ?? ed.id];
    return [ed.label, t('dailyCard.creditSource', { site: QURANENC_SITE }), version ? ltr(`v${version}`) : null]
      .filter(Boolean)
      .join(' · ');
  }
  // The bundled editions and the Tanzil downloads: alquran.cloud, CC BY 3.0.
  if (!ed.source || ed.source === 'tanzil') return `${ed.label} · ${TANZIL_CREDIT}`;
  return ed.label;
}

function tafsirLine(ed: TafsirEdition, t: TFunction, language: string): string {
  const own = ed.locale.slice(0, 2) === language.slice(0, 2);
  const name = own ? ed.label : `${ed.label} (${languageLabel(ed.locale)})`;
  const parts = [t('dailyCard.creditTafsir', { name })];
  if (ed.source === 'tanzil') parts.push(TANZIL_CREDIT);
  if (ed.source === 'quranenc') parts.push(t('dailyCard.creditSource', { site: QURANENC_SITE }));
  return parts.join(' · ');
}

/** The card's credit lines, in the order they are drawn. */
export function cardCredits(input: CreditsInput, opts: Options = {}): string[] {
  const t = opts.t ?? i18n.t.bind(i18n);
  const language = opts.language ?? i18n.language;
  const lines: string[] = [];
  if (input.kind === 'ayah') {
    lines.push(ayahReference(input.surah, input.from, input.to, language));
    if (input.riwayah !== 'hafs') {
      const def = riwayahById(input.riwayah);
      const name = t(def.nameKey);
      // IndoPak is Ḥafṣ in another script; the rest are other readings.
      lines.push(
        readingOf(input.riwayah) === 'hafs'
          ? t('dailyCard.creditScript', { name })
          : t('dailyCard.creditReading', { name }),
      );
    }
    if (input.translation) lines.push(translationLine(input.translation, t));
    if (input.tafsir) lines.push(tafsirLine(input.tafsir, t, language));
  } else {
    lines.push(input.grade ? `${input.reference} · ${input.grade}` : input.reference);
    const source = t('dailyCard.creditSource', { site: HADEETHENC_SITE });
    lines.push(input.version ? `${source} · ${ltr(input.version)}` : source);
  }
  if (input.reciter) lines.push(t('dailyCard.creditRecitation', { name: input.reciter }));
  if (input.reciter && input.wordTimings) lines.push(t('dailyCard.creditWordTimings', { source: QURAN_ALIGN_CREDIT }));
  return lines;
}
