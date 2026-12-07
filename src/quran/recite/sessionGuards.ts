/**
 * What holds around a listening session, whoever started it
 * (docs/quran-recite-uses-plan.md §4.5.3, §4.5.6):
 *
 * - The app never listens to itself. Starting to listen stops a recitation
 *   that is playing; a recitation started while listening ends the session.
 *   Memorise is the one place that does both, in turns, and drives them
 *   itself (memorise.tsx): its sessions are left alone.
 * - The screen stays awake while the bar is up, whatever the reader's own
 *   keep-awake setting says.
 *
 * Pure but for what it is handed, so the tests drive it.
 */
import type { SessionSnapshot } from './session';

type SessionLike = {
  subscribe(l: () => void): () => void;
  getSnapshot(): SessionSnapshot;
  stopRecite(why: 'stop'): void;
};

export type GuardDeps = {
  playing(): boolean;
  stopPlayback(): Promise<void>;
  subscribePlayback(l: () => void): () => void;
  /** Takes a hold on the screen; the returned function lets it go. */
  acquireKeepAwake(): () => void;
};

const UP = new Set(['preparing', 'finding', 'listening', 'paused']);

export function installSessionGuards(session: SessionLike, deps: GuardDeps): () => void {
  let awake: (() => void) | null = null;
  let wasUp = false;
  // Our own stop of the reciter is on its way: its last "playing" is not a new recitation.
  let stopping = false;

  const onSession = () => {
    const s = session.getSnapshot();
    const up = UP.has(s.phase);
    if (up && !awake) awake = deps.acquireKeepAwake();
    if (!up && awake) {
      awake();
      awake = null;
    }
    if (up && !wasUp && s.where?.kind !== 'memorise' && deps.playing()) {
      stopping = true;
      deps.stopPlayback().catch(() => undefined).then(() => { stopping = false; });
    }
    wasUp = up;
  };

  const onPlayback = () => {
    if (stopping || !deps.playing()) return;
    const s = session.getSnapshot();
    if (UP.has(s.phase) && s.where?.kind !== 'memorise') session.stopRecite('stop');
  };

  const offSession = session.subscribe(onSession);
  const offPlayback = deps.subscribePlayback(onPlayback);
  return () => {
    offSession();
    offPlayback();
    if (awake) awake();
    awake = null;
  };
}
