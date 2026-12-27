/**
 * The ayah of the day on the Qur'an tab, for a reader who has it on
 * (Settings → Quran).
 *
 * CLOSED TO BEGIN WITH, and the reader's choice is remembered: open, it is
 * several lines between someone and the surah list, every day. Closed, it is
 * a card of the shelf (`QuranShelf`) with the translation's first lines, so
 * that there is something to open it for. Open, it stands under the shelf
 * and nothing of it is cut: the day's pick WITH the ayat that
 * complete it, in the reader's own riwāyah, as Today, its card and its
 * notification have them (`daily/entry.ts`, `daily/card/cardText.ts`).
 */
// hover-ok: a card's own pressables, as the cards it sits among.
import { useEffect, useMemo, useState } from 'react';
import { Pressable, Share, StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useTranslation } from 'react-i18next';
import { ChoiceSheet } from '../../components/ui/ChoiceSheet';
import { DAILY_CARDS } from '../../config/features';
import { usePrayerSettings } from '../../context/PrayerSettingsContext';
import { loadAyahCardText, type AyahCardText } from '../../daily/card/cardText';
import { dailyAyahCardSubject } from '../../daily/entry';
import { useAppPalette } from '../../hooks/useAppPalette';
import { ownSideAlign } from '../../i18n/foreignText';
import { useLayoutRtl } from '../../i18n/useLayoutRtl';
import type { RootStackParamList } from '../../navigation/types';
import { ShareAyahRangeSheet } from '../../quran/mushaf/ShareAyahRangeSheet';
import { NO_TEXT_SELECTION } from '../../quran/noTextSelection';
import { findPageForAyah } from '../../quran/pages';
import { findSurah } from '../../quran/quran';
import { setQuranPrefs, useQuranState } from '../../quran/quranState';
import type { RiwayahId } from '../../quran/riwayat';
import { surahName } from '../../quran/surahName';
import { resolveTafsirEdition } from '../../quran/tafsir';
import { useActiveEdition } from '../../quran/useActiveEdition';
import { useVerseOfTheDay } from '../../quran/useVerseOfTheDay';
import { ayahShareText, ayahWithTafsirShareText } from '../../share/shareText';
import { cardEdgeStyle } from '../../theme/chrome';
import { RADIUS, SPACING } from '../../theme/tokens';
import { TYPE, arabicTextStyle } from '../../theme/typography';
import { ShelfTile } from './ShelfTile';

/** A tafsir longer than this opens at four lines, with "Show more". */
const LONG_TAFSIR = 220;

type Props = {
  riwayah: RiwayahId;
  /** On the shelf, closed: the card's width. Without it, the open passage. */
  tile?: number;
};

export function AyahOfDay({ riwayah, tile }: Props) {
  // Compiled beside one that is not, its cache takes the name fast refresh
  // gives the other (`_c`), and a development build stops on it.
  'use no memo';
  const { verseOfDay, verseOfDayOpen } = useQuranState().prefs;
  // Off, or drawn by the other of the two, nothing is mounted under this,
  // and so nothing is read.
  if (!verseOfDay || verseOfDayOpen === (tile != null)) return null;
  return <AyahOfDayShown riwayah={riwayah} tile={tile} />;
}

function AyahOfDayShown({ riwayah, tile }: Props) {
  'use no memo'; // reads on every render what the React Compiler
  // cannot see change — surahName() (i18n.language), findPageForAyah() (pageCache)
  const { t, i18n } = useTranslation();
  const { palette } = useAppPalette();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const layoutRtl = useLayoutRtl();
  const arabicAlign = ownSideAlign(true, layoutRtl);
  // A translation in Latin letters on a page set in Arabic keeps to its own side.
  const ownWay = (words: string) => {
    const rtl = /[\u0590-\u08FF]/.test(words);
    return { writingDirection: rtl ? ('rtl' as const) : ('ltr' as const), textAlign: ownSideAlign(rtl, layoutRtl) };
  };
  // What is read beside the Arabic follows the app's language, not this page's.
  const { settings } = usePrayerSettings('language');
  const { prefs } = useQuranState();
  const active = useActiveEdition();
  // The app in Arabic has no translation of its own: the ayah stands alone.
  const edition = settings.language === 'ar' ? null : active;
  const tafsirEdition = resolveTafsirEdition(prefs.tafsirEditionId, settings.language);
  const withTafsir = prefs.companionMode === 'tafsir';
  const open = tile == null;
  const [allTafsir, setAllTafsir] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [rangeOpen, setRangeOpen] = useState(false);

  // Asked again when the day turns: the hook's ref changes with it.
  const day = useVerseOfTheDay();
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `day` is the reason to ask again
  const subject = useMemo(() => dailyAyahCardSubject(riwayah), [riwayah, day]);
  const [text, setText] = useState<AyahCardText | null>(null);
  const tafsirId = open && withTafsir ? (tafsirEdition?.id ?? null) : null;
  useEffect(() => {
    if (subject.kind !== 'ayah') return undefined;
    let live = true;
    loadAyahCardText({ surah: subject.surah, from: subject.from, to: subject.to, riwayah, translation: edition, tafsir: tafsirId })
      .then(loaded => {
        if (live) setText(loaded);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [subject, riwayah, edition, tafsirId]);

  if (subject.kind !== 'ayah' || !text || text.missing) return null;
  const { surah, from, to } = subject;
  const known = findSurah(surah);
  const name = known ? surahName(known, i18n.language) : '';
  const reference = `${name} \u2068${surah}:${from}${to > from ? `–${to}` : ''}\u2069`;
  const arabic = text.arabic.map(a => a.text).join(' ۝ ');
  const title = t('quran.ayahOfDayTitle', 'Ayah of the day');

  const send = (message: string) => Share.share({ message }).catch(() => undefined);
  const shareWithTafsir = async () => {
    const read = tafsirEdition
      ? await loadAyahCardText({ surah, from, to, riwayah, translation: null, tafsir: tafsirEdition.id }).catch(() => null)
      : null;
    if (!tafsirEdition || !read?.tafsir) {
      // Nothing to send: open the ayah's tafsir in the reader, where its own
      // loader and empty state are, rather than sending an empty explanation.
      navigation.navigate('QuranSurah', { surahNumber: surah, scrollToAyah: from, tafsirAyah: from });
      return;
    }
    void send(ayahWithTafsirShareText({ arabic, tafsir: read.tafsir, edition: tafsirEdition.label, reference }));
  };

  if (tile != null) {
    const closed = text.translation ?? arabic;
    return (
      <ShelfTile
        width={tile}
        kicker={title}
        aside={reference}
        text={closed}
        textLines={text.translation ? 2 : 1}
        textStyle={text.translation ? ownWay(closed) : [styles.arabic, { textAlign: arabicAlign }]}
        label={`${title} · ${reference}. ${text.translation ?? ''}`}
        onPress={() => setQuranPrefs({ verseOfDayOpen: true })}
        testID="quran-ayah-of-day"
      />
    );
  }

  return (
    <View style={[styles.card, { backgroundColor: palette.card, ...cardEdgeStyle(palette) }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: true }}
        accessibilityLabel={`${title} · ${reference}`}
        testID="quran-ayah-of-day"
        hitSlop={8}
        onPress={() => setQuranPrefs({ verseOfDayOpen: false })}
        style={styles.head}>
        <Text style={[styles.label, { color: palette.muted }]} numberOfLines={1}>
          {title}
        </Text>
        <Text style={[styles.reference, { color: palette.accentSolid }]} numberOfLines={1}>
          {reference}
        </Text>
        <Text style={[styles.chevron, { color: palette.muted }]}>⌃</Text>
      </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('quran.openInReader', 'Open in the reader')}
          onPress={() =>
            navigation.navigate('QuranSurah', {
              surahNumber: surah,
              scrollToAyah: from,
              initialPage: findPageForAyah(surah, from, riwayah),
            })
          }
          style={styles.body}>
          <Text style={[styles.arabic, { color: palette.text, textAlign: arabicAlign }]}>{arabic}</Text>
          {withTafsir ? (
            <Text
              numberOfLines={allTafsir ? undefined : 4}
              style={[styles.translation, { color: palette.muted }, text.tafsir ? ownWay(text.tafsir) : null]}>
              {text.tafsir ??
                t(
                  'quran.tafsirUnavailable',
                  'Tafsir unavailable — connect to the internet once to download it.',
                )}
            </Text>
          ) : text.translation ? (
            <Text style={[styles.translation, { color: palette.muted }, ownWay(text.translation)]}>{text.translation}</Text>
          ) : null}
        </Pressable>
        <View style={styles.actions}>
          <Pressable accessibilityRole="button" hitSlop={8} onPress={() => setShareOpen(true)} testID="quran-votd-share">
            <Text style={[styles.action, { color: palette.accentSolid }]}>{t('common.share', 'Share')}</Text>
          </Pressable>
          {withTafsir && (text.tafsir?.length ?? 0) > LONG_TAFSIR ? (
            <Pressable accessibilityRole="button" hitSlop={8} onPress={() => setAllTafsir(v => !v)}>
              <Text style={[styles.action, { color: palette.accentSolid }]}>
                {allTafsir ? t('quran.showLess', 'Show less') : t('quran.showMore', 'Show more')}
              </Text>
            </Pressable>
          ) : null}
        </View>
      {/* The reader's share, here too: the text, with the tafsir, as an
          image, or several ayahs. */}
      <ChoiceSheet
        visible={shareOpen}
        onClose={() => setShareOpen(false)}
        title={t('common.share', 'Share')}
        subject={reference}
        choices={[
          {
            id: 'text',
            title: t('quran.shareAsText', 'Share the text'),
            subtitle: t('quran.shareAsTextHelp', 'The ayah, your translation and the reference'),
            onPress: () => void send(ayahShareText({ arabic, translation: text.translation ?? '', reference })),
          },
          {
            id: 'tafsir',
            title: t('quran.shareWithTafsir', 'Share with the tafsir'),
            subtitle: t('quran.shareWithTafsirHelp', {
              defaultValue: 'The ayah and {{edition}}, instead of the translation',
              edition: tafsirEdition?.label ?? '',
            }),
            onPress: () => void shareWithTafsir(),
          },
          ...(DAILY_CARDS
            ? [
                {
                  id: 'image',
                  title: t('quran.shareAsImage', 'Share as image'),
                  subtitle: t('dailyCard.makeCard'),
                  onPress: () => navigation.navigate('CardEditor', { subject }),
                },
              ]
            : []),
          {
            id: 'range',
            title: t('quran.shareRange', 'Several ayahs'),
            subtitle: t('quran.shareRangeHelp', {
              defaultValue: 'From this ayah on in {{surah}}, to share or to copy',
              surah: name,
            }),
            onPress: () => setRangeOpen(true),
          },
        ]}
      />
      <ShareAyahRangeSheet
        visible={rangeOpen}
        onClose={() => setRangeOpen(false)}
        surah={surah}
        ayah={text.hafs[0]}
        riwayah="hafs"
        edition={active}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { padding: SPACING.md, borderRadius: RADIUS.md, gap: SPACING.sm },
  head: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm },
  label: { flex: 1, minWidth: 0, fontSize: TYPE.label.fontSize },
  reference: { flexShrink: 1, fontSize: TYPE.label.fontSize, fontWeight: '500' },
  chevron: { fontSize: TYPE.callout.fontSize, fontWeight: '500' },
  body: { gap: SPACING.sm },
  arabic: {
    fontSize: TYPE.title3.fontSize,
    lineHeight: 40,
    writingDirection: 'rtl',
    ...arabicTextStyle('quran'),
    ...NO_TEXT_SELECTION,
  },
  translation: { fontSize: TYPE.footnote.fontSize, lineHeight: 20 },
  actions: { flexDirection: 'row', gap: SPACING.lg },
  action: { fontSize: TYPE.label.fontSize, fontWeight: '500' },
});
