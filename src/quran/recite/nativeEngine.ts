/**
 * The session's engine on a phone (docs/quran-recite-build.md §3.5, §3.7):
 * the native module, the model's folder, the permission, and the words of
 * each place. `installAppReciteSession()` makes the app's one session once,
 * on first use, and only where the module exists.
 */
import { getPlaybackStatus, stopPlayback, subscribePlayback } from '../audio/playback';
import { acquireKeepAwake } from '../keepAwakeLock';
import { installSessionGuards } from './sessionGuards';
import { PermissionsAndroid, Platform } from 'react-native';
import { MihrabRecite, onReciteEvent } from '../../native/mihrabRecite';
import { ayahAtIndex, ayahCount, ayahIndexOf } from '../ayahIndex';
import { loadSurah } from '../quran';
import { HOP_S } from './constants';
import type { Look, Matched } from './follow';
import { greedyLetters } from './forced';
import { expectedWords, type AyahText, type ExpectedWord } from './expected';
import { ayahsOnPage, keepOnPages } from './mushafRecite';
import { AppVersionModule } from '../../native/AppVersion';
import { hopFor, reciteDir, reciteModelPresent, setMeasuredCapability, storeCapability, storedBenchmark, storedCapability } from './reciteStore';
import { createSession, type Permission, type ReciteEngine, type ReciteSession, type ReciteWhere } from './session';
import { fromBase64 } from '../../sync/secureRandom';
import { installReciteSession, reciteSession } from './sessionStore';

function decode(b64: string, T: number): Float32Array {
  const bytes = fromBase64(b64);
  return new Float32Array(bytes.buffer, 0, Math.min(T * 31, bytes.length >> 2));
}

/** Debug builds: each window's letters in the log (`adb logcat -s ReactNativeJS`). */
const RECITE_DEBUG = __DEV__;

let loaded = false;
let perPause = false;
/** Seconds between windows: HOP_S, or FAST_HOP_S on a phone measured fast enough. */
let hopS = HOP_S;

/** Live, or once per pause on a slower phone (the capability, §3.6). */
export function setRecitePerPause(on: boolean): void {
  perPause = on;
}

export function nativeReciteEngine(): ReciteEngine | null {
  const m = MihrabRecite;
  if (!m) return null;
  return {
    modelPresent: reciteModelPresent,
    async permission(): Promise<Permission> {
      const p = await m.permission();
      return p === 'granted' || p === 'blocked' ? p : 'undetermined';
    },
    async requestPermission(): Promise<Permission> {
      // iOS asks the system; the browser (Mihrab Web, Windows, Linux) asks
      // the visitor, through desktop/web/shims/recite.js.
      if (Platform.OS === 'ios' || Platform.OS === 'web') {
        const r = await m.requestPermission?.();
        return r === 'granted' ? 'granted' : 'blocked';
      }
      if (Platform.OS !== 'android') return 'denied';
      const r = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.RECORD_AUDIO);
      return r === PermissionsAndroid.RESULTS.GRANTED ? 'granted'
        : r === PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN ? 'blocked' : 'denied';
    },
    isLoaded: () => loaded,
    async load() {
      await m.load(reciteDir());
      loaded = true;
      // Once per app version: how fast this phone runs the model (§3.6).
      const version = AppVersionModule?.versionName ?? 'unknown';
      let c = await storedCapability(version);
      if (c === 'unknown') {
        try {
          c = await storeCapability(version, await m.benchmark());
        } catch {
          c = 'live';
        }
      }
      setMeasuredCapability(c);
      setRecitePerPause(c === 'per-pause');
      hopS = c === 'live' ? hopFor(await storedBenchmark(version)) : HOP_S;
      if (c === 'no') throw new Error('unsupported');
    },
    unload() {
      m.unload();
      loaded = false;
    },
    // The phones' modules score the window themselves; the browser's
    // (desktop/web/shims/recite.js) sends the probabilities and is not asked.
    ...(m.lookFor ? { lookFor: (l: Look) => m.lookFor!(l.words, l.startMax) } : null),
    start: () => m.start(hopS * 1000, perPause),
    stop: () => m.stop(),
    onWindow: cb =>
      onReciteEvent<{ logp: string; T: number; speech: number[]; matched?: Matched }>('reciteWindow', w => {
        const logp = () => decode(w.logp, w.T);
        if (RECITE_DEBUG) {
          // What the model writes on its own, and how loud the window was: text only, never audio.
          console.log(`[recite] T=${w.T} loud=${Math.max(0, ...w.speech).toFixed(3)} ${w.matched?.letters ?? greedyLetters(logp(), w.T).join('')}`);
        }
        cb({ logp, T: w.T, speech: w.speech, matched: w.matched });
      }),
    onLevel: cb => onReciteEvent<{ level: number }>('reciteLevel', e => cb(e.level)),
    onInterrupted: cb => onReciteEvent('reciteInterrupted', () => cb()),
    onSilentInput: cb => onReciteEvent('reciteSilentInput', () => cb()),
  };
}

async function ayahTexts(from: number, to: number): Promise<AyahText[]> {
  const out: AyahText[] = [];
  const texts = new Map<number, readonly string[]>();
  for (let i = from; i <= to; i++) {
    const { surah, ayah } = ayahAtIndex(i);
    let arabic = texts.get(surah);
    if (!arabic) {
      arabic = (await loadSurah(surah))?.arabic ?? [];
      texts.set(surah, arabic);
    }
    const text = arabic[ayah - 1];
    if (text) out.push({ surah, ayah, text });
  }
  return out;
}

/** The words each place asks for. The muṣḥaf's pages come with T7a. */
export async function wordsForPlace(where: ReciteWhere): Promise<ExpectedWord[]> {
  switch (where.kind) {
    case 'review':
    case 'memorise':
      return expectedWords(await ayahTexts(where.from, where.to));
    case 'ayahs': {
      const first = ayahIndexOf(where.surah, where.from);
      return expectedWords(await ayahTexts(first, ayahIndexOf(where.surah, ayahCount(where.surah))));
    }
    case 'test':
      return expectedWords(await ayahTexts(where.place, where.place + 2));
    case 'mushaf': {
      // The pages on screen and the next: their āyahs' words, kept to the
      // words those pages show.
      const ayahs = where.pages.flatMap(ayahsOnPage);
      if (ayahs.length === 0) return [];
      const first = ayahs[0];
      const last = ayahs[ayahs.length - 1];
      if (!first || !last) return [];
      const all = expectedWords(await ayahTexts(ayahIndexOf(first.surah, first.ayah), ayahIndexOf(last.surah, last.ayah)));
      return keepOnPages(all, where.pages);
    }
    default:
      return [];
  }
}

/** The app's session, made on first use; null where there is no engine. */
export function appReciteSession(): ReciteSession | null {
  const existing = reciteSession();
  if (existing) return existing;
  const engine = nativeReciteEngine();
  if (!engine) return null;
  const session = createSession({
    engine,
    clock: {
      now: () => Date.now(),
      setTimeout: (fn, ms) => setTimeout(fn, ms),
      clearTimeout: h => clearTimeout(h as ReturnType<typeof setTimeout>),
    },
    wordsFor: wordsForPlace,
    startAnywhere: where => where.kind === 'mushaf',
  });
  installSessionGuards(session, {
    playing: () => getPlaybackStatus().playing,
    stopPlayback,
    subscribePlayback,
    acquireKeepAwake,
  });
  installReciteSession(session);
  return session;
}
