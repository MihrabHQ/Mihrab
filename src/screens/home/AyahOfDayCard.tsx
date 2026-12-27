/**
 * The ayah of the day, on Today, where Today has room beside the day
 * (`widePage.ts`) and never on a phone, as the hadith of the day.
 *
 * The day's pick WITH the ayat that complete it, in the reader's own
 * riwāyah, exactly as its card and its notification have them
 * (`daily/entry.ts`, `daily/card/cardText.ts`); a tap opens it in the
 * reader. Nothing is drawn where that riwāyah's text is not on the device:
 * another reading in its place would not say so.
 */
import { memo, useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useTranslation } from 'react-i18next';
import { DAILY_CARDS } from '../../config/features';
import { loadAyahCardText, type AyahCardText } from '../../daily/card/cardText';
import { dailyAyahCardSubject } from '../../daily/entry';
import { useAppPalette } from '../../hooks/useAppPalette';
import { ownSideAlign } from '../../i18n/foreignText';
import { useLayoutRtl } from '../../i18n/useLayoutRtl';
import type { RootStackParamList } from '../../navigation/types';
import { findSurah } from '../../quran/quran';
import { useQuranState } from '../../quran/quranState';
import { resolveRiwayah } from '../../quran/riwayat';
import { surahName } from '../../quran/surahName';
import { useActiveEdition } from '../../quran/useActiveEdition';
import { cardEdgeStyle } from '../../theme/chrome';
import { SPACING } from '../../theme/tokens';
import { TYPE, arabicTextStyle } from '../../theme/typography';
import { HOME_TABLE_RADIUS } from './tokens';

function AyahOfDayCardImpl({ day }: { /** The reader's calendar day, as any string that changes with it. */ day: string }) {
  'use no memo'; // reads on every render what the React Compiler
  // cannot see change — resolveRiwayah() (pageCache)
  const { t, i18n } = useTranslation();
  const { palette } = useAppPalette();
  const arabicAlign = ownSideAlign(true, useLayoutRtl());
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const riwayah = resolveRiwayah(useQuranState().prefs.riwayah);
  const active = useActiveEdition();
  // The app in Arabic has no translation of its own: the ayah stands alone,
  // not over an English one nobody asked for.
  const edition = i18n.language.startsWith('ar') ? null : active;
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `day` is the reason to ask again
  const subject = useMemo(() => dailyAyahCardSubject(riwayah), [riwayah, day]);
  const [text, setText] = useState<AyahCardText | null>(null);
  useEffect(() => {
    setText(null);
    if (subject.kind !== 'ayah') return undefined;
    let live = true;
    loadAyahCardText({ surah: subject.surah, from: subject.from, to: subject.to, riwayah, translation: edition, tafsir: null })
      .then(loaded => {
        if (live) setText(loaded);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [subject, riwayah, edition]);
  if (subject.kind !== 'ayah' || !text || text.missing) return null;
  const { surah, from, to } = subject;
  const known = findSurah(surah);
  const name = known ? surahName(known, i18n.language) : '';
  const reference = `${name} \u2068${surah}:${from}${to > from ? `–${to}` : ''}\u2069`;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${t('quran.ayahOfDayTitle')}. ${reference}. ${text.translation ?? ''}`}
      onPress={() => navigation.navigate('QuranSurah', { surahNumber: surah, scrollToAyah: from })}
      style={({ pressed }) => [styles.card, cardEdgeStyle(palette), { backgroundColor: palette.card }, pressed && styles.pressed]}
      testID="home-ayah-of-day"
    >
      <View style={styles.head}>
        <Text style={[styles.label, { color: palette.accentSolid }]}>{t('quran.ayahOfDayTitle')}</Text>
        <Text style={[styles.reference, { color: palette.muted }]} numberOfLines={1}>{reference}</Text>
      </View>
      <Text style={[styles.arabic, { color: palette.text, textAlign: arabicAlign }]}>{text.arabic.map(a => a.text).join(' ۝ ')}</Text>
      {text.translation ? <Text style={[styles.translation, { color: palette.muted }]}>{text.translation}</Text> : null}
      {DAILY_CARDS ? (
        // Its own Pressable: it claims the touch, so the card's press does not also fire.
        <Pressable
          accessibilityRole="button"
          hitSlop={6}
          onPress={() => navigation.navigate('CardEditor', { subject })}
          testID="home-ayah-of-day-make-card"
        >
          <Text style={[styles.make, { color: palette.accentSolid }]}>{t('dailyCard.makeCard')}</Text>
        </Pressable>
      ) : null}
    </Pressable>
  );
}

export const AyahOfDayCard = memo(AyahOfDayCardImpl);

const styles = StyleSheet.create({
  card: { borderRadius: HOME_TABLE_RADIUS, padding: SPACING.lg, gap: SPACING.sm },
  head: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: SPACING.md },
  label: { fontSize: TYPE.footnote.fontSize, fontWeight: '500' },
  reference: { fontSize: TYPE.footnote.fontSize, flexShrink: 1 },
  arabic: {
    fontSize: TYPE.title3.fontSize,
    lineHeight: 40,
    writingDirection: 'rtl',
    ...arabicTextStyle('quran'),
  },
  translation: { fontSize: TYPE.callout.fontSize, lineHeight: TYPE.body.lineHeight },
  pressed: { opacity: 0.6 },
  make: { fontSize: TYPE.footnote.fontSize, fontWeight: '500', marginTop: SPACING.xs },
});
