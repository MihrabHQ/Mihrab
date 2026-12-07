/**
 * Āyah by āyah, by ear (docs/quran-recite-build.md §4.2; uses-plan §4.2).
 *
 * The header's microphone starts listening from the āyah at the top of the
 * screen. Words are lit as they are heard, the way the recited word is lit
 * when Mihrab plays a recitation; with the text shown nothing is ever marked
 * wrong. The eye hides what has not been said yet — each word keeps its
 * place on the line, so the āyah does not reflow as it comes back — and then
 * words not heard show faint where the reciter passed them.
 *
 * The session pauses while the āyah sheet is open and ends when the screen is
 * left; the bar at the foot says what it is doing and stops it.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useAppPalette } from '../../hooks/useAppPalette';
import { TYPE } from '../../theme/typography';
import { RADIUS, SPACING } from '../../theme/tokens';
import type { WordState } from './marks';
import { ayahAtIndex } from '../ayahIndex';
import { appReciteSession } from './nativeEngine';
import { hasReciteModel } from './reciteStore';
import { useReciteSnapshot } from './sessionStore';
import { useReciteAvailable, useReciteLine } from './useReviewRecite';

export type AyahWordStates = ReadonlyMap<number, ReadonlyMap<number, WordState>>;

const ACTIVE = new Set(['preparing', 'finding', 'listening', 'paused']);

export function useAyahsRecite(surah: number) {
  const available = useReciteAvailable();
  const snap = useReciteSnapshot();
  // Listening from the header, or a memorising step (memorise.tsx) in this surah.
  const where = snap.where;
  const mine =
    (where?.kind === 'ayahs' && where.surah === surah) ||
    (where?.kind === 'memorise' && ayahAtIndex(where.from).surah === surah);
  const active = mine && ACTIVE.has(snap.phase);
  const hidden =
    mine && ((where?.kind === 'ayahs' && where.hidden) || (where?.kind === 'memorise' && where.step !== 'read'));
  const [firstSheet, setFirstSheet] = useState(false);

  /** From the āyah at the top of the screen. Stable: reads the session when pressed. */
  const start = useCallback(async (fromAyah: number) => {
    const session = appReciteSession();
    if (!session) return;
    if (!(await hasReciteModel())) {
      setFirstSheet(true);
      return;
    }
    void session.startRecite({ kind: 'ayahs', surah, from: Math.max(1, fromAyah), hidden: false });
  }, [surah]);

  const stop = useCallback(() => appReciteSession()?.stopRecite('stop'), []);

  /** The eye: hide what has not been said yet, or show it all again. */
  const toggleHidden = useCallback(() => {
    const session = appReciteSession();
    const where = session?.getSnapshot().where;
    if (session && where?.kind === 'ayahs') void session.moveSpan({ ...where, hidden: !where.hidden });
  }, []);

  // Each āyah's words, by counted position: what to draw lit, faint or blank.
  const states = useMemo<AyahWordStates>(() => {
    const out = new Map<number, Map<number, WordState>>();
    if (!active) return out;
    for (const w of snap.words) {
      if (w.surah !== surah) continue;
      let m = out.get(w.ayah);
      if (!m) out.set(w.ayah, (m = new Map()));
      m.set(w.position, w.state);
      for (const p of w.also ?? []) m.set(p, w.state);
    }
    return out;
  }, [active, snap.words, surah]);

  // Leaving the screen ends it.
  useEffect(
    () => () => {
      const s = appReciteSession();
      const w = s?.getSnapshot().where;
      if (w?.kind === 'ayahs' && w.surah === surah) s?.stopRecite('leave');
    },
    [surah],
  );

  return {
    available,
    active,
    /** Which: the header's listening (with its bar), or a memorising step (its own bar). */
    kind: mine ? where?.kind : undefined,
    hidden,
    states,
    cursor: active && snap.cursor?.surah === surah ? snap.cursor : null,
    snap: mine ? snap : null,
    start,
    stop,
    toggleHidden,
    firstSheet,
    setFirstSheet,
  };
}

/**
 * The muṣḥaf, by ear (§4.4): listening over the page on screen and the next,
 * from wherever the reciter begins on it. A page turned by hand moves the
 * listening with it; the reader's own follow turns the page for the reciter
 * (mushafReaderCore).
 */
export function useMushafRecite() {
  const available = useReciteAvailable();
  const snap = useReciteSnapshot();
  const mine = snap.where?.kind === 'mushaf';
  const active = mine && ACTIVE.has(snap.phase);
  const [firstSheet, setFirstSheet] = useState(false);

  const start = useCallback(async (page: number) => {
    const session = appReciteSession();
    if (!session) return;
    if (!(await hasReciteModel())) {
      setFirstSheet(true);
      return;
    }
    void session.startRecite({ kind: 'mushaf', pages: [page, page + 1] });
  }, []);

  const stop = useCallback(() => appReciteSession()?.stopRecite('stop'), []);

  /** The page on screen changed: listen there (and on the next). */
  const onPage = useCallback((page: number) => {
    const session = appReciteSession();
    const where = session?.getSnapshot().where;
    if (session && where?.kind === 'mushaf' && where.pages[0] !== page && ACTIVE.has(session.getSnapshot().phase)) {
      void session.moveSpan({ kind: 'mushaf', pages: [page, page + 1], hidden: where.hidden });
    }
  }, []);

  /** The eye (§4.5.4): the page from the next word on, blank in its places. */
  const toggleHidden = useCallback(() => {
    const session = appReciteSession();
    const where = session?.getSnapshot().where;
    if (session && where?.kind === 'mushaf') void session.moveSpan({ ...where, hidden: !where.hidden });
  }, []);
  const hidden = mine && snap.where?.kind === 'mushaf' && snap.where.hidden === true;

  useEffect(
    () => () => {
      const s = appReciteSession();
      if (s?.getSnapshot().where?.kind === 'mushaf') s.stopRecite('leave');
    },
    [],
  );

  return { available, active, hidden, toggleHidden, snap: mine ? snap : null, start, stop, onPage, firstSheet, setFirstSheet };
}

/**
 * How one word of a card is drawn while listening: lit when heard, the
 * cursor's word marked; with the eye, blank until said (the same advance, so
 * nothing moves), faint where it was passed unheard.
 */
export function reciteWordStyle(
  state: WordState | undefined,
  isCursor: boolean,
  hidden: boolean,
  palette: { accentSolid: unknown; accentBg: unknown; muted: unknown },
): object | undefined {
  if (hidden) {
    if (state === 'heard' || state === 'taken' || state === 'peeked') return undefined;
    if (state === 'muted') return { color: palette.muted };
    return { color: 'transparent', ...(isCursor ? { backgroundColor: palette.accentBg } : null) };
  }
  if (isCursor) return { backgroundColor: palette.accentBg };
  if (state === 'heard') return { color: palette.accentSolid };
  return undefined;
}

/** The header's microphone. */
export function ReciteHeaderButton(props: { active: boolean; onPress: () => void; size: number }) {
  const { t } = useTranslation();
  const { palette } = useAppPalette();
  const ink = String(palette.accentSolid);
  const s = props.size;
  return (
    <Pressable
      testID="recite-header-mic"
      accessibilityRole="button"
      accessibilityState={{ selected: props.active }}
      accessibilityLabel={props.active ? t('recite.micOff', 'Stop listening') : t('recite.micOn', 'Listen while I recite')}
      onPress={props.onPress}
      hitSlop={10}
      style={styles.headerHit}>
      <View
        style={[
          styles.headerCapsule,
          { width: s * 0.45, height: s * 0.7, borderRadius: s * 0.25, borderColor: ink },
          props.active && { backgroundColor: ink },
        ]}
      />
      <View style={[styles.headerStem, { width: s * 0.1, height: s * 0.2, backgroundColor: ink }]} />
    </Pressable>
  );
}

/** The bar at the foot while listening: what it is doing, the eye, Stop. */
export function ReciteAyahsBar(props: {
  recite: {
    active: boolean;
    hidden: boolean;
    snap: ReturnType<typeof useAyahsRecite>['snap'];
    stop: () => void;
    /** The eye, where the view has one. */
    toggleHidden?: () => void;
  };
  bottom: number;
}) {
  const { t } = useTranslation();
  const { palette } = useAppPalette();
  const { recite } = props;
  const line = useReciteLine(recite.snap, { fromMemory: recite.hidden }) ?? t('recite.following', 'Following your recitation');
  if (!recite.active && !recite.snap?.reason) return null;
  const level = recite.snap?.level ?? 0;
  return (
    <View
      testID="recite-bar"
      accessibilityLabel={t('recite.barA11y', 'Recitation listening')}
      style={[
        styles.bar,
        { backgroundColor: palette.card, borderTopColor: palette.border ?? palette.muted, paddingBottom: props.bottom + SPACING.sm },
      ]}>
      <View style={[styles.dot, { backgroundColor: palette.accentSolid, transform: [{ scale: 0.6 + 0.8 * Math.min(1, level) }] }]} />
      <Text style={[styles.line, { color: palette.text }]} numberOfLines={2}>
        {line}
      </Text>
      {recite.active && recite.toggleHidden ? (
        <Pressable
          testID="recite-eye"
          accessibilityRole="button"
          accessibilityState={{ selected: recite.hidden }}
          accessibilityLabel={recite.hidden ? t('recite.eyeShow', 'Show the text') : t('recite.eyeHide', 'Hide what is still to come')}
          onPress={recite.toggleHidden}
          hitSlop={8}
          style={({ pressed }) => [styles.action, { borderColor: palette.accentSolid }, recite.hidden && { backgroundColor: palette.accentSolid }, pressed && styles.pressed]}>
          <Text style={[styles.actionText, { color: recite.hidden ? palette.onAccent : palette.accentSolid }]}>
            {recite.hidden ? t('recite.eyeShowShort', 'Show') : t('recite.eyeHideShort', 'Hide')}
          </Text>
        </Pressable>
      ) : null}
      <Pressable
        testID="recite-stop"
        accessibilityRole="button"
        onPress={recite.stop}
        hitSlop={8}
        style={({ pressed }) => [styles.action, { borderColor: palette.accentSolid }, pressed && styles.pressed]}>
        <Text style={[styles.actionText, { color: palette.accentSolid }]}>{t('recite.stop', 'Stop')}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  headerHit: { paddingHorizontal: SPACING.xs, alignItems: 'center', justifyContent: 'center' },
  headerCapsule: { borderWidth: 2 },
  headerStem: { marginTop: 1, borderRadius: 1 },
  bar: {
    position: 'absolute',
    start: 0,
    end: 0,
    bottom: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    paddingTop: SPACING.sm,
    paddingHorizontal: SPACING.md,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  dot: { width: 8, height: 8, borderRadius: RADIUS.full },
  line: { flex: 1, fontSize: TYPE.callout.fontSize },
  action: { borderWidth: 1.5, borderRadius: RADIUS.full, paddingHorizontal: SPACING.md, paddingVertical: SPACING.xs },
  actionText: { fontSize: TYPE.callout.fontSize, fontWeight: '600' },
  pressed: { opacity: 0.7 },
});
