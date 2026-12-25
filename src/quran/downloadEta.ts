/**
 * How long a download has left, from what it has been seen to do.
 *
 * Not from the run's whole life. A resumed reciter walks six thousand
 * files and counts the ones already on disk as it passes them, so its
 * first seconds run at thousands of files a second and an average from
 * the start would promise the last tenth in no time at all. The rate is
 * taken over the last `WINDOW_MS` of samples instead — what the download
 * is doing now — and nothing is said until there is enough of that to
 * mean something.
 *
 * Pure: the samples are the caller's, so the page that shows the answer
 * owns the clock and a test owns it just as easily.
 */
export type EtaSample = { at: number; done: number };

/** How much history the rate is taken over. */
export const ETA_WINDOW_MS = 15_000;
/**
 * How long a job is watched before its first sample is kept. A resumed
 * download opens with the burst described above, and a rate that begins
 * inside it says "5 minutes" of a reciter that has an hour to go (seen on
 * an emulator: 188 files passed in the first second).
 */
export const ETA_WARMUP_MS = 3_000;
/** No answer from less history than this. */
export const ETA_MIN_SPAN_MS = 5_000;

/** Add a sample and drop what has left the window. Returns a new list. */
export function pushEtaSample(samples: readonly EtaSample[], next: EtaSample): EtaSample[] {
  // A count that went backwards is another run: start again.
  const last = samples[samples.length - 1];
  const kept = last && next.done < last.done ? [] : samples.filter(s => next.at - s.at <= ETA_WINDOW_MS);
  return [...kept, next];
}

/** Milliseconds left, or null when there is not enough to say. */
export function etaMs(samples: readonly EtaSample[], total: number): number | null {
  if (samples.length < 2 || total <= 0) return null;
  const first = samples[0];
  const last = samples[samples.length - 1];
  if (!first || !last) return null;
  const span = last.at - first.at;
  const moved = last.done - first.done;
  if (span < ETA_MIN_SPAN_MS || moved <= 0) return null;
  const left = total - last.done;
  if (left <= 0) return 0;
  return (left / moved) * span;
}

/** The answer as the three shapes the page has words for. */
export function etaParts(
  ms: number | null,
): { unit: 'underMinute' } | { unit: 'minutes'; value: number } | { unit: 'hours'; value: number } | null {
  if (ms == null) return null;
  if (ms < 60_000) return { unit: 'underMinute' };
  const minutes = Math.round(ms / 60_000);
  if (minutes < 90) return { unit: 'minutes', value: minutes };
  return { unit: 'hours', value: Math.round(minutes / 60) };
}
