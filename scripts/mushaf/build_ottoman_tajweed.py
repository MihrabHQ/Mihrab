#!/usr/bin/env python3
"""
Project Mihrab's bundled Ḥafṣ tajwīd spans (`assets/quran/tajweed/{NNN}.json`)
onto the Ottoman / Turkish Diyanet Ḥafṣ text (`alperenugus/Kuran`, `text_unicode`).

── WHY PROJECTION WORKS ────────────────────────────────────────────────

The Ottoman / Diyanet print is the Ḥafṣ reading: all 6,236 Kufan ayahs, the
same words and consonantal skeleton (rasm), differing only in Turkish vowel
and stop marks (e.g. U+0656 subscript alef, U+06CC Farsi yeh, U+06D9/U+0615
waqf signs, plain ا instead of ٱ).

For each ayah, we align the Ḥafṣ words to the Ottoman words by consonant
skeleton (handling occasional Turkish/Uthmani word-boundary merges/splits like
يَا أَيُّهَا ↔ يَاأَيُّهَا), then align base letters within each matched pair and
project every tajwīd span `[rule, start, end)` onto the corresponding base
letter + its attached diacritics in the Ottoman word.

── OUTPUT ──────────────────────────────────────────────────────────────

Writes a single JSON file (`tajweed-ottoman.json`) for the `data-ottoman-v1`
GitHub Release (downloaded beside `ottoman.json` and `ScheherazadeNew-Regular.ttf`,
adding 0 bytes to the app binary):

    {
      "v": 1,
      "rules": [...],
      "surahs": {
        "1": [[hash, [[ruleIdx, start, end], ...]], ...],
        ...
      }
    }

Each word is guarded by its FNV-1a UTF-16 hash (`warshWordHash`), so the app
never paints a word whose text does not match the projected spans byte-for-byte.

Usage:
    python3 scripts/mushaf/build_ottoman_tajweed.py /tmp/ottoman-kuran.json /tmp/tajweed-ottoman.json
"""
from __future__ import annotations

import json
import os
import sys
import unicodedata
from difflib import SequenceMatcher

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
TAJWEED_DIR = os.path.join(ROOT, "assets", "quran", "tajweed")

# Combining marks, tatweel, Quranic annotation signs, and standalone waqf/pause marks.
# Anything NOT in this set (and in the Arabic block) is treated as a base letter.
MARKS = set(
    list(range(0x0610, 0x061B))
    + list(range(0x064B, 0x0660))
    + [0x0640, 0x0670]
    + list(range(0x06D6, 0x06EE))
    + list(range(0x08D3, 0x0900))
    + [0x200C, 0x200D, 0x200E, 0x200F]
)

# Standalone waqf / rub-el-hizb / sajda tokens in Turkish or Uthmani text that
# carry no base letters of their own.
def is_mark(ch: str) -> bool:
    cp = ord(ch)
    return cp in MARKS or unicodedata.category(ch).startswith("M")


def fold_base(ch: str) -> str:
    """Fold orthographic variants of Arabic base letters to a canonical rasm."""
    if ch in "\u0622\u0623\u0625\u0671\u0672\u0673\u0675":
        return "\u0627"  # alif
    if ch in "\u0649\u06CC\u06D2\u06D0":
        return "\u064A"  # ya
    if ch == "\u0629":
        return "\u0647"  # ta marbuta -> ha
    if ch == "\u0624":
        return "\u0648"  # waw with hamza -> waw
    if ch == "\u0626":
        return "\u064A"  # ya with hamza -> ya
    if ch == "\u0621":
        return ""        # bare hamza (sometimes written as seat or omitted)
    if "\u0621" <= ch <= "\u064A":
        return ch
    return ""


def fnv1a_utf16(text: str) -> str:
    """FNV-1a 32-bit over UTF-16 code units, matching `warshWordHash`."""
    h = 0x811C9DC5
    raw = text.encode("utf-16-le")
    for i in range(0, len(raw), 2):
        cu = raw[i] | (raw[i + 1] << 8)
        h ^= cu
        h = (h * 0x01000193) & 0xFFFFFFFF
    return f"{h:08x}"


def clusters(text: str) -> list[tuple[int, int, str]]:
    """
    Split `text` into base-letter clusters: `[(start, end, folded_base), ...]`.
    Each cluster spans from a base character through all immediately following
    diacritics/marks (UTF-16 offsets; all characters here are BMP).
    """
    out: list[tuple[int, int, str]] = []
    i = 0
    n = len(text)
    while i < n:
        ch = text[i]
        if is_mark(ch) or ch.isspace():
            # Attach stray leading mark to previous cluster if any
            if out and not ch.isspace():
                s, _, b = out[-1]
                out[-1] = (s, i + 1, b)
            i += 1
            continue
        start = i
        i += 1
        while i < n and is_mark(text[i]):
            i += 1
        base = fold_base(ch)
        out.append((start, i, base))
    return out


def skeleton_str(text: str) -> str:
    return "".join(b for _, _, b in clusters(text) if b)


# Heavy (istiʿlāʾ + rāʾ) letters that can carry tafkhīm ink.
# In `assets/quran/tajweed/{NNN}.json`, `tafkheem` is stored as a whole-word
# marker (because QCF4 paints the glyph layer directly). When projecting onto
# Unicode text, narrow whole-word `tafkheem` spans to the actual heavy letters
# in that word (matching QCF4 and `warsh_tajweed.py`), plus `ل` in اللّٰه.
TAFKHEEM_LETTERS = set("خصضغطقظر")


def is_tafkheem_cluster(base: str, word_skeleton: str) -> bool:
    if base in TAFKHEEM_LETTERS:
        return True
    # Heavy lām in the divine name اللّٰه / اللّٰهم
    if base == "ل" and ("الله" in word_skeleton or "لله" in word_skeleton):
        return True
    return False


def project_ayah(
    hafs_words: list,
    hafs_rules: list[str],
    otto_text: str,
    rule_to_idx: dict[str, int],
) -> tuple[list, int, int]:
    """
    Project all spans of one ayah from `hafs_words` onto `otto_text`.
    Returns `(encoded_words, total_spans, projected_spans)`.
    """
    otto_tokens = [t for t in otto_text.split() if t]

    # Flatten Hafs words into one string with exact char-level rule labels
    hafs_parts: list[str] = []
    hafs_char_rules: list[list[str]] = []
    for w in hafs_words:
        wtext = w[0]
        wspans = w[1] if len(w) > 1 else []
        if hafs_parts:
            hafs_parts.append(" ")
            hafs_char_rules.append([])
        base_offset = len(hafs_char_rules)
        for _ in wtext:
            hafs_char_rules.append([])
        for ri, s, e in wspans:
            rname = hafs_rules[ri]
            for pos in range(max(0, s), min(len(wtext), e)):
                if rname not in hafs_char_rules[base_offset + pos]:
                    hafs_char_rules[base_offset + pos].append(rname)
        hafs_parts.append(wtext)
    hafs_full = "".join(hafs_parts)

    # Extract base-letter clusters with their attached rules from Hafs
    h_clusters = clusters(hafs_full)
    h_bases = []
    h_cluster_rules: list[list[str]] = []
    for s, e, b in h_clusters:
        if not b:
            continue
        rset: list[str] = []
        for pos in range(s, e):
            for rn in hafs_char_rules[pos]:
                if rn not in rset:
                    rset.append(rn)
        h_bases.append(b)
        h_cluster_rules.append(rset)

    # Extract base-letter clusters from Ottoman (tracking which token each belongs to)
    o_bases = []
    o_meta: list[tuple[int, int, int]] = []  # (tok_idx, start_in_tok, end_in_tok)
    tok_skeletons = [skeleton_str(tok) for tok in otto_tokens]
    for ti, tok in enumerate(otto_tokens):
        for s, e, b in clusters(tok):
            if not b:
                continue
            o_bases.append(b)
            o_meta.append((ti, s, e))

    # Align consonant sequences across the whole ayah (handles word-boundary splits/merges!)
    matcher = SequenceMatcher(None, h_bases, o_bases, autojunk=False)
    per_tok_spans: list[list[tuple[int, int, int]]] = [[] for _ in otto_tokens]

    total_hafs_marked = sum(len(r) for r in h_cluster_rules)
    projected_marked = 0

    for tag, i1, i2, j1, j2 in matcher.get_opcodes():
        if tag == "equal" or (tag == "replace" and (i2 - i1) == (j2 - j1)):
            for k in range(i2 - i1):
                rules_here = h_cluster_rules[i1 + k]
                if not rules_here:
                    continue
                ti, s, e = o_meta[j1 + k]
                ob = o_bases[j1 + k]
                for rn in rules_here:
                    projected_marked += 1
                    if rn == "tafkheem" and not is_tafkheem_cluster(ob, tok_skeletons[ti]):
                        continue
                    ri = rule_to_idx[rn]
                    per_tok_spans[ti].append((ri, s, e))

    # Merge adjacent spans of the same rule within each Ottoman token
    encoded_words: list = []
    for ti, tok in enumerate(otto_tokens):
        h = fnv1a_utf16(tok)
        raw_spans = per_tok_spans[ti]
        if not raw_spans:
            encoded_words.append(h)
            continue
        # Group by rule and merge contiguous ranges
        by_rule: dict[int, list[tuple[int, int]]] = {}
        for ri, s, e in raw_spans:
            by_rule.setdefault(ri, []).append((s, e))
        merged: list[list[int]] = []
        for ri, segs in by_rule.items():
            segs.sort()
            cur_s, cur_e = segs[0]
            for s, e in segs[1:]:
                if s <= cur_e:
                    cur_e = max(cur_e, e)
                else:
                    merged.append([ri, cur_s, cur_e])
                    cur_s, cur_e = s, e
            merged.append([ri, cur_s, cur_e])
        merged.sort(key=lambda x: (x[1], x[0]))
        encoded_words.append([h, merged])

    return encoded_words, total_hafs_marked, projected_marked


def main(kuran_path: str, out_path: str) -> None:
    with open(kuran_path, encoding="utf-8") as f:
        kuran = json.load(f)

    rules: list[str] = []
    rule_to_idx: dict[str, int] = {}
    surahs_out: dict[str, list] = {}

    total_marked = 0
    total_projected = 0
    total_ayahs = 0

    for surah_obj in kuran["surahs"]:
        snum = int(surah_obj["number"])
        hafs_path = os.path.join(TAJWEED_DIR, f"{snum:03d}.json")
        with open(hafs_path, encoding="utf-8") as hf:
            hafs = json.load(hf)
        for r in hafs["rules"]:
            if r not in rule_to_idx:
                rule_to_idx[r] = len(rules)
                rules.append(r)

        assert len(surah_obj["ayahs"]) == len(hafs["ayahs"]), (
            f"surah {snum}: ayah count mismatch"
        )
        ayahs_out = []
        for a_obj, hafs_words in zip(surah_obj["ayahs"], hafs["ayahs"]):
            encoded, tot, proj = project_ayah(
                hafs_words, hafs["rules"], a_obj["text_unicode"], rule_to_idx
            )
            ayahs_out.append(encoded)
            total_marked += tot
            total_projected += proj
            total_ayahs += 1
        surahs_out[str(snum)] = ayahs_out

    payload = {"v": 1, "rules": rules, "surahs": surahs_out}
    os.makedirs(os.path.dirname(os.path.abspath(out_path)), exist_ok=True)
    with open(out_path, "w", encoding="utf-8") as out:
        json.dump(payload, out, separators=(",", ":"))

    pct = (total_projected / total_marked * 100.0) if total_marked else 0.0
    size_kb = os.path.getsize(out_path) / 1024.0
    print(
        f"Projected {total_ayahs} ayahs across 114 surahs: "
        f"{total_projected}/{total_marked} marked base-letters ({pct:.2f}%) "
        f"→ {out_path} ({size_kb:.1f} KB)"
    )


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
