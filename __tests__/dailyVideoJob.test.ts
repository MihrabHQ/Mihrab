/**
 * A timeline and its pictures → the encoder's job (docs/daily-cards-plan.md §8).
 */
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

  it('lights each word while it is recited, at its own rectangle, even as its screen fades in', () => {
    const words = job.layers[2];
    const s2 = tl.screens[1];
    expect(words[0]).toEqual({ path: '/w0.png', startMs: s2.startMs, endMs: s2.startMs + 200, x: 10, y: 20 });
    expect(words[1]).toEqual({ path: '/w1.png', startMs: s2.startMs + 200, endMs: s2.startMs + 900, x: 30, y: 20 });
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
