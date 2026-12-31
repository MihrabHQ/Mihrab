/**
 * A dua that is an ayah, or a whole surah, heard in the reader's own voice of
 * the Quran: the app's one player, asked for that passage and no more. What
 * was started here stops as its card goes away.
 */
import { useEffect, useRef } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { DuaVerse } from '../../duas/duaSource';
import { useAppPalette } from '../../hooks/useAppPalette';
import { getPlaybackStatus, playRange, stopPlayback, usePlaybackStatus } from '../../quran/audio/playback';
import { PlayIcon } from '../../quran/audio/PlaybackIcons';
import { WholeSurahNotice } from '../../quran/audio/WholeSurahNotice';
import { useQuranState } from '../../quran/quranState';
import { resolveRiwayah } from '../../quran/riwayat';
import { StopIcon } from '../../theme/icons';
import { quiet } from '../../utils/quiet';

const within = (at: { surah: number; ayah: number } | null, v: DuaVerse) =>
  at !== null && at.surah === v.surah && at.ayah >= v.from && at.ayah <= v.to;

export function DuaListenButton({ verse, title }: { verse: DuaVerse; title: string }) {
  const { t } = useTranslation();
  const { palette } = useAppPalette();
  const status = usePlaybackStatus();
  const hafs = resolveRiwayah(useQuranState().prefs.riwayah) === 'hafs';
  /** Started here, and still what is heard: another recitation begun since is not this card's to stop. */
  const started = useRef(false);
  const { surah, from, to } = verse;
  const on = within(status.active, verse) && (status.playing || status.loading);
  useEffect(
    () => () => {
      if (started.current && within(getPlaybackStatus().active, { surah, from, to })) void stopPlayback().catch(e => quiet('duas/listen', e));
      started.current = false;
    },
    [surah, from, to],
  );
  // The numbers on a card are Hafs's. Another riwayah counts some ayahs otherwise, and would play the one beside it.
  if (!hafs) return null;
  const toggle = () => {
    started.current = !on;
    const done = on ? stopPlayback() : playRange({ surah, ayah: from }, { surah, ayah: to }, { useRepeats: false });
    done.catch(e => quiet('duas/listen', e));
  };
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={on ? t('common.stop') : t('duas.listen', { title })}
      hitSlop={10}
      onPress={toggle}
      style={({ pressed }) => [styles.button, { opacity: pressed ? 0.6 : 1 }]}
      testID={`dua-listen-${surah}-${from}`}
    >
      {on ? <StopIcon size={18} color={palette.accentSolid} /> : <PlayIcon size={18} color={String(palette.mutedSolid)} />}
    </Pressable>
  );
}

/** Why nothing is heard, where the voice has to be downloaded first. */
export function DuaListenNotice({ verse }: { verse: DuaVerse }) {
  const { active, needsDownload } = usePlaybackStatus();
  return needsDownload && within(active, verse) ? (
    <WholeSurahNotice reciterId={needsDownload.reciterId} missingSurah={needsDownload.surah} reason={needsDownload.reason} />
  ) : null;
}

const styles = StyleSheet.create({ button: { padding: 2 } });
