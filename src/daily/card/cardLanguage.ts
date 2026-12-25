/**
 * The language of a card's words under the Arabic: its translation, and
 * its tafsir or explanation.
 *
 * It used to be nobody's choice. An ayah took the reader's translation and
 * the app language's tafsir; a hadith took the hadith language. A reader
 * whose language has no tafsir, or whose hadith are read in Arabic, got a
 * card with a switch that could not be turned on, and no way to say "in
 * English, then". And a card is often made for somebody else: an Arabic
 * reader sending an ayah to a friend who reads Turkish.
 *
 * So the editor offers the languages there is something in, the choice is
 * remembered (one for ayat, one for hadith: they are different shelves),
 * and a language with nothing behind it is never the answer: the choice
 * falls back to the reader's own, then English, then whatever there is.
 */
import { findHadithLanguage } from '../../hadith/catalog';
import { APP_LANGUAGES, languageLabel } from '../../i18n/languages';
import { QURAN_TRANSLATIONS } from '../../quran/translations';
import { TAFSIR_EDITIONS } from '../../quran/tafsir';

/** The app's own order of languages first, then any others by code. */
function inAppOrder(codes: Iterable<string>): string[] {
  const all = [...new Set(codes)];
  const order = APP_LANGUAGES.map(l => l.id as string);
  const rank = (c: string) => (order.includes(c) ? order.indexOf(c) : order.length);
  return all.sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
}

/** The languages an ayah card can be in: those with a translation or a tafsir. */
export function ayahCardLanguages(): string[] {
  return inAppOrder([...QURAN_TRANSLATIONS.map(e => e.locale), ...TAFSIR_EDITIONS.map(e => e.locale)]);
}

/**
 * The languages a hadith card can be in: those whose packs are on the
 * phone. A pack's key is `henc/<pack>/<lang>` (`hencPackKey`): the language
 * is its LAST part. It was read from the middle, so every phone's one
 * hadith language was "all" — the whole pack's name — and the row offered
 * nothing (2026-12-17).
 */
export function hadithCardLanguages(readyPackKeys: readonly string[]): string[] {
  return inAppOrder(
    readyPackKeys
      .map(k => /^henc\/[^/]+\/([a-z]{2,3})$/.exec(k)?.[1])
      .filter((l): l is string => !!l),
  );
}

/**
 * The languages a hadith card is OFFERED in: those on the phone first,
 * then every other language the hadith shelf has. An ayah card always
 * offered every language there is a translation in; a hadith card offered
 * only the packs already downloaded, which for most readers is one, so the
 * row was not there at all. A language not on the phone is fetched when it
 * is chosen (the editor asks first).
 */
export function hadithCardLanguagesOffered(onPhone: readonly string[], all: readonly string[]): string[] {
  return [...onPhone, ...inAppOrder(all.filter(l => !onPhone.includes(l)))];
}

/**
 * The language a hadith card is in. Chosen and on the phone, or unchosen:
 * as `cardLanguage` among the packs on the phone, so a card is never in a
 * language with nothing behind it by default. Chosen and NOT on the phone:
 * that language all the same — the editor says it has to be downloaded.
 */
export function hadithCardLanguage(chosen: string | undefined, own: string, onPhone: readonly string[], offered: readonly string[]): string {
  if (chosen && offered.includes(chosen) && !onPhone.includes(chosen)) return chosen;
  return cardLanguage(chosen, own, onPhone);
}

/**
 * The language the card is in: what was chosen while it is still offered,
 * else the reader's own, else English, else the first there is. With
 * nothing offered at all it is the reader's own, and the loaders decide.
 */
export function cardLanguage(chosen: string | undefined, own: string, offered: readonly string[]): string {
  const base = (own.split(/[-_]/)[0] ?? own).toLowerCase();
  if (chosen && offered.includes(chosen)) return chosen;
  if (offered.includes(base)) return base;
  if (offered.includes('en')) return 'en';
  return offered[0] ?? base;
}

/** The translation every phone has: in the app, and the default of last resort. */
export const LAST_RESORT_EDITION = 'en.sahih';

/**
 * The translation an ayah card in `lang` uses: the reader's own edition
 * when it is in that language; else that language's edition that ships
 * in the app, before one that has to have been downloaded; else English.
 * `missing` names editions found to have no text on this phone.
 */
export function cardTranslationEdition(lang: string, readers: string, missing: ReadonlySet<string> = new Set()): string {
  const usable = QURAN_TRANSLATIONS.filter(e => e.locale === lang && !missing.has(e.id));
  const own = usable.find(e => e.id === readers);
  if (own) return own.id;
  return (usable.find(e => !e.source) ?? usable[0])?.id ?? LAST_RESORT_EDITION;
}

/** Languages there are translations in that neither the app nor the hadith shelf names. */
const OTHER_NAMES: Readonly<Record<string, string>> = { ms: 'Bahasa Melayu' };

/** A language named in itself, as the app's own pickers name it. */
export function cardLanguageName(code: string): string {
  if (APP_LANGUAGES.some(l => l.id === code)) return languageLabel(code);
  return findHadithLanguage(code)?.native ?? OTHER_NAMES[code] ?? code;
}
