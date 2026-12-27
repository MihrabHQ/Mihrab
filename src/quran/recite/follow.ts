/**
 * Following a recitation (docs/quran-recite-build.md §3.3) — a port of
 * `follow` in tools/recite-t0/stream_sim.py, with the forced scorer on. The
 * Python is the reference: __tests__/reciteFollow.test.ts replays its hops
 * and requires the same word heard at the same hop.
 *
 * Every hop the last WINDOW_S of audio is scored (forced.ts) against the
 * expected words around the cursor. A word is heard when enough of its
 * letters are present in two hops running; the cursor moves past the last
 * heard word. Unheard words are jumped over only when a run of CONFIRM heard
 * words follows them and began EDGE_JUMP_S before the window's end (the model
 * completes a familiar phrase before it is said). With no progress for
 * RELOCATE_AFTER_S of speech, or most of the recent speech fitting nothing,
 * the window's own letters are searched over the whole portion, and two hops
 * agreeing on a run of RUN clear words move the cursor there — forward (a
 * skip) or back (a repeat).
 *
 * Pure: the caller owns the clock and the microphone, and tells each hop
 * whether the reciter was speaking over the spans the follower may ask about.
 */
import {
  AHEAD, BACK_MIN, BEHIND, CONFIRM, EDGE_JUMP_S, ELSEWHERE, FIND_RUN, FIND_RUN_LETTERS, FRAME_S, PAUSE_FIND_SLACK, PAUSE_HOP_S, PAUSE_WORDS_PER_S,
  RELOCATE_AFTER_S, REPAIR_TH, RUN, RUN_LETTERS, STUCK_SPEECH_S, WORD_TH,
} from './constants';
import { force, greedyLetters } from './forced';
import { OPTIONAL_OPENING } from './letters';

export type FollowEvent =
  | { kind: 'heard'; index: number; at: number }
  | { kind: 'passed'; index: number; at: number }
  | { kind: 'found'; from: number; to: number; at: number }
  | { kind: 'stuck'; index: number; at: number }
  | { kind: 'elsewhere'; at: number };

export type FollowState = {
  /** The optional opening, then the expected words, as model letters. */
  readonly exp: readonly string[];
  readonly sizes: readonly number[];
  /** Words of the optional opening in front. */
  readonly pre: number;
  heardAt: (number | null)[];
  cursor: number;
  lastProgress: number;
  bestPartial: number;
  prevOk: Set<number>;
  relocPrev: number | null;
  /** The last candidate's final word, and when it was seen (per-pause hops). */
  relocPrevEnd: number;
  relocPrevAt: number;
  /** The previous hop's end (s): hops PAUSE_HOP_S apart are per-pause. */
  lastHop: number;
  /** Start anywhere: still looking for the first word. */
  finding: boolean;
  /** Share of letters for heard: WORD_TH, loosened by "I said it" (session). */
  th: number;
};

/** What the follower will ask of the next window: the words around the cursor, and how far in a path may start free. */
export type Look = { words: string; startMax: number };

/** The answer to a `Look`, worked out off this thread (ReciteForced.kt, .swift): forced.ts's own, to the last number. */
export type Matched = Look & {
  /** Word, letters present, word, letters… */
  present: readonly number[];
  /** Word, the frame of its last letter, … */
  last: readonly number[];
  elsewhere: number;
  /** The letters the model wrote on its own (`greedyLetters`). */
  letters: string;
};

export type Hop = {
  /** T × VOCAB log-probabilities of the window ending at `end`; a function where they are only read if needed. */
  logp: Float32Array | (() => Float32Array);
  T: number;
  matched?: Matched | null;
  /** Seconds since the session began: the window's end. */
  end: number;
};

/** Whether the reciter was speaking over the last RELOCATE_AFTER_S and STUCK_SPEECH_S. */
export type HopSpeech = { relocate: boolean; stuck: boolean };

export { RELOCATE_AFTER_S, STUCK_SPEECH_S };

function listEq(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((x, i) => x === b[i]);
}

export function createFollower(words: readonly string[], opts: { startAnywhere?: boolean } = {}): FollowState {
  // The portion may itself begin inside the basmalah or the istiʿādhah
  // (al-Fātiḥah 1 and 3): those words are then expected, not optional.
  let optional = [...OPTIONAL_OPENING];
  const head = words.slice(0, 2);
  for (const cut of [0, 5]) {
    let found = false;
    for (let i = cut; i < optional.length; i++) {
      if (listEq(optional.slice(i, i + head.length), head)) { found = true; break; }
    }
    if (found) optional = optional.slice(0, cut);
  }
  const pre = optional.length;
  const exp = [...optional, ...words];
  return {
    exp,
    sizes: exp.map(w => Math.max(1, w.length)),
    pre,
    heardAt: exp.map(() => null),
    cursor: pre,
    lastProgress: 0,
    bestPartial: 0,
    prevOk: new Set(),
    relocPrev: null,
    relocPrevEnd: 0,
    relocPrevAt: 0,
    lastHop: 0,
    finding: opts.startAnywhere === true,
    th: WORD_TH,
  };
}

const span = (s: FollowState): [number, number] => [
  s.cursor <= s.pre + 1 ? 0 : Math.max(0, s.cursor - BEHIND),
  Math.min(s.exp.length, s.cursor + AHEAD),
];

/** What the next hop will be scored against, unless the place is moved before it. */
export function lookOf(s: FollowState): Look {
  const [lo, hi] = span(s);
  return { words: s.exp.slice(lo, hi).join(' '), startMax: s.cursor - lo };
}

const pairs = (flat: readonly number[]): Map<number, number> => {
  const out = new Map<number, number>();
  let word = 0;
  flat.forEach((v, i) => {
    if (i % 2 === 0) word = v;
    else out.set(word, v);
  });
  return out;
};

const GAP = -1.0, MATCH = 2.0, MISMATCH = -1.0;

/**
 * The window's letters against the expected letters from `lo`, anchored at
 * the cursor (`stream_sim.anchored_align`). Returns {word index: matched letters}.
 */
export function anchoredAlign(
  h: readonly string[], expWords: readonly string[], lo: number, cursor: number,
): Map<number, number> {
  const ref: string[] = [], owner: number[] = [], free: boolean[] = [];
  expWords.forEach((w, i) => {
    for (const c of w) {
      ref.push(c);
      owner.push(lo + i);
      free.push(lo + i < cursor);
    }
  });
  const n = h.length, m = ref.length;
  const matched = new Map<number, number>();
  if (n === 0 || m === 0) return matched;
  const NEG = -1e9, W = m + 1;
  const D = new Float64Array((n + 1) * W).fill(NEG);
  const Bk = new Int8Array((n + 1) * W);
  for (let i = 0; i <= n; i++) D[i * W] = 0;
  for (let j = 1; j <= m; j++) {
    D[j] = D[j - 1] + (free[j - 1] ? 0 : GAP);
    Bk[j] = 3;
  }
  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      const d = D[(i - 1) * W + j - 1] + (h[i - 1] === ref[j - 1] ? MATCH : MISMATCH);
      const u = D[(i - 1) * W + j] + GAP;
      const l = D[i * W + j - 1] + (free[j - 1] ? 0 : GAP);
      if (d >= u && d >= l) { D[i * W + j] = d; Bk[i * W + j] = 1; }
      else if (u >= l) { D[i * W + j] = u; Bk[i * W + j] = 2; }
      else { D[i * W + j] = l; Bk[i * W + j] = 3; }
    }
  }
  let best = NEG, bi = n, bj = 0;
  for (let i = 0; i <= n; i++) {
    const tail = (n - i) * -0.5;
    let j = 0;
    for (let jj = 1; jj <= m; jj++) if (D[i * W + jj] > D[i * W + j]) j = jj;
    if (D[i * W + j] + tail > best) { best = D[i * W + j] + tail; bi = i; bj = j; }
  }
  let i = bi, j = bj;
  while (i > 0 && j > 0) {
    const b = Bk[i * W + j];
    if (b === 1) {
      if (h[i - 1] === ref[j - 1]) matched.set(owner[j - 1], (matched.get(owner[j - 1]) ?? 0) + 1);
      i -= 1; j -= 1;
    } else if (b === 2) i -= 1;
    else j -= 1;
  }
  return matched;
}

const sameWords = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((x, i) => x === b[i]);

/**
 * A refrain (al-Raḥmān's, al-Mursalāt's): the words of a run ahead are the
 * very words just recited behind the cursor, still sounding in the window —
 * not a reason to jump. `stream_sim.follow.echo`.
 */
function echo(s: FollowState, run: readonly number[]): boolean {
  const text = s.exp.slice(run[0], run[run.length - 1] + 1);
  const recent = s.exp.slice(Math.max(s.pre, s.cursor - text.length - BEHIND), s.cursor);
  for (let i = 0; i + text.length <= recent.length; i++) if (sameWords(recent.slice(i, i + text.length), text)) return true;
  return false;
}

/**
 * The same words more than once in the portion: the copy nearest the cursor
 * is the one being said, measured to its nearer end, so the copy just
 * recited behind the cursor is nearer than the next one ahead.
 * `stream_sim.follow.nearest_copy`.
 */
function nearestCopy(s: FollowState, run: number[]): number[] {
  if (run.length === 0) return run;
  const text = s.exp.slice(run[0], run[run.length - 1] + 1);
  const n = text.length;
  const copies: number[] = [];
  for (let i = s.pre; i + n <= s.exp.length; i++) if (sameWords(s.exp.slice(i, i + n), text)) copies.push(i);
  if (copies.length < 2) return run;
  const key = (i: number): [number, number] => [i >= s.cursor ? i - s.cursor : s.cursor - (i + n), i >= s.cursor ? 1 : 0];
  let start = copies[0];
  for (const i of copies.slice(1)) {
    const [a, b] = key(i);
    const [c, d] = key(start);
    if (a < c || (a === c && b < d)) start = i;
  }
  return Array.from({ length: n }, (_, j) => start + j);
}

/** One hop. Returns what changed, with indices into the expected words (not the opening). */
export function step(s: FollowState, hop: Hop, speech: HopSpeech): FollowEvent[] {
  const t = hop.end;
  const gap = s.lastHop > 0 ? t - s.lastHop : 0;
  const perPause = gap > PAUSE_HOP_S;
  s.lastHop = t;
  const { exp, sizes, pre, heardAt } = s;
  const before = heardAt.slice();
  const cursorBefore = s.cursor;
  const events: FollowEvent[] = [];

  const logp = () => (typeof hop.logp === 'function' ? hop.logp() : hop.logp);
  const [lo, hi] = span(s);
  // Worked out already, if it was for these very words; else here.
  const look = hop.matched ? lookOf(s) : null;
  const ready = look && hop.matched?.words === look.words && hop.matched.startMax === look.startMax ? hop.matched : null;
  const forced = ready
    ? { present: pairs(ready.present), last: pairs(ready.last), elsewhere: ready.elsewhere }
    : force(logp(), hop.T, exp.slice(lo, hi), s.cursor - lo);
  const matched = new Map<number, number>();
  for (const [k, n] of forced.present) matched.set(lo + k, n);
  const margin = new Map<number, number>();
  for (const [k, f] of forced.last) margin.set(lo + k, (hop.T - 1 - f) * FRAME_S);

  const nowOk = new Set<number>();
  for (const [k, n] of matched) if (n / sizes[k] >= s.th) nowOk.add(k);
  // Stable: matched in this hop and the one before (the end of a window is a
  // word cut short, which the model completes with what usually follows).
  const ok = [...nowOk].filter(k => s.prevOk.has(k)).sort((a, b) => a - b);
  const okSet = new Set(ok);
  s.prevOk = nowOk;

  let newest = s.cursor - 1;
  for (const k of ok) {
    if (k < s.cursor) {
      // A word behind, repaired: said clearly and followed by the next word.
      if (heardAt[k] === null && (matched.get(k) ?? 0) / sizes[k] >= REPAIR_TH && okSet.has(k + 1)) heardAt[k] = t;
      continue;
    }
    if (k === newest + 1) {
      newest = k;
      heardAt[k] = heardAt[k] ?? t;
    } else {
      // Ahead of an unheard word: the first run of CONFIRM heard words takes
      // the cursor there; a lone heard word before that run was said too.
      const ahead = ok.filter(x => x >= k);
      let lone: number[] = [];
      let i = 0;
      while (i < ahead.length) {
        const run = [ahead[i]];
        while (okSet.has(run[run.length - 1] + 1)) run.push(run[run.length - 1] + 1);
        if (run.length >= CONFIRM && (margin.get(run[0]) ?? 9.0) >= EDGE_JUMP_S && !echo(s, run)) {
          for (const r of [...lone, ...run]) heardAt[r] = heardAt[r] ?? t;
          newest = run[run.length - 1];
          break;
        }
        lone = [...lone, ...run];
        i += run.length;
      }
      break;
    }
  }

  // Progress is any letter of the word being said (a long madd is not a stall).
  const partial = matched.get(s.cursor) ?? 0;
  if (s.cursor === pre && [...nowOk].some(k => k < pre)) s.lastProgress = t;
  const stalled = newest < s.cursor && partial <= s.bestPartial
    && t - s.lastProgress > RELOCATE_AFTER_S && speech.relocate;
  if (forced.elsewhere >= ELSEWHERE) events.push({ kind: 'elsewhere', at: t });
  let found: { from: number; to: number } | null = null;
  if (stalled || forced.elsewhere >= ELSEWHERE || (s.finding && newest < s.cursor)) {
    const wide = anchoredAlign(hop.matched ? [...hop.matched.letters] : greedyLetters(logp(), hop.T), exp.slice(pre), pre, exp.length + 1);
    const clear = [...wide].filter(([k, n]) => n / sizes[k] >= REPAIR_TH).map(([k]) => k).sort((a, b) => a - b);
    let bestRun: number[] = [], run: number[] = [];
    for (const k of clear) {
      run = run.length > 0 && k === run[run.length - 1] + 1 ? [...run, k] : [k];
      if (run.length > bestRun.length) bestRun = [...run];
    }
    bestRun = nearestCopy(s, bestRun);
    const isAhead = bestRun.length > 0 && bestRun[0] > s.cursor;
    const isBack = bestRun.length > 0 && bestRun[bestRun.length - 1] < s.cursor - BACK_MIN;
    const letters = bestRun.reduce((a, r) => a + sizes[r], 0);
    const [need, needLetters] = s.finding ? [FIND_RUN, FIND_RUN_LETTERS] : [RUN, RUN_LETTERS];
    const cand = bestRun.length >= need && letters >= needLetters && (isAhead || isBack) ? bestRun[0] : null;
    const agrees = cand !== null && s.relocPrev !== null && (
      Math.abs(cand - s.relocPrev) <= 1 ||
      (perPause && cand >= s.relocPrev - 1 &&
        cand <= s.relocPrevEnd + PAUSE_FIND_SLACK + (t - s.relocPrevAt) * PAUSE_WORDS_PER_S));
    if (agrees && cand !== null) {
      found = { from: s.cursor, to: bestRun[0] };
      for (const r of bestRun) heardAt[r] = heardAt[r] ?? t;
      newest = bestRun[bestRun.length - 1];
      s.cursor = 0; // so the branch below takes the jump, forward or back
      s.finding = false;
    }
    if (cand !== null || !perPause) {
      s.relocPrev = cand;
      s.relocPrevEnd = cand !== null ? bestRun[bestRun.length - 1] : 0;
      s.relocPrevAt = t;
    }
  } else {
    s.relocPrev = null;
  }

  let stuck = false;
  if (newest >= s.cursor) {
    s.cursor = newest + 1;
    s.lastProgress = t;
    s.bestPartial = 0;
    s.finding = false;
  } else if (partial > s.bestPartial) {
    s.bestPartial = partial;
    s.lastProgress = t;
  } else if (
    // Per pause, one window without progress may just have ended mid-āyah:
    // stuck takes two. Still looking for the place is not being stuck.
    t - s.lastProgress > (perPause ? Math.max(STUCK_SPEECH_S, 1.5 * gap) : STUCK_SPEECH_S) &&
    s.cursor < exp.length && speech.stuck && !(perPause && s.finding)) {
    stuck = true;
    s.lastProgress = t; // one "stuck" per stall
  }

  if (found) events.push({ kind: 'found', from: Math.max(0, found.from - pre), to: found.to - pre, at: t });
  for (let k = pre; k < exp.length; k++) {
    if (before[k] === null && heardAt[k] !== null) events.push({ kind: 'heard', index: k - pre, at: t });
  }
  // Words the cursor went past unheard, going forward. Before the first place
  // found on a start-anywhere page they were not passed: they were not begun.
  const passedFrom = found && cursorBefore === pre && !before.slice(pre).some(h => h !== null) ? found.to : cursorBefore;
  for (let k = Math.max(pre, passedFrom); k < s.cursor && s.cursor > cursorBefore; k++) {
    if (heardAt[k] === null) events.push({ kind: 'passed', index: k - pre, at: t });
  }
  if (stuck) events.push({ kind: 'stuck', index: s.cursor - pre, at: t });
  return events;
}

/** The expected words' heard times (the opening left out). */
export function heardOf(s: FollowState): (number | null)[] {
  return s.heardAt.slice(s.pre);
}

/** The next expected word (index into the expected words). */
export function cursorOf(s: FollowState): number {
  return Math.max(0, s.cursor - s.pre);
}

/**
 * "I said it" on a word (plan E6): taken as heard, and the cursor moves past
 * it if it was ahead. Words between the cursor and it are passed.
 */
export function saidIt(s: FollowState, index: number, at: number): FollowEvent[] {
  const k = index + s.pre;
  if (k < s.pre || k >= s.exp.length) return [];
  const events: FollowEvent[] = [];
  if (s.heardAt[k] === null) {
    s.heardAt[k] = at;
    events.push({ kind: 'heard', index, at });
  }
  if (k >= s.cursor) {
    for (let j = s.cursor; j < k; j++) if (s.heardAt[j] === null) events.push({ kind: 'passed', index: j - s.pre, at });
    s.cursor = k + 1;
    s.lastProgress = at;
    s.bestPartial = 0;
    s.finding = false;
  }
  return events;
}
