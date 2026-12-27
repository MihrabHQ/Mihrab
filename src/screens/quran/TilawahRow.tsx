/**
 * The way into Tilāwah: one row, in the same place whatever else the tab has.
 *
 * It says what it does before what it is called. "Tilawah" beside a pair of
 * headphones told nobody who did not know the word that the Quran is heard
 * here; so the row leads with a play button, the only one on the page, and
 * the words "Listen to the Quran". Once something has been heard it carries
 * on from there; while something plays it is the player: the surah, the
 * ayah, the reciter, how far along, and the next surah, which has no
 * meaning before that.
 *
 * It reads the same store the screen does, so the two never disagree
 * about what is playing, and starts a listen the same way (`listenFrom`
 * where the listening got to, never the reading marker: `listenProgress`).
 */
// hover-ok: a list row, as the rows it sits among.
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useTranslation } from 'react-i18next';
import { useAppPalette } from '../../hooks/useAppPalette';
import type { RootStackParamList } from '../../navigation/types';
import { NextIcon, PauseIcon, PlayIcon, TilawahIcon } from '../../quran/audio/PlaybackIcons';
import { useListenProgress } from '../../quran/audio/listenProgress';
import {
  ayahsIn,
  listenFrom,
  listenNextSurah,
  pausePlayback,
  resumePlayback,
  SURAHS,
  usePlaybackStatus,
} from '../../quran/audio/playback';
import { findReciter } from '../../quran/audio/reciters';
import { surahName } from '../../quran/surahName';
import { cardEdgeStyle } from '../../theme/chrome';
import { RADIUS, SPACING } from '../../theme/tokens';
import { TYPE } from '../../theme/typography';

export function TilawahRow() {
  'use no memo'; // reads on every render what the React Compiler
  // cannot see change — surahName() (i18n.language), ayahsIn() (queueRiwayah)
  const { t, i18n } = useTranslation();
  const { palette } = useAppPalette();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const status = usePlaybackStatus();

  // What the row is about: what is playing, else what play would start.
  // Where the last LISTEN got to — the reading marker is the muṣḥaf's
  // (see `listenProgress`).
  const resume = useListenProgress();
  const shown =
    SURAHS.find(s => s.number === (status.active?.surah ?? resume?.surah ?? 1)) ?? SURAHS[0];
  const { active } = status;
  const name = surahName(shown, i18n.language);
  const word = t('quran.listenTitle', 'Tilawah');
  const total = active ? ayahsIn(active.surah) : 0;
  const title = active
    ? name
    : resume
      ? t('quran.tilawahContinueListening', 'Carry on listening')
      : t('quran.tilawahDoorSub', 'Listen to the Quran');
  const subtitle = active
    ? `${t('quran.tilawahAyahOf', {
        defaultValue: 'Ayah {{done}} of {{total}}',
        done: active.ayah,
        total,
      })} · ${findReciter(status.reciterId).name}`
    : `${word} · ${name}${resume ? ` \u2068${resume.surah}:${resume.ayah}\u2069` : ''}`;

  const togglePlay = () => {
    if (status.playing) {
      void pausePlayback();
      return;
    }
    if (status.active) {
      void resumePlayback();
      return;
    }
    void listenFrom(shown.number, resume?.ayah ?? 1);
  };

  return (
    <View style={[styles.row, { backgroundColor: palette.card, ...cardEdgeStyle(palette) }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={status.playing ? t('quran.pause', 'Pause') : `${t('quran.play', 'Play')} · ${name}`}
        hitSlop={8}
        onPress={togglePlay}
        testID="quran-listen-play"
        style={({ pressed }) => [
          styles.play,
          { backgroundColor: palette.accentSolid },
          pressed && styles.pressed,
        ]}>
        {status.loading ? (
          <ActivityIndicator size="small" color={String(palette.onAccent)} />
        ) : status.playing ? (
          <PauseIcon color={String(palette.onAccent)} size={16} />
        ) : (
          <PlayIcon color={String(palette.onAccent)} size={16} />
        )}
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${word} — ${title} · ${subtitle}`}
        onPress={() => navigation.navigate('QuranListen')}
        testID="quran-listen"
        style={({ pressed }) => [styles.body, pressed && styles.pressed]}>
        <View style={styles.text}>
          <Text style={[styles.title, { color: palette.text }]} numberOfLines={1}>
            {title}
          </Text>
          <Text style={[styles.sub, { color: palette.muted }]} numberOfLines={1}>
            {subtitle}
          </Text>
          {active && total > 0 ? (
            <View style={[styles.track, { backgroundColor: palette.accentBg }]}>
              <View
                style={[
                  styles.fill,
                  { backgroundColor: palette.accentSolid, width: `${Math.min(100, (active.ayah / total) * 100)}%` },
                ]}
              />
            </View>
          ) : null}
        </View>
        {active ? null : <TilawahIcon color={palette.mutedSolid} size={18} />}
      </Pressable>
      {active ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('quran.tilawahNextSurah', { defaultValue: 'Next surah' })}
          hitSlop={8}
          onPress={() => void listenNextSurah()}
          style={({ pressed }) => [styles.next, pressed && styles.pressed]}>
          <NextIcon color={palette.textSolid} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: RADIUS.md,
    paddingVertical: SPACING.sm + 2,
    paddingHorizontal: SPACING.md,
    gap: SPACING.md,
  },
  body: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: SPACING.md, minWidth: 0 },
  text: { flex: 1, minWidth: 0 },
  title: { fontSize: TYPE.callout.fontSize, fontWeight: '500' },
  sub: { fontSize: TYPE.footnote.fontSize, marginTop: 1, fontVariant: ['tabular-nums'] },
  track: { height: 3, borderRadius: 2, marginTop: SPACING.xs + 2, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 2 },
  play: { width: 36, height: 36, borderRadius: RADIUS.full, alignItems: 'center', justifyContent: 'center' },
  next: { width: 36, height: 36, borderRadius: RADIUS.full, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.6 },
});
