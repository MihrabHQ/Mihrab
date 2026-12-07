"""
T0: following a recitation live, simulated (docs/quran-recite-plan.md §4.3).

A passage's āyahs are joined with a short pause, as one recitation. Every HOP
seconds the last WINDOW seconds are decoded, and the letters are aligned
locally against the expected words around the cursor. A word is heard when
enough of its letters are matched; the cursor moves past the last heard word,
and words it passes without hearing them are "skipped".

Measured:
  heard       share of words heard (clean recitation)
  delay       from the word's end (its last letter in a whole-passage decode)
              to the hop that first hears it: median and 90th percentile
  false       a word cut out of the audio, then followed: share still heard
  stops       times the follower stops following on a clean recitation
              (nothing aligning for STUCK seconds while speech goes on)

  venv/bin/python -I scripts/stream_sim.py
"""
import json
import os
import sys
import time

import numpy as np
import soundfile as sf

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import eval_tiny as ev  # noqa: E402  (the model, the reduction, decode)

ROOT = ev.ROOT
HOP, WINDOW, PAUSE, BEHIND, AHEAD = 0.4, 5.0, 0.6, 3, 12
TH = 0.6
STUCK = 4.0
PASSAGES = [(1, 2, 7), (67, 1, 10), (2, 255, 255), (2, 282, 282), (55, 2, 13), (112, 1, 4), (36, 2, 5)]


GAP = -1.0          # a letter missing on either side
MATCH, MISMATCH = 2.0, -1.0
REPAIR_TH = 0.8
STOP_LOG = []
CONFIRM = 2         # heard words in a row needed to jump over unheard ones
# Lost: nothing at the cursor for RELOCATE_AFTER seconds of speech. The window is
# then searched over the whole passage, and the cursor moves to a run of RUN
# clearly heard words found there in two hops running — the reciter skipped
# some āyahs, or went back to an earlier one.
RELOCATE_AFTER = 2.4
RUN, RUN_LETTERS, BACK_MIN = 3, 10, 8
# Starting anywhere on a page, before the first word: a shorter run finds the
# place sooner (two hops must still agree on it).
FIND_RUN = int(os.environ.get("RECITE_FIND_RUN", "2"))
FIND_RUN_LETTERS = int(os.environ.get("RECITE_FIND_LETTERS", "8"))
RELOC_LOG = []
# FORCED: the expected words are scored against the model's letter
# probabilities (forced.py) instead of against the letters it writes. A word
# whose last letter lies SETTLE seconds before the window's end is taken at
# once; nearer the end it waits for the next hop, as every word does otherwise.
FORCED = os.environ.get("RECITE_FORCED", "1") == "1"
SETTLE = float(os.environ.get("RECITE_SETTLE", "99"))
ELSEWHERE = float(os.environ.get("RECITE_ELSEWHERE", "0.5"))
# The model finishes a familiar phrase before it is said, and writes it into
# the last moments of the window ("ولا الضالين" for five hops while a learner
# was still on "غير المغضوب"). What is real moves back from the window's end as
# the audio goes on; what is guessed stays at the end. So a run of heard words
# may carry the cursor over unheard ones only when it began EDGE_JUMP before
# the window's end. (The last word's own time cannot be asked for: the model
# often writes a recitation's final letters at the end of whatever it is given.)
EDGE_SEQ = float(os.environ.get("RECITE_EDGE_SEQ", "0"))
EDGE_JUMP = float(os.environ.get("RECITE_EDGE_JUMP", "0.8"))
TAIL = 1.0   # the microphone stays open after the last word
HOP = float(os.environ.get("RECITE_HOP", HOP))
WINDOW = float(os.environ.get("RECITE_WINDOW", WINDOW))
FRAME = 0.04
if FORCED:
    import forced
    import plain_ort as po
    forced.TAU = float(os.environ.get("RECITE_TAU", forced.TAU))
    forced.DELTA = float(os.environ.get("RECITE_DELTA", forced.DELTA))
    TOK = {t: i for i, t in enumerate(po.TOKENS)}


def letters(seg):
    """Plain onnxruntime: the log-probabilities and the greedy letters."""
    x = po.fbank(seg)[None]
    lp, ln = po.SESSION.run(None, {"x": x, "x_lens": np.array([x.shape[1]], dtype=np.int64)})
    lp = lp[0, : int(ln[0])]
    out, prev = [], -1
    for i in lp.argmax(axis=1):
        if i != prev and i != 0:
            out.append(po.TOKENS[i])
        prev = i
    return lp, "".join(" " if c == "▁" else c for c in out).strip()


def anchored_align(hyp, exp_words, lo, cursor):
    """
    The window's letters against the expected letters from `lo`, anchored at the
    cursor: expected words before the cursor may be absent from the window for
    free (they were said before it began), words from the cursor on cost a gap
    per letter when skipped, the window's leading letters are free (a word cut
    by the window's start) and so are its trailing ones up to a word's length
    (the word being said). Returns {word index: matched letters}.
    """
    ref, owner, free = [], [], []
    for i, w in enumerate(exp_words):
        for c in w:
            ref.append(c)
            owner.append(lo + i)
            free.append(lo + i < cursor)
    h = hyp.replace(" ", "")
    n, m = len(h), len(ref)
    if n == 0 or m == 0:
        return {}
    NEG = -1e9
    D = np.full((n + 1, m + 1), NEG)
    B = np.zeros((n + 1, m + 1), dtype=np.int8)  # 1 diag, 2 up (hyp extra), 3 left (ref skipped)
    D[:, 0] = 0.0  # any leading hyp letters are free
    for j in range(1, m + 1):
        D[0, j] = D[0, j - 1] + (0.0 if free[j - 1] else GAP)
        B[0, j] = 3
    for i in range(1, n + 1):
        for j in range(1, m + 1):
            d = D[i - 1, j - 1] + (MATCH if h[i - 1] == ref[j - 1] else MISMATCH)
            u = D[i - 1, j] + GAP
            l = D[i, j - 1] + (0.0 if free[j - 1] else GAP)
            if d >= u and d >= l:
                D[i, j], B[i, j] = d, 1
            elif u >= l:
                D[i, j], B[i, j] = u, 2
            else:
                D[i, j], B[i, j] = l, 3
    # End anywhere in the expected text (the rest is not said yet); trailing hyp
    # letters cost a little (the word being said, not yet complete).
    best, bi, bj = NEG, n, 0
    for i in range(n + 1):
        tail = (n - i) * -0.5
        j = int(np.argmax(D[i]))
        if D[i, j] + tail > best:
            best, bi, bj = D[i, j] + tail, i, j
    matched = {}
    i, j = bi, bj
    while i > 0 and j > 0:
        b = B[i, j]
        if b == 1:
            if h[i - 1] == ref[j - 1]:
                matched[owner[j - 1]] = matched.get(owner[j - 1], 0) + 1
            i, j = i - 1, j - 1
        elif b == 2:
            i -= 1
        else:
            j -= 1
    return matched


def speaking(wave, a, b):
    """Speech over most of [a, b]: 100 ms frames above a tenth of the clip's loudest."""
    seg = wave[int(max(0, a) * 16000): int(b * 16000)]
    if len(seg) < 1600:
        return False
    frames = seg[: len(seg) // 1600 * 1600].reshape(-1, 1600)
    e = np.sqrt((frames ** 2).mean(axis=1))
    ref = np.sqrt(np.percentile(wave.reshape(-1)[: len(wave) // 1600 * 1600].reshape(-1, 1600).__pow__(2).mean(axis=1), 95))
    return float((e > 0.1 * ref).mean()) > 0.6


# What may be said before the first expected word: the istiʿādhah and the
# basmalah. Put in front of the words as if already passed, so they align for
# free when said and cost nothing when not.
OPTIONAL = ["اعوذ", "بالله", "من", "الشيطن", "الرجيم", "بسم", "الله", "الرحمن", "الرحيم"]


def follow(wave, exp0, start_anywhere=False):
    """Run the follower; returns (heard_at[time or None], skipped set, stops) for exp0.

    start_anywhere (docs/quran-recite-uses-plan.md §4.5.2, E3): the reciter may
    begin at any word of exp0 (a muṣḥaf page). Until the first word is heard
    the portion is searched every hop, not only after RELOCATE_AFTER of no
    progress; the words before the place found are neither heard nor passed.
    """
    # The portion may itself begin inside the basmalah or the istiʿādhah
    # (al-Fātiḥah 1 and 3, a session of the istiʿādhah alone): those words
    # are then expected, not optional, or they would be taken for free.
    optional = list(OPTIONAL)
    head = list(exp0[:2])
    for cut in (0, 5):
        if any(optional[i:i + len(head)] == head for i in range(cut, len(optional))):
            optional = optional[:cut]
    pre = len(optional)
    exp = optional + list(exp0)
    sizes = [max(1, len(w)) for w in exp]
    heard_at = [None] * len(exp)
    cursor, last_progress, stops = pre, 0.0, 0
    best_partial = 0
    prev_ok = set()
    reloc_prev = None
    finding = start_anywhere
    t = HOP

    def echo(run):
        # A refrain (al-Raḥmān's, al-Mursalāt's): the words of a run ahead
        # are the very words just recited behind the cursor. In the window
        # those are still sounding, and they are not a reason to jump.
        text = exp[run[0]: run[-1] + 1]
        recent = exp[max(pre, cursor - len(text) - BEHIND): cursor]
        return any(recent[i: i + len(text)] == text for i in range(len(recent) - len(text) + 1))

    def nearest_copy(run):
        # The same words more than once in the portion: the copy nearest the
        # cursor is the one being said — measured to its nearer end, so the
        # copy just recited behind the cursor is nearer than the next one
        # ahead, and the search then has nowhere to move to.
        if not run:
            return run
        text = exp[run[0]: run[-1] + 1]
        n = len(text)
        copies = [i for i in range(pre, len(exp) - n + 1) if exp[i: i + n] == text]
        if len(copies) < 2:
            return run
        start = min(copies, key=lambda i: (i - cursor if i >= cursor else cursor - (i + n), i >= cursor))
        return list(range(start, start + n))

    # ... with the room's noise, not digital silence, which no microphone gives
    # (and on which the model holds its last letter).
    floor = max(1e-4, 0.5 * float(np.sqrt(np.percentile(wave[: len(wave) // 1600 * 1600].reshape(-1, 1600).__pow__(2).mean(axis=1), 5))))
    tail = np.random.default_rng(0).normal(0.0, floor, int(TAIL * 16000)).astype(np.float32)
    wave = np.concatenate([wave, tail])
    total = len(wave) / 16000
    while t <= total + HOP:
        a = max(0.0, t - WINDOW)
        seg = wave[int(a * 16000): int(min(t, total) * 16000)]
        lo = 0 if cursor <= pre + 1 else max(0, cursor - BEHIND)
        hi = min(len(exp), cursor + AHEAD)
        settled, elsewhere, margin = set(), 0.0, {}
        if FORCED:
            lp, text = letters(seg)
            rel, _, last, elsewhere = forced.force(lp, exp[lo:hi], TOK, cursor - lo)
            matched = {lo + k: n for k, n in rel.items()}
            margin = {lo + k: (lp.shape[0] - 1 - f) * FRAME for k, f in last.items()}
            settled = {k for k, m in margin.items() if m >= SETTLE}
            matched = {k: n for k, n in matched.items() if margin.get(k, 0.0) >= EDGE_SEQ}
        else:
            text, _, _ = ev.decode(seg)
            matched = anchored_align(text, exp[lo:hi], lo, cursor)
        now_ok = {k for k, n in matched.items() if n / sizes[k] >= TH}
        # Stable: matched in this hop and the one before. The end of a window is
        # a word cut short, and a Qur'an-trained model completes it with what
        # usually follows — the end of al-Fātiḥah, heard before it was said.
        ok = sorted((now_ok & prev_ok) | (now_ok & settled))
        prev_ok = now_ok
        # Advance through heard words; jump over unheard ones only when CONFIRM
        # heard words in a row follow the gap.
        newest = cursor - 1
        for k in ok:
            if k < cursor:
                # A word behind, repaired: only when said clearly and followed
                # by the word after it in the same breath.
                if heard_at[k] is None and matched[k] / sizes[k] >= REPAIR_TH and k + 1 in ok:
                    heard_at[k] = t
                continue
            if k == newest + 1:
                newest = k
                heard_at[k] = heard_at[k] or t
            else:
                # Ahead of an unheard word: the first run of CONFIRM heard words
                # takes the cursor there. A lone heard word before that run was
                # said too (the reciter is now known to be past it).
                ahead = [x for x in ok if x >= k]
                lone, i = [], 0
                while i < len(ahead):
                    run = [ahead[i]]
                    while run[-1] + 1 in ok:
                        run.append(run[-1] + 1)
                    if len(run) >= CONFIRM and margin.get(run[0], 9.0) >= EDGE_JUMP and not echo(run):
                        for r in lone + run:
                            heard_at[r] = heard_at[r] or t
                        newest = run[-1]
                        break
                    lone += run
                    i += len(run)
                break
        # Progress is any letter of the word being said, not only a finished word:
        # a six-count madd is a word that takes a long time, not a stall.
        partial = matched.get(cursor, 0)
        # The istiʿādhah and the basmalah are progress too: the reciter has
        # begun, only not yet with the first word.
        if cursor == pre and any(k < pre for k in now_ok):
            last_progress = t
        stalled = newest < cursor and partial <= best_partial and t - last_progress > RELOCATE_AFTER \
            and speaking(wave, t - RELOCATE_AFTER, t)
        # Forced: most of what was just said is not the expected words, even if
        # a short word among them happened to fit.
        if stalled or elsewhere >= ELSEWHERE or (finding and newest < cursor):
            wide = anchored_align(text, exp[pre:], pre, len(exp) + 1)
            clear = sorted(k for k, n in wide.items() if n / sizes[k] >= REPAIR_TH)
            best_run, run = [], []
            for k in clear:
                run = run + [k] if run and k == run[-1] + 1 else [k]
                if len(run) > len(best_run):
                    best_run = list(run)
            best_run = nearest_copy(best_run)
            ahead = best_run and best_run[0] > cursor
            back = best_run and best_run[-1] < cursor - BACK_MIN
            need, need_letters = (FIND_RUN, FIND_RUN_LETTERS) if finding else (RUN, RUN_LETTERS)
            cand = best_run[0] if (len(best_run) >= need and sum(sizes[r] for r in best_run) >= need_letters
                                   and (ahead or back)) else None
            if cand is not None and reloc_prev is not None and abs(cand - reloc_prev) <= 1:
                RELOC_LOG.append((round(t, 1), cursor - pre, best_run[0] - pre))
                for r in best_run:
                    heard_at[r] = heard_at[r] or t
                newest = best_run[-1]
                cursor = 0  # so the branch below takes the jump, forward or back
                finding = False
            reloc_prev = cand
        else:
            reloc_prev = None
        if newest >= cursor:
            cursor = newest + 1
            last_progress = t
            best_partial = 0
            finding = False
        elif partial > best_partial:
            best_partial = partial
            last_progress = t
        elif t - last_progress > STUCK and cursor < len(exp) and speaking(wave, t - STUCK, t):
            stops += 1
            STOP_LOG.append((round(t, 1), cursor - pre, exp[cursor] if cursor < len(exp) else ''))
            last_progress = t  # one "stuck" per stall
        t += HOP
    skipped = {k - pre for k in range(pre, cursor) if heard_at[k] is None}
    return heard_at[pre:], skipped, stops


def word_ends(wave, exp):
    """Each expected word's end in the audio: its last matched letter in a whole decode."""
    _, tokens, stamps = ev.decode(wave)
    letters = [(t, s) for t, s in zip(tokens, stamps) if t not in (" ", "▁")]
    hyp = "".join(t for t, _ in letters)
    ref, owner = [], []
    for i, w in enumerate(exp):
        for c in w:
            ref.append(c)
            owner.append(i)
    n, m = len(hyp), len(ref)
    d = np.zeros((n + 1, m + 1), dtype=np.int32)
    d[:, 0] = np.arange(n + 1)
    d[0, :] = np.arange(m + 1)
    for i in range(1, n + 1):
        for j in range(1, m + 1):
            d[i, j] = min(d[i - 1, j] + 1, d[i, j - 1] + 1, d[i - 1, j - 1] + (hyp[i - 1] != ref[j - 1]))
    end = [None] * len(exp)
    i, j = n, m
    while i > 0 and j > 0:
        if d[i, j] == d[i - 1, j - 1] + (hyp[i - 1] != ref[j - 1]):
            w = owner[j - 1]
            if end[w] is None:
                end[w] = letters[i - 1][1] + 0.08  # a letter's frame, and a little of its sound
            i, j = i - 1, j - 1
        elif d[i, j] == d[i - 1, j] + 1:
            i -= 1
        else:
            j -= 1
    # A word with no matched letter takes the next word's end.
    for k in range(len(exp) - 1, -1, -1):
        if end[k] is None:
            end[k] = end[k + 1] if k + 1 < len(exp) and end[k + 1] is not None else len(wave) / 16000
    return end


def passage(reciter, surah, a0, a1):
    waves, exp, ends, offset = [], [], [], 0.0
    gap = np.zeros(int(PAUSE * 16000), dtype=np.float32)
    for a in range(a0, a1 + 1):
        p = os.path.join(ROOT, "wav", reciter, f"{surah:03d}{a:03d}.wav")
        if not os.path.exists(p):
            return None
        w, _ = sf.read(p, dtype="float32")
        words = ev.expected_words(surah, a)
        ends += [offset + e for e in word_ends(w, words)]
        exp += words
        waves += [w, gap]
        offset += (len(w) + len(gap)) / 16000
    return np.concatenate(waves), exp, ends


def main():
    out = {"hop": HOP, "window": WINDOW, "threshold": TH}
    delays, heard, total, stops, false, cuts = [], 0, 0, 0, 0, 0
    t_cpu = t_audio = 0.0
    for reciter in ("Hani_Rifai_64kbps", "Menshawi_32kbps"):
        for surah, a0, a1 in PASSAGES:
            p = passage(reciter, surah, a0, a1)
            if p is None:
                continue
            wave, exp, ends = p
            t0 = time.perf_counter()
            heard_at, skipped, s = follow(wave, exp)
            t_cpu += time.perf_counter() - t0
            t_audio += len(wave) / 16000
            stops += s
            total += len(exp)
            heard += sum(h is not None for h in heard_at)
            delays += [h - e for h, e in zip(heard_at, ends) if h is not None]
            # A word the reciter did not say: one put into the expected text, at
            # three places, taken from elsewhere in the passage (the same
            # vocabulary) and not equal to any word within three of it.
            for k in (len(exp) // 3, len(exp) // 2, 2 * len(exp) // 3):
                if k <= 0 or k >= len(exp) - 1:
                    continue
                near = set(exp[max(0, k - 3): k + 3])
                pool = [w for j, w in enumerate(exp) if abs(j - k) > 6 and w not in near and len(w) >= 2]
                if not pool:
                    continue
                x = pool[(k * 7) % len(pool)]
                exp2 = exp[:k] + [x] + exp[k:]
                h2, _, _ = follow(wave, exp2)
                cuts += 1
                false += h2[k] is not None
                if h2[k] is not None:
                    print(f"  FALSE {reciter[:5]} {surah}:{a0} put '{x}' before '{exp[k]}' heard at {h2[k]:.1f}", file=sys.stderr)
    d = np.array(delays)
    out.update({
        "words": total,
        "heard": f"{100 * heard / total:.1f}%",
        "delay_median_s": round(float(np.median(d)), 2),
        "delay_p90_s": round(float(np.percentile(d, 90)), 2),
        "delay_max_s": round(float(d.max()), 2),
        "false_heard_unsaid_word": f"{100 * false / max(1, cuts):.1f}% of {cuts}",
        "stops_on_clean": stops,
        "cpu_per_audio_second_mac": round(t_cpu / t_audio, 3),
    })
    print(json.dumps(out, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    main()
