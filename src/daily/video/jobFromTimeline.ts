/**
 * A timeline and the pictures captured for it → the encoder's job
 * (docs/daily-cards-plan.md §8, D36). Pure.
 *
 * LAYERS. A layer shows one picture at a time, and a cross-fade needs the
 * outgoing and incoming screens at once, so the screens alternate between
 * two layers (even, odd).
 *
 * THE TRAIL. Over a screen's resting text lies what has been recited of
 * it: one picture per word, of every Arabic word up to that one at full
 * ink, shown from that word's start to the next one's. A screen's last
 * stays until the screen goes and fades with it, so the trails alternate
 * between two layers as the screens do.
 *
 * THE LIT WORD is above them all: each word its own small picture, at its
 * rectangle on its screen, coming up as it is recited and lingering a
 * moment after (`WORD_FADE`). One word's going overlaps the next one's
 * coming, so they alternate between two layers too.
 *
 * THE DRIFT (§8.3). Every background gets the same slow pan and zoom over
 * the whole video, toward its `focus` where it has one.
 */
import type { CardVideoJob, Drift, TimedPicture } from './job';
import { WORD_FADE } from './highlight';
import type { Timeline } from './timeline';
import { sure } from '../../utils/sure';

/** How far the background zooms in over a video (1 = not at all). */
export const DRIFT_ZOOM = 1.08;

export type CapturedScreens = {
  /** The baked background (blur and scrim in it), at least the frame's size. */
  background: string;
  /** One full-frame transparent picture per timeline screen: Arabic, translation, header, credits. */
  screens: string[];
  /** Per timeline word (same order as `tl.words`), its highlighted picture and where it goes, or null. */
  words?: ({ path: string; x: number; y: number } | null)[];
  /** Per timeline word, the picture of its screen's Arabic recited up to it, and where it goes, or null. */
  trail?: ({ path: string; x: number; y: number } | null)[];
};

/** The drift, from the frame as it is to `DRIFT_ZOOM`, moving a little toward the focus (0–1 each way). */
export function driftFor(focus: [number, number] = [0.5, 0.5]): { from: Drift; to: Drift } {
  const toward = (f: number) => Math.max(-0.03, Math.min(0.03, (0.5 - f) * 0.06));
  return { from: { scale: 1, x: 0, y: 0 }, to: { scale: DRIFT_ZOOM, x: toward(focus[0]), y: toward(focus[1]) } };
}

export function jobFromTimeline(
  tl: Timeline,
  pictures: CapturedScreens,
  opts: { width: number; height: number; audio: string[]; name: string; focus?: [number, number]; fps?: number },
): CardVideoJob {
  if (pictures.screens.length !== tl.screens.length) throw new Error(`${pictures.screens.length} pictures for ${tl.screens.length} screens`);
  if (opts.audio.length !== tl.audio.length) throw new Error(`${opts.audio.length} recordings for ${tl.audio.length} files`);
  const even: TimedPicture[] = [];
  const odd: TimedPicture[] = [];
  tl.screens.forEach((s, i) => {
    (i % 2 === 0 ? even : odd).push({
      path: sure(pictures.screens[i], `the picture of screen ${i}`),
      startMs: s.startMs,
      endMs: s.endMs,
      x: 0,
      y: 0,
      fadeInMs: s.fadeInMs,
      fadeOutMs: s.fadeOutMs,
    });
  });
  const litEven: TimedPicture[] = [], litOdd: TimedPicture[] = [];
  const trailEven: TimedPicture[] = [], trailOdd: TimedPicture[] = [];
  let shown = 0;
  tl.words.forEach((w, i) => {
    const screen = sure(tl.screens[w.screen], 'the screen of a word');
    // A word is lit from its own start, never before its screen's: a first
    // word shorter than the cross-fade is still lit while the screen comes in.
    const startMs = Math.max(w.startMs, screen.startMs);
    if (w.endMs <= startMs) return;
    const p = pictures.words?.[i];
    if (p) {
      // It lingers a moment after the voice has left it, but not past its screen.
      const endMs = Math.min(w.endMs + WORD_FADE.outMs, Math.max(w.endMs, screen.endMs));
      const span = endMs - startMs;
      (shown++ % 2 === 0 ? litEven : litOdd).push({
        path: p.path,
        startMs,
        endMs,
        x: p.x,
        y: p.y,
        fadeInMs: Math.min(WORD_FADE.inMs, Math.floor(span / 3)),
        fadeOutMs: Math.min(WORD_FADE.outMs, Math.floor(span / 2)),
      });
    }
    const t = pictures.trail?.[i];
    if (t) {
      // Until the next word of the same screen that has a trail of its own; the last, until the screen goes.
      let next: number | null = null;
      for (let k = i + 1; k < tl.words.length; k++) {
        const later = tl.words[k];
        if (later?.screen !== w.screen) break;
        if (pictures.trail?.[k] && later.endMs > later.startMs) {
          next = Math.max(later.startMs, screen.startMs);
          break;
        }
      }
      const endMs = next ?? screen.endMs;
      if (endMs > startMs) {
        (w.screen % 2 === 0 ? trailEven : trailOdd).push({ path: t.path, startMs, endMs, x: t.x, y: t.y, ...(next == null && screen.fadeOutMs ? { fadeOutMs: Math.min(screen.fadeOutMs, endMs - startMs) } : null) });
      }
    }
  });
  const layers = [even, odd, trailEven, trailOdd, litEven, litOdd].filter(l => l.length > 0);
  return {
    width: opts.width,
    height: opts.height,
    fps: opts.fps ?? 30,
    durationMs: tl.durationMs,
    background: { path: pictures.background, ...driftFor(opts.focus) },
    layers,
    audio: opts.audio,
    audioStartMs: tl.audioStartMs,
    name: opts.name,
  };
}
