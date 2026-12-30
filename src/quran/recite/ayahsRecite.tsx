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
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useAppPalette } from '../../hooks/useAppPalette';
import { useKeepLatest } from '../../hooks/useLatest';
import { TYPE } from '../../theme/typography';
import { RADIUS, SPACING } from '../../theme/tokens';
import type { WordState } from './marks';
import { ayahAtIndex } from '../ayahIndex';
import { appReciteSession } from './nativeEngine';
import { hasReciteModel } from './reciteStore';
import { takeReciteAsk } from './reciteAsk';
import { useReciteSnapshot } from './sessionStore';
import { ReciteNoticeButton, useReciteAvailable, useReciteLine } from './useReviewRecite';
import { pageOfWord } from './mushafRecite';
import { BarButton, BarWords, useBarLook, usePageBar } from './pageBar';
import { BLANK_INK } from './blankInk';
import { MicIcon } from '../audio/PlaybackIcons';
import { CloseIcon, EyeIcon, StopIcon } from '../../theme/icons';
import { reciteWhereOf, type SessionSnapshot } from './session';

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
  const tried = snap.tried?.kind === 'ayahs' && snap.tried.surah === surah;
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

  /** "I said it" (plan E6): a word drawn as not heard, tapped, is heard. */
  const saidIt = useCallback((ayah: number, position: number) => {
    appReciteSession()?.saidItAt(surah, ayah, position);
  }, [surah]);

  /** "Continue from āyah 7" (plan E10), while a sitting in this surah can be taken up. */
  const r = snap.resumable;
  const resumeAyah = !active && r?.where.kind === 'ayahs' && r.where.surah === surah ? (r.cursor?.ayah ?? r.where.from) : null;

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
      const now = s?.getSnapshot();
      const w = now ? reciteWhereOf(now) : null;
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
    snap: mine || tried ? snap : null,
    start,
    stop,
    toggleHidden,
    saidIt,
    resumeAyah,
    firstSheet,
    setFirstSheet,
  };
}

/** Take up the sitting on offer, or turn the offer down. */
export const continueRecite = () => void appReciteSession()?.continueRecite();
export const dismissContinue = () => appReciteSession()?.dismissResumable();

/**
 * A tap on an āyah's card in the verse list while it listens — the same
 * hand as on the muṣḥaf: from memory, the āyah being recited is shown (and
 * hidden again by a second tap); any other āyah listened to is "I am here".
 *
 * Reads the session as it is NOW, never what a card was rendered with: the
 * list's cells are not re-rendered for every change of the session, and a
 * card's own idea of "listening" was found to be the one from before it
 * began — so the tap opened the āyah's sheet over the sitting instead.
 * Answers whether the tap was taken.
 */
export function tapAyahsReciteAt(surah: number, ayah: number): boolean {
  const session = appReciteSession();
  const s = session?.getSnapshot();
  if (!session || !s || s.where?.kind !== 'ayahs' || s.where.surah !== surah) return false;
  if (s.phase !== 'finding' && s.phase !== 'listening' && s.phase !== 'paused') return false;
  const here = s.phase !== 'finding' && s.cursor?.surah === surah && s.cursor.ayah === ayah;
  if (here && s.where.hidden) session.toggleAyahShown(surah, ayah);
  else session.placeAt(surah, ayah);
  return true;
}

/**
 * A tap on an āyah of the muṣḥaf while it listens: "I am here" — the place
 * goes to the start of that āyah (session.placeAt). Answers whether the tap
 * was taken, so the reader knows not to open the āyah's sheet as well.
 */
export function placeMushafReciteAt(surah: number, ayah: number): boolean {
  const session = appReciteSession();
  const snap = session?.getSnapshot();
  const where = snap?.where;
  if (!session || !snap || (where?.kind !== 'mushaf' && where?.kind !== 'review')) return false;
  if (snap.phase !== 'finding' && snap.phase !== 'listening' && snap.phase !== 'paused') return false;
  // Taken even when nothing comes of it (an āyah outside the pages listened
  // to, a review's page around its portion): a sheet opening over a sitting
  // is never what the tap meant.
  const here = snap.phase !== 'finding' && snap.cursor?.surah === surah && snap.cursor.ayah === ayah;
  if (where.kind === 'review') {
    // A review on the page: its place is the portion's, not the hand's.
    if (here) session.toggleAyahShown(surah, ayah);
    return true;
  }
  // From memory, the āyah being recited is the one tap that is not "I am
  // here": it is shown, and tapped again, hidden again.
  if (here && where.hidden === true) session.toggleAyahShown(surah, ayah);
  else session.placeAt(surah, ayah);
  return true;
}

/** The page a sitting on the muṣḥaf can be continued on: where the voice last was. */
export function mushafResumePage(r: SessionSnapshot['resumable']): number | null {
  if (r?.where.kind !== 'mushaf') return null;
  return r.cursor ? pageOfWord(r.cursor, r.where.pages[0] ?? 1) : r.where.pages[0] ?? null;
}

/** The page a session's word is on while it listens, or 0. */
export function reciteCursorPage(snap: SessionSnapshot | null, near: number): number {
  return snap && snap.phase === 'listening' && snap.cursor ? pageOfWord(snap.cursor, near) : 0;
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
    if (!session || where?.kind !== 'mushaf' || !ACTIVE.has(session.getSnapshot().phase)) return;
    // The page the reciter is on stays listened to when the hand goes
    // elsewhere (§4.5.3: the page is not pulled back, and reciting on is
    // still followed); the page now open is listened to as well.
    const at = reciteCursorPage(session.getSnapshot(), where.pages[0] ?? page);
    const pages = [...new Set([...(at && at !== page ? [at, at + 1] : []), page, page + 1])].sort((a, b) => a - b);
    if (pages.length === where.pages.length && pages.every((p, i) => p === where.pages[i])) return;
    void session.moveSpan({ kind: 'mushaf', pages, hidden: where.hidden });
  }, []);

  /** "Continue on page 587" (plan E10): the page the voice was last on. */
  const r = snap.resumable;
  const resumable = !active && r?.where.kind === 'mushaf' ? r : null;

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
      if (s && reciteWhereOf(s.getSnapshot())?.kind === 'mushaf') s.stopRecite('leave');
    },
    [],
  );

  return { available, active, hidden, toggleHidden, snap: mine || snap.tried?.kind === 'mushaf' ? snap : null, start, stop, onPage, resumable, firstSheet, setFirstSheet };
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
  /**
   * Whether the word is the next to say or after it. A word BEFORE the place
   * that was never attempted (the sitting began further down, or the hand
   * stepped over it) is not something to recite from memory: it is shown,
   * as on the muṣḥaf.
   */
  ahead = true,
): object | undefined {
  if (hidden) {
    if (state === 'heard' || state === 'taken' || state === 'peeked') return undefined;
    if (state === 'muted') return { color: palette.muted };
    if (!ahead) return undefined;
    return { color: BLANK_INK, ...(isCursor ? { backgroundColor: palette.accentBg } : null) };
  }
  if (isCursor) return { backgroundColor: palette.accentBg };
  if (state === 'heard') return { color: palette.accentSolid };
  return undefined;
}

/** The header's microphone. */
export function ReciteHeaderButton(props: {
  active: boolean;
  onPress: () => void;
  size: number;
  /** The header's own ink, where its other marks are drawn in one (the muṣḥaf's page ink). Default: the accent. */
  color?: string;
}) {
  const { t } = useTranslation();
  const { palette } = useAppPalette();
  const ink = props.color ?? String(palette.accentSolid);
  const s = props.size;
  // "Recite" on the Qur'an tab (reciteAsk.ts): pressed for them, once the page has settled under it.
  const press = useRef(props.onPress);
  useKeepLatest(press, props.onPress);
  useEffect(() => {
    if (!takeReciteAsk()) return undefined;
    const timer = setTimeout(() => press.current(), 700);
    return () => clearTimeout(timer);
  }, []);
  return (
    <Pressable
      testID="recite-header-mic"
      accessibilityRole="button"
      accessibilityState={{ selected: props.active }}
      accessibilityLabel={props.active ? t('recite.micOff', 'Stop listening') : t('recite.micOn', 'Listen while I recite')}
      onPress={props.onPress}
      hitSlop={10}
      style={styles.headerHit}>
      <MicIcon color={ink} size={s} filled={props.active} />
    </Pressable>
  );
}

type PageRecite = Pick<ReturnType<typeof useMushafRecite>, 'active' | 'hidden' | 'snap' | 'stop' | 'toggleHidden'>;

/**
 * Listening on the muṣḥaf: the same bar, drawn by the reader in the page
 * slider's strip (pageBar.tsx) — what it is doing, the eye, Stop.
 */
export function MushafReciteBar(props: { recite: PageRecite; resume?: string | null }) {
  const { recite, resume } = props;
  usePageBar(
    recite.active || recite.snap?.reason ? <ListeningOnPage recite={recite} /> : resume ? <ContinueOnPage label={resume} /> : null,
    'listening',
    // What is left of it when it is not listening is words: why not, or an offer.
    recite.active ? { rail: <ListeningUpright recite={recite} />, say: followed(recite) ? null : <ListeningSays recite={recite} /> } : null,
  );
  return null;
}

/** Followed, and nothing to say. */
const followed = ({ snap }: PageRecite) =>
  snap?.phase === 'listening' && !snap.stuck && !snap.stillReciting && !snap.silentInput && !snap.stepAside && !snap.reason;

/** Its words, over the foot of the page while the buttons are in the margin. */
function ListeningSays({ recite }: { recite: PageRecite }) {
  const { t } = useTranslation();
  const line = useReciteLine(recite.snap, { fromMemory: recite.hidden, canPlace: true }) ?? t('recite.following', 'Following your recitation');
  return (
    <>
      <BarWords testID="recite-bar" message={line} />
      {recite.snap?.stillReciting ? (
        <BarButton testID="recite-still-yes" label={t('recite.stillYes', 'Yes')} word={t('recite.stillYes', 'Yes')} on onPress={() => appReciteSession()?.touch()} />
      ) : null}
    </>
  );
}

/** The player's bar upright, for listening: stop, the eye, and the microphone with how loud it hears. */
function ListeningUpright({ recite }: { recite: PageRecite }) {
  const { t } = useTranslation();
  const { chrome } = useBarLook();
  return (
    <>
      <BarButton testID="recite-stop" label={t('recite.stop', 'Stop')} icon={p => <CloseIcon {...p} />} tint={chrome.muted} onPress={recite.stop} />
      <BarButton
        testID="recite-eye"
        label={recite.hidden ? t('recite.eyeShow', 'Show the text') : t('recite.eyeHide', 'Hide what is still to come')}
        icon={p => <EyeIcon {...p} off={!recite.hidden} />}
        on={recite.hidden}
        toggles
        onPress={recite.toggleHidden}
      />
      {/* A sign, not a button: it has no ground of its own. */}
      <View testID="recite-level" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.hears}>
        <MicIcon color={chrome.accent} size={18} filled />
        <View style={[styles.hearsLevel, { backgroundColor: chrome.accent, transform: [{ scaleX: 0.3 + 0.7 * Math.min(1, recite.snap?.level ?? 0) }] }]} />
      </View>
    </>
  );
}

function ListeningOnPage({ recite }: { recite: PageRecite }) {
  const { t } = useTranslation();
  const { chrome, small } = useBarLook();
  const line = useReciteLine(recite.snap, { fromMemory: recite.hidden, canPlace: true }) ?? t('recite.following', 'Following your recitation');
  const level = recite.snap?.level ?? 0;
  // Followed, and nothing to say: on the pill the dot says it.
  const quiet = small && recite.snap?.phase === 'listening' && !recite.snap.stuck && !recite.snap.stillReciting && !recite.snap.silentInput && !recite.snap.reason;
  return (
    <>
      {recite.active ? (
        <View style={[styles.dot, { backgroundColor: chrome.accent, transform: [{ scale: 0.6 + 0.8 * Math.min(1, level) }] }]} />
      ) : null}
      {quiet ? null : <BarWords testID="recite-bar" message={line} />}
      {recite.snap?.stillReciting && recite.active ? (
        <BarButton testID="recite-still-yes" label={t('recite.stillYes', 'Yes')} word={t('recite.stillYes', 'Yes')} on onPress={() => appReciteSession()?.touch()} />
      ) : null}
      {recite.active ? (
        <BarButton
          testID="recite-eye"
          label={recite.hidden ? t('recite.eyeShow', 'Show the text') : t('recite.eyeHide', 'Hide what is still to come')}
          icon={p => <EyeIcon {...p} off={!recite.hidden} />}
          on={recite.hidden}
          toggles
          onPress={recite.toggleHidden}
        />
      ) : null}
      <BarButton
        testID="recite-stop"
        label={recite.active ? t('recite.stop', 'Stop') : t('common.close', 'Close')}
        icon={p => (recite.active ? <StopIcon {...p} /> : <CloseIcon {...p} />)}
        onPress={recite.stop}
      />
    </>
  );
}

/** Nothing is listening: the offer to go on, one tap, never by itself. */
function ContinueOnPage({ label }: { label: string }) {
  const { t } = useTranslation();
  const { chrome } = useBarLook();
  return (
    <>
      <Pressable
        testID="recite-continue"
        accessibilityRole="button"
        accessibilityLabel={label}
        onPress={continueRecite}
        hitSlop={8}
        style={({ pressed }) => [styles.pageOffer, pressed && styles.pressed]}>
        <MicIcon color={chrome.accent} size={18} />
        <Text style={[styles.pageOfferText, { color: chrome.accent }]} numberOfLines={2} maxFontSizeMultiplier={1.2}>
          {label}
        </Text>
      </Pressable>
      <BarButton testID="recite-continue-dismiss" label={t('recite.notNow', 'Not now')} icon={p => <CloseIcon {...p} />} onPress={dismissContinue} />
    </>
  );
}

/** The verse list's bar at the foot while listening: what it is doing, the eye, Stop. */
export function ReciteAyahsBar(props: {
  recite: {
    active: boolean;
    hidden: boolean;
    snap: ReturnType<typeof useAyahsRecite>['snap'];
    stop: () => void;
    /** The eye, where the view has one. */
    toggleHidden?: () => void;
  };
  /** "Continue from āyah 7" / "Continue on page 587", when a sitting can be taken up here. */
  resume?: string | null;
  /** A tap on an āyah sets the place here (the muṣḥaf): the bar says so while it is finding. */
  canPlace?: boolean;
  bottom: number;
}) {
  const { t } = useTranslation();
  const { palette } = useAppPalette();
  const { recite } = props;
  const line = useReciteLine(recite.snap, { fromMemory: recite.hidden, canPlace: props.canPlace }) ?? t('recite.following', 'Following your recitation');
  if (!recite.active && !recite.snap?.reason) {
    if (!props.resume) return null;
    // Nothing is listening: the offer to go on, one tap, never by itself.
    return (
      <View
        testID="recite-continue-bar"
        style={[
          styles.bar,
          { backgroundColor: palette.card, borderTopColor: palette.border ?? palette.muted, paddingBottom: props.bottom + SPACING.sm },
        ]}>
        <Pressable
          testID="recite-continue"
          accessibilityRole="button"
          onPress={continueRecite}
          style={({ pressed }) => [styles.grow, pressed && styles.pressed]}>
          <Text style={[styles.line, { color: palette.accentSolid, fontWeight: '600' }]} numberOfLines={2}>
            {props.resume}
          </Text>
        </Pressable>
        <Pressable
          testID="recite-continue-dismiss"
          accessibilityRole="button"
          accessibilityLabel={t('recite.notNow', 'Not now')}
          onPress={dismissContinue}
          hitSlop={8}
          style={({ pressed }) => [styles.action, { borderColor: palette.muted }, pressed && styles.pressed]}>
          <Text style={[styles.actionText, { color: palette.muted }]}>{t('recite.notNow', 'Not now')}</Text>
        </Pressable>
      </View>
    );
  }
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
      <Text style={[styles.line, { color: palette.text }]} numberOfLines={3}>
        {line}
      </Text>
      <ReciteNoticeButton snap={recite.snap} ink={String(palette.accentSolid)} />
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
        <Text style={[styles.actionText, { color: palette.accentSolid }]}>{recite.active ? t('recite.stop', 'Stop') : t('common.close', 'Close')}</Text>
      </Pressable>
    </View>
  );
}

/**
 * "Following on page 587" / "Following āyah 12" (§4.5.3, §4.1.2): the hand
 * went elsewhere and the reciter is still being followed there. A tap goes
 * back; it is never done for the reader.
 */
export function ReciteFollowChip(props: { label: string; onPress: () => void; bottom: number }) {
  const { palette } = useAppPalette();
  return (
    <Pressable
      testID="recite-follow-chip"
      accessibilityRole="button"
      accessibilityLabel={props.label}
      onPress={props.onPress}
      hitSlop={8}
      style={({ pressed }) => [styles.chip, { bottom: props.bottom, backgroundColor: palette.accentSolid }, pressed && styles.pressed]}>
      <Text style={[styles.chipText, { color: palette.onAccent }]} numberOfLines={1}>
        {props.label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pageOffer: { flexGrow: 1, flexShrink: 1, minWidth: 0, minHeight: 30, flexDirection: 'row', alignItems: 'center', gap: SPACING.sm },
  pageOfferText: { flexShrink: 1, fontSize: TYPE.footnote.fontSize, fontWeight: '600' },
  headerHit: { paddingHorizontal: SPACING.xs, alignItems: 'center', justifyContent: 'center' },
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
  hears: { width: 34, height: 28, alignItems: 'center', justifyContent: 'center' },
  hearsLevel: { position: 'absolute', bottom: 0, width: 16, height: 2, borderRadius: 1 },
  dot: { width: 8, height: 8, borderRadius: RADIUS.full },
  line: { flex: 1, fontSize: TYPE.callout.fontSize },
  grow: { flex: 1, minHeight: 40, justifyContent: 'center' },
  chip: {
    position: 'absolute',
    alignSelf: 'center',
    borderRadius: RADIUS.full,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.xs,
  },
  chipText: { fontSize: TYPE.footnote.fontSize, fontWeight: '600' },
  action: { borderWidth: 1.5, borderRadius: RADIUS.full, paddingHorizontal: SPACING.md, paddingVertical: SPACING.xs },
  actionText: { fontSize: TYPE.callout.fontSize, fontWeight: '600' },
  pressed: { opacity: 0.7 },
});
