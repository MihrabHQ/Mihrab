/**
 * The Hifz review, by ear (docs/quran-recite-build.md §4.3; uses-plan §4.1).
 *
 * The review screen keeps its marks as it always has; this hook only adds a
 * second hand that ticks them. The microphone joins "Show the text" on the
 * reciting bar; each āyah the session decides is passed to `onMark` once,
 * and never one the reader marked by hand (the hand always wins). The
 * session ending at the portion's last word calls `onDone` (the grade
 * sheet). Leaving the screen, or going back to the read-over, stops it.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Linking, Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { ChoiceSheet } from '../../components/ui/ChoiceSheet';
import { useAppPalette } from '../../hooks/useAppPalette';
import { MihrabRecite } from '../../native/mihrabRecite';
import { RADIUS, SPACING } from '../../theme/tokens';
import { ayahIndexOf } from '../ayahIndex';
import { HIFZ_COLOR, hifzInk } from '../hifz';
import { startQuranDownload } from '../quranDownloadManager';
import { appReciteSession } from './nativeEngine';
import { RECITE_DOWNLOAD_BYTES } from './reciteSource';
import { hasReciteModel } from './reciteStore';
import type { ReciteWhere } from './session';
import { useReciteSnapshot } from './sessionStore';

/**
 * Whether this build offers listening at all. Debug builds of Android only,
 * until T14 adds the permission to release builds and switches it on.
 */
export function reciteAvailable(): boolean {
  return __DEV__ && MihrabRecite != null;
}

let appStateWatched = false;
function watchAppState() {
  if (appStateWatched) return;
  appStateWatched = true;
  AppState.addEventListener('change', s => {
    if (s !== 'active') appReciteSession()?.stopRecite('background');
  });
}

export function useReviewRecite(opts: {
  reciting: boolean;
  surah: number;
  from: number;
  to: number;
  handMarked: ReadonlySet<number>;
  onMark: (ayah: number, mark: 'knew' | 'missed') => void;
  onDone: () => void;
}) {
  const { reciting, surah, from, to, handMarked, onMark, onDone } = opts;
  const snap = useReciteSnapshot();
  const absFrom = ayahIndexOf(surah, from);
  const absTo = ayahIndexOf(surah, to);
  const mine = snap.where?.kind === 'review' && snap.where.from === absFrom && snap.where.to === absTo;
  const active = mine && (snap.phase === 'preparing' || snap.phase === 'finding' || snap.phase === 'listening' || snap.phase === 'paused');
  const [firstSheet, setFirstSheet] = useState(false);
  const asked = useRef(false);
  const applied = useRef(new Map<number, string>());
  const done = useRef(false);

  const start = useCallback(async () => {
    const session = appReciteSession();
    if (!session) return;
    watchAppState();
    if (snap.reason === 'blocked') {
      void Linking.openSettings();
      return;
    }
    if (!(await hasReciteModel())) {
      setFirstSheet(true);
      return;
    }
    asked.current = true;
    applied.current = new Map();
    done.current = false;
    const where: ReciteWhere = { kind: 'review', portionIds: [], from: absFrom, to: absTo, practice: false };
    void session.startRecite(where);
  }, [absFrom, absTo, snap.reason]);

  const stop = useCallback(() => appReciteSession()?.stopRecite('stop'), []);

  // Each āyah the session decides, once, unless the hand got there first.
  useEffect(() => {
    if (!mine) return;
    for (const [key, mark] of snap.ayahs) {
      if (mark === 'unchecked') continue;
      const [s, a] = key.split(':').map(Number);
      if (s !== surah || a < from || a > to || handMarked.has(a)) continue;
      if (applied.current.get(a) === mark) continue;
      applied.current.set(a, mark);
      onMark(a, mark);
    }
  }, [mine, snap.ayahs, surah, from, to, handMarked, onMark]);

  useEffect(() => {
    if (mine && snap.phase === 'ended' && snap.endedWhy === 'end' && !done.current) {
      done.current = true;
      onDone();
    }
  }, [mine, snap.phase, snap.endedWhy, onDone]);

  // Back to the read-over: the text is shown, so the microphone has nothing to check.
  useEffect(() => {
    if (!reciting && active) appReciteSession()?.stopRecite('stop');
  }, [reciting, active]);

  // Leaving the screen ends it.
  useEffect(() => () => {
    const s = appReciteSession();
    const w = s?.getSnapshot().where;
    if (w?.kind === 'review' && w.from === absFrom && w.to === absTo) s?.stopRecite('leave');
  }, [absFrom, absTo]);

  return { available: reciteAvailable(), active, snap: mine ? snap : null, start, stop, firstSheet, setFirstSheet };
}

/** The microphone on the reciting bar: off, or listening with the level. */
export function ReciteMicButton(props: {
  active: boolean;
  level: number;
  onPress: () => void;
}) {
  const { t } = useTranslation();
  const { isDark } = useAppPalette();
  // The review bar's own green: filled while listening, an outline when not.
  const green = hifzInk(isDark);
  const ink = props.active ? ON_HIFZ : green;
  return (
    <Pressable
      testID="hifz-recite-mic"
      accessibilityRole="button"
      accessibilityState={{ selected: props.active }}
      accessibilityLabel={props.active ? t('recite.micOff', 'Stop listening') : t('recite.micOn', 'Listen while I recite')}
      hitSlop={6}
      onPress={props.onPress}
      style={({ pressed }) => [
        styles.mic,
        { borderColor: green, backgroundColor: props.active ? HIFZ_COLOR : 'transparent' },
        pressed && { opacity: 0.7 },
      ]}>
      <View style={[styles.capsule, { borderColor: ink }]} />
      <View style={[styles.stem, { backgroundColor: ink }]} />
      {props.active ? (
        <View style={[styles.level, { backgroundColor: ink, transform: [{ scaleX: 0.3 + 0.7 * Math.min(1, props.level) }] }]} />
      ) : null}
    </Pressable>
  );
}

/** The line under the title while listening, or why it is not. */
export function useReciteLine(snap: ReturnType<typeof useReviewRecite>['snap']): string | null {
  const { t } = useTranslation();
  if (!snap) return null;
  if (snap.reason === 'no-permission' || snap.reason === 'blocked') return t('recite.needsMic', 'Mihrab needs the microphone to listen.');
  if (snap.reason === 'busy') return t('recite.micBusy', 'Another app is using the microphone.');
  if (snap.reason) return t('recite.couldNotStart', 'Listening could not start.');
  if (snap.silentInput) return t('recite.noSound', 'No sound is coming from the microphone.');
  if (snap.phase === 'preparing') return t('recite.preparing', 'Getting ready to listen…');
  if (snap.phase === 'finding' || snap.phase === 'listening') {
    return snap.stuck ? t('recite.stuck', 'Take your time — tap the ayah to see it.') : t('recite.listening', 'Listening — recite from memory');
  }
  return null;
}

/** The first time: what listening is, its size, and that nothing leaves the phone. */
export function ReciteFirstSheet(props: { visible: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  const mb = Math.round(RECITE_DOWNLOAD_BYTES / 1e6);
  return (
    <ChoiceSheet
      visible={props.visible}
      onClose={props.onClose}
      title={t('recite.firstTitle', 'Recite aloud and Mihrab follows you')}
      note={[
        t('recite.firstPrivate', 'Your voice never leaves this phone, and nothing is recorded.'),
        t('recite.firstLimits', 'It hears words, not vowels or tajwīd, and it hears whoever is nearest.'),
      ].join(' ')}
      choices={[
        {
          id: 'download',
          title: t('recite.download', 'Download'),
          subtitle: t('recite.firstSize', { defaultValue: '{{mb}} MB, once', mb }),
          onPress: () => {
            startQuranDownload({ kind: 'recite' });
            props.onClose();
          },
        },
      ]}
    />
  );
}

/** What sits on the filled green: the bar's "Show the text" uses the same. */
const ON_HIFZ = '#fff';

const styles = StyleSheet.create({
  mic: {
    width: 40,
    height: 40,
    borderRadius: RADIUS.full,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    marginStart: SPACING.xs,
  },
  capsule: { width: 10, height: 15, borderRadius: 5, borderWidth: 2 },
  stem: { width: 2, height: 4, borderRadius: 1 },
  level: { position: 'absolute', bottom: 5, width: 18, height: 2, borderRadius: 1 },
});
