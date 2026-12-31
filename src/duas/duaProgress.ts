/**
 * Where the reader is in the day's adhkar: the counts, the dua each group was
 * left at, and the groups finished. Kept on the phone, so a call taken or an
 * app closed half way through the morning's costs nothing.
 *
 * It is about today's reading and not a record of it (a finished group is one,
 * in the practice store): each part is dropped `KEEP_MS` after it was last
 * touched, which holds a morning's or an evening's window at any latitude and
 * is gone before the same group is due again.
 */
import { useEffect, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';
import AsyncStorage from '../storage/appStorage';
import { quiet } from '../utils/quiet';

export const DUA_PROGRESS_KEY = 'mihrab.duas.progress.v1';
export const KEEP_MS = 12 * 60 * 60 * 1000;
/** A run of taps is one write. */
const WRITE_AFTER_MS = 600;

type Kept<T> = Record<string, [value: T, touched: number]>;
export type DuaProgress = {
  /** By the counter's key (`countKeyOf`). */
  counts: Kept<number>;
  /** By group: the dua it was left at, by its id, so that another order moves nothing. */
  at: Kept<string>;
  /** By group: finished. */
  done: Kept<1>;
};

const EMPTY: DuaProgress = { counts: {}, at: {}, done: {} };

function fresh<T>(raw: unknown, now: number, ok: (v: unknown) => v is T): Kept<T> {
  const out: Kept<T> = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [key, v] of Object.entries(raw)) {
    if (!Array.isArray(v) || !ok(v[0]) || typeof v[1] !== 'number') continue;
    // A time ahead of the clock is a clock put back: as old as it says it is not.
    if (Math.abs(now - v[1]) < KEEP_MS) out[key] = [v[0], v[1]];
  }
  return out;
}

/** What is still of today's reading, of anything at all. */
export function coerceDuaProgress(raw: unknown, now: number): DuaProgress {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    counts: fresh(r.counts, now, (v): v is number => typeof v === 'number' && Number.isInteger(v) && v > 0),
    at: fresh(r.at, now, (v): v is string => typeof v === 'string' && v.length > 0),
    done: fresh(r.done, now, (v): v is 1 => v === 1),
  };
}

let state: DuaProgress = EMPTY;
let read: Promise<void> | null = null;
let writing: ReturnType<typeof setTimeout> | null = null;
const listeners = new Set<() => void>();

const say = () => listeners.forEach(fn => fn());

function write(): void {
  if (writing) clearTimeout(writing);
  writing = null;
  AsyncStorage.setItem(DUA_PROGRESS_KEY, JSON.stringify(state)).catch(e => quiet('duas/progress', e));
}

function put(next: DuaProgress): void {
  state = next;
  say();
  if (writing) clearTimeout(writing);
  writing = setTimeout(write, WRITE_AFTER_MS);
}

export function hydrateDuaProgress(): Promise<void> {
  read ??= AsyncStorage.getItem(DUA_PROGRESS_KEY)
    .then(raw => {
      const kept = coerceDuaProgress(raw ? JSON.parse(raw) : null, Date.now());
      // What was tapped before the read landed is newer.
      state = { counts: { ...kept.counts, ...state.counts }, at: { ...kept.at, ...state.at }, done: { ...kept.done, ...state.done } };
      say();
    })
    .catch(e => quiet('duas/progress', e));
  return read;
}

const without = <T>(kept: Kept<T>, gone: (key: string) => boolean): Kept<T> =>
  Object.fromEntries(Object.entries(kept).filter(([key]) => !gone(key)));

const plain = (counts: Kept<number>): Record<string, number> => Object.fromEntries(Object.entries(counts).map(([key, [n]]) => [key, n]));

/** The counts as they are now, for a tap: two between one drawing of the page and the next are two. */
export const duaCounts = (): Record<string, number> => plain(state.counts);

/** The counts as the page draws them. */
export const countsOf = (progress: DuaProgress): Record<string, number> => plain(progress.counts);

export function setDuaCount(key: string, count: number): void {
  put({ ...state, counts: count > 0 ? { ...state.counts, [key]: [count, Date.now()] } : without(state.counts, k => k === key) });
}

export function setDuaPlace(group: string, dua: string): void {
  put({ ...state, at: { ...state.at, [group]: [dua, Date.now()] }, done: without(state.done, k => k === group) });
}

/** A group read to its end: its duas uncounted, and its next reading from the first. */
export function finishDuaGroup(group: string, duas: ReadonlySet<string>): void {
  put({
    counts: without(state.counts, key => duas.has(key.split('|')[0]!)),
    at: without(state.at, k => k === group),
    done: { ...state.done, [group]: [1, Date.now()] },
  });
}

/** Read from its first again, the counts as they are. */
export function forgetDuaPlace(group: string): void {
  if (state.at[group]) put({ ...state, at: without(state.at, k => k === group) });
}

const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => void listeners.delete(fn);
};
const snapshot = () => state;

const touched = (p: DuaProgress): number[] => [p.counts, p.at, p.done].flatMap(kept => Object.values(kept).map(v => v[1]));

/** What is not of today's reading any more is put away. */
function putAway(): void {
  const kept = coerceDuaProgress(state, Date.now());
  if (touched(kept).length !== touched(state).length) put(kept);
}

export function useDuaProgress(): DuaProgress {
  const progress = useSyncExternalStore(subscribe, snapshot, snapshot);
  // A Mac's window, or a browser's, is open for days and never comes back to the front: it is told by the clock.
  useEffect(() => {
    const times = touched(progress);
    if (times.length === 0) return undefined;
    const due = setTimeout(putAway, Math.max(0, Math.min(...times) + KEEP_MS - Date.now()) + 1000);
    return () => clearTimeout(due);
  }, [progress]);
  useEffect(() => {
    void hydrateDuaProgress();
    const sub = AppState.addEventListener('change', s => {
      // A phone's clock stops with the app: it is asked again as the app comes back.
      if (s === 'active') putAway();
      else if (writing) write();
    });
    return () => sub.remove();
  }, []);
  return progress;
}

/** Tests only. */
export function _resetDuaProgress(): void {
  if (writing) clearTimeout(writing);
  writing = null;
  state = EMPTY;
  read = null;
}
