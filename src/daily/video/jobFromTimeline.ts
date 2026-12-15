/**
 * A timeline and the pictures captured for it → the encoder's job
 * (docs/daily-cards-plan.md §8, D36). Pure.
 *
 * LAYERS. A layer shows one picture at a time, and a cross-fade needs the
 * outgoing and incoming screens at once, so the screens alternate between
 * two layers (even, odd). The highlighted word is a third layer above
 * them: each word its own small picture, at its rectangle on its screen,
 * shown while it is recited, with no fade (the ink follows the voice).
 *
 * THE DRIFT (§8.3). Every background gets the same slow pan and zoom over
 * the whole video, toward its `focus` where it has one.
 */
import type { CardVideoJob, Drift, TimedPicture } from './job';
import type { Timeline } from './timeline';

/** How far the background zooms in over a video (1 = not at all). */
export const DRIFT_ZOOM = 1.08;

export type CapturedScreens = {
  /** The baked background (blur and scrim in it), at least the frame's size. */
  background: string;
  /** One full-frame transparent picture per timeline screen: Arabic, translation, header, credits. */
  screens: string[];
  /** Per timeline word (same order as `tl.words`), its highlighted picture and where it goes, or null. */
  words?: ({ path: string; x: number; y: number } | null)[];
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
      path: pictures.screens[i],
      startMs: s.startMs,
      endMs: s.endMs,
      x: 0,
      y: 0,
      fadeInMs: s.fadeInMs,
      fadeOutMs: s.fadeOutMs,
    });
  });
  const words: TimedPicture[] = [];
  tl.words.forEach((w, i) => {
    const p = pictures.words?.[i];
    // A word is lit from its own start, never before its screen's: a first
    // word shorter than the cross-fade is still lit while the screen comes in.
    const startMs = Math.max(w.startMs, tl.screens[w.screen].startMs);
    if (p && w.endMs > startMs) words.push({ path: p.path, startMs, endMs: w.endMs, x: p.x, y: p.y });
  });
  const layers = [even, odd, words].filter(l => l.length > 0);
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
