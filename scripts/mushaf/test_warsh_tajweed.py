#!/usr/bin/env python3
"""
The cases that decide whether `warsh_tajweed.py` can be trusted.

    python3 scripts/mushaf/test_warsh_tajweed.py

The W-* fixtures are the ones posted on issue #58, each cited to *Uṣūl
riwāyat Warsh min ṭarīq al-Shāṭibiyyah — suʾāl wa-jawāb* (Muḥammad Aḥmad
ʿAbd al-Jalīl) by question and page. The rest pin the shared rules to what
the KFGQPC text writes.

A fixture names its word by TEXT (vowels and marks stripped), searched for
in the fetched muṣḥaf (`.qr-data/warsh.json`), so a case cannot silently
point at the wrong word, and the test checks the data the app will ship,
never a string typed here. Warsh numbers its āyāt differently from Ḥafṣ;
where a case gives a Ḥafṣ reference the search finds the Warsh one.
"""
from __future__ import annotations

import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, HERE)

from warsh_tajweed import MARKS, NOISE, analyse_ayah  # noqa: E402

TATWEEL = "ـ"
_DATA = None


def data():
    global _DATA
    if _DATA is None:
        with open(os.path.join(ROOT, ".qr-data", "warsh.json"), encoding="utf-8") as f:
            _DATA = json.load(f)
    return _DATA


def bare(t: str) -> str:
    return "".join(c for c in t if c not in MARKS and c not in NOISE and c != TATWEEL)


def find_word(skeleton: str, surah: int | None = None, needs: str = ""):
    """The first word in the muṣḥaf (or in one surah) whose letters are
    `skeleton` and whose text carries `needs` (a mark the case is about)."""
    for si, s in enumerate(data()["surahs"], start=1):
        if surah is not None and si != surah:
            continue
        A = s["ayahs"]
        for i, a in enumerate(A):
            ws = a["text"].split()
            for j, w in enumerate(ws):
                if bare(w) == skeleton and needs in w:
                    words = analyse_ayah(
                        a["text"],
                        A[i + 1]["text"] if i + 1 < len(A) else None,
                        A[i - 1]["text"] if i > 0 else None,
                    )
                    return f"{si}:{a['number']}", [x for x in words if bare(x.text) == skeleton][0]
    raise LookupError(f"no word {skeleton} in the muṣḥaf")


def find_pair(first: str, second: str, surah: int):
    """The word `first` where the next word is `second`, analysed in its āyah."""
    for i, a in enumerate(data()["surahs"][surah - 1]["ayahs"]):
        ws = a["text"].split()
        for j in range(len(ws) - 1):
            if bare(ws[j]) == first and bare(ws[j + 1]) == second:
                A = data()["surahs"][surah - 1]["ayahs"]
                words = analyse_ayah(a["text"], A[i + 1]["text"] if i + 1 < len(A) else None, A[i - 1]["text"] if i > 0 else None)
                nth = sum(1 for x in ws[:j] if bare(x) == first)
                return f"{surah}:{a['number']}", [x for x in words if bare(x.text) == first][nth]
    raise LookupError(f"no {first} {second} in sūrah {surah}")


def basmalah_words():
    return analyse_ayah(data()["bismillah"].strip())


def rules_at(word, letter: str, nth: int = 1) -> set[str]:
    pos = -1
    for _ in range(nth):
        pos = word.text.index(letter, pos + 1)
    return {r for r, s, e in word.spans if s <= pos < e}


RESULTS: list[bool] = []


def expect(label, where, word, letter, has=(), lacks=(), nth=1):
    got = rules_at(word, letter, nth)
    ok = all(h in got for h in has) and not any(x in got for x in lacks)
    RESULTS.append(ok)
    want = "".join([f" has {list(has)}" if has else "", f" lacks {list(lacks)}" if lacks else ""])
    print(f"{'ok  ' if ok else 'FAIL'} {label:12} {where:7} {word.text}  {letter}#{nth} → {sorted(got)} ;{want}")


def case(label, skeleton, letter, has=(), lacks=(), nth=1, surah=None):
    where, w = find_word(skeleton, surah, letter)
    expect(label, where, w, letter, has, lacks, nth)


def main() -> int:
    # ── The fixtures from issue #58 ──────────────────────────────────
    b = basmalah_words()
    # W-RAA-01 · the basmalah's two rāʾs are thick: the kasra under hamzat
    # al-waṣl is ʿāriḍah, and tarqīq needs an aṣliyyah one. Q28, p.15.
    expect("W-RAA-01a", "basm.", b[2], "ر", has=["tafkheem"], lacks=["raa_tarqeeq"])
    expect("W-RAA-01b", "basm.", b[3], "ر", has=["tafkheem"], lacks=["raa_tarqeeq"])
    # W-RAA-02 · خَيْرٌ · after a permanent yāʾ sākinah: thin. Q28 §3.
    case("W-RAA-02", "خير", "ر", has=["raa_tarqeeq"])
    # W-RAA-03 · مِصْرَ · the ṣād between is istiʿlāʾ: thick. Q28 §4, p.16.
    case("W-RAA-03", "بمصر", "ر", has=["tafkheem"], lacks=["raa_tarqeeq"])
    # W-RAA-04 · ذِكْراً · one of the six nouns: thick. Q29 §4, p.16.
    case("W-RAA-04", "ذكرا", "ر", has=["tafkheem"], lacks=["raa_tarqeeq"])
    # W-RAA-05 · إِبْرَٰهِيمَ · a foreign name: thick. Q28 exc. 1, p.15.
    case("W-RAA-05", "إبرهيم", "ر", has=["tafkheem"], lacks=["raa_tarqeeq"])
    # W-RAA-06 · فِرَاراً · a rāʾ repeated in the word: the first is thick. Q28 exc. 3.
    case("W-RAA-06", "فرارا", "ر", has=["tafkheem"], lacks=["raa_tarqeeq"])
    # W-LAM-01 · الصَّلَاةَ · open lām after an open ṣād: heavy. Q30 §2, p.16.
    case("W-LAM-01", "الصلوة", "ل", has=["laam_taghleedh"], nth=2)
    # W-LAM-02 · أَظْلَمُ · open lām after a sākin ẓāʾ: heavy. Q30 §2.
    case("W-LAM-02", "أظلم", "ل", has=["laam_taghleedh"])
    # W-LAM-03 · فَصَلَّىٰ at the head of an āyah with taqlīl: the lām is thin. Q31, p.17.
    case("W-LAM-03", "فصلى", "ل", has=["taqleel"], lacks=["laam_taghleedh"], surah=87)
    # W-NAQL-01 · قَدَ اَفْلَحَ · naql gives the dāl a vowel, so it cannot bounce. Q18, Q20.
    case("W-NAQL-01a", "قد", "د", lacks=["qalaqah"], surah=23)
    case("W-NAQL-01b", "افلح", "ا", has=["naql"], surah=23)
    # W-BADAL-01 · ءَامَنُواْ · a hamza before a madd letter in one word. Q13, p.4.
    case("W-BADAL-01", "ءامنوا", "ا", has=["madd_badal"])
    # W-LEEN-01 · شَيْءٍ · a līn letter before a hamza. Q14 §2, p.5.
    case("W-LEEN-01", "شےء", "ے", has=["leen_mahmooz"])

    # ── Shared rules, as the KFGQPC text writes them ─────────────────
    case("wasl", "الله", "ا", has=["ham_wasl"], surah=2)
    case("shamsiyah", "الرحمن", "ل", has=["laam_shamsiyah"], surah=1)
    case("allah-lam", "الله", "ل", lacks=["laam_shamsiyah"], surah=2)
    case("ghunnah", "إن", "ن", has=["ghunnah"], surah=2)
    case("ikhfa-in", "أنزل", "ن", has=["ikhafa"])
    case("iqlab", "اليم", "ۢ", has=["iqlab"])
    # Issue #64 · مَنْ يَّشْتَرِے · the nūn is written WITH a sukūn, and a doubled
    # yāʾ / wāw after it is the idghām all the same.
    # Issue #64 · بَعِيدٖ at the end of 34:52 and 34:53 · the reciter stops at the
    # end of an āyah, so the tanwīn bounces and is not idghām into the next
    # āyah's wāw.
    case("ayah-end-qalqalah", "بعيد", "د", has=["qalaqah"], lacks=["idgham_ghunnah", "idgham_wo_ghunnah", "ikhafa", "iqlab"], surah=34)
    # And as a rule rather than one word: the next āyah never changes how an
    # āyah ends.
    moved = 0
    for s_ in data()["surahs"]:
        A = s_["ayahs"]
        for i, a in enumerate(A[:-1]):
            if analyse_ayah(a["text"], A[i + 1]["text"])[-1].spans != analyse_ayah(a["text"])[-1].spans:
                moved += 1
    RESULTS.append(moved == 0)
    print(f"{'ok  ' if moved == 0 else 'FAIL'} ayah-end-isolated  {moved} āyah endings differ with the next āyah in view")
    for label, surah, before, after in (
        ("idgham-yaa", 31, "من", "يشترے"),
        ("idgham-waw", 2, "من", "ولي"),
    ):
        A = data()["surahs"][surah - 1]["ayahs"]
        for i, a in enumerate(A):
            toks = [bare(x) for x in a["text"].split()]
            if any(x == before and y.startswith(after) for x, y in zip(toks, toks[1:])):
                ws = analyse_ayah(
                    a["text"],
                    A[i + 1]["text"] if i + 1 < len(A) else None,
                    A[i - 1]["text"] if i > 0 else None,
                )
                at = next(
                    k for k, w in enumerate(ws)
                    if bare(w.text) == before and k + 1 < len(ws)
                    and bare(ws[k + 1].text).startswith(after)
                    and w.letters[-1].sukun and ws[k + 1].letters[0].shadda
                )
                expect(label, f"{surah}:{a['number']}", ws[at], "ن", has=["idgham_ghunnah"])
                expect(label + "-2", f"{surah}:{a['number']}", ws[at + 1], ws[at + 1].letters[0].base, has=["idgham_ghunnah"])
                break
        else:
            RESULTS.append(False)
            print(f"FAIL {label}: no such pair in the text")
    case("shaf-ikh", "ترميهم", "م", has=["ikhafa_shafawi"], nth=2)
    case("naql-al", "الاخرة", "ل", has=["naql"])
    case("naql-alw", "وبالاخرة", "ل", has=["naql"])
    case("taqleel", "النصرى", "ر", has=["taqleel"], lacks=["tafkheem", "raa_tarqeeq"])
    case("raa-kasra", "المشرق", "ر", has=["raa_tarqeeq"])
    case("raa-sakin", "فرعون", "ر", has=["raa_tarqeeq"])
    case("raa-istila", "قرطاس", "ر", has=["tafkheem"], lacks=["raa_tarqeeq"])
    case("raa-rabb", "رب", "ر", has=["tafkheem"], lacks=["raa_tarqeeq"], surah=1)
    case("raa-sirat", "صرط", "ر", has=["tafkheem"], lacks=["raa_tarqeeq"], surah=1)
    case("raa-yaa", "حيران", "ر", has=["raa_tarqeeq"])
    case("raa-open", "خبيرا", "ر", has=["raa_tarqeeq"])
    case("qalq-sukun", "قبلك", "ب", has=["qalaqah"], surah=2)
    case("qalq-stop", "أحد", "د", has=["qalaqah"], surah=112)
    case("mottasel", "جاء", "ا", has=["madda_obligatory_mottasel"], surah=110)
    case("monfasel", "بما", "ا", has=["madda_obligatory_monfasel"], surah=2)
    case("lazim", "الضالين", "ا", has=["madda_necessary"], nth=2, surah=1)
    case("small-madd", "العلمين", "ٰ", has=["madda_normal"], surah=1)
    case("slnt", "كفروا", "ا", has=["slnt"], surah=2)
    case("istila", "قبلك", "ق", has=["tafkheem"], surah=2)
    case("allah-thick", "والله", "ل", has=["tafkheem"], nth=2, surah=2)
    case("allah-thin", "بالله", "ل", lacks=["tafkheem"], nth=2, surah=2)
    case("allah-lillah", "لله", "ل", lacks=["tafkheem"], nth=2, surah=2)
    expect("allah-basm", "basm.", b[1], "ل", lacks=["tafkheem"], nth=2)

    # ── Found by running the rules over the whole text (issue #64) ───
    # iqlāb inside a word is iqlāb, not ikhfāʾ: يُنۢبِتُ.
    case("iqlab-in-word", "تنبت", "ن", has=["iqlab"], lacks=["ikhafa"], surah=2)
    # A nūn with the taqlīl dot is vowelled, not a sākinah: أَدْنَىٰ.
    case("taqleel-nun", "أدنى", "ن", has=["taqleel"], lacks=["ikhafa"], surah=2)
    # The hamza carrying the maddah after a prefix is badal: لَأٓيَةٗ, لِأٓدَمَ.
    case("badal-prefix-a", "لأية", "أ", has=["madd_badal"], surah=2)
    case("badal-prefix-b", "لأدم", "أ", has=["madd_badal"], surah=2)
    # The disjoined letters carry a madd lāzim, as in Ḥafṣ: الٓمٓ.
    case("muqattaat-l", "ألم", "ل", has=["madda_necessary"], surah=2)
    case("muqattaat-m", "ألم", "م", has=["madda_necessary"], surah=2)
    # Issue #64 · جَآءَنَا at 67:9 is written with the precomposed آ, and is
    # the same muttaṣil as جَآءَ written with alif + maddah.
    case("mottasel-precomposed", "جآءنا", "آ", has=["madda_obligatory_mottasel"], surah=67)

    # Issue #64 · 46:21 · ikhfāʾ and iqlāb colour the nūn or tanwīn (or the
    # mīm of ikhfāʾ shafawī) alone. The letter after it was coloured too, so
    # كُنتَ after إِن came out coloured from end to end.
    case("ikhfa-nun-only", "كنت", "ك", lacks=["ikhafa"], surah=46)
    case("ikhfa-nun-only-2", "كنت", "ت", lacks=["ikhafa"], surah=46)
    case("ikhfa-nun-only-3", "كنت", "ن", has=["ikhafa"], surah=46)
    spill = 0
    for s_ in data()["surahs"]:
        A = s_["ayahs"]
        for i, a in enumerate(A):
            for w in analyse_ayah(a["text"], A[i + 1]["text"] if i + 1 < len(A) else None, A[i - 1]["text"] if i > 0 else None):
                for rule, start, end in w.spans:
                    if rule not in ("ikhafa", "iqlab", "ikhafa_shafawi"):
                        continue
                    # The nūn or mīm itself, or the letter whose tanwīn it is:
                    # on the alif after it (نَاراٗ), or turned to a small mīm
                    # for iqlāb (مُحِيطُۢ).
                    inside = [x for x in w.letters if start <= x.start < end]
                    if not any(x.base in "نم" or x.tanween is not None or "ۢ" in x.marks for x in inside):
                        spill += 1
    RESULTS.append(spill == 0)
    print(f"{'ok  ' if spill == 0 else 'FAIL'} ikhfa-on-the-nun  {spill} ikhfāʾ/iqlāb spans on a letter that is not the nūn, mīm or tanwīn")

    # Issue #64 · 92:15 · an āyah ending written for the join (the alif
    # dropped before the next āyah's hamzat al-waṣl) is read at the stop,
    # where the alif comes back with taqlīl: the rhyme-ends of Ṭāhā, al-Najm,
    # al-Nāziʿāt, al-Aʿlā and al-Layl.
    case("stop-taqleel-92", "الاشقي", "ق", has=["taqleel"], surah=92)
    case("stop-taqleel-79", "طوى", "و", has=["taqleel"], surah=79)
    case("stop-taqleel-raa", "الكبرى", "ر", has=["taqleel"], lacks=["tafkheem", "raa_tarqeeq"], surah=20)

    # ── Issue #136 (al-Azraq, as the Shāṭibiyya and its commentaries have it) ──
    # The kasra of a joined preposition is not the rāʾ's own: thick.
    case("W136-prep-bi", "بربك", "ر", has=["tafkheem"], lacks=["raa_tarqeeq"], surah=17)
    case("W136-prep-bi2", "برءوسكم", "ر", has=["tafkheem"], lacks=["raa_tarqeeq"], surah=5)
    case("W136-prep-li", "لربهم", "ر", has=["tafkheem"], lacks=["raa_tarqeeq"], surah=13)
    case("W136-prep-wa", "وبرسوله", "ر", has=["tafkheem"], lacks=["raa_tarqeeq"], surah=9)
    # …but a kasra of the word itself still thins: كَرِيم-like, and the
    # sākin between (اَ۬لذِّكْرُ) — unchanged.
    # بِشَرَرٖ: both rāʾs thin.
    case("W136-sharar-1", "بشرر", "ر", has=["raa_tarqeeq"], lacks=["tafkheem"], nth=1, surah=77)
    case("W136-sharar-2", "بشرر", "ر", has=["raa_tarqeeq"], lacks=["tafkheem"], nth=2, surah=77)
    # The six nouns, whatever glyph the tanwīn is written with.
    where, w = find_word("ذكرا", 18, "\u064b")  # 18:82, ذِكْراًۖ with the stacked fatḥatan
    expect("W136-dhikran-82", where, w, "ر", has=["tafkheem"], lacks=["raa_tarqeeq"])
    case("W136-wizran", "وزرا", "ر", has=["tafkheem"], lacks=["raa_tarqeeq"], surah=20)
    case("W136-sihran", "وصهرا", "ر", has=["tafkheem"], lacks=["raa_tarqeeq"], surah=25)
    # The foreign names, however they are spelt: إِسْرَآءِيلَ, every إبراهيم, إِرَمَ.
    case("W136-israil-raa", "إسراءيل", "ر", has=["tafkheem"], lacks=["raa_tarqeeq"], surah=2)
    case("W136-iram", "ارم", "ر", has=["tafkheem"], lacks=["raa_tarqeeq"], surah=89)
    # The badal al-Azraq reads short: the yāʾ of إسرائيل, and after a sākin ṣaḥīḥ.
    case("W136-badal-israil", "إسراءيل", "ي", lacks=["madd_badal"], surah=2)
    case("W136-badal-quran", "القرءان", "ا", lacks=["madd_badal"], surah=17, nth=2)
    case("W136-badal-madhum", "مذءوما", "و", lacks=["madd_badal"], surah=7)
    case("W136-badal-masul", "مسولا", "و", lacks=["madd_badal"], surah=17)
    case("W136-badal-zaman", "الظمان", "ا", lacks=["madd_badal"], surah=24, nth=2)
    # …and the long badal stays everywhere else: ءَامَنُواْ, إِيمَٰن, أُوتُواْ.
    case("W136-badal-amanu", "ءامنوا", "ا", has=["madd_badal"], surah=2)
    # يَلْهَثْ ذَّٰلِكَ (7:176) and اِ۪رْكَبْ مَّعَنَا (11:42): al-Azraq reads iẓhār, and
    # the text writes it (sukūn, no shadda) — so no idghām is coloured.
    where, w = find_pair("يلهث", "ذلك", 7)
    expect("W136-yalhath", where, w, "ث", lacks=["idgham_mutajanisayn"])
    where, w = find_pair("اركب", "معنا", 11)
    expect("W136-arkab", where, w, "ب", lacks=["idgham_mutajanisayn"])
    # …while إِذ ظَّلَمُوٓاْ, which every reader merges, stays idghām: the pair
    # ذ/ظ must not be dropped to fix the two above.
    where, w = find_pair("إذ", "ظلموا", 4)
    expect("W136-idh-zalamu", where, w, "ذ", has=["idgham_mutajanisayn"])
    # ── Issue #150: badal is a hamza and the madd letter right after it ──
    # A consonant after a hamza that carries a small madd is that consonant's
    # natural madd, not badal: the lām of إِلَٰه, the hāʾ's ṣilah, the yāʾ of
    # لَأٓيَٰتٖ (whose hamza keeps its own badal).
    case("W150-ilah-lam", "إلهك", "ل", has=["madda_normal"], lacks=["madd_badal"], surah=2)
    case("W150-ilah-hamza", "إلهك", "إ", lacks=["madd_badal"], surah=2)
    case("W150-silah", "وراءه", "ه", has=["madda_normal"], lacks=["madd_badal"], surah=2)
    case("W150-silah-hamza", "وراءه", "ء", lacks=["madd_badal"], surah=2)
    case("W150-ayat-yaa", "لأيت", "ي", has=["madda_normal"], lacks=["madd_badal"], surah=2)
    case("W150-ayat-hamza", "لأيت", "أ", has=["madd_badal"], surah=2)
    case("W150-asabi", "أصبعهم", "ص", lacks=["madd_badal"], surah=2)
    # The sukūn on a wāw after ḍamma or a yāʾ after kasra marks a letter that
    # is written and silent — never a madd, so never badal.
    case("W150-ulaika-waw", "وأولئك", "و", has=["slnt"], lacks=["madd_badal"], nth=2, surah=2)
    case("W150-ulaika-hamza", "وأولئك", "أ", lacks=["madd_badal"], surah=2)
    case("W150-afain", "أفإين", "ي", has=["slnt"], lacks=["madd_badal"], surah=3)
    case("W150-malaihi", "وملإيه", "ي", has=["slnt"], lacks=["madd_badal"], surah=7)
    case("W150-tilqai", "تلقاءے", "ے", has=["slnt"], lacks=["madd_badal"], surah=10)
    case("W150-mia", "مايـة".replace("ـ", ""), "ا", has=["slnt"], surah=2)
    # …while a yāʾ that is read after its hamza is still badal (19:4).
    case("W150-warai", "وراءے", "ے", has=["madd_badal"], surah=19)
    case("W150-fuad", "فؤادك", "ا", has=["madd_badal"], surah=11)
    # The hamza carrying the small alif itself: badal, except after a sākin ṣaḥīḥ.
    case("W150-sawat", "سوءتهما", "ء", has=["madd_badal"], surah=7)
    case("W150-khatiat", "خطيته", "ـ", has=["madd_badal"], nth=2, surah=2)
    case("W150-quranan", "قرءنا", "ء", has=["madda_normal"], lacks=["madd_badal"], surah=12)

    RHYME_SURAHS = {20, 53, 70, 75, 79, 80, 87, 91, 92, 93, 96}
    ends = []
    for si, s_ in enumerate(data()["surahs"], start=1):
        A = s_["ayahs"]
        for i, a in enumerate(A):
            last = a["text"].split()
            last = [x for x in last if x.strip("".join(NOISE))][-1]
            core = "".join(c for c in last if c not in NOISE)
            if core[-2:] in ("َى", "َي"):
                w = analyse_ayah(a["text"], A[i + 1]["text"] if i + 1 < len(A) else None)[-1]
                rules = {r for r, _, _ in w.spans}
                ends.append((si, i + 1, si in RHYME_SURAHS and {"taqleel", "madda_normal"} <= rules))
    ok = len(ends) == 11 and all(x[2] for x in ends)
    RESULTS.append(ok)
    print(f"{'ok  ' if ok else 'FAIL'} stop-taqleel-all  {sum(x[2] for x in ends)} of {len(ends)} bare rhyme-ends read with taqlīl at the stop (expected 11)")

    bad = RESULTS.count(False)
    print(f"\n{len(RESULTS) - bad} passed, {bad} failed")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
