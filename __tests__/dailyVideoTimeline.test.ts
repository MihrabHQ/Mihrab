/**
 * The card video's timeline (docs/daily-cards-plan.md §8.1, §8.2): pacing,
 * the reader's ayat over Ḥafṣ-cut files, words, and the cap. The lengths are
 * recorded ones: Husary's files as the app downloads them, measured with
 * ffprobe (2026-12-16).
 */
import { FADE_MS, HOLD_MS, MAX_AYAT, OPENING_MS, buildTimeline, screenAt, wordAt } from '../src/daily/video/timeline';

/** Husary, ms. */
const RECORDED: Record<string, number> = {
  '1:2': 6243,
  '1:3': 4467,
  '1:4': 4598,
  '1:5': 6818,
  '1:6': 5329,
  '1:7': 14916,
  '103:1': 2743,
  '103:2': 7053,
};
const lengths = (surah: number) => (h: number) => RECORDED[`${surah}:${h}`];

describe('pacing (§8.1)', () => {
  const tl = buildTimeline({ riwayah: 'hafs', surah: 103, from: 1, to: 2, durationOf: lengths(103) })!;

  it('opens with a breath, plays the recordings back to back, and holds at the end', () => {
    expect(tl.audioStartMs).toBe(OPENING_MS);
    expect(tl.audio).toEqual([
      { hafsAyah: 1, startMs: 800, durationMs: 2743 },
      { hafsAyah: 2, startMs: 800 + 2743, durationMs: 7053 },
    ]);
    expect(tl.durationMs).toBe(800 + 2743 + 7053 + HOLD_MS);
  });

  it('shows the first ayah from the first frame, and no later one before its recitation starts', () => {
    // The first is there from the first frame, through the opening breath; the rest come with their audio.
    tl.screens.forEach((s, i) => expect(s.startMs).toBe(i === 0 ? 0 : tl.audio[i].startMs));
  });

  it('cross-fades from the moment the next ayah starts, both screens over the same span', () => {
    const [a, b] = tl.screens;
    expect(a.fadeInMs).toBe(0);
    expect(b.fadeInMs).toBe(FADE_MS);
    expect(a.fadeOutMs).toBe(FADE_MS);
    expect(a.endMs).toBe(b.startMs + FADE_MS);
    expect(b.fadeOutMs).toBe(0);
    expect(b.endMs).toBe(tl.durationMs);
    expect(screenAt(tl, b.startMs - 1)).toBe(0);
    expect(screenAt(tl, b.startMs)).toBe(1);
    expect(screenAt(tl, 0)).toBe(0);
    expect(screenAt(tl, -1)).toBe(-1);
  });
});

describe("the reader's ayat over files cut by the Ḥafṣ count (§8.2)", () => {
  it('a split ayah shares the screen of the ayah before it, for that one file', () => {
    // Warsh 1:6 and 1:7 are both in Ḥafṣ 1:7.
    const tl = buildTimeline({ riwayah: 'warsh', surah: 1, from: 5, to: 7, durationOf: lengths(1) })!;
    expect(tl.screens.map(s => s.ayat)).toEqual([[5], [6, 7]]);
    expect(tl.screens.map(s => s.files)).toEqual([[6], [7]]);
    expect(tl.audio.map(a => a.hafsAyah)).toEqual([6, 7]);
  });

  it('starts from the shared file when the range starts on the second half', () => {
    const tl = buildTimeline({ riwayah: 'warsh', surah: 1, from: 7, to: 7, durationOf: lengths(1) })!;
    expect(tl.screens.map(s => s.files)).toEqual([[7]]);
  });

  it('an ayah that merges Ḥafṣ ayat shows for the sum of its files', () => {
    // Warsh 103:1 is Ḥafṣ 103:1–2.
    const tl = buildTimeline({ riwayah: 'warsh', surah: 103, from: 1, to: 1, durationOf: lengths(103) })!;
    expect(tl.screens).toHaveLength(1);
    expect(tl.screens[0].files).toEqual([1, 2]);
    expect(tl.durationMs).toBe(800 + 2743 + 7053 + 1200);
  });

  it('waits for every file: no length, no timeline', () => {
    expect(buildTimeline({ riwayah: 'hafs', surah: 103, from: 1, to: 3, durationOf: lengths(103) })).toBeNull();
  });
});

describe('words (Ḥafṣ only)', () => {
  const timings = {
    '103:1': [
      [0, 1, 0, 900],
      [1, 2, 900, 2600],
    ],
    '103:2': [
      [0, 1, 100, 800],
      [1, 2, 800, 9000],
    ],
  };

  it('puts each word at its file’s start plus its own time, and never past the file', () => {
    const tl = buildTimeline({ riwayah: 'hafs', surah: 103, from: 1, to: 2, durationOf: lengths(103), timings })!;
    expect(tl.words).toEqual([
      { screen: 0, hafsAyah: 1, word: 0, startMs: 800, endMs: 1700 },
      { screen: 0, hafsAyah: 1, word: 1, startMs: 1700, endMs: 3400 },
      { screen: 1, hafsAyah: 2, word: 0, startMs: 3643, endMs: 4343 },
      { screen: 1, hafsAyah: 2, word: 1, startMs: 4343, endMs: 3543 + 7053 },
    ]);
    expect(wordAt(tl, 1000)?.word).toBe(0);
    expect(wordAt(tl, 3500)).toBeNull();
  });

  it('times no words in another riwāyah: the screen changes at the ayah', () => {
    const tl = buildTimeline({ riwayah: 'warsh', surah: 103, from: 1, to: 1, durationOf: lengths(103), timings })!;
    expect(tl.words).toEqual([]);
  });
});

describe('the cap (D14)', () => {
  it('is 10 ayat', () => {
    const tl = buildTimeline({ riwayah: 'hafs', surah: 2, from: 1, to: MAX_AYAT + 1, durationOf: () => 1000 })!;
    expect(tl.over).toBe('ayat');
    expect(buildTimeline({ riwayah: 'hafs', surah: 2, from: 1, to: MAX_AYAT, durationOf: () => 1000 })!.over).toBeNull();
  });

  it('or 3 minutes', () => {
    expect(buildTimeline({ riwayah: 'hafs', surah: 2, from: 1, to: 3, durationOf: () => 60_000 })!.over).toBe('length');
  });
});
