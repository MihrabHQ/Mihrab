/**
 * A timeline and its pictures → the encoder's job (docs/daily-cards-plan.md §8).
 */
import { HIGHLIGHT, highlightFor, WORD_FADE } from '../src/daily/video/highlight';
import { DRIFT_ZOOM, driftFor, jobFromTimeline } from '../src/daily/video/jobFromTimeline';
import { buildTimeline } from '../src/daily/video/timeline';

const LENGTHS: Record<number, number> = { 1: 2743, 2: 7053, 3: 5000 };
const tl = buildTimeline({
  riwayah: 'hafs',
  surah: 103,
  from: 1,
  to: 3,
  durationOf: h => LENGTHS[h],
  timings: { '103:2': [[0, 1, 0, 200], [1, 2, 200, 900]] },
})!;
const pics = {
  background: '/bg.png',
  screens: ['/s1.png', '/s2.png', '/s3.png'],
  words: [
    { path: '/w0.png', x: 10, y: 20 },
    { path: '/w1.png', x: 30, y: 20 },
  ],
};
const job = jobFromTimeline(tl, pics, { width: 1080, height: 1920, audio: ['/a1.mp3', '/a2.mp3', '/a3.mp3'], name: 'x.mp4' });

describe('jobFromTimeline', () => {
  it('alternates the screens between two layers so a cross-fade has both', () => {
    expect(job.layers[0].map(p => p.path)).toEqual(['/s1.png', '/s3.png']);
    expect(job.layers[1].map(p => p.path)).toEqual(['/s2.png']);
    const [s1] = job.layers[0];
    const [s2] = job.layers[1];
    // The outgoing screen is still on, fading, while the incoming one fades in.
    expect(s1.endMs).toBe(s2.startMs + s2.fadeInMs!);
    expect(s1.fadeOutMs).toBe(s2.fadeInMs);
  });

  it('lights each word as it is recited, at its own rectangle, coming up and lingering a moment after', () => {
    // No trail given: the two lit layers follow the screens' two.
    const [a, b] = [job.layers[2], job.layers[3]];
    const s2 = tl.screens[1];
    expect(a[0]).toMatchObject({ path: '/w0.png', startMs: s2.startMs, endMs: s2.startMs + 200 + WORD_FADE.outMs, x: 10, y: 20 });
    expect(b[0]).toMatchObject({ path: '/w1.png', startMs: s2.startMs + 200, endMs: s2.startMs + 900 + WORD_FADE.outMs, x: 30, y: 20 });
    // One word's going overlaps the next one's coming, which is why they are on two layers.
    expect(a[0].endMs).toBeGreaterThan(b[0].startMs);
    for (const w of [a[0], b[0]]) {
      expect(w.fadeInMs).toBeGreaterThan(0);
      expect(w.fadeInMs).toBeLessThanOrEqual(WORD_FADE.inMs);
      expect(w.fadeOutMs).toBeLessThanOrEqual(WORD_FADE.outMs);
      // The fades fit inside the picture's own span.
      expect(w.fadeInMs! + w.fadeOutMs!).toBeLessThanOrEqual(w.endMs - w.startMs);
    }
  });

  it('never keeps a word lit past its screen', () => {
    for (const layer of job.layers.slice(2)) for (const w of layer) expect(w.endMs).toBeLessThanOrEqual(tl.screens[1].endMs);
  });

  it('lays what has been recited over the resting text: each word\'s trail until the next, the last until its screen goes', () => {
    const withTrail = jobFromTimeline(
      tl,
      { ...pics, trail: [{ path: '/t0.png', x: 5, y: 6 }, { path: '/t1.png', x: 5, y: 6 }] },
      { width: 1080, height: 1920, audio: ['/a1.mp3', '/a2.mp3', '/a3.mp3'], name: 'x.mp4' },
    );
    const s2 = tl.screens[1];
    // Screen 2 is the odd one: its trail is on the odd trail layer, alone here.
    const trail = withTrail.layers[2];
    expect(trail.map(p => p.path)).toEqual(['/t0.png', '/t1.png']);
    expect(trail[0]).toMatchObject({ startMs: s2.startMs, endMs: s2.startMs + 200, x: 5, y: 6 });
    expect(trail[0].fadeOutMs).toBeUndefined();
    // The last stays until the screen has gone, and fades with it.
    expect(trail[1]).toMatchObject({ startMs: s2.startMs + 200, endMs: s2.endMs, fadeOutMs: s2.fadeOutMs });
    // Under the lit words, over the screens.
    expect(withTrail.layers).toHaveLength(5);
    expect(withTrail.layers[3][0].path).toBe('/w0.png');
  });

  it('starts the recitation after the opening breath and lasts the timeline', () => {
    expect(job.audioStartMs).toBe(800);
    expect(job.durationMs).toBe(tl.durationMs);
    expect(job.audio).toHaveLength(3);
  });

  it('refuses pictures or recordings that do not match the timeline', () => {
    expect(() => jobFromTimeline(tl, { ...pics, screens: ['/s1.png'] }, { width: 1, height: 1, audio: ['a', 'b', 'c'], name: 'x' })).toThrow();
    expect(() => jobFromTimeline(tl, pics, { width: 1, height: 1, audio: ['a'], name: 'x' })).toThrow();
  });

  it('drifts from the frame to a slight zoom, a little toward the focus', () => {
    expect(driftFor()).toEqual({ from: { scale: 1, x: 0, y: 0 }, to: { scale: DRIFT_ZOOM, x: 0, y: 0 } });
    const d = driftFor([1, 0]);
    expect(d.to.x).toBeLessThan(0);
    expect(d.to.y).toBeGreaterThan(0);
    expect(Math.abs(d.to.x)).toBeLessThanOrEqual(0.03);
  });
});

describe('the lit word\'s colour', () => {
  const lum = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };

  it('is gold over a cool picture and a warm white over a warm or green one', () => {
    expect(highlightFor(true, '#0b1230')).toBe(HIGHLIGHT.gold); // night
    expect(highlightFor(true, '#0a2a33')).toBe(HIGHLIGHT.gold); // sea
    expect(highlightFor(true, '#2a1a08')).toBe(HIGHLIGHT.warmWhite); // dawn, desert
    expect(highlightFor(true, '#12240f')).toBe(HIGHLIGHT.warmWhite); // forest
    // A ground with no colour to speak of, or none given: gold.
    expect(highlightFor(true, '#101010')).toBe(HIGHLIGHT.gold);
    expect(highlightFor(true, undefined)).toBe(HIGHLIGHT.gold);
  });

  it('is a deep brown under dark text', () => {
    expect(highlightFor(false, '#0b1230')).toBe(HIGHLIGHT.deep);
  });

  it('is brighter than the words resting round it, which it was not', () => {
    const resting = 255 * 0.78;
    expect(lum(HIGHLIGHT.gold)).toBeGreaterThan(resting + 10);
    expect(lum(HIGHLIGHT.warmWhite)).toBeGreaterThan(lum(HIGHLIGHT.gold));
  });
});
