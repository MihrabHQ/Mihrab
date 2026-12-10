"""
T0: the expected words scored against the model's letter probabilities,
instead of against the letters it would write on its own.

The model gives, for every 40 ms of audio, a probability for each letter. The
expected words from a little behind the cursor onward are laid along the audio
by a Viterbi pass (CTC topology), with:
  - a filler before each word, which takes audio that is not the expected
    words (what was said before the window, a hesitation, another word) at
    DELTA below the best letter per frame, and chains to the next filler at
    SKIP — a word not said;
  - a free start at any word up to the cursor, and a free end anywhere.
A letter is present when the model gives it at least TAU at one of its frames.
Returns {word index: letters present}.
"""
import numpy as np

BLANK, BREAK = 0, 30
# DELTA was 1.0 until the model of step 169,604 (follower 2): docs/quran-recite-progress.md, 2026-12-10.
DELTA, SKIP, TAU = 0.5, -4.0, 0.1
NEG = -1e9
RECENT = 60   # frames: the last 2.4 s
SHORT_TAU = 0.5


def build(words, tok):
    """States: kind, token, word, letter; and predecessor lists."""
    S = []  # (kind, token, word, letter)   kind: F filler, B blank, L letter, R break
    first, ends, fill = [], [], []
    for k, w in enumerate(words):
        fill.append(len(S)); S.append(("F", -1, k, -1))
        start = len(S)
        for j, c in enumerate(w):
            S.append(("B", BLANK, k, j)); S.append(("L", tok[c], k, j))
        S.append(("B", BLANK, k, len(w))); S.append(("R", BREAK, k, -1))
        first.append(start); ends.append(len(S))
    preds = [[] for _ in S]
    pen = [[] for _ in S]

    def add(to, frm, p=0.0):
        preds[to].append(frm); pen[to].append(p)

    for k, w in enumerate(words):
        f, s = fill[k], first[k]
        m = len(w)
        lastL, lastB, brk = s + 2 * m - 1, s + 2 * m, s + 2 * m + 1
        add(f, f)
        if k > 0:
            ps, pm = first[k - 1], len(words[k - 1])
            prev_end = [ps + 2 * pm - 1, ps + 2 * pm, ps + 2 * pm + 1]
            for e in prev_end:
                add(f, e); add(s, e); add(s + 1, e)
            add(f, fill[k - 1], SKIP)
        add(s, f); add(s + 1, f)
        for j in range(m):
            b, l = s + 2 * j, s + 2 * j + 1
            add(b, b); add(l, l); add(l, b)
            if j > 0:
                add(b, l - 2)
                if w[j] != w[j - 1]:
                    add(l, l - 2)
        add(lastB, lastB); add(lastB, lastL)
        add(brk, brk); add(brk, lastL); add(brk, lastB)
    K = max(len(p) for p in preds)
    P = np.full((len(S), K), 0, dtype=np.int64)
    Q = np.full((len(S), K), NEG)
    for i, (p, q) in enumerate(zip(preds, pen)):
        P[i, : len(p)] = p
        Q[i, : len(p)] = q
    return S, P, Q, fill, first


def force(lp, words, tok, start_max):
    """lp [T, V] log-probs; words from `lo`; start free at any word <= start_max (relative)."""
    T = lp.shape[0]
    if T == 0 or not words:
        return {}, {}, {}, 0.0
    S, P, Q, fill, first = build(words, tok)
    n = len(S)
    best = lp.max(axis=1)
    kinds = np.array([0 if s[0] == "F" else 1 for s in S])
    toks = np.array([max(0, s[1]) for s in S])
    em = np.where(kinds[None, :] == 0, (best - DELTA)[:, None], lp[:, toks])  # [T, n]
    D = np.full(n, NEG)
    for k in range(min(len(words), start_max + 1)):
        D[fill[k]] = 0.0; D[first[k]] = 0.0; D[first[k] + 1] = 0.0
    D = D + em[0]
    back = np.zeros((T, n), dtype=np.int64)
    for t in range(1, T):
        cand = D[P] + Q                      # [n, K]
        a = cand.argmax(axis=1)
        back[t] = P[np.arange(n), a]
        D = cand[np.arange(n), a] + em[t]
    s = int(D.argmax())
    present, seen, last = {}, {}, {}
    spoken = lp.argmax(axis=1) != BLANK
    said = other = 0
    for t in range(T - 1, -1, -1):
        kind, token, k, j = S[s]
        if spoken[t] and t >= T - RECENT:
            said += 1
            other += kind == "F"
        if kind == "L":
            p = float(np.exp(lp[t, token]))
            seen[(k, j)] = max(seen.get((k, j), 0.0), p)
            last.setdefault(k, t)   # the word's last letter frame on the path
        s = int(back[t, s]) if t > 0 else s
    for (k, j), p in seen.items():
        # A word of one or two letters fits by chance too easily: it needs
        # the model's first choice, not its second.
        if p >= (TAU if len(words[k]) >= 3 else SHORT_TAU):
            present[k] = present.get(k, 0) + 1
    # Of the recent frames carrying a letter, the share the expected words do
    # not explain: high when the reciter is somewhere else.
    return present, seen, last, (other / said if said >= 8 else 0.0)
