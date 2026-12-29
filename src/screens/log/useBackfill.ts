import type { i18n, TFunction } from 'i18next';
import { type JournalEntry, coerceJournalEntries } from '../../journal/journal';
import { useState, useCallback } from 'react';
import { dateFromKey, earliestEntryOf } from './logScreenParts';
import type { ResetPlan } from '../../journal/resetLog';
import { type ExcusedFn, NEVER_EXCUSED } from '../../excused/excused';
import { durableEncryptedGet } from '../../storage/durableWrite';
import { JOURNAL_KEY, FASTING_KEY } from '../../practice/practiceStore';
import { storedExcusedFn } from '../../excused/excusedStore';
import { installedOnDay } from '../../journal/installDate';
import { planBackfill, applyBackfill } from '../../journal/backfill';
import { type FastEntry, coerceFastEntries } from '../../fasting/fasting';
import { planMonthFill, applyMonthFill } from '../../journal/fillMonths';
import { dateLocale } from '../../i18n/dateLocale';

/** Days about to be filled in, as the dialog tells them. */
export type PendingFill = {
  title: string;
  days: number;
  prayers: number;
  range: string;
  preserved: string;
  /** Days deliberately not touched — shown as a figure, not a sentence. */
  skipped?: number;
  apply: () => void;
};

/** Filling in days before the journal began: asked, done, and said. */
export function useBackfill({
  i18n,
  t,
  persistJournal,
  backfilling,
  hydrated,
  setBackfilling,
  earliestEntry,
  setPendingFill,
}: {
  i18n: i18n;
  t: TFunction<'translation', undefined>;
  persistJournal: (next: JournalEntry[], dates?: string[]) => Promise<void>;
  backfilling: boolean;
  hydrated: boolean;
  setBackfilling: React.Dispatch<React.SetStateAction<boolean>>;
  earliestEntry: string | null;
  setPendingFill: React.Dispatch<React.SetStateAction<PendingFill | null>>;
}) {
  const [notice, setNotice] = useState<{
    title: string;
    message: string;
  } | null>(null);

  /** "13 May – 7 August", in the user's own language. */
  const formatRange = useCallback(
    (from: string, to: string) => {
      const fmt = (key: string) =>
        dateFromKey(key).toLocaleDateString(dateLocale(i18n.language), {
          day: 'numeric',
          month: 'long',
        });
      return from === to ? fmt(from) : `${fmt(from)} – ${fmt(to)}`;
    },
    [i18n.language],
  );

  /**
   * What a reset covers, said as a span rather than as a scope name.
   *
   * "Everything" has no dates and needs none; the other three do, and a
   * user about to clear a year is owed the years' worth of dates rather
   * than the word "year".
   */
  const resetRangeLabel = useCallback(
    (plan: ResetPlan) =>
      plan.from === null || plan.to === null
        ? t('log.resetRangeAll', 'the whole log')
        : formatRange(plan.from, plan.to),
    [formatRange, t],
  );

  /** The write half, shared by both buttons: persist, or refuse loudly. */
  const commitFill = useCallback(
    (build: () => JournalEntry[], previous: JournalEntry[]) => {
      try {
        const next = build();
        if (next === previous) return;
        void persistJournal(
          next,
          // Every filled day is now complete, so each one's evening prompt
          // is retired with it.
          next.map(e => e.date).filter((d, idx, all) => all.indexOf(d) === idx),
        );
      } catch (e) {
        // The no-data-loss assertion failed, which means a bug in this app.
        // The only safe response is to write nothing at all and say so.
        console.error('LogScreen fill refused', e);
        setNotice({
          title: t('log.backfillRefusedTitle', 'Nothing was changed'),
          message: t('log.backfillRefusedBody', {
            defaultValue:
              'Filling in those days would have altered something you had already logged, so it was stopped. Your journal is untouched.',
          }),
        });
      }
    },
    [persistJournal, t],
  );

  const runBackfill = useCallback(async () => {
    if (backfilling) return;
    // Never from an unhydrated screen. `entries` starts as [] and fills in a
    // beat later; backfilling against that empty array and writing the
    // result would replace the user's whole journal with the days this
    // button invented. The button is disabled until hydration, and this is
    // the second lock on the same door.
    if (!hydrated) return;
    setBackfilling(true);
    try {
      // Read from DISK, not from the screen's copy. The screen's copy is a
      // render value: correct in every case anyone thought of, and this is
      // the one write in the app where being wrong loses a year of someone's
      // record. If the read fails we abort — a journal we could not read is
      // not one we may overwrite.
      let stored: JournalEntry[];
      let storedExcused: ExcusedFn = NEVER_EXCUSED;
      try {
        const raw = await durableEncryptedGet(JOURNAL_KEY, { strict: true });
        stored = raw ? coerceJournalEntries(JSON.parse(raw)) : [];
        // Beside the journal, as strictly: a fill that did not know which
        // prayers are excused would record prayers she did not pray.
        storedExcused = await storedExcusedFn({ strict: true });
      } catch (e) {
        console.warn('LogScreen backfill: journal unreadable', e);
        setNotice({
          title: t('journal.loadFailedTitle', 'Could not load journal'),
          message: t('log.backfillUnreadable', {
            defaultValue:
              'Your journal could not be read just now, so nothing was changed. Please try again.',
          }),
        });
        return;
      }
      const installedOn = await installedOnDay(
        earliestEntryOf(stored) ?? earliestEntry,
      );
      const plan = planBackfill(stored, installedOn, new Date(), storedExcused);
      if (!plan.from || !plan.to) {
        setNotice({
          title: t('log.backfillNothingTitle', 'Nothing to fill in'),
          message: t(
            'log.backfillNothingBody',
            'Every day before today is already recorded.',
          ),
        });
        return;
      }
      setPendingFill({
        title: t('log.backfillTitle', 'Fill in earlier days?'),
        days: plan.days,
        prayers: plan.prayers,
        range: formatRange(plan.from, plan.to),
        preserved: t('log.backfillPreserved', {
          defaultValue:
            'Days you have already logged are left alone, and today is not touched.',
        }),
        // Against `stored`, the copy read from disk and planned against —
        // not the screen's state, which may have moved on while the dialog
        // was open.
        apply: () =>
          commitFill(() => applyBackfill(stored, installedOn, new Date(), storedExcused), stored),
      });
    } finally {
      setBackfilling(false);
    }
  }, [backfilling, commitFill, earliestEntry, formatRange, hydrated, t, setBackfilling, setPendingFill]);

  /**
   * ── Filling three months, for a practice older than the app ─────────
   *
   * The button above stops where the app's own history stops. This one
   * reaches past it, because someone who has prayed for years did not
   * start doing so when they installed this.
   *
   * What pays for that reach is the strictness: it only writes to days
   * holding NOTHING — no status, no note, no fast. A half-described day is
   * left exactly as it was, in full, rather than having four claims added
   * next to the one the user actually made. `fillMonths` has the whole
   * argument; this is the half that asks first.
   */
  const runMonthFill = useCallback(async () => {
    if (backfilling || !hydrated) return;
    setBackfilling(true);
    try {
      let storedJournal: JournalEntry[];
      let storedFasts: FastEntry[];
      let storedExcused: ExcusedFn = NEVER_EXCUSED;
      try {
        // From disk, both stores, for the same reason as the button above:
        // planning against a stale render value is how a fill becomes a
        // replacement.
        const [j, f, ex] = await Promise.all([
          durableEncryptedGet(JOURNAL_KEY, { strict: true }),
          durableEncryptedGet(FASTING_KEY, { strict: true }),
          storedExcusedFn({ strict: true }),
        ]);
        storedJournal = j ? coerceJournalEntries(JSON.parse(j)) : [];
        storedFasts = f ? coerceFastEntries(JSON.parse(f)) : [];
        storedExcused = ex;
      } catch (e) {
        console.warn('LogScreen month fill: stores unreadable', e);
        setNotice({
          title: t('journal.loadFailedTitle', 'Could not load journal'),
          message: t('log.backfillUnreadable', {
            defaultValue:
              'Your journal could not be read just now, so nothing was changed. Please try again.',
          }),
        });
        return;
      }

      const plan = planMonthFill(storedJournal, storedFasts, new Date(), undefined, storedExcused);
      if (!plan.from || !plan.to) {
        setNotice({
          title: t('log.backfillNothingTitle', 'Nothing to fill in'),
          message: t('log.fillMonthsNothingBody', {
            defaultValue:
              'Every day in the past three months already has something logged.',
          }),
        });
        return;
      }
      setPendingFill({
        title: t('log.fillMonthsTitle', 'Fill the past three months?'),
        days: plan.days,
        prayers: plan.prayers,
        range: formatRange(plan.from, plan.to),
        // The reassurance this button most needs, and the reason it is
        // safe. The COUNT of untouched days rides in the figures block, so
        // this sentence names no numbers and needs no plural forms.
        skipped: plan.skipped,
        preserved: t('log.fillMonthsPreserved', {
          defaultValue:
            'Days already holding a status, a note or a fast are left exactly as they are. Today is not touched.',
        }),
        apply: () =>
          commitFill(
            () => applyMonthFill(storedJournal, storedFasts, new Date(), undefined, storedExcused),
            storedJournal,
          ),
      });
    } finally {
      setBackfilling(false);
    }
  }, [backfilling, commitFill, formatRange, hydrated, t, setBackfilling, setPendingFill]);
  return { notice, setNotice, resetRangeLabel, runBackfill, runMonthFill };
}
