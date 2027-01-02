/**
 * The moment on show, and the memory of what was shown before.
 *
 * One for the whole app, as the card over the page is (TopActivity): every
 * screen mounts its own copy of the notice and they all read this, so a
 * prayer ticked on Today is still being answered on the page opened next.
 *
 * A new log REPLACES the notice. Someone filling in a week is not handed a
 * queue of seven to sit through.
 *
 * And `pulse`: which check was just ticked, so that it, and no other copy of
 * the same prayer on another day's page, plays its animation. A change that
 * arrives by itself (sync, the widget, a page turned) plays nothing.
 */
import { useEffect, useRef, useSyncExternalStore } from 'react';
import AsyncStorage from '../storage/appStorage';
import { quiet } from '../utils/quiet';
import { cardKey, cardsOf, momentFor, type Card, type LogChange, type Moment, type Seen } from './moments';

/** How long the closed notice stays. Opened, it stays until it is closed. */
export const MOMENT_MS = 5000;
/** …and with a screen reader, which has to find it first. */
export const MOMENT_READER_MS = 15000;

const SEEN_KEY = 'prayerapp.moments.seen.v1';

export type ShownMoment = {
  /** A new one each time, so a second log of the same prayer is a new notice. */
  key: number;
  moment: Moment;
  cards: Card[];
  /** Which card is on show. */
  at: number;
  open: boolean;
  /** Say that a check can be held: the first times a prayer is opened with nothing beside it. */
  tip: boolean;
};

let shown: ShownMoment | null = null;
let seen: Record<string, number> = {};
let loaded = false;
let count = 0;
const listeners = new Set<() => void>();

const tell = () => listeners.forEach(f => f());

function subscribe(f: () => void): () => void {
  listeners.add(f);
  return () => {
    listeners.delete(f);
  };
}

async function loadSeen(): Promise<void> {
  if (loaded) return;
  loaded = true;
  try {
    const raw: unknown = JSON.parse((await AsyncStorage.getItem(SEEN_KEY)) ?? '{}');
    if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
      const stored = Object.fromEntries(
        Object.entries(raw as Record<string, unknown>).filter(([, n]) => typeof n === 'number' && Number.isFinite(n)),
      ) as Record<string, number>;
      // What was shown while the read was on its way counts as newer than all of it.
      const top = Math.max(0, ...Object.values(stored));
      seen = { ...stored, ...Object.fromEntries(Object.entries(seen).map(([k, n]) => [k, n + top])) };
    }
  } catch (e) {
    quiet('moments/momentStore', e);
  }
}

/** This card has been read now. */
function markSeen(cards: readonly Card[]): void {
  if (!cards.length) return;
  let next = Math.max(0, ...Object.values(seen));
  seen = { ...seen };
  for (const c of cards) seen[cardKey(c)] = ++next;
  void AsyncStorage.setItem(SEEN_KEY, JSON.stringify(seen)).catch(e => quiet('moments/momentStore', e));
}

export const momentSeen = (): Seen => seen;
export const shownMoment = (): ShownMoment | null => shown;
export function useShownMoment(): ShownMoment | null {
  return useSyncExternalStore(subscribe, shownMoment, shownMoment);
}

/** Say what a log brings with it. Nothing is shown where nothing was added. */
export function showMoment(change: LogChange): void {
  const moment = momentFor(change);
  if (!moment) {
    // Taken back: the notice about it goes with it.
    closeMoment();
    return;
  }
  const put = () => {
    const cards = cardsOf(moment, seen);
    if (!cards.length) return;
    shown = { key: ++count, moment, cards, at: 0, open: false, tip: false };
    markSeen(cards.slice(0, 1));
    tell();
  };
  if (loaded) put();
  else void loadSeen().then(put);
}

/** Open the notice: its companion is on show with it, so that is read too. */
export function openMoment(): void {
  if (!shown || shown.open) return;
  shown = { ...shown, open: true, tip: tipDue(shown.moment) };
  const beside = companionOf(shown);
  if (beside) markSeen([beside]);
  tell();
}

const TIP = 'tip:hold:';
const TIP_TIMES = 3;

/** The long press is not seen on the page, so it is told of, three times and no more. */
function tipDue(m: Moment): boolean {
  const told = Object.keys(seen).filter(k => k.startsWith(TIP)).length;
  const [what] = m.logged;
  if (told >= TIP_TIMES || m.tone !== 'dua' || m.logged.length !== 1 || what === 'Asr' || what === 'fast') return false;
  seen = { ...seen, [`${TIP}${told}`]: 1 };
  return true;
}

/** The dua under a reward that leads: the two are read together. */
export function companionOf(m: ShownMoment): Card | null {
  if (m.at !== 0 || m.moment.tone !== 'reward') return null;
  const next = m.cards[1];
  return next?.kind === 'dua' ? next : null;
}

/** The next card, round to the first again. */
export function turnMoment(): void {
  if (!shown || shown.cards.length < 2) return;
  const step = companionOf(shown) ? 2 : 1;
  const at = (shown.at + step) % shown.cards.length;
  shown = { ...shown, at };
  const card = shown.cards[at];
  if (card) markSeen([card]);
  tell();
}

export function closeMoment(key?: number): void {
  if (!shown || (key != null && shown.key !== key)) return;
  shown = null;
  tell();
}

/** Another page: an opened card would lie over what the reader went there for. The closed line may finish. */
export function leaveMoment(): void {
  if (shown?.open) closeMoment();
}

// ── The check that was just ticked ──────────────────────────────────────

/** `date|Fajr`, `date|Fajr|sunnah`, `date|duha`, `date|fast`… */
type PulseKey = string;
const pulses = new Map<PulseKey, { n: number; at: number }>();
/** A pulse older than this is not news to a check that mounts now. */
const PULSE_FRESH_MS = 600;
const pulseListeners = new Map<PulseKey, Set<() => void>>();

export function pulse(...keys: PulseKey[]): void {
  const at = Date.now();
  for (const k of keys) {
    pulses.set(k, { n: (pulses.get(k)?.n ?? 0) + 1, at });
    pulseListeners.get(k)?.forEach(f => f());
  }
}

/** Runs `play` each time this key is logged by a tap, and never on mount for an old one. */
export function usePulse(key: PulseKey | undefined, play: () => void): void {
  const latest = useRef(play);
  useEffect(() => {
    latest.current = play;
  });
  useEffect(() => {
    if (!key) return undefined;
    const p = pulses.get(key);
    // The row was drawn anew by the very log it answers (a list's page).
    if (p && Date.now() - p.at < PULSE_FRESH_MS / 4) latest.current();
    const run = () => latest.current();
    const set = pulseListeners.get(key) ?? new Set();
    set.add(run);
    pulseListeners.set(key, set);
    return () => {
      set.delete(run);
      if (!set.size) pulseListeners.delete(key);
    };
  }, [key]);
}

/** Tests only. */
export function _resetMoments(): void {
  shown = null;
  seen = {};
  loaded = false;
  count = 0;
  pulses.clear();
  tell();
}
