/**
 * What was last played from the car, newest first: the rows under
 * "Recently played" on its Tilawah tab.
 *
 * Things a driver chose — a surah, a juz, a passage, a portion to revise —
 * and not the controls among the rows (carry on, shuffle, a reciter): those
 * are always one press away and would only push the choices out. A handful,
 * because a car's list is read at a glance; choosing one again moves it to
 * the top.
 *
 * Kept on the phone and nowhere else.
 */
import AsyncStorage from '../storage/appStorage';
import { quiet } from '../utils/quiet';
import { parseCarMediaId } from './carIds';

export const CAR_RECENTS_KEY = 'mihrab.carRecents.v1';
export const CAR_RECENTS_MAX = 5;

let recents: string[] = [];
let loading: Promise<void> | null = null;
const listeners = new Set<() => void>();

function emit(): void {
  listeners.forEach(l => l());
}

/** Whether an id is something to list: a choice of what to hear. */
function listed(id: string): boolean {
  const parsed = parseCarMediaId(id);
  return parsed != null && (parsed.kind === 'surah' || parsed.kind === 'juz' || parsed.kind === 'range');
}

export function coerceCarRecents(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const out: string[] = [];
  for (const id of raw) {
    if (typeof id === 'string' && listed(id) && !out.includes(id)) out.push(id);
    if (out.length >= CAR_RECENTS_MAX) break;
  }
  return out;
}

/** Read what was stored, once: every caller waits for the same read. */
export function loadCarRecents(): Promise<void> {
  loading ??= (async () => {
    try {
      const raw = await AsyncStorage.getItem(CAR_RECENTS_KEY);
      // Something played while this was loading stays on top.
      if (raw) {
        recents = coerceCarRecents([...recents, ...(JSON.parse(raw) as unknown[])]);
        emit();
      }
    } catch (quietError) {
      quiet('car/carRecents', quietError);
    }
  })();
  return loading;
}

export function getCarRecents(): readonly string[] {
  return recents;
}

export function subscribeCarRecents(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** `id` was played from the car. */
export function noteCarPlayed(id: string | null | undefined): void {
  if (typeof id !== 'string' || !listed(id)) return;
  if (recents[0] === id) return;
  recents = [id, ...recents.filter(x => x !== id)].slice(0, CAR_RECENTS_MAX);
  emit();
  // After what was stored has been read, so a play that came first does
  // not write over the rest of the list.
  void loadCarRecents()
    .then(() => AsyncStorage.setItem(CAR_RECENTS_KEY, JSON.stringify(recents)))
    .catch(quietError => quiet('car/carRecents', quietError));
}

/** For tests. */
export function _resetCarRecentsForTests(): void {
  recents = [];
  loading = null;
  listeners.clear();
}
