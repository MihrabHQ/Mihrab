/**
 * The meaning of a dua from the Qur'an, for a reader whose app is not in
 * English: their own translation of the ayah it is from, numbered. The dua
 * is often the end of its ayah, so this can say more than the Arabic above
 * it; the number is what tells the reader so. Until it is read, or where the
 * translation is not on the device, the app's own English.
 */
import { useEffect, useState } from 'react';
import { Text, type StyleProp, type TextStyle } from 'react-native';
import { ownSideAlign } from '../i18n/foreignText';
import { useLayoutRtl } from '../i18n/useLayoutRtl';
import { hafsTranslationParts } from '../quran/ayahPassages';
import { useActiveEdition } from '../quran/useActiveEdition';
import type { DuaVerse } from './duaSource';

export function QuranMeaning({ verse, english, style }: { verse: DuaVerse; english: string; style: StyleProp<TextStyle> }) {
  const edition = useActiveEdition();
  const layoutRtl = useLayoutRtl();
  const [text, setText] = useState<string | null>(null);
  const { surah, from, to } = verse;
  useEffect(() => {
    let live = true;
    hafsTranslationParts(edition, surah, from, to)
      .then(parts => {
        if (live && parts.every(Boolean)) setText(parts.map((p, i) => `(${from + i}) ${p}`).join(' '));
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [edition, surah, from, to]);
  const shown = text ?? english;
  const rtl = /[\u0590-\u08FF]/.test(shown);
  return (
    <Text style={[style, { writingDirection: rtl ? 'rtl' : 'ltr', textAlign: ownSideAlign(rtl, layoutRtl) }]}>{shown}</Text>
  );
}
