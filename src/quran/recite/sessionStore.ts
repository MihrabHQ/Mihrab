/**
 * The app's one recitation session, and the hook screens read it through
 * (docs/quran-recite-build.md §3.7). The session is installed once the
 * native engine exists (T2/T3); until then screens see the idle snapshot and
 * `reciteSession()` is null, so nothing can open the microphone.
 */
import { useSyncExternalStore } from 'react';
import type { ReciteSession, SessionSnapshot } from './session';

const IDLE_SNAPSHOT: SessionSnapshot = {
  phase: 'idle', where: null, level: 0, words: [], ayahs: new Map(), cursor: null,
  stuck: false, stepAside: false, stillReciting: false, silentInput: false, resumable: null, reason: null, tried: null, endedWhy: null,
};

let current: ReciteSession | null = null;
let unsub: (() => void) | null = null;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach(l => l());

export function installReciteSession(session: ReciteSession | null): void {
  unsub?.();
  current = session;
  unsub = session ? session.subscribe(notify) : null;
  notify();
}

export function reciteSession(): ReciteSession | null {
  return current;
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => { listeners.delete(l); };
}

const snapshot = () => current?.getSnapshot() ?? IDLE_SNAPSHOT;

/** The session as a screen sees it. */
export function useReciteSnapshot(): SessionSnapshot {
  return useSyncExternalStore(subscribe, snapshot, snapshot);
}
