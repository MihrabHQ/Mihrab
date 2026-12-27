import { type JournalEntry, coerceJournalEntries } from '../../journal/journal';
import { type FastEntry, coerceFastEntries } from '../../fasting/fasting';
import { type SunnahLog, coerceSunnahLog } from '../../journal/sunnah';
import type { TFunction } from 'i18next';
import { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { durableEncryptedGet, durableEncryptedSet } from '../../storage/durableWrite';
import { JOURNAL_KEY, FASTING_KEY, SUNNAH_KEY, usePracticeHistory, primePractice } from '../../practice/practiceStore';
import { Alert } from 'react-native';
import { excusedFnFor } from '../../excused/excused';
import { syncEndOfDayReminderForDay } from '../../notifications/endOfDayLog';
import { dropDaruriAlertsForLogged } from '../../notifications/prayerNotifications';
import { loggedPrayersOn } from '../../journal/loggedPrayers';
import { clearLeftoversForPrayed } from '../../notifications/prayedLeftovers';
import { prayedOn } from '../../notifications/prayedStore';

/** The records the Log shows: read as the page opens and when another writer changed them, and the journal's own write. */
export function useLogRecords({
  setEntries,
  setFasts,
  setSunnahLog,
  setHydrated,
  t,
  hydrated,
  selectedRef,
  entries,
}: {
  setEntries: React.Dispatch<React.SetStateAction<JournalEntry[]>>;
  setFasts: React.Dispatch<React.SetStateAction<FastEntry[]>>;
  setSunnahLog: React.Dispatch<React.SetStateAction<SunnahLog>>;
  setHydrated: React.Dispatch<React.SetStateAction<boolean>>;
  t: TFunction<'translation', undefined>;
  hydrated: boolean;
  selectedRef: React.RefObject<string>;
  entries: JournalEntry[];
}) {
  /**
   * Bumped by the "try again" button of the load-failed alert, so a read
   * that failed can be repeated without leaving the tab.
   */
  const [loadAttempt, setLoadAttempt] = useState(0);
  useEffect(() => {
    let cancelled = false;
    // STRICT reads, and a failure is a failure. These used to swallow
    // their errors into null, which read as "nothing logged yet": the
    // screen hydrated onto three empty stores, drew a blank record, and
    // the next tap wrote that blank record plus one entry back to disk
    // (issue #38). Now a store that exists and cannot be read leaves the
    // screen unhydrated — every write below refuses until it is.
    void Promise.all([
      durableEncryptedGet(JOURNAL_KEY, { strict: true }),
      durableEncryptedGet(FASTING_KEY, { strict: true }),
      durableEncryptedGet(SUNNAH_KEY, { strict: true }),
    ])
      .then(([j, f, s]) => {
        if (cancelled) return;
        if (j) setEntries(coerceJournalEntries(JSON.parse(j)));
        if (f) setFasts(coerceFastEntries(JSON.parse(f)));
        if (s) setSunnahLog(coerceSunnahLog(JSON.parse(s)));
        setHydrated(true);
      })
      .catch(e => {
        if (cancelled) return;
        console.warn('LogScreen load failed:', e);
        Alert.alert(
          t('journal.loadFailedTitle', 'Could not load journal'),
          t(
            'journal.loadFailedBody',
            'Your data is safe on disk but could not be read right now. Please try opening the journal again.',
          ),
          [
            { text: t('common.cancel', 'Cancel'), style: 'cancel' },
            {
              text: t('common.tryAgain', 'Try again'),
              onPress: () => setLoadAttempt(n => n + 1),
            },
          ],
        );
      });
    return () => {
      cancelled = true;
    };
  }, [t, loadAttempt, setFasts, setHydrated, setEntries, setSunnahLog]);

  /**
   * The one lock on every write this screen makes. `entries`, `fasts` and
   * `sunnah` start empty and fill in when the read above lands; a write
   * before that — or after a read that failed — would be "empty plus this
   * tap", and that is how a record is lost. Read through a ref so the
   * persist callbacks below need not be rebuilt for it.
   */
  const hydratedRef = useRef(hydrated);
  hydratedRef.current = hydrated;

  /**
   * Anything that writes practice data from OUTSIDE this screen — the
   * end-of-day notification's "log the day" button, most of all — lands
   * here without a reload. The screen keeps its own copy as the thing it
   * renders and writes; this only pulls in changes it did not make.
   */
  const store = usePracticeHistory();
  /**
   * Excused prayers (docs/ramadan-excused-plan.md §4.6), from the same read
   * as the journal: out of the streaks and the graph's gaps, and left alone
   * by every fill. With no periods it excuses nothing.
   */
  const excused = useMemo(() => excusedFnFor(store.excused), [store.excused]);
  const excusedRef = useRef(excused);
  excusedRef.current = excused;
  useEffect(() => {
    if (!hydrated || !store.hydrated) return;
    setEntries(cur => (cur === store.journal ? cur : store.journal));
    setFasts(cur => (cur === store.fasts ? cur : store.fasts));
    setSunnahLog(cur => (cur === store.sunnah ? cur : store.sunnah));
  }, [hydrated, store.hydrated, store.journal, store.fasts, store.sunnah, setFasts, setSunnahLog, setEntries]);

  const persistJournal = useCallback(
    /** `dates` names the days this write touched — one, normally; every
     *  backfilled day when the button below is used. */
    async (next: JournalEntry[], dates: string[] = [selectedRef.current]) => {
      if (!hydratedRef.current) return;
      const prev = entries;
      setEntries(next);
      // Published before the write, not after it. Encrypting and writing a
      // journal with a year in it is long enough to watch, and every other
      // surface — Home's graph, the Today summary — used to sit on the old
      // value until it finished. `primePractice` hands over the value we
      // already have rather than sending everyone back to disk for it.
      primePractice({ journal: next });
      try {
        await durableEncryptedSet(JOURNAL_KEY, JSON.stringify(next));
        // A day that is now fully recorded has answered the evening's
        // "log today's prayers?" prompt before it was asked, so the prompt
        // is retired here rather than left to fire at us tonight.
        for (const date of dates) {
          void syncEndOfDayReminderForDay(date, next, excusedRef.current);
          // Same idea, one prayer at a time: a recorded prayer's own
          // second-time alerts have nothing left to say, and saying it
          // anyway is the app contradicting its own journal.
          void dropDaruriAlertsForLogged(date, loggedPrayersOn(next, date));
          // And what was still waiting for a prayer now prayed: a snoozed
          // reminder, its iqamah alert, the quiet the phone is in for it.
          void clearLeftoversForPrayed(date, prayedOn(next, date));
        }
      } catch (e) {
        console.warn('LogScreen journal persist failed', e);
        setEntries(prev);
        primePractice({ journal: prev });
        Alert.alert(
          t('journal.saveFailedTitle', 'Could not save'),
          t('journal.saveFailedBody', 'Please try again.'),
        );
      }
    },
    [entries, t, setEntries, selectedRef],
  );
  return { hydratedRef, store, excused, persistJournal };
}
