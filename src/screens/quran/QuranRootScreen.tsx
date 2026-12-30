/**
 * A root's page (docs/quran-word-study-plan.md §5.5): how many places it
 * has, the forms it takes, and every place, by surah. Opened from the word
 * card's root line and from the Qur'an tab's search; the header is the
 * root, spaced.
 *
 *   The forms are chips, most places first; a tap shows only that form's
 *   places, a second tap shows them all again.
 *   A place is its reference, the word as the text writes it, its meaning
 *   (not in Arabic, as the card does not show it there), and the āyah
 *   around the word with the word marked — a stretch of it, so the word is
 *   in view however long the āyah. Where the text cannot be cut into the
 *   corpus's words, the āyah is shown unmarked: never a mark on the wrong
 *   word. A tap opens the reader at the āyah.
 *
 * Read from the index alone (`roots.json`, then a surah's file for the rows
 * on screen); no request. Without the set, it says what it is and offers it.
 */
import React, { memo, useEffect, useMemo, useState } from 'react';
import { Linking, Platform, Pressable, ScrollView, SectionList, StyleSheet, Text, View } from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useTranslation } from 'react-i18next';
import { useAppPalette } from '../../hooks/useAppPalette';
import { ownSideAlign } from '../../i18n/foreignText';
import { useLayoutRtl } from '../../i18n/useLayoutRtl';
import type { RootStackParamList } from '../../navigation/types';
import { useSystemNavigationReserve } from '../../navigation/tabBarInset';
import { cardEdgeStyle } from '../../theme/chrome';
import { RADIUS, SPACING } from '../../theme/tokens';
import { TYPE, arabicTextStyle } from '../../theme/typography';
import { findSurah, loadSurah } from '../../quran/quran';
import { queueQuranDownload } from '../../quran/quranDownloadManager';
import { surahName } from '../../quran/surahName';
import type { RootEntry } from '../../quran/wordStudy/indexBuild';
import { isolate } from '../../quran/wordStudy/labels';
import { bareWord, excerptAround, rootForms, rootSections, type RootPlace } from '../../quran/wordStudy/rootPage';
import { textWords } from '../../quran/wordStudy/textWords';
import { useWordStudy } from '../../quran/wordStudy/useWordStudy';
import { WORD_STUDY_CREDIT_URL } from '../../quran/wordStudy/WordCard';
import { subscribeWordStudy, wordStudyRoots } from '../../quran/wordStudy/wordStudyStore';
import { withArabicUi } from '../../i18n/ArabicUiScope';

type Nav = NativeStackNavigationProp<RootStackParamList>;

/** A surah's bundled Arabic, read once per surah while the page is open. */
const texts = new Map<number, Promise<readonly string[] | null>>();
function surahArabic(surah: number): Promise<readonly string[] | null> {
  const held = texts.get(surah);
  if (held) return held;
  const read = loadSurah(surah).then(
    s => s?.arabic ?? null,
    () => null,
  );
  texts.set(surah, read);
  return read;
}

function useSurahArabic(surah: number): readonly string[] | null {
  const [arabic, setArabic] = useState<readonly string[] | null>(null);
  useEffect(() => {
    let live = true;
    void surahArabic(surah).then(a => {
      if (live) setArabic(a);
    });
    return () => {
      live = false;
    };
  }, [surah]);
  return arabic;
}

/** The root's entry: undefined while reading, null without the set or for a root it lacks. */
function useRootEntry(root: string): RootEntry | null | undefined {
  const [entry, setEntry] = useState<RootEntry | null | undefined>(undefined);
  const [generation, setGeneration] = useState(0);
  useEffect(() => subscribeWordStudy(() => setGeneration(g => g + 1)), []);
  useEffect(() => {
    let live = true;
    void wordStudyRoots().then(
      index => {
        if (live) setEntry(index?.[root] ?? null);
      },
      () => {
        if (live) setEntry(null);
      },
    );
    return () => {
      live = false;
    };
  }, [root, generation]);
  return entry;
}

const PlaceRow = memo(function PlaceRowInner({
  place,
  showMeaning,
  fallbackWord,
  onOpen,
}: {
  place: RootPlace;
  showMeaning: boolean;
  /** The form, for a place whose word the text cannot give. */
  fallbackWord: string;
  onOpen: (surah: number, ayah: number) => void;
}) {
  const { palette } = useAppPalette();
  const align = ownSideAlign(true, useLayoutRtl());
  const study = useWordStudy(place.surah, place.ayah);
  const arabic = useSurahArabic(place.surah);
  const text = arabic?.[place.ayah - 1] ?? '';
  const count = study.words.length;
  const words = useMemo(
    () => (text && count > 0 ? textWords(place.surah, place.ayah, text, count) : null),
    [place.surah, place.ayah, text, count],
  );
  const excerpt = words ? excerptAround(words.map(w => w.text), place.position - 1) : null;
  const meaning = study.words[place.position - 1]?.m ?? '';
  // The pause mark stays in the āyah below, not on the word heading the row.
  const word = excerpt ? bareWord(excerpt.word) : fallbackWord;
  const ref = `${place.surah}:${place.ayah}`;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[ref, word, showMeaning ? meaning : ''].filter(Boolean).join(' — ')}
      onPress={() => onOpen(place.surah, place.ayah)}
      style={({ pressed }) => [
        styles.row,
        { backgroundColor: palette.card, ...cardEdgeStyle(palette) },
        pressed ? styles.pressed : null,
      ]}>
      <View style={styles.rowHead}>
        <Text style={[styles.ref, { color: palette.accentSolid }]}>{ref}</Text>
        <Text style={[styles.word, { color: palette.text }]}>{word}</Text>
        {showMeaning && meaning ? (
          <Text style={[styles.meaning, { color: palette.muted }]} numberOfLines={2}>
            {meaning}
          </Text>
        ) : null}
      </View>
      {excerpt ? (
        <Text style={[styles.ayah, { color: palette.muted, textAlign: align }]}>
          {excerpt.before}
          <Text style={{ color: palette.textSolid, backgroundColor: `${palette.accentSolid}33` }}>{excerpt.word}</Text>
          {excerpt.after}
        </Text>
      ) : text ? (
        <Text style={[styles.ayah, { color: palette.muted, textAlign: align }]} numberOfLines={3}>
          {text}
        </Text>
      ) : null}
    </Pressable>
  );
});

function QuranRootScreenPage() {
  const { t, i18n } = useTranslation();
  const { palette } = useAppPalette();
  const navigation = useNavigation<Nav>();
  const { root } = useRoute<RouteProp<RootStackParamList, 'QuranRoot'>>().params;
  const entry = useRootEntry(root);
  const [form, setForm] = useState<number | null>(null);
  const systemNav = useSystemNavigationReserve();
  const bottom = (Platform.OS === 'android' ? systemNav : 0) + SPACING.xl;
  const arabicUi = i18n.language === 'ar';

  const forms = useMemo(() => (entry ? rootForms(entry) : []), [entry]);
  const sections = useMemo(() => (entry ? rootSections(entry, form) : []), [entry, form]);
  const open = useMemo(
    () => (surah: number, ayah: number) => navigation.push('QuranSurah', { surahNumber: surah, scrollToAyah: ayah }),
    [navigation],
  );

  if (entry === undefined) return <View style={[styles.fill, { backgroundColor: palette.bg }]} />;

  if (entry === null) {
    return (
      // A scroll view for its inset: under the see-through header on iOS, as the list below.
      <ScrollView
        style={[styles.fill, { backgroundColor: palette.bg }]}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.empty}>
        <Text style={[styles.summary, { color: palette.text }]}>
          {t('wordStudy.offerBody', 'The meaning, root and grammar of every word, from the Quranic Arabic Corpus. About 5 MB.')}
        </Text>
        <Pressable
          accessibilityRole="button"
          onPress={() => queueQuranDownload({ kind: 'wordStudy' })}
          style={({ pressed }) => [styles.button, { backgroundColor: palette.accentSolid }, pressed ? styles.pressed : null]}>
          <Text style={[styles.buttonLabel, { color: palette.onAccent }]}>
            {t('downloads.riwayahDownload', 'Download')}
          </Text>
        </Pressable>
      </ScrollView>
    );
  }

  const header = (
    <View style={styles.header}>
      <Text style={[styles.summary, { color: palette.text }]}>
        {t('wordStudy.rootSummary', {
          places: t('wordStudy.rootPlaces', { count: entry.n, defaultValue: '{{count}} places' }),
          inSurahs: t('wordStudy.rootInSurahs', { count: entry.surahs, defaultValue: 'in {{count}} surahs' }),
          defaultValue: '{{places}} {{inSurahs}}',
        })}
      </Text>
      {forms.length > 1 ? (
        <View style={styles.chips}>
          {forms.map(f => {
            const on = form === f.index;
            return (
              <Pressable
                key={f.index}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                accessibilityLabel={`${f.lemma}, ${t('wordStudy.rootPlaces', { count: f.n, defaultValue: '{{count}} places' })}`}
                onPress={() => setForm(on ? null : f.index)}
                // Filled, as the app's chips are (appPalette `controlBg`).
                style={({ pressed }) => [
                  styles.chip,
                  { backgroundColor: on ? palette.accentSolid : palette.controlBg },
                  pressed ? styles.pressed : null,
                ]}>
                <Text style={[styles.chipLemma, { color: on ? palette.onAccent : palette.text }]}>{f.lemma}</Text>
                <Text style={[styles.chipCount, { color: on ? palette.onAccent : palette.muted }]}>{f.n}</Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}
    </View>
  );

  return (
    <SectionList
      style={{ backgroundColor: palette.bg }}
      // Under the see-through header on iOS, as the other pushed lists are.
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={[styles.list, { paddingBottom: bottom }]}
      sections={sections}
      keyExtractor={p => `${p.surah}:${p.ayah}:${p.position}`}
      ListHeaderComponent={header}
      // The source, named and linked where its words are listed, as under
      // the card and the Words tab (plan §3.4).
      ListFooterComponent={
        <Text
          accessibilityRole="link"
          onPress={() => void Linking.openURL(WORD_STUDY_CREDIT_URL)}
          style={[styles.credit, { color: palette.muted }]}>
          {t('wordStudy.credit', 'Quranic Arabic Corpus')}
        </Text>
      }
      stickySectionHeadersEnabled={false}
      initialNumToRender={12}
      windowSize={7}
      renderSectionHeader={({ section }) => {
        // The surah's name and how many of the places are in it: no number
        // and no full stop, which a right-to-left line moves to its far end.
        const meta = findSurah(section.surah);
        const name = meta ? surahName(meta, i18n.language) : String(section.surah);
        const places = t('wordStudy.rootPlaces', { count: section.data.length, defaultValue: '{{count}} places' });
        return <Text style={[styles.section, { color: palette.muted }]}>{`${isolate(name)} · ${places}`}</Text>;
      }}
      renderItem={({ item }) => (
        <PlaceRow
          place={item}
          showMeaning={!arabicUi}
          fallbackWord={entry.lemmas[item.lemma] ?? ''}
          onOpen={open}
        />
      )}
    />
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  empty: { padding: SPACING.xl, gap: SPACING.lg, alignItems: 'flex-start' },
  list: { paddingHorizontal: SPACING.lg, paddingTop: SPACING.md, gap: SPACING.sm },
  header: { gap: SPACING.md, marginBottom: SPACING.sm },
  summary: { fontSize: TYPE.callout.fontSize, lineHeight: 22 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.sm },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.xs,
    borderRadius: RADIUS.lg,
    minHeight: 36,
  },
  chipLemma: { fontSize: TYPE.body.fontSize, lineHeight: 34, ...arabicTextStyle('quran') },
  chipCount: { fontSize: TYPE.footnote.fontSize, fontVariant: ['tabular-nums'] },
  section: { fontSize: TYPE.footnote.fontSize, fontWeight: '600', marginTop: SPACING.md },
  row: { borderRadius: RADIUS.md, padding: SPACING.md, gap: SPACING.xs },
  rowHead: { flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', columnGap: SPACING.sm },
  ref: { fontSize: TYPE.footnote.fontSize, fontVariant: ['tabular-nums'] },
  // The Qur'an's own face, as the verse view sets it, with the room it
  // needs for stacked marks (TranslationSurahScreen `ayahArabic`).
  word: { fontSize: TYPE.title3.fontSize, lineHeight: 44, ...arabicTextStyle('quran') },
  meaning: { flexShrink: 1, fontSize: TYPE.footnote.fontSize },
  ayah: { fontSize: TYPE.body.fontSize, lineHeight: 38, paddingBottom: SPACING.xs, writingDirection: 'rtl', ...arabicTextStyle('quran') },
  credit: { marginTop: SPACING.md, fontSize: TYPE.caption.fontSize, textDecorationLine: 'underline' },
  button: { paddingHorizontal: SPACING.lg, paddingVertical: SPACING.sm, borderRadius: RADIUS.full },
  buttonLabel: { fontSize: TYPE.callout.fontSize, fontWeight: '600' },
  pressed: { opacity: 0.6 },
});

/** Inside `ArabicUiScope`: Arabic and mirrored when Settings › Appearance asks for the Qur'an pages in Arabic. */
export const QuranRootScreen = withArabicUi(QuranRootScreenPage, 'QuranRootScreen', 'quran');
