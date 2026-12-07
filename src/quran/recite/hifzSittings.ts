/**
 * A Hifz run recited by ear, between its surahs and after it
 * (docs/quran-recite-build.md §4.3).
 *
 * ONE SHEET FOR A RUN. When listening reaches the end of a surah that has
 * more of the run after it, the reader goes straight on: that sitting waits
 * here, and the one grade sheet at the run's end grades every sitting of it
 * (`reciteAll` grades each portion by its own missed āyahs).
 *
 * NOTHING HEARD IS LOST. A run left before its sheet — the app closed, Back
 * — keeps what was heard as today's unconfirmed recitation, and the Hifz
 * page asks for its grade. Kept on this device only: it is a sitting waiting
 * for its reader's word, not a record; confirming it writes the record,
 * which travels.
 */
import { useSyncExternalStore } from 'react';
import appStorage from '../../storage/appStorage';
import { quiet } from '../../utils/quiet';
import { dayOf } from '../hifz';

export type Sitting = {
  /** The portions recited. */
  ids: string[];
  /** Absolute indices of the āyahs missed. */
  missed: number[];
  /** Āyahs marked either way. */
  checked: number;
};

export const UNCONFIRMED_KEY = 'mihrab.hifz.unconfirmed.v1';

let pending: Sitting[] = [];

/** A surah of the run, heard to its end, waiting for the run's sheet. */
export function addRunSitting(s: Sitting): void {
  pending = [...pending, s];
}

/** The run's sittings so far, without taking them. */
export function runSittings(): readonly Sitting[] {
  return pending;
}

/** Taken when the run is graded, or left. */
export function takeRunSittings(): Sitting[] {
  const out = pending;
  pending = [];
  return out;
}

/** Every sitting as one grading: all their portions, all their misses. */
export function joinSittings(rows: readonly Sitting[]): Sitting {
  return {
    ids: rows.flatMap(r => r.ids),
    missed: rows.flatMap(r => r.missed),
    checked: rows.reduce((n, r) => n + r.checked, 0),
  };
}

// ── today's unconfirmed recitation ──────────────────────────────────────

type Stored = { day: string; rows: Sitting[] };
let unconfirmed: Stored | null = null;
let loaded = false;
const listeners = new Set<() => void>();
const changed = () => listeners.forEach(l => l());

async function load(): Promise<void> {
  if (loaded) return;
  loaded = true;
  try {
    const raw = await appStorage.getItem(UNCONFIRMED_KEY);
    const v = raw ? (JSON.parse(raw) as Stored) : null;
    unconfirmed = v && typeof v.day === 'string' && Array.isArray(v.rows) ? v : null;
  } catch (e) {
    quiet('quran/recite/hifzSittings', e);
    unconfirmed = null;
  }
  changed();
}

/** Keep sittings heard but not graded, for today. Added to any already kept today. */
export async function keepUnconfirmed(rows: readonly Sitting[], now = Date.now()): Promise<void> {
  if (rows.length === 0) return;
  await load();
  const day = dayOf(now);
  const kept = unconfirmed?.day === day ? unconfirmed.rows : [];
  unconfirmed = { day, rows: [...kept, ...rows] };
  changed();
  await appStorage.setItem(UNCONFIRMED_KEY, JSON.stringify(unconfirmed)).catch(e => quiet('quran/recite/hifzSittings', e));
}

/**
 * A sitting kept as unconfirmed is being continued: it is no longer waiting
 * for a grade of its own (it will be graded, or kept again, when this ends).
 */
export async function dropUnconfirmed(ids: readonly string[]): Promise<void> {
  await load();
  if (!unconfirmed) return;
  const rows = unconfirmed.rows.filter(r => !r.ids.some(id => ids.includes(id)));
  if (rows.length === unconfirmed.rows.length) return;
  if (rows.length === 0) return clearUnconfirmed();
  unconfirmed = { day: unconfirmed.day, rows };
  changed();
  await appStorage.setItem(UNCONFIRMED_KEY, JSON.stringify(unconfirmed)).catch(e => quiet('quran/recite/hifzSittings', e));
}

export async function clearUnconfirmed(): Promise<void> {
  unconfirmed = null;
  changed();
  await appStorage.removeItem(UNCONFIRMED_KEY).catch(e => quiet('quran/recite/hifzSittings', e));
}

/** `today`'s unconfirmed sittings (a `dayOf` day), or null; yesterday's are not asked about. */
export function useUnconfirmed(today: string): readonly Sitting[] | null {
  const v = useSyncExternalStore(
    l => {
      listeners.add(l);
      void load();
      return () => { listeners.delete(l); };
    },
    () => unconfirmed,
    () => unconfirmed,
  );
  return v && v.day === today && v.rows.length > 0 ? v.rows : null;
}

/** For tests. */
export function _resetHifzSittingsForTests(): void {
  pending = [];
  unconfirmed = null;
  loaded = false;
  listeners.clear();
}
