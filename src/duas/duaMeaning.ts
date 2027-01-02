/**
 * Whether a dua's meaning is in the app's language, or is the bundled English
 * standing in for it. The duas a log can bring up are in every language
 * (`MOMENT_DUAS`); the rest of the book is English for now.
 */
import type { i18n as I18n } from 'i18next';

export function inOwnWords(id: string, i18n: Pick<I18n, 'language' | 'getResource'>): boolean {
  return typeof i18n.getResource(i18n.language, 'translation', `duas.${id}.translation`) === 'string';
}
