/**
 * "Recite" on the Qur'an tab opens the reader and presses its microphone.
 *
 * The microphone is in the reader's own header, in whichever of the two views
 * is the habit, and what it does there — the model to fetch the first time,
 * the page it starts on — is that reader's. So the ask is left here and the
 * button takes it as it appears (`ReciteHeaderButton`), once: a reader opened
 * later, or one with no microphone, does not start listening by itself.
 */
const GOOD_FOR_MS = 10_000;

let askedAt: number | null = null;

export function askToRecite(now: number = Date.now()): void {
  askedAt = now;
}

export function takeReciteAsk(now: number = Date.now()): boolean {
  const asked = askedAt != null && now - askedAt >= 0 && now - askedAt < GOOD_FOR_MS;
  askedAt = null;
  return asked;
}
