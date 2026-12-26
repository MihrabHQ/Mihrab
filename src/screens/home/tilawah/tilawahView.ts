/**
 * Whether Today is turned to its Tilawah side.
 *
 * Kept outside the page because the card over every page (TopActivity) has to
 * know: with the player on the page, a second one over it is one too many.
 * Not kept from one start to the next: the app opens on the prayer times.
 */
import { useSyncExternalStore } from 'react';

let on = false;
const listeners = new Set<() => void>();

export function setTilawahView(next: boolean): void {
  if (on === next) return;
  on = next;
  for (const l of [...listeners]) l();
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};
const read = () => on;

export function useTilawahView(): boolean {
  return useSyncExternalStore(subscribe, read, read);
}
