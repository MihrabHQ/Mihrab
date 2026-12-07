/**
 * The expected words scored against the model's letter probabilities
 * (docs/quran-recite-build.md §3.2) — a line-by-line port of
 * tools/recite-t0/forced.py, which is the reference: the follower's fixtures
 * (__tests__/reciteFollow.test.ts) fail if this differs from it.
 *
 * The expected words, from a little behind the cursor on, are laid along the
 * window by a Viterbi pass over a CTC graph, with a filler before each word
 * that takes audio that is not the expected words (what was said before the
 * window, a hesitation, another word) at DELTA below the best letter per
 * frame, chaining to the next filler at SKIP — a word not said. A path may
 * start free at any word up to the cursor and ends anywhere. A letter is
 * present when its best frame on the path has probability TAU (SHORT_TAU for
 * a word of one or two letters, which fits by chance too easily).
 */
import { DELTA, RECENT_FRAMES, SHORT_TAU, SKIP, TAU } from './constants';
import { BLANK, BREAK, LETTERS, VOCAB, tokenOf } from './letters';

const NEG = -1e9;
const F = 0, B = 1, L = 2, R = 3;

type Graph = {
  n: number;
  kind: Int8Array;
  tok: Int32Array;
  word: Int32Array;
  letter: Int32Array;
  K: number;
  /** n × K predecessors, padded with state 0. */
  P: Int32Array;
  /** n × K penalties, padded with NEG. */
  Q: Float64Array;
  fill: number[];
  first: number[];
};

function build(words: readonly string[]): Graph {
  const kind: number[] = [], tok: number[] = [], word: number[] = [], letter: number[] = [];
  const fill: number[] = [], first: number[] = [];
  const push = (k: number, t: number, w: number, j: number) => {
    kind.push(k); tok.push(t); word.push(w); letter.push(j);
  };
  words.forEach((w, k) => {
    fill.push(kind.length);
    push(F, -1, k, -1);
    first.push(kind.length);
    for (let j = 0; j < w.length; j++) {
      push(B, BLANK, k, j);
      push(L, tokenOf(w[j]), k, j);
    }
    push(B, BLANK, k, w.length);
    push(R, BREAK, k, -1);
  });
  const n = kind.length;
  const preds: number[][] = Array.from({ length: n }, () => []);
  const pen: number[][] = Array.from({ length: n }, () => []);
  const add = (to: number, frm: number, p = 0.0) => {
    preds[to].push(frm);
    pen[to].push(p);
  };
  words.forEach((w, k) => {
    const f = fill[k], s = first[k], m = w.length;
    const lastL = s + 2 * m - 1, lastB = s + 2 * m, brk = s + 2 * m + 1;
    add(f, f);
    if (k > 0) {
      const ps = first[k - 1], pm = words[k - 1].length;
      for (const e of [ps + 2 * pm - 1, ps + 2 * pm, ps + 2 * pm + 1]) {
        add(f, e); add(s, e); add(s + 1, e);
      }
      add(f, fill[k - 1], SKIP);
    }
    add(s, f); add(s + 1, f);
    for (let j = 0; j < m; j++) {
      const b = s + 2 * j, l = s + 2 * j + 1;
      add(b, b); add(l, l); add(l, b);
      if (j > 0) {
        add(b, l - 2);
        if (w[j] !== w[j - 1]) add(l, l - 2);
      }
    }
    add(lastB, lastB); add(lastB, lastL);
    add(brk, brk); add(brk, lastL); add(brk, lastB);
  });
  const K = Math.max(...preds.map(p => p.length));
  const P = new Int32Array(n * K);
  const Q = new Float64Array(n * K).fill(NEG);
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < preds[i].length; j++) {
      P[i * K + j] = preds[i][j];
      Q[i * K + j] = pen[i][j];
    }
  }
  return {
    n, K, P, Q, fill, first,
    kind: Int8Array.from(kind), tok: Int32Array.from(tok),
    word: Int32Array.from(word), letter: Int32Array.from(letter),
  };
}

export type ForceResult = {
  /** Word index (relative to `words`) → letters present. */
  present: Map<number, number>;
  /** Word index → the frame of its last letter on the best path. */
  last: Map<number, number>;
  /** Of the recent frames carrying a letter, the share fillers took. */
  elsewhere: number;
};

/**
 * `logp`: T × VOCAB log-probabilities, row-major (the model's output for
 * one window). `startMax`: the path may start free at any word up to this
 * one (relative to `words`).
 */
export function force(logp: Float32Array, T: number, words: readonly string[], startMax: number): ForceResult {
  const present = new Map<number, number>();
  const last = new Map<number, number>();
  if (T === 0 || words.length === 0) return { present, last, elsewhere: 0 };
  const g = build(words);
  const { n, K, P, Q } = g;
  // Emission: a filler is DELTA below the frame's best letter (in float32,
  // as numpy computes it); every other state its token's log-probability.
  const best = new Float32Array(T);
  const spoken = new Uint8Array(T);
  for (let t = 0; t < T; t++) {
    let m = -Infinity, a = 0;
    for (let v = 0; v < VOCAB; v++) {
      const x = logp[t * VOCAB + v];
      if (x > m) { m = x; a = v; }
    }
    best[t] = Math.fround(m - DELTA);
    spoken[t] = a !== BLANK ? 1 : 0;
  }
  const em = (t: number, i: number) =>
    g.kind[i] === F ? best[t] : logp[t * VOCAB + Math.max(0, g.tok[i])];

  let D = new Float64Array(n).fill(NEG);
  const starts = Math.min(words.length, startMax + 1);
  for (let k = 0; k < starts; k++) {
    D[g.fill[k]] = 0; D[g.first[k]] = 0; D[g.first[k] + 1] = 0;
  }
  for (let i = 0; i < n; i++) D[i] = D[i] + em(0, i);
  const back = new Int32Array(T * n);
  let next = new Float64Array(n);
  for (let t = 1; t < T; t++) {
    for (let i = 0; i < n; i++) {
      let bestC = -Infinity, bestP = 0;
      for (let j = 0; j < K; j++) {
        const c = D[P[i * K + j]] + Q[i * K + j];
        if (c > bestC) { bestC = c; bestP = P[i * K + j]; }
      }
      back[t * n + i] = bestP;
      next[i] = bestC + em(t, i);
    }
    const swap = D; D = next; next = swap;
  }
  let s = 0;
  for (let i = 1; i < n; i++) if (D[i] > D[s]) s = i;

  const seen = new Map<number, number>(); // word * 1024 + letter → best p
  let said = 0, other = 0;
  for (let t = T - 1; t >= 0; t--) {
    const kind = g.kind[s], k = g.word[s];
    if (spoken[t] && t >= T - RECENT_FRAMES) {
      said += 1;
      if (kind === F) other += 1;
    }
    if (kind === L) {
      // numpy takes exp of a float32 in float32.
      const p = Math.fround(Math.exp(logp[t * VOCAB + g.tok[s]]));
      const key = k * 1024 + g.letter[s];
      seen.set(key, Math.max(seen.get(key) ?? 0, p));
      if (!last.has(k)) last.set(k, t);
    }
    if (t > 0) s = back[t * n + s];
  }
  for (const [key, p] of seen) {
    const k = Math.floor(key / 1024);
    if (p >= (words[k].length >= 3 ? TAU : SHORT_TAU)) present.set(k, (present.get(k) ?? 0) + 1);
  }
  return { present, last, elsewhere: said >= 8 ? other / said : 0 };
}

const LETTER_OF: readonly string[] = Array.from({ length: VOCAB }, (_, i) =>
  i === BLANK || i === BREAK ? '' : LETTERS[i - 1],
);

/** The letters the model writes on its own in a window: argmax, repeats collapsed, blanks and breaks dropped. */
export function greedyLetters(logp: Float32Array, T: number): string[] {
  const out: string[] = [];
  let prev = -1;
  for (let t = 0; t < T; t++) {
    let m = -Infinity, a = 0;
    for (let v = 0; v < VOCAB; v++) {
      const x = logp[t * VOCAB + v];
      if (x > m) { m = x; a = v; }
    }
    if (a !== prev && a !== BLANK && a !== BREAK) out.push(LETTER_OF[a]);
    prev = a;
  }
  return out;
}

