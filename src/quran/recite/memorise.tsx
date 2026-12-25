/**
 * Memorise a new portion, by ear (docs/quran-recite-uses-plan.md §4.3).
 *
 * "Memorise from here" in the āyah sheet. One question — to which āyah — is
 * answered for the reader: ten on, or the surah's end. Then the app drives,
 * one line on the bar saying the step, for each āyah:
 *
 *   1. Listen      the reader's own reciter plays it (one switch on the bar
 *                  turns this off; skipped when the audio will not play);
 *                  the microphone is closed while it plays.
 *   2. Read it     shown; recite; words light.
 *   3. From memory hidden; recite; words appear.
 *   4. Join        from the second āyah: hidden, from the start of the group
 *                  (up to five āyahs) to here.
 *
 * A step heard clean moves on by itself (rule E1). A step with a miss
 * repeats once; then the bar offers Again and Move on and waits. Stopping
 * keeps the place on this device. At the end, if the range is not already
 * held, one offer: mark it as being memorised (`markRange(…, 'learning')`).
 *
 * Not yet: a long āyah taken in phrases at its pause marks (§4.3) — each
 * āyah is one step whatever its length.
 */
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useAppPalette } from '../../hooks/useAppPalette';
import appStorage from '../../storage/appStorage';
import { TYPE } from '../../theme/typography';
import { RADIUS, SPACING } from '../../theme/tokens';
import { quiet } from '../../utils/quiet';
import { playRange, usePlaybackStatus } from '../audio/playback';
import { ayahCount, ayahIndexOf } from '../ayahIndex';
import { dayOf, markRange } from '../hifz';
import { updateHifz, useQuranHifz } from '../quranState';
import { appReciteSession } from './nativeEngine';
import { hasReciteModel } from './reciteStore';
import type { MemoriseStep } from './session';
import { useReciteSnapshot } from './sessionStore';
import { useReciteLine } from './useReviewRecite';

export const MEMORISE_KEY = 'mihrab.recite.memorise.v1';
/** Āyahs joined at most, before a new group begins. */
export const JOIN_GROUP = 5;
/** Āyahs a new portion runs to by default. */
export const MEMORISE_SPAN = 10;

export type MemorisePlace = {
  surah: number;
  from: number;
  to: number;
  ayah: number;
  step: MemoriseStep | 'join';
  groupStart: number;
  /** Tries of this step that had a miss. */
  tries: number;
  /** Listen first (the switch on the bar). */
  listen: boolean;
  done?: boolean;
};

/** The step after a clean one (pure, tested). */
export function nextStep(m: MemorisePlace): MemorisePlace {
  const base = { ...m, tries: 0 };
  switch (m.step) {
    case 'listen':
      return { ...base, step: 'read' };
    case 'read':
      return { ...base, step: 'cover' };
    case 'cover':
      if (m.ayah > m.groupStart) return { ...base, step: 'join' };
      break;
    default:
      break;
  }
  // On to the next āyah, or done.
  if (m.ayah >= m.to) return { ...base, done: true };
  const ayah = m.ayah + 1;
  const groupStart = ayah - m.groupStart >= JOIN_GROUP ? ayah : m.groupStart;
  return { ...base, ayah, groupStart, step: m.listen ? 'listen' : 'read' };
}

/** What a step listens to: one āyah, or the group joined to here. */
export function stepSpan(m: MemorisePlace): { from: number; to: number } {
  const first = m.step === 'join' ? m.groupStart : m.ayah;
  return { from: ayahIndexOf(m.surah, first), to: ayahIndexOf(m.surah, m.ayah) };
}

/** Where a new portion starts and ends: ten āyahs on, or the surah's end. */
export function newPlace(surah: number, from: number, listen: boolean): MemorisePlace {
  const to = Math.min(ayahCount(surah), from + MEMORISE_SPAN - 1);
  return { surah, from, to, ayah: from, step: listen ? 'listen' : 'read', groupStart: from, tries: 0, listen };
}

async function save(m: MemorisePlace | null) {
  try {
    if (m) await appStorage.setItem(MEMORISE_KEY, JSON.stringify(m));
    else await appStorage.removeItem(MEMORISE_KEY);
  } catch (e) {
    quiet('quran/recite/memorise', e);
  }
}

export function useMemorise(surah: number) {
  const snap = useReciteSnapshot();
  const playback = usePlaybackStatus();
  const hifz = useQuranHifz();
  const [place, setPlace] = useState<MemorisePlace | null>(null);
  /** Driving now (not a kept place waiting to be continued). */
  const [running, setRunning] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const [firstSheet, setFirstSheet] = useState(false);
  const played = useRef(false);
  const handled = useRef<string | null>(null);

  // A kept place for this surah, offered to be continued.
  useEffect(() => {
    let live = true;
    void appStorage.getItem(MEMORISE_KEY).then(raw => {
      const m = raw ? (JSON.parse(raw) as MemorisePlace) : null;
      if (live && m && m.surah === surah && !m.done) setPlace(m);
    }).catch(() => undefined);
    return () => { live = false; };
  }, [surah]);

  const go = useCallback((m: MemorisePlace) => {
    setPlace(m);
    setWaiting(false);
    handled.current = null;
    void save(m.done ? null : m);
  }, []);

  // Run the step: play it, or listen for it.
  useEffect(() => {
    if (!running || !place || place.done || waiting) return;
    const session = appReciteSession();
    if (place.step === 'listen') {
      session?.stopRecite('stop');
      played.current = false;
      playRange({ surah: place.surah, ayah: place.ayah }, { surah: place.surah, ayah: place.ayah }, { useRepeats: false }).catch(() => {
        // No audio here and no connection: the step is skipped, as it says.
        go(nextStep(place));
      });
      return;
    }
    const span = stepSpan(place);
    void session?.startRecite({ kind: 'memorise', from: span.from, to: span.to, step: place.step === 'join' ? 'recite' : place.step });
  }, [running, place, waiting, go]);

  // The reciter finished the āyah: the microphone opens on the next step.
  useEffect(() => {
    if (!running || place?.step !== 'listen') return undefined;
    if (playback.playing) played.current = true;
    else if (played.current && !playback.loading) {
      played.current = false;
      // 300 ms of quiet after the reciter, so its last word is not heard as the reader's.
      const h = setTimeout(() => go(nextStep(place)), 300);
      return () => clearTimeout(h);
    }
    return undefined;
  }, [running, place, playback.playing, playback.loading, go]);

  // A step heard to its end: clean moves on; a miss repeats once, then waits.
  useEffect(() => {
    if (!running || !place || snap.where?.kind !== 'memorise') return;
    if (snap.phase !== 'ended' || snap.endedWhy !== 'end') return;
    const key = `${place.ayah}:${place.step}:${place.tries}`;
    if (handled.current === key) return;
    handled.current = key;
    const missed = [...snap.ayahs.values()].some(m => m === 'missed');
    if (!missed) go(nextStep(place));
    else if (place.tries < 1) go({ ...place, tries: place.tries + 1 });
    else setWaiting(true);
  }, [running, place, snap.where, snap.phase, snap.endedWhy, snap.ayahs, go]);

  const start = useCallback(async (from: number, listen = true) => {
    if (!(await hasReciteModel())) {
      setFirstSheet(true);
      return;
    }
    go(newPlace(surah, from, listen));
    setRunning(true);
  }, [surah, go]);

  const resume = useCallback(async () => {
    if (!place) return;
    if (!(await hasReciteModel())) {
      setFirstSheet(true);
      return;
    }
    // The step restarts, whatever it was doing when it was left.
    go({ ...place, tries: 0 });
    setRunning(true);
  }, [place, go]);

  const stop = useCallback(() => {
    appReciteSession()?.stopRecite('stop');
    setRunning(false);
  }, []);

  const again = useCallback(() => place && go({ ...place, tries: 0 }), [place, go]);
  const moveOn = useCallback(() => place && go(nextStep(place)), [place, go]);
  const toggleListen = useCallback(() => place && go({ ...place, listen: !place.listen }), [place, go]);
  const dismiss = useCallback(() => {
    setPlace(null);
    setRunning(false);
    void save(null);
  }, []);

  /** Already held: it runs as practice and offers nothing at the end. */
  const held =
    place != null &&
    (hifz?.portions ?? []).some(p => p.start <= ayahIndexOf(place.surah, place.from) && p.end >= ayahIndexOf(place.surah, place.to));
  const markIt = useCallback(() => {
    if (!place) return;
    const now = Date.now();
    updateHifz(prev => markRange(prev, ayahIndexOf(place.surah, place.from), ayahIndexOf(place.surah, place.to), dayOf(now), now, 'learning'));
    dismiss();
  }, [place, dismiss]);

  // Leaving ends the listening; the place is kept.
  useEffect(() => () => {
    if (appReciteSession()?.getSnapshot().where?.kind === 'memorise') appReciteSession()?.stopRecite('leave');
  }, []);

  return {
    place, running, waiting, held, firstSheet,
    /** Why this step is not being listened to, when it could not be. */
    failed: running && snap.tried?.kind === 'memorise' ? snap : null,
    setFirstSheet,
    start, resume, stop, again, moveOn, toggleListen, dismiss, markIt,
  };
}

/** The bar while memorising, or offering to continue. */
export function MemoriseBar(props: { m: ReturnType<typeof useMemorise>; bottom: number }) {
  const { t } = useTranslation();
  const { palette } = useAppPalette();
  const { m } = props;
  const p = m.place;
  const why = useReciteLine(m.failed);
  if (!p) return null;
  const button = (id: string, label: string, onPress: () => void, filled = false) => (
    <Pressable
      key={id}
      testID={`memorise-${id}`}
      accessibilityRole="button"
      onPress={onPress}
      hitSlop={6}
      style={({ pressed }) => [
        styles.action,
        { borderColor: palette.accentSolid },
        filled && { backgroundColor: palette.accentSolid },
        pressed && styles.pressed,
      ]}>
      <Text style={[styles.actionText, { color: filled ? palette.onAccent : palette.accentSolid }]} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
  let line: string;
  let actions: ReactNode[];
  if (p.done) {
    line = m.held
      ? t('recite.memoriseDonePractice', { defaultValue: '{{from}}–{{to}} recited from memory.', from: p.from, to: p.to })
      : t('recite.memoriseDone', { defaultValue: 'Ayahs {{from}}–{{to}} done.', from: p.from, to: p.to });
    actions = m.held
      ? [button('close', t('recite.memoriseClose', 'Done'), m.dismiss, true)]
      : [
          button('mark', t('recite.memoriseMark', { defaultValue: 'Mark {{from}}–{{to}} as being memorised', from: p.from, to: p.to }), m.markIt, true),
          button('close', t('recite.notNow', 'Not now'), m.dismiss),
        ];
  } else if (!m.running) {
    line = t('recite.memoriseContinue', { defaultValue: 'Continue memorising from ayah {{ayah}}', ayah: p.ayah });
    actions = [button('continue', t('recite.continue', 'Continue'), () => void m.resume(), true), button('dismiss', '✕', m.dismiss)];
  } else {
    const which =
      p.step === 'listen'
        ? t('recite.stepListen', { defaultValue: 'Listen to ayah {{ayah}}', ayah: p.ayah })
        : p.step === 'read'
          ? t('recite.stepRead', { defaultValue: 'Read ayah {{ayah}} aloud', ayah: p.ayah })
          : p.step === 'join'
            ? t('recite.stepJoin', { defaultValue: 'Join {{from}}–{{to}} from memory', from: p.groupStart, to: p.ayah })
            : t('recite.stepCover', { defaultValue: 'Ayah {{ayah}} from memory', ayah: p.ayah });
    line = m.waiting ? t('recite.stepMissed', { defaultValue: '{{step}} — once more, or move on?', step: which }) : (why ?? which);
    actions = m.waiting
      ? [button('again', t('recite.again', 'Again'), m.again, true), button('move-on', t('recite.moveOn', 'Move on'), m.moveOn)]
      : [
          button('listen', p.listen ? t('recite.listenOn', 'Listen: on') : t('recite.listenOff', 'Listen: off'), m.toggleListen),
          button('stop', t('recite.stop', 'Stop'), m.stop),
        ];
  }
  return (
    <View
      testID="memorise-bar"
      style={[styles.bar, { backgroundColor: palette.card, borderTopColor: palette.border ?? palette.muted, paddingBottom: props.bottom + SPACING.sm }]}>
      <Text style={[styles.line, { color: palette.text }]} numberOfLines={2}>
        {line}
      </Text>
      <View style={styles.actions}>{actions}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    position: 'absolute',
    start: 0,
    end: 0,
    bottom: 0,
    gap: SPACING.xs,
    paddingTop: SPACING.sm,
    paddingHorizontal: SPACING.md,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  line: { fontSize: TYPE.callout.fontSize },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.sm, justifyContent: 'flex-end' },
  action: { borderWidth: 1.5, borderRadius: RADIUS.full, paddingHorizontal: SPACING.md, paddingVertical: SPACING.xs },
  actionText: { fontSize: TYPE.callout.fontSize, fontWeight: '600' },
  pressed: { opacity: 0.7 },
});
