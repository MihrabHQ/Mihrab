/**
 * A key of the app's texts is a type (src/i18n/textKey.ts): one that is not in
 * en.json stops the type check. Each `@ts-expect-error` below is a mistake the
 * check has to refuse; were it to let one through, the comment itself is the
 * error (`npm run typecheck` reads this file too).
 */
import i18n from 'i18next';
import { keyUnder, type TextKey } from '../src/i18n/textKey';

describe('keys of the texts', () => {
  it('are the ones in en.json', () => {
    const good: TextKey = 'prayer.Fajr';
    // @ts-expect-error -- misspelled
    const misspelled: TextKey = 'prayer.Fajir';
    // @ts-expect-error -- a group, not a text
    const group: TextKey = 'hadith.book';
    expect([good, misspelled, group]).toHaveLength(3);
    const asked = () => {
      i18n.t('prayer.Fajr');
      // @ts-expect-error -- misspelled
      i18n.t('prayer.Fajir');
    };
    expect(asked).toBeDefined();
  });

  it('are built from a group that is there and an id', () => {
    expect(keyUnder('hadith.set', 'nawawi40', 'title')).toBe('hadith.set.nawawi40.title');
    expect(keyUnder('prayer', 'Asr')).toBe('prayer.Asr');
    // @ts-expect-error -- no such group
    expect(keyUnder('hadith.sets', 'x')).toBe('hadith.sets.x');
  });
});
