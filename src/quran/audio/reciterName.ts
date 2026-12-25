import i18n from '../../i18n';
import { usesArabicScript } from '../surahName';

/**
 * A reciter's name as the reader's language writes it, for the places that
 * show one name alone: the lock screen, a car's screen, a widget. The app's
 * own lists show both.
 */
export function reciterName(
  reciter: { name: string; arabicName?: string },
  language: string | undefined = i18n.language,
): string {
  return usesArabicScript(language) && reciter.arabicName ? reciter.arabicName : reciter.name;
}
