/**
 * The recitation session (docs/quran-recite-build.md §3.7): the one owner of
 * the microphone, the model and the follower. No screen touches the native
 * module; screens start, stop, move and read this.
 *
 * Pure apart from what is injected — the engine (microphone + model), the
 * clock and the words of a place — so __tests__/reciteSession.test.ts drives
 * it with recorded windows and a fake clock.
 *
 * Nothing is stored. Marks reach the screen that asked through `onAyahMark`;
 * the screen decides what to keep (the hand always wins, §4.3).
 */
import {
  END_SILENCE_S, HOP_S, LOOSE_TH, LOOSEN_AFTER, NO_TOUCH_S, RELOCATE_AFTER_S, RESUME_WITHIN_S,
  SPEECH_FRAME_S, SPEECH_REF_FLOOR, SPEECH_REL, SPEECH_SHARE, STEP_ASIDE_SHARE, STUCK_SILENCE_S,
  STUCK_SPEECH_S,
} from './constants';
import type { ExpectedWord } from './expected';
import {
  lookOf, type Look, type Matched,
  createFollower, cursorOf, heardOf, saidIt as followerSaidIt, step, type FollowState,
} from './follow';
import { ayahKey, marksOf, type AyahMark, type WordState } from './marks';

export type MemoriseStep = 'listen' | 'read' | 'cover' | 'recite';

export type ReciteWhere =
  | { kind: 'mushaf'; pages: number[]; hidden?: boolean }
  | { kind: 'ayahs'; surah: number; from: number; hidden: boolean }
  | { kind: 'review'; portionIds: string[]; from: number; to: number; practice: boolean }
  | { kind: 'memorise'; from: number; to: number; step: MemoriseStep }
  | { kind: 'test'; place: number };

export type SessionPhase = 'idle' | 'preparing' | 'finding' | 'listening' | 'paused' | 'ended';
export type SessionReason =
  | 'no-model' | 'no-permission' | 'blocked' | 'busy' | 'no-input' | 'load-failed' | 'unsupported';
export type StopWhy = 'stop' | 'leave' | 'background' | 'interrupted' | 'silence' | 'end';

export type WordKey = { surah: number; ayah: number; position: number };

export type SessionSnapshot = {
  phase: SessionPhase;
  where: ReciteWhere | null;
  level: number;
  /** The span's words and how each is drawn. */
  words: readonly (ExpectedWord & { state: WordState })[];
  /** 'surah:ayah' → mark, over the whole sitting. */
  ayahs: ReadonlyMap<string, AyahMark>;
  cursor: WordKey | null;
  stuck: boolean;
  stepAside: boolean;
  stillReciting: boolean;
  /** The microphone has sent exact silence for ten seconds (muted at the system level). */
  silentInput: boolean;
  resumable: { where: ReciteWhere; cursor: WordKey | null; at: number } | null;
  reason: SessionReason | null;
  /** Where listening was asked for and could not begin (`reason` says why). */
  tried: ReciteWhere | null;
  endedWhy: StopWhy | null;
};

export type ReciteWindow = {
  /** T × VOCAB log-probabilities; read only where `matched` does not answer. */
  logp: Float32Array | (() => Float32Array);
  T: number;
  /** The window already scored against what `lookFor` asked. */
  matched?: Matched | null;
  /** Loudness of the window's 100 ms frames, oldest first. */
  speech: readonly number[];
};

export type Permission = 'granted' | 'denied' | 'blocked' | 'undetermined';

export type ReciteEngine = {
  modelPresent(): boolean;
  permission(): Promise<Permission>;
  requestPermission(): Promise<Permission>;
  /** What the next window is to be scored against, where the engine can do it off this thread. */
  lookFor?(look: Look): void;
  isLoaded(): boolean;
  load(): Promise<void>;
  unload(): void;
  start(): Promise<void>;
  stop(): void;
  onWindow(cb: (w: ReciteWindow) => void): () => void;
  onLevel(cb: (level: number) => void): () => void;
  onInterrupted(cb: () => void): () => void;
  onSilentInput?(cb: () => void): () => void;
};

export type ReciteClock = {
  now(): number;
  setTimeout(fn: () => void, ms: number): unknown;
  clearTimeout(h: unknown): void;
};

export type SessionDeps = {
  engine: ReciteEngine;
  clock: ReciteClock;
  /** The words a place asks for. */
  wordsFor(where: ReciteWhere): Promise<ExpectedWord[]>;
  /** Start anywhere (a muṣḥaf page opened by the header button). */
  startAnywhere?(where: ReciteWhere): boolean;
  onAyahMark?(key: string, mark: AyahMark): void;
  onSpanDone?(where: ReciteWhere): void;
};

const IDLE: SessionSnapshot = {
  phase: 'idle', where: null, level: 0, words: [], ayahs: new Map(), cursor: null,
  stuck: false, stepAside: false, stillReciting: false, silentInput: false, resumable: null, reason: null, tried: null, endedWhy: null,
};

/**
 * Whose the snapshot is: where it listens, or where it was asked to and could
 * not. A screen that looked at `where` alone never said why nothing happened.
 */
export const reciteWhereOf = (s: SessionSnapshot): ReciteWhere | null => s.where ?? s.tried;

/** Unload the model this long after a session ends. */
const UNLOAD_AFTER_MS = 60_000;
/** The one-line summary stays this long, then the bar goes. */
const ENDED_SHOWN_MS = 4_000;
/** "Still reciting?" unanswered this long ends the session. */
const STILL_GRACE_MS = 60_000;

export type ReciteSession = ReturnType<typeof createSession>;

export function createSession(deps: SessionDeps) {
  const { engine, clock } = deps;
  let snap: SessionSnapshot = IDLE;
  const listeners = new Set<() => void>();
  const set = (patch: Partial<SessionSnapshot>) => {
    snap = { ...snap, ...patch };
    listeners.forEach(l => l());
  };

  // The sitting.
  let words: ExpectedWord[] = [];
  let follower: FollowState | null = null;
  let anywhere = false;
  let startedAt = 0;
  let generation = 0;
  let subs: (() => void)[] = [];
  const peeked = new Set<number>(), hinted = new Set<number>(), stuckIn = new Set<number>();
  const silentPassed = new Set<number>();
  /** Words stepped over by hand (`placeAt`): not attempted, so not a miss. */
  const skipped = new Set<number>();
  let saidItTaps = 0;
  let ayahs = new Map<string, AyahMark>();
  // Speech: (time, loudness) of every 100 ms frame seen, the loudest kept as the reference.
  let frames: { t: number; e: number }[] = [];
  let refNow = SPEECH_REF_FLOOR;
  let lastFrameT = -Infinity;
  let lastSpeechT = 0, lastTouchMs = 0, lastHeardT = 0;
  let stillTimer: unknown = null, endedTimer: unknown = null, unloadTimer: unknown = null;
  // A sitting ended unasked (a call, the app left, the screen left), kept for
  // the hour so "Continue from…" can take it up where it was (plan E10).
  type Saved = {
    where: ReciteWhere; words: ExpectedWord[]; heard: boolean[]; cursor: number; anywhere: boolean;
    ayahs: Map<string, AyahMark>; peeked: number[]; hinted: number[]; stuckIn: number[]; silentPassed: number[]; skipped: number[];
  };
  let saved: Saved | null = null;
  let resumeTimer: unknown = null;
  const forget = () => {
    saved = null;
    if (resumeTimer !== null) clock.clearTimeout(resumeTimer);
    resumeTimer = null;
  };

  const elapsed = () => (clock.now() - startedAt) / 1000;
  const active = () => snap.phase === 'preparing' || snap.phase === 'finding' || snap.phase === 'listening' || snap.phase === 'paused';

  function reference(): number {
    if (frames.length === 0) return SPEECH_REF_FLOOR;
    const sorted = frames.map(f => f.e).sort((a, b) => a - b);
    return Math.max(SPEECH_REF_FLOOR, sorted[Math.min(sorted.length - 1, Math.floor(0.95 * (sorted.length - 1)))] ?? 0);
  }

  /** Speech over most of [a, b] (stream_sim.speaking, with the sitting so far as the reference). */
  function speaking(a: number, b: number): boolean {
    const span = frames.filter(f => f.t > a && f.t <= b);
    if (span.length === 0) return false;
    const ref = refNow;
    return span.filter(f => f.e > SPEECH_REL * ref).length / span.length > SPEECH_SHARE;
  }

  function cursorKey(): WordKey | null {
    if (!follower) return null;
    const w = words[Math.min(cursorOf(follower), words.length - 1)];
    return w ? { surah: w.surah, ayah: w.ayah, position: w.position } : null;
  }

  function publish(finished = false) {
    if (!follower) return;
    engine.lookFor?.(lookOf(follower));
    const m = marksOf(words, heardOf(follower), cursorOf(follower), {
      peeked, hinted, stuckIn, silentPassed, skipped, startAnywhere: anywhere, finished,
    });
    for (const [key, mark] of m.ayahs) {
      const prev = ayahs.get(key);
      if (mark !== 'unchecked' && prev !== mark) deps.onAyahMark?.(key, mark);
      if (mark !== 'unchecked' || prev === undefined) ayahs.set(key, mark);
    }
    ayahs = new Map(ayahs);
    set({
      words: words.map((w, i) => ({ ...w, state: m.words[i] ?? 'hidden' })),
      ayahs,
      cursor: cursorKey(),
      phase: snap.phase === 'paused' ? 'paused' : follower.finding ? 'finding' : 'listening',
    });
  }

  function clearTimers() {
    for (const h of [stillTimer, endedTimer]) if (h !== null) clock.clearTimeout(h);
    stillTimer = endedTimer = null;
  }

  function release() {
    subs.forEach(u => u());
    subs = [];
    engine.stop();
  }

  function scheduleUnload(now: boolean) {
    if (unloadTimer !== null) clock.clearTimeout(unloadTimer);
    unloadTimer = null;
    if (now) engine.unload();
    else unloadTimer = clock.setTimeout(() => { unloadTimer = null; if (!active()) engine.unload(); }, UNLOAD_AFTER_MS);
  }

  function onWindow(w: ReciteWindow) {
    if (!follower || snap.phase === 'paused' || !active()) return;
    const t = elapsed();
    // The window's newest frames, not seen before.
    w.speech.forEach((e, i) => {
      const ft = t - (w.speech.length - 1 - i) * SPEECH_FRAME_S;
      if (ft > lastFrameT + SPEECH_FRAME_S / 2) {
        frames.push({ t: ft, e });
        lastFrameT = ft;
      }
    });
    if (frames.length > 6000) frames = frames.slice(-6000);
    refNow = reference();
    if (speaking(t - HOP_S * 2, t)) {
      lastSpeechT = t;
      if (snap.silentInput) set({ silentInput: false });
      // A voice answers "Still reciting?" as a tap does (§4.5.6).
      if (snap.stillReciting) {
        set({ stillReciting: false });
        armStill();
      }
    }

    const events = step(follower, { logp: w.logp, T: w.T, matched: w.matched, end: t }, {
      relocate: speaking(t - RELOCATE_AFTER_S, t),
      stuck: speaking(t - STUCK_SPEECH_S, t),
    });
    let stuck = snap.stuck;
    for (const e of events) {
      if (e.kind === 'heard') { lastHeardT = t; stuck = false; }
      if (e.kind === 'found') stuck = false;
      if (e.kind === 'passed' && !speaking(lastHeardT, t)) silentPassed.add(e.index);
      if (e.kind === 'stuck') { stuck = true; stuckIn.add(e.index); }
    }
    // With the text hidden, silence is being stuck too (plan E4).
    const hidden =
      snap.where?.kind === 'review' ||
      snap.where?.kind === 'test' ||
      (snap.where?.kind === 'ayahs' && snap.where.hidden) ||
      (snap.where?.kind === 'memorise' && snap.where.step !== 'read') ||
      (snap.where?.kind === 'mushaf' && snap.where.hidden === true);
    // Not before the reciter has begun: silence then is someone getting ready.
    const begun = lastHeardT > 0 || lastSpeechT > 0;
    if (hidden && begun && !stuck && t - Math.max(lastHeardT, lastSpeechT) > STUCK_SILENCE_S && cursorOf(follower) < words.length) {
      stuck = true;
      stuckIn.add(cursorOf(follower));
      lastHeardT = t;
    }
    // "Listening isn't working well here" is about the LISTENING: words the
    // reciter went through and few of them heard. It is not about the
    // reciter. Being stuck — silent, or not knowing the āyah — used to count
    // toward it, and three such pauses told someone who had simply forgotten
    // that the app was failing. Words not attempted (before the first one
    // heard, or stepped over by hand) are not words it failed to hear.
    const heardNow = heardOf(follower);
    const at = cursorOf(follower);
    const first = heardNow.findIndex(h => h !== null);
    let tried = 0, got = 0;
    for (let i = Math.max(0, first); first >= 0 && i < at; i++) {
      if (skipped.has(i)) continue;
      tried += 1;
      if (heardNow[i] !== null) got += 1;
    }
    const stepAside = snap.stepAside || (t > 30 && tried > 10 && got / tried < STEP_ASIDE_SHARE);
    set({ stuck, stepAside });
    const done = cursorOf(follower) >= words.length;
    publish(done);
    if (done) {
      const where = snap.where;
      end('end');
      if (where) deps.onSpanDone?.(where);
      return;
    }
    if (t - lastSpeechT > END_SILENCE_S) end('silence');
  }

  function armStill() {
    if (stillTimer !== null) clock.clearTimeout(stillTimer);
    stillTimer = clock.setTimeout(() => {
      set({ stillReciting: true });
      stillTimer = clock.setTimeout(() => end('silence'), STILL_GRACE_MS);
    }, NO_TOUCH_S * 1000);
  }

  function end(why: StopWhy) {
    if (!active()) {
      // Nothing listens, but why it could not may still be said: put away.
      if (snap.reason) set({ ...IDLE, resumable: snap.resumable });
      return;
    }
    generation += 1;
    release();
    clearTimers();
    const kind = snap.where?.kind;
    const unasked =
      (why === 'leave' || why === 'background' || why === 'interrupted') &&
      snap.phase !== 'preparing' && follower !== null &&
      (kind === 'review' || kind === 'ayahs' || kind === 'mushaf');
    if (unasked && follower && snap.where) {
      forget();
      saved = {
        where: snap.where, words, heard: heardOf(follower).map(h => h !== null), cursor: cursorOf(follower), anywhere,
        ayahs: new Map(ayahs), peeked: [...peeked], hinted: [...hinted], stuckIn: [...stuckIn], silentPassed: [...silentPassed], skipped: [...skipped],
      };
      // The offer goes by itself after the hour: no screen has to read a clock.
      resumeTimer = clock.setTimeout(() => {
        resumeTimer = null;
        saved = null;
        if (snap.resumable) set({ resumable: null });
      }, RESUME_WITHIN_S * 1000);
    }
    set({
      phase: 'ended',
      endedWhy: why,
      stuck: false,
      stillReciting: false,
      level: 0,
      resumable: unasked && snap.where ? { where: snap.where, cursor: cursorKey(), at: clock.now() } : snap.resumable,
    });
    scheduleUnload(why === 'background');
    endedTimer = clock.setTimeout(() => {
      endedTimer = null;
      if (snap.phase === 'ended') set({ ...IDLE, resumable: snap.resumable, ayahs: snap.ayahs });
    }, ENDED_SHOWN_MS);
  }

  function reset(where: ReciteWhere, w: ExpectedWord[]) {
    words = w;
    anywhere = deps.startAnywhere?.(where) ?? false;
    follower = createFollower(w.map(x => x.letters), { startAnywhere: anywhere });
    peeked.clear(); hinted.clear(); stuckIn.clear(); silentPassed.clear();
    saidItTaps = 0;
    ayahs = new Map();
    frames = []; lastFrameT = -Infinity; refNow = SPEECH_REF_FLOOR;
    lastSpeechT = 0; lastHeardT = 0;
  }

  async function startRecite(where: ReciteWhere, restore?: Saved): Promise<void> {
    if (active()) end('stop');
    clearTimers();
    const gen = ++generation;
    // A new sitting forgets the one that could be continued; continuing keeps
    // the offer until listening has really begun again.
    if (!restore) forget();
    set({ ...IDLE, phase: 'preparing', where, resumable: restore ? snap.resumable : null });
    const fail = (reason: SessionReason) => {
      if (gen === generation) set({ ...IDLE, reason, tried: where, resumable: snap.resumable });
    };
    if (!engine.modelPresent()) return fail('no-model');
    let perm = await engine.permission();
    if (perm === 'undetermined') perm = await engine.requestPermission();
    if (gen !== generation) return;
    if (perm !== 'granted') return fail(perm === 'blocked' ? 'blocked' : 'no-permission');
    try {
      if (!engine.isLoaded()) await engine.load();
    } catch (e) {
      return fail(String((e as Error)?.message ?? e).includes('unsupported') ? 'unsupported' : 'load-failed');
    }
    if (unloadTimer !== null) { clock.clearTimeout(unloadTimer); unloadTimer = null; }
    const w = restore ? restore.words : await deps.wordsFor(where);
    if (gen !== generation) return;
    reset(where, w);
    if (restore) {
      // Where it was: the same words, what was heard, the same marks.
      anywhere = restore.anywhere;
      follower = createFollower(w.map(x => x.letters), { startAnywhere: false });
      follower.cursor = follower.pre + restore.cursor;
      restore.heard.forEach((h, i) => {
        if (h) follower!.heardAt[follower!.pre + i] = 0.001;
      });
      restore.peeked.forEach(i => peeked.add(i));
      restore.hinted.forEach(i => hinted.add(i));
      restore.stuckIn.forEach(i => stuckIn.add(i));
      restore.silentPassed.forEach(i => silentPassed.add(i));
      restore.skipped.forEach(i => skipped.add(i));
      ayahs = new Map(restore.ayahs);
    }
    subs = [
      engine.onWindow(onWindow),
      engine.onLevel(level => set({ level })),
      engine.onInterrupted(() => end('interrupted')),
      ...(engine.onSilentInput ? [engine.onSilentInput(() => set({ silentInput: true }))] : []),
    ];
    try {
      await engine.start();
    } catch (e) {
      release();
      const msg = String((e as Error)?.message ?? e);
      return fail(msg.includes('busy') ? 'busy' : msg.includes('no-input') ? 'no-input' : 'no-permission');
    }
    if (gen !== generation) return;
    startedAt = clock.now();
    lastTouchMs = startedAt;
    armStill();
    if (restore) forget();
    set({ phase: restore ? 'listening' : anywhere ? 'finding' : 'listening', resumable: null });
    publish();
  }

  function saidItIndex(index: number) {
    if (!follower || index < 0) return;
    followerSaidIt(follower, index, elapsed());
    saidItTaps += 1;
    if (saidItTaps >= LOOSEN_AFTER) follower.th = LOOSE_TH;
    stuckIn.delete(index);
    silentPassed.delete(index);
    set({ stuck: false });
    publish();
  }

  return {
    subscribe(l: () => void) {
      listeners.add(l);
      return () => { listeners.delete(l); };
    },
    getSnapshot: () => snap,
    startRecite,
    stopRecite: (why: StopWhy) => end(why),
    /** The āyah sheet opened: the microphone closes, the place is kept. */
    pauseRecite() {
      if (snap.phase !== 'listening' && snap.phase !== 'finding') return;
      engine.stop();
      set({ phase: 'paused' });
    },
    async resumeRecite() {
      if (snap.phase !== 'paused') return;
      try {
        await engine.start();
        set({ phase: follower?.finding ? 'finding' : 'listening' });
      } catch {
        end('interrupted');
      }
    },
    /**
     * The place moved under the session (a page turned, the run's next
     * surah, the eye): the follower carries on from the word it was at.
     */
    async moveSpan(where: ReciteWhere) {
      if (!active() || !follower) return;
      // Still finding the place: there is no place to carry over. The
      // cursor rests on the span's first word until the voice is found, and
      // carrying that over fixed the sitting to the top of the page — Hide
      // pressed, or a page turned, before the first word was heard.
      const at = follower.finding ? null : cursorKey();
      const keyAt = (i: number) => {
        const w = words[i];
        return w ? `${w.surah}:${w.ayah}:${w.position}` : '';
      };
      const skippedBefore = new Set([...skipped].filter(i => i < words.length).map(keyAt));
      const heardBefore = new Map<string, number>();
      heardOf(follower).forEach((h, i) => {
        if (h !== null) heardBefore.set(keyAt(i), h);
      });
      const gen = generation;
      const w = await deps.wordsFor(where);
      if (gen !== generation || !follower) return;
      const idx = at ? w.findIndex(x => x.surah === at.surah && x.ayah === at.ayah && x.position === at.position) : -1;
      words = w;
      follower = createFollower(w.map(x => x.letters), { startAnywhere: idx < 0 });
      if (idx >= 0) {
        follower.cursor = follower.pre + idx;
        w.forEach((x, i) => {
          const h = heardBefore.get(`${x.surah}:${x.ayah}:${x.position}`);
          if (h !== undefined) follower!.heardAt[follower!.pre + i] = h;
        });
        follower.lastProgress = elapsed();
      }
      anywhere = idx < 0;
      peeked.clear(); hinted.clear(); stuckIn.clear(); silentPassed.clear(); skipped.clear();
      if (idx >= 0) w.forEach((x, i) => { if (skippedBefore.has(`${x.surah}:${x.ayah}:${x.position}`)) skipped.add(i); });
      set({ where });
      publish();
    },
    /** Hold on a hidden word: shown while held, and the āyah counts as missed. */
    peek(index: number) {
      peeked.add(index);
      publish();
    },
    /** Hold on a hidden āyah: every word of it counts as peeked. */
    peekAyah(surah: number, ayah: number) {
      words.forEach((w, i) => {
        if (w.surah === surah && w.ayah === ayah) peeked.add(i);
      });
      publish();
    },
    hint(index: number) {
      hinted.add(index);
      publish();
    },
    /** "I said it" (plan E6). */
    saidIt: saidItIndex,
    /** The same, by the word's place: what a screen knows of the word it drew. */
    saidItAt(surah: number, ayah: number, position: number) {
      saidItIndex(
        words.findIndex(w => w.surah === surah && w.ayah === ayah && (w.position === position || (w.also ?? []).includes(position))),
      );
    },
    /**
     * "I am here": the hand puts the place at the start of an āyah — before
     * the voice has been found, or when the follower is somewhere else.
     *
     * Forward, the words stepped over were not attempted: they are not a
     * miss. Back, it is a retake: what was heard from there on is to be
     * heard again. Either way the follower starts clean at the word, with
     * the full relocate patience before it may decide otherwise.
     * Answers whether the āyah is in the span.
     */
    placeAt(surah: number, ayah: number): boolean {
      if (!follower || (snap.phase !== 'finding' && snap.phase !== 'listening' && snap.phase !== 'paused')) return false;
      const idx = words.findIndex(w => w.surah === surah && w.ayah === ayah);
      if (idx < 0) return false;
      const was = cursorOf(follower);
      const f = follower;
      const begun = !f.finding;
      if (begun && idx > was) {
        for (let i = was; i < idx; i++) if (f.heardAt[f.pre + i] === null) skipped.add(i);
      }
      for (let i = idx; i < words.length; i++) {
        f.heardAt[f.pre + i] = null;
        skipped.delete(i); stuckIn.delete(i); silentPassed.delete(i);
      }
      f.cursor = f.pre + idx;
      f.finding = false;
      f.lastProgress = elapsed();
      f.bestPartial = 0;
      f.prevOk = new Set();
      f.relocPrev = null;
      lastTouchMs = clock.now();
      set({ stuck: false, stillReciting: false });
      publish();
      return true;
    },
    /**
     * A tap on the āyah being recited from memory: shown — and tapped again,
     * hidden again. Only the words not heard yet are touched, so an āyah
     * already recited is not marked by being looked at afterwards; one looked
     * at before it was said counts as looked at, shown or hidden again.
     * Answers whether there was anything to show.
     */
    toggleAyahShown(surah: number, ayah: number): boolean {
      if (!follower || !active()) return false;
      const heardNow = heardOf(follower);
      const mine: number[] = [];
      words.forEach((w, i) => {
        if (w.surah === surah && w.ayah === ayah && heardNow[i] === null) mine.push(i);
      });
      if (mine.length === 0) return false;
      const shown = mine.some(i => peeked.has(i));
      for (const i of mine) {
        if (shown) { peeked.delete(i); hinted.add(i); } else peeked.add(i);
      }
      lastTouchMs = clock.now();
      if (snap.stillReciting) set({ stillReciting: false });
      publish();
      return true;
    },
    /** "Continue from…": the sitting that ended unasked, taken up where it was. */
    async continueRecite(): Promise<void> {
      if (!snap.resumable || !saved) return;
      await startRecite(saved.where, saved);
    },
    /** The offer was turned down. */
    dismissResumable() {
      forget();
      if (snap.resumable) set({ resumable: null });
    },
    /** E7: the hand takes over; the session ends and the screen goes back to tapping. */
    stepAside() {
      end('stop');
    },
    /** A tap anywhere on the screen (clears "Still reciting?"). */
    touch() {
      lastTouchMs = clock.now();
      if (snap.stillReciting) set({ stillReciting: false });
      if (active()) armStill();
    },
    /** "Continue from…", if the last sitting ended unasked within the hour. */
    resumable(): SessionSnapshot['resumable'] {
      const r = snap.resumable;
      return r && clock.now() - r.at <= RESUME_WITHIN_S * 1000 ? r : null;
    },
    /** Which āyah a word key is in. */
    ayahKey,
    /** For tests: the last touch. */
    lastTouch: () => lastTouchMs,
  };
}
