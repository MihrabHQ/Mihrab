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
import { AccessibilityInfo, AppState, Linking, Platform, Pressable, StyleSheet, Text, Vibration, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import i18n from '../../i18n';
import { ChoiceSheet } from '../../components/ui/ChoiceSheet';
import { useAppPalette } from '../../hooks/useAppPalette';
import { MihrabRecite } from '../../native/mihrabRecite';
import { RADIUS, SPACING } from '../../theme/tokens';
import { ayahIndexOf } from '../ayahIndex';
import { HIFZ_COLOR, hifzInk } from '../hifz';
import { MicIcon } from '../audio/PlaybackIcons';
import { queueQuranDownload } from '../quranDownloadManager';
import { appReciteSession } from './nativeEngine';
import { RECITE_DOWNLOAD_BYTES } from './reciteSource';
import { hasReciteModel, reciteTooSlow, useReciteTooSlow } from './reciteStore';
import { reciteWhereOf, type ReciteWhere } from './session';
import { useReciteSnapshot } from './sessionStore';
import appStorage from '../../storage/appStorage';
import { quiet } from '../../utils/quiet';
import type { AyahMark } from './marks';
import { dropUnconfirmed } from './hifzSittings';
import { TYPE } from '../../theme/typography';

/**
 * Whether this reader last checked a review with the microphone on: if so,
 * "Hide and recite" starts listening by itself. This phone's habit, not a
 * setting that travels.
 */
export const REVIEW_MIC_KEY = 'mihrab.recite.reviewMic.v1';
let reviewMic: boolean | null = null;
async function loadReviewMic(): Promise<boolean> {
  if (reviewMic !== null) return reviewMic;
  try {
    reviewMic = (await appStorage.getItem(REVIEW_MIC_KEY)) === '1';
  } catch {
    reviewMic = false;
  }
  return reviewMic;
}
function rememberReviewMic(on: boolean) {
  reviewMic = on;
  appStorage.setItem(REVIEW_MIC_KEY, on ? '1' : '0').catch(e => quiet('quran/recite/useReviewRecite', e));
}

/**
 * Whether this phone offers listening at all: where the native module is
 * (Android, iPhone, iPad, Mac — not the web) and the phone is fast enough
 * (capability `no` takes it away, recite/reciteStore.ts).
 */
export function reciteAvailable(): boolean {
  return MihrabRecite != null && !reciteTooSlow();
}

/** reciteAvailable() while rendering: follows the capability measurement. */
export function useReciteAvailable(): boolean {
  const tooSlow = useReciteTooSlow();
  return MihrabRecite != null && !tooSlow;
}

let appStateWatched = false;
function watchAppState() {
  if (appStateWatched) return;
  appStateWatched = true;
  AppState.addEventListener('change', s => {
    if (s !== 'active') appReciteSession()?.stopRecite('background');
  });
}

/**
 * Hands-free (§4.8): a short buzz for an āyah heard, two for one with words to
 * look at. Never speech while reciting — the microphone would hear it.
 */
function feel(mark: 'knew' | 'missed') {
  if (mark === 'knew') Vibration.vibrate(15);
  else Vibration.vibrate([0, 25, 90, 25]);
}

let screenReader = false;
AccessibilityInfo.isScreenReaderEnabled?.().then(on => { screenReader = on; }).catch(() => undefined);
AccessibilityInfo.addEventListener?.('screenReaderChanged', on => { screenReader = on; });

export function useReviewRecite(opts: {
  reciting: boolean;
  /** The whole day by ear (§4.1.4): starts by itself, and is hands-free. */
  day?: boolean;
  surah: number;
  from: number;
  to: number;
  handMarked: ReadonlySet<number>;
  onMark: (ayah: number, mark: 'knew' | 'missed') => void;
  /** The span was recited to its end; the session's own marks, which state may not have caught up with. */
  onDone: (ayahs: ReadonlyMap<string, AyahMark>) => void;
}) {
  const available = useReciteAvailable();
  const { reciting, surah, from, to, handMarked, onMark, onDone, day = false } = opts;
  const snap = useReciteSnapshot();
  const absFrom = ayahIndexOf(surah, from);
  const absTo = ayahIndexOf(surah, to);
  const mine = snap.where?.kind === 'review' && snap.where.from === absFrom && snap.where.to === absTo;
  const tried = snap.tried?.kind === 'review' && snap.tried.from === absFrom && snap.tried.to === absTo;
  const active = mine && (snap.phase === 'preparing' || snap.phase === 'finding' || snap.phase === 'listening' || snap.phase === 'paused');
  const [firstSheet, setFirstSheet] = useState(false);
  const asked = useRef(false);
  const applied = useRef(new Map<number, string>());
  const done = useRef(false);

  const start = useCallback(async (auto = false) => {
    const session = appReciteSession();
    if (!session) return;
    watchAppState();
    // A browser has no settings page to open: the visitor allows the
    // microphone in the address bar, and the next tap asks it again.
    if (snap.reason === 'blocked' && Platform.OS !== 'web') {
      if (!auto) void Linking.openSettings();
      return;
    }
    if (!(await hasReciteModel())) {
      if (!auto) setFirstSheet(true);
      return;
    }
    if (!auto) rememberReviewMic(true);
    asked.current = true;
    applied.current = new Map();
    done.current = false;
    const where: ReciteWhere = { kind: 'review', portionIds: [], from: absFrom, to: absTo, practice: false };
    void session.startRecite(where);
  }, [absFrom, absTo, snap.reason]);

  /**
   * "Continue from āyah 7" (plan E10): the sitting a call or leaving ended,
   * taken up where it was — its marks come back through `onMark`.
   */
  const resumeAt =
    snap.resumable?.where.kind === 'review' && snap.resumable.where.from === absFrom && snap.resumable.where.to === absTo
      ? (snap.resumable.cursor?.ayah ?? from)
      : null;
  const resume = useCallback((ids: readonly string[]) => {
    const session = appReciteSession();
    if (!session) return;
    watchAppState();
    asked.current = true;
    applied.current = new Map();
    done.current = false;
    // It is no longer waiting on the Hifz page for a grade of its own.
    void dropUnconfirmed(ids);
    void session.continueRecite();
  }, []);

  /** The reader turned it off: next time "Hide and recite" stays quiet. */
  const stop = useCallback(() => {
    rememberReviewMic(false);
    appReciteSession()?.stopRecite('stop');
  }, []);

  // "Hide and recite" with the microphone remembered on: it starts by itself.
  useEffect(() => {
    if (!reciting || !reciteAvailable()) return;
    let live = true;
    void loadReviewMic().then(on => {
      const phase = appReciteSession()?.getSnapshot().phase;
      if (live && (on || day) && (phase === 'idle' || phase === 'ended')) void start(true);
    });
    return () => { live = false; };
    // Once per hiding, not on every change of `start`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reciting]);

  /** Held on a hidden āyah: shown while held, and missed if listening. */
  const peek = useCallback((ayah: number) => {
    if (active) appReciteSession()?.peekAyah(surah, ayah);
  }, [active, surah]);

  // Each āyah the session decides, once, unless the hand got there first.
  useEffect(() => {
    if (!mine) return;
    for (const [key, mark] of snap.ayahs) {
      if (mark === 'unchecked') continue;
      const [s, a = NaN] = key.split(':').map(Number);
      if (s !== surah || a < from || a > to || handMarked.has(a)) continue;
      if (applied.current.get(a) === mark) continue;
      applied.current.set(a, mark);
      onMark(a, mark);
      if (day || screenReader) feel(mark);
    }
  }, [mine, snap.ayahs, surah, from, to, handMarked, onMark, day]);

  useEffect(() => {
    if (mine && snap.phase === 'ended' && snap.endedWhy === 'end' && !done.current) {
      done.current = true;
      if (screenReader) {
        // One line at the end, never during: the microphone is closed now.
        const marks = [...snap.ayahs].filter(([k]) => k.startsWith(`${surah}:`));
        const missed = marks.filter(([, m]) => m === 'missed').map(([k]) => k.split(':')[1]);
        AccessibilityInfo.announceForAccessibility(
          missed.length === 0
            ? i18n.t('recite.summaryAll', { defaultValue: '{{count}} ayahs heard.', count: marks.length })
            : i18n.t('recite.summarySome', {
                defaultValue: '{{count}} ayahs heard, {{n}} to look at: {{list}}.',
                count: marks.length,
                n: missed.length,
                list: missed.join(', '),
              }),
        );
      }
      onDone(snap.ayahs);
    }
  }, [mine, snap.phase, snap.endedWhy, snap.ayahs, onDone, surah]);

  // Back to the read-over: the text is shown, so the microphone has nothing to check.
  useEffect(() => {
    if (!reciting && active) appReciteSession()?.stopRecite('stop');
  }, [reciting, active]);

  // Leaving the screen ends it.
  useEffect(() => () => {
    const s = appReciteSession();
    const now = s?.getSnapshot();
    const w = now ? reciteWhereOf(now) : null;
    if (w?.kind === 'review' && w.from === absFrom && w.to === absTo) s?.stopRecite('leave');
  }, [absFrom, absTo]);

  /** A tap showed a hidden āyah, or hid it again: looked at, if it was not yet recited. */
  // The session as it is now, not as the caller's render saw it (see
  // tapAyahsReciteAt): a card's closure can be from before listening began.
  const tapShown = useCallback((ayah: number) => {
    const session = appReciteSession();
    const s = session?.getSnapshot();
    if (session && s?.where?.kind === 'review' && (s.phase === 'finding' || s.phase === 'listening' || s.phase === 'paused')) {
      session.toggleAyahShown(surah, ayah);
    }
  }, [surah]);
  return { available, active, snap: mine || tried ? snap : null, start, stop, peek, tapShown, firstSheet, setFirstSheet, resumeAt, resume };
}

/**
 * What a bar offers beside its line when the session asks something:
 * "Still reciting?" → Yes; "Listening isn't working well here" → check by
 * tapping instead (plan E7), where tapping can check (`onStepAside`).
 */
export function ReciteNoticeButton(props: {
  snap: ReturnType<typeof useReviewRecite>['snap'];
  onStepAside?: () => void;
  ink: string;
}) {
  const { t } = useTranslation();
  const { snap } = props;
  if (!snap || (snap.phase !== 'listening' && snap.phase !== 'finding')) return null;
  const still = snap.stillReciting;
  if (!still && !(snap.stepAside && props.onStepAside)) return null;
  const label = still ? t('recite.stillYes', 'Yes') : t('recite.checkByTapping', 'Check by tapping instead');
  return (
    <Pressable
      testID={still ? 'recite-still-yes' : 'recite-step-aside'}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={6}
      onPress={() => (still ? appReciteSession()?.touch() : props.onStepAside?.())}
      style={({ pressed }) => [styles.notice, { borderColor: props.ink }, pressed && { opacity: 0.7 }]}>
      <Text style={[styles.noticeText, { color: props.ink }]} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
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
      <MicIcon color={ink} size={20} filled={props.active} />
      {props.active ? (
        <View style={[styles.level, { backgroundColor: ink, transform: [{ scaleX: 0.3 + 0.7 * Math.min(1, props.level) }] }]} />
      ) : null}
    </Pressable>
  );
}

/** The line under the title while listening, or why it is not. */
export function useReciteLine(
  snap: ReturnType<typeof useReviewRecite>['snap'],
  opts: { fromMemory?: boolean; /** A tap on an āyah sets the place (the muṣḥaf). */ canPlace?: boolean } = { fromMemory: true },
): string | null {
  const { t } = useTranslation();
  if (!snap) return null;
  if (snap.reason === 'no-permission' || snap.reason === 'blocked') return t('recite.needsMic', 'Mihrab needs the microphone to listen.');
  if (snap.reason === 'busy') return t('recite.micBusy', 'Another app is using the microphone.');
  if (snap.reason === 'unsupported') return t('recite.unavailableDevice', 'This device is too slow to listen while you recite.');
  if (snap.reason) return t('recite.couldNotStart', 'Listening could not start.');
  if (snap.silentInput) return t('recite.noSound', 'No sound is coming from the microphone.');
  if (snap.phase === 'preparing') return t('recite.preparing', 'Getting ready to listen…');
  if (snap.phase === 'paused') return t('recite.paused', 'Paused');
  if ((snap.phase === 'finding' || snap.phase === 'listening') && snap.stillReciting) return t('recite.stillReciting', 'Still reciting?');
  if (snap.phase === 'finding') {
    return opts.canPlace ? t('recite.findingTap', 'Recite, or tap an āyah to begin there') : t('recite.finding', 'Finding your place…');
  }
  if (snap.phase === 'listening' && snap.stepAside) return t('recite.notWorkingHere', "Listening isn't working well here.");
  if (snap.phase === 'listening') {
    if (opts.fromMemory === false) return snap.stuck ? t('recite.finding', 'Finding your place…') : t('recite.following', 'Following your recitation');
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
          primary: true,
          title: t('recite.download', 'Download'),
          subtitle: t('recite.firstSize', { defaultValue: '{{mb}} MB, once', mb }),
          onPress: () => {
            queueQuranDownload({ kind: 'recite' });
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
  level: { position: 'absolute', bottom: 4, width: 18, height: 2, borderRadius: 1 },
  notice: {
    minHeight: 40,
    borderRadius: RADIUS.full,
    borderWidth: StyleSheet.hairlineWidth * 2,
    paddingHorizontal: SPACING.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  noticeText: { fontSize: TYPE.footnote.fontSize, fontWeight: '600' },
});
