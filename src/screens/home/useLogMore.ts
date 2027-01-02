/**
 * The long press on a prayer's check: everything that can be logged with it,
 * on one sheet (`LogMoreSheet`) — the prayer, its sunnah, the congregation;
 * Duha with Fajr once Ishraq has come; Witr and the night prayer with Isha;
 * the day's fast with Maghrib, where the row has no button of its own for it.
 *
 * ── THE SHEET IS THE RECORD ───────────────────────────────────────────
 *
 * A tick on it is written as it is made, so what the sheet shows is what is
 * logged, and closing it loses nothing. What it brings (`moments/`) is said
 * ONCE, when it closes: the difference between the record as it was opened
 * and as it was left. Three ticks are one answer, and a tick taken back
 * before the sheet closes was never news.
 *
 * It keeps a copy of the three records of its own while it is open. The
 * stores are written one after the other behind it, and a button that logs
 * and closes in one press must know what it just logged.
 */
import { useCallback, useMemo, useRef, useState } from 'react';
import { type ExcusedPeriod } from '../../excused/excused';
import type { JournalPrayer, LoggedStatus } from '../../journal/journal';
import { passedPrayerAnswers, quickLogPhase, type QuickLog, type QuickLogPhase } from '../../journal/quickLog';
import { dayAt as sunnahDayAt, fieldFor, setSunnah, SUNNAH_UNITS, type SunnahDay } from '../../journal/sunnah';
import { writeSunnah } from '../../journal/sunnahWrites';
import { isDuhaUpcoming } from '../../journal/upcoming';
import { stateOf, useAnnounce, type Practice } from '../../moments/announce';
import type { LogState } from '../../moments/moments';
import { markFasted, deleteFastEntry } from '../../fasting/fasting';
import { dayKey, usePracticeHistory } from '../../practice/practiceStore';
import type { IshraqPlace } from '../../prayer/ishraqTime';
import type { IshraqRule } from '../../prayer/ishraqTime';
import type { TimingsMap } from '../../types/prayer';
import { addDays, startOfLocalDay } from '../../utils/prayerTimes';

/** One of the things the main button logs. */
export type Next = 'prayer' | 'sunnah' | 'duha' | 'witr';

export type LogMore = {
  prayer: JournalPrayer;
  offset: number;
  state: LogState;
  phase: QuickLogPhase;
  /** How the prayer was prayed: asked where its window has closed, as the tap asks it. */
  answers: readonly LoggedStatus[];
  /** How many occasions of sunnah this prayer has: 0 for Asr. */
  sunnahOf: number;
  duha: boolean;
  night: boolean;
  /** The day's fast is offered here. */
  fast: boolean;
  /** What the main button logs; empty where nothing is left that the clock can answer for. */
  next: readonly Next[];
};

/** The fast's side of it, from `useFastCheck`. */
export type FastOffer = { log: () => 'written' | 'asked'; clear: () => void } | null;

/**
 * What is open, and the moment it was opened at: the day and what of it has
 * come are that moment's, so a sheet held open past midnight still writes to
 * the day it shows.
 */
type Target = { prayer: JournalPrayer; offset: number; at: Date; day: Date };

/** What is missing, the likeliest first. Pure. */
export function nextOf(m: Pick<LogMore, 'state' | 'phase' | 'sunnahOf' | 'duha' | 'night'>): Next[] {
  const { state: s } = m;
  // After Ishraq a long press on Fajr is about Duha.
  if (m.duha && !s.duha) return ['duha'];
  const sunnah = m.sunnahOf > 0 && s.sunnah < m.sunnahOf;
  if (s.fard == null) {
    // Its window has closed: how it was prayed is the reader's to say, on the row above.
    if (m.phase !== 'in-window') return [];
    return sunnah ? ['prayer', 'sunnah'] : ['prayer'];
  }
  if (sunnah) return ['sunnah'];
  return m.night && !s.witr ? ['witr'] : [];
}

export function useLogMore({
  quickLog,
  excusedPeriodAt,
  openExcusedPeriod,
  dayAt,
  dayClock,
  place,
  ishraq,
  fastOffer,
  offerJam,
  refuse,
}: {
  quickLog: QuickLog;
  excusedPeriodAt: (date: string, prayer: JournalPrayer) => ExcusedPeriod | null;
  openExcusedPeriod: (id: string, at: { date: string; prayer: JournalPrayer } | null) => void;
  dayAt: (offset: number) => TimingsMap | undefined;
  dayClock: string | undefined;
  place: IshraqPlace;
  ishraq: { on: boolean; rule: IshraqRule };
  fastOffer: (offset: number, dayTimings: TimingsMap) => FastOffer;
  offerJam: (prayer: JournalPrayer, day: Date, status: LoggedStatus | null, inOwnWindow: boolean) => void;
  /** Said where there is nothing to log yet. */
  refuse: () => void;
}) {
  const store = usePracticeHistory();
  const announce = useAnnounce();
  const [target, setTarget] = useState<Target | null>(null);
  /** The records as the sheet has them, and as it found them. */
  const [now, setNow] = useState<Practice | null>(null);
  const live = useRef<Practice | null>(null);
  const found = useRef<Practice | null>(null);

  const put = (next: Practice) => {
    live.current = next;
    setNow(next);
  };

  const describe = useCallback(
    ({ prayer, offset, at, day }: Target, p: Practice): LogMore | null => {
      const timings = dayAt(offset);
      if (!timings) return null;
      const state = stateOf(p, dayKey(day), prayer);
      const phase = quickLogPhase(prayer, timings, at, dayAt(offset + 1), day, dayClock);
      // Joined ahead of its time (jamʿ): it has been prayed, and so can its sunnah have been.
      const come = phase !== 'not-yet' || state.fard != null;
      const asked = passedPrayerAnswers(phase);
      const answers = phase === 'in-window' && (state.fard == null || state.fard === 'on-time') ? [] : asked.length ? asked : state.fard ? [state.fard] : [];
      const duha =
        prayer === 'Fajr' &&
        come &&
        (state.duha || !isDuhaUpcoming(timings, at, offset === 0, ishraq.on, ishraq.rule, place));
      const part = {
        state,
        phase,
        sunnahOf: come ? SUNNAH_UNITS[prayer] : 0,
        duha,
        night: prayer === 'Isha' && come,
      };
      return {
        prayer,
        offset,
        ...part,
        // A status the clock no longer offers is still shown where it is what is recorded.
        answers: state.fard && answers.length && !answers.includes(state.fard) ? [...answers, state.fard] : answers,
        fast: prayer === 'Maghrib' && fastOffer(offset, timings) != null,
        next: nextOf(part),
      };
    },
    [dayAt, dayClock, fastOffer, ishraq.on, ishraq.rule, place],
  );

  const open = useCallback(
    (prayer: JournalPrayer, offset: number) => {
      if (!store.hydrated) return;
      const at = new Date();
      const day = addDays(startOfLocalDay(at), offset);
      const date = dayKey(day);
      const next: Target = { prayer, offset, at, day };
      const period = quickLog.excusedOn(prayer, day) ? excusedPeriodAt(date, prayer) : null;
      if (period) {
        openExcusedPeriod(period.id, { date, prayer });
        return;
      }
      const p: Practice = { journal: store.journal, sunnah: store.sunnah, fasts: store.fasts };
      const m = describe(next, p);
      if (!m) return;
      if (m.phase === 'not-yet' && m.state.fard == null && !m.fast) {
        refuse();
        return;
      }
      found.current = p;
      put(p);
      setTarget(next);
    },
    [store.hydrated, store.journal, store.sunnah, store.fasts, quickLog, excusedPeriodAt, openExcusedPeriod, describe, refuse],
  );

  const date = target ? dayKey(target.day) : '';

  const close = useCallback(() => {
    const t = target;
    const before = found.current;
    const after = live.current;
    setTarget(null);
    setNow(null);
    live.current = null;
    found.current = null;
    if (!t || !before || !after) return;
    const day = t.day;
    const key = dayKey(day);
    const same = before.journal === after.journal && before.sunnah === after.sunnah && before.fasts === after.fasts;
    if (same) return;
    announce(before, after, key, t.prayer);
    const was = stateOf(before, key, t.prayer).fard;
    const is = stateOf(after, key, t.prayer).fard;
    const timings = dayAt(t.offset);
    if (t.offset === 0 && is === 'on-time' && was !== is && timings) {
      offerJam(t.prayer, day, is, quickLogPhase(t.prayer, timings, new Date(), dayAt(1), day, dayClock) === 'in-window');
    }
  }, [target, announce, dayAt, dayClock, offerJam]);

  /** The prayer's own line: a status, or null to take it back; and the congregation. */
  const mark = (change: { status?: LoggedStatus | null; congregation?: boolean }) => {
    if (!target || !live.current) return;
    const done = quickLog.apply(target.prayer, target.day, change);
    if (done) put({ ...live.current, journal: done.after });
  };

  const sunnah = (patch: Partial<SunnahDay>) => {
    if (!target || !live.current) return;
    put({ ...live.current, sunnah: setSunnah(live.current.sunnah, date, patch) });
    void writeSunnah(date, patch);
  };

  const setOwnSunnah = (n: number) => {
    const field = target ? fieldFor(target.prayer) : null;
    if (field) sunnah({ [field]: n });
  };

  const toggleFast = () => {
    const timings = target ? dayAt(target.offset) : undefined;
    const offer = target && timings ? fastOffer(target.offset, timings) : null;
    if (!offer || !live.current) return;
    if (stateOf(live.current, date, null).fast) {
      put({ ...live.current, fasts: deleteFastEntry(live.current.fasts, date) });
      offer.clear();
      return;
    }
    if (offer.log() === 'asked') {
      // "Make-up or voluntary?" is a sheet of its own, and answers for itself.
      close();
      return;
    }
    put({ ...live.current, fasts: markFasted(live.current.fasts, date, 'voluntary') });
  };

  const more = target && now ? describe(target, now) : null;

  /** The main button: what is missing, in one press, and the sheet closes on it. */
  const logNext = () => {
    if (!more) return;
    if (more.next.includes('prayer')) mark({ status: 'on-time' });
    if (more.next.includes('sunnah')) setOwnSunnah(more.sunnahOf);
    if (more.next.includes('duha')) sunnah({ duha: true });
    if (more.next.includes('witr')) sunnah({ witr: true });
    close();
  };

  return {
    more,
    open,
    close,
    mark,
    setOwnSunnah,
    toggleDuha: () => sunnah({ duha: !(now && sunnahDayAt(now.sunnah, date).duha) }),
    toggleWitr: () => sunnah({ witr: !(now && sunnahDayAt(now.sunnah, date).witr) }),
    setQiyam: (n: number) => sunnah({ qiyam: Math.max(0, n) }),
    toggleFast,
    logNext,
    // One identity per state, for a memoised sheet.
    key: useMemo(() => (target ? `${target.prayer}|${target.offset}` : ''), [target]),
  };
}

export type LogMoreActions = Omit<ReturnType<typeof useLogMore>, 'open' | 'key'>;
