/**
 * A card video, as the native encoders take it (docs/daily-cards-plan.md §8,
 * D36): the card renderer has already drawn every picture; the encoders only
 * move, layer and time them.
 *
 * Every size is in output pixels and every time in milliseconds from the
 * start. Paths are files on this device.
 */

/** The background's slow drift: from `from` to `to` over the whole video. */
export type Drift = {
  /** 1 = the background fills the frame exactly; above 1 = zoomed in. */
  scale: number;
  /** The centre's offset, as a fraction of the frame (−0.5…0.5). */
  x: number;
  y: number;
};

/**
 * One picture in a layer, shown from `startMs` to `endMs`, its top-left
 * corner at (x, y). It fades in over its first `fadeInMs` and out over its
 * last `fadeOutMs` (0 or absent: it cuts).
 */
export type TimedPicture = { path: string; startMs: number; endMs: number; x: number; y: number; fadeInMs?: number; fadeOutMs?: number };

export type CardVideoJob = {
  width: number;
  height: number;
  fps: number;
  durationMs: number;
  /** The baked background (blur and scrim already in it, D36), at least the frame's size. */
  background: { path: string; from: Drift; to: Drift };
  /**
   * Layers over the background, drawn in order. A layer shows at most one
   * of its pictures at a time: the text of each screen in one layer, the
   * highlighted word in another.
   */
  layers: TimedPicture[][];
  /** The recordings, played one after another from `audioStartMs` (0 if absent). */
  audio: string[];
  audioStartMs?: number;
  /** The file name in the cache, e.g. `mihrab-103-1-3.mp4`. */
  name: string;
};

export type CardVideoResult = { path: string; durationMs: number; elapsedMs: number; bytes: number };
