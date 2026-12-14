/**
 * "About 2 min left", on the Downloads page.
 *
 * The rate is what the download is doing now, not its average since it
 * began: a resumed reciter counts the files already on disk as it passes
 * them, thousands a second, and an average from the start would promise
 * the last tenth in no time.
 */
import { etaMs, etaParts, pushEtaSample, ETA_WINDOW_MS, type EtaSample } from '../src/quran/downloadEta';

const run = (points: Array<[number, number]>): EtaSample[] =>
  points.reduce<EtaSample[]>((list, [at, done]) => pushEtaSample(list, { at, done }), []);

describe('etaMs', () => {
  it('says nothing from too little history', () => {
    expect(etaMs(run([[0, 0]]), 100)).toBeNull();
    expect(etaMs(run([[0, 0], [1000, 5]]), 100)).toBeNull();
  });

  it('says nothing while the count is not moving', () => {
    expect(etaMs(run([[0, 10], [10_000, 10]]), 100)).toBeNull();
  });

  it('is the work left at the rate just seen', () => {
    // 10 a second, 50 left: five seconds.
    expect(etaMs(run([[0, 0], [5000, 50]]), 100)).toBe(5000);
  });

  it('forgets the burst a resumed download starts with', () => {
    // 5,000 files skipped in the first second, then 2 a second.
    const samples = run([
      [0, 0],
      [1000, 5000],
      [ETA_WINDOW_MS + 2000, 5062],
      [ETA_WINDOW_MS + 12_000, 5082],
    ]);
    // 1,154 left at 2 a second is 577 s — not the instant the average says.
    expect(etaMs(samples, 6236)).toBe(577_000);
  });

  it('starts again when the count goes backwards: that is another run', () => {
    const samples = run([[0, 500], [5000, 600], [6000, 3]]);
    expect(samples).toHaveLength(1);
  });
});

describe('etaParts', () => {
  it('has three shapes, and none for no answer', () => {
    expect(etaParts(null)).toBeNull();
    expect(etaParts(20_000)).toEqual({ unit: 'underMinute' });
    expect(etaParts(150_000)).toEqual({ unit: 'minutes', value: 3 });
    expect(etaParts(3 * 3_600_000)).toEqual({ unit: 'hours', value: 3 });
  });
});
