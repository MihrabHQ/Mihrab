/**
 * Starting, ending, changing and removing an excused period, and everything
 * that follows from one (docs/ramadan-excused-plan.md §4.6, §4.7): the
 * pickers, the period's own sheet, the Ramadan question and the fasts to
 * make up.
 *
 * It lived inside the Log. Today needs the same thing — a prayer there that
 * is excused opens its period, to end it or change it — and a second copy
 * of the rules for what happens after a period changes is how one page
 * would come to offer the fasts and the other forget to. So: one hook, the
 * sheets as an element the screen renders, and the screen's own controls
 * calling in.
 *
 * Nothing here is told why a period exists, and nothing here says.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import {
  compareSlots,
  covers,
  livePeriods,
  openPeriods,
  type ExcusedPeriod,
  type ExcusedScope,
  type ExcusedStore,
  type Slot,
} from '../../excused/excused';
import {
  addExcusedPeriod,
  editExcusedPeriod,
  removeExcusedPeriod,
  setExcusedScope,
  switchExcusedOff,
  switchExcusedOn,
} from '../../excused/excusedStore';
import { addEndInitial, currentSlot, endChoicesAt, slotConflict } from '../../excused/excusedSlots';
import {
  needsScope,
  periodInRamadan,
  ramadanDaysToOffer,
  worthOffering,
  type OfferedDay,
} from '../../excused/excusedRamadan';
import { addExcusedFasts, clearStaleExcusedFasts } from '../../excused/excusedLink';
import type { FastEntry } from '../../fasting/fasting';
import type { UserMonthStart } from '../../hijri/userMonthStarts';
import { useHijriCalendarVersion } from '../../hijri/useHijriCalendarVersion';
import type { JournalPrayer } from '../../journal/journal';
import { ramadanRows } from '../../ramadan/ramadanSettings';
import type { TimingsMap } from '../../types/prayer';
import { RamadanChoiceSheet } from '../ramadan/RamadanChoiceSheet';
import { ExcusedFastsSheet } from './ExcusedFastsSheet';
import { ExcusedSlotPicker } from './ExcusedSlotPicker';
import { periodLabel, scopeLabel } from './slotLabel';

type SlotPick = {
  kind: 'start' | 'end';
  purpose: 'on' | 'off' | 'edit' | 'add-start' | 'add-end';
  initial: Slot;
  other: Slot | null;
  id?: string;
};

export type ExcusedFlow = {
  /** The period still on, if one is. */
  openPeriod: ExcusedPeriod | null;
  /** The live period covering this prayer, while the feature is on. */
  periodAt: (date: string, prayer: JournalPrayer) => ExcusedPeriod | null;
  /** "Excused from now": at the current prayer, or the picker without one. */
  startNow: () => void;
  startEarlier: () => void;
  /** "End": at the current prayer, or the picker without one. */
  endNow: () => void;
  endEarlier: () => void;
  addPast: () => void;
  /**
   * A period's sheet. Opened from a prayer inside it (`at`), it offers to
   * end the period there.
   */
  openPeriodSheet: (id: string, at: Slot | null) => void;
  /** A prayer no period covers: start one there (a past one, with a later period after it). */
  startAt: (slot: Slot) => void;
  /** The pickers and sheets. Render once, anywhere in the screen. */
  sheets: ReactNode;
};

export function useExcusedFlow(input: {
  store: ExcusedStore;
  fasts: FastEntry[];
  confirmEdges: boolean;
  userMonthStarts: readonly UserMonthStart[];
  today: string;
  /** Today's times on the phone's clock; without them "now" opens the picker. */
  todayTimes: TimingsMap | undefined;
  /** Changes as the clock passes a prayer, so "the current prayer" follows it. */
  tick: unknown;
  /**
   * Ask what a period excuses in Ramadan when one has reached it by itself
   * (the Log, while it is looked at). A change made through this hook asks
   * wherever it was made.
   */
  askWhenDue: boolean;
}): ExcusedFlow {
  const { t, i18n } = useTranslation();
  const { store, fasts, today, todayTimes } = input;
  const rowsVersion = useHijriCalendarVersion();
  const ramadanOpts = useMemo(
    () => ({ confirmEdges: input.confirmEdges, rows: ramadanRows(input.userMonthStarts) }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [input.confirmEdges, input.userMonthStarts, rowsVersion],
  );

  const openPeriod = useMemo(() => openPeriods(store.periods)[0] ?? null, [store]);
  /** The current prayer, or null without today's times (then the picker). */
  const nowSlot = useMemo(
    () => currentSlot(new Date(), todayTimes),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [todayTimes, input.tick],
  );
  /** Nothing after this can be picked: the current prayer, or today's Isha without times. */
  const pickLimit = useMemo<Slot>(() => nowSlot ?? { date: today, prayer: 'Isha' }, [nowSlot, today]);

  const [slotPick, setSlotPick] = useState<SlotPick | null>(null);
  const [editingPeriod, setEditingPeriod] = useState<{ id: string; at: Slot | null } | null>(null);
  /**
   * The link to Ramadan (§4.7): after a period is switched off, edited,
   * added or removed, the rows the link once added that nothing touches now
   * are cleared, and the Ramadan days the changed period touches are
   * offered as fasts to make up.
   */
  const [offeredFasts, setOfferedFasts] = useState<OfferedDay[] | null>(null);
  /**
   * The Ramadan question (what a period excuses there: the prayer, the
   * fast, or both). Asked once per period, when it reaches a Ramadan day:
   * right after it is made or changed — BEFORE the fasts to make up are
   * offered, so a prayer-only period offers none — or, for one that ran
   * into Ramadan, the next time the Log is looked at. Dismissed, it counts
   * as both and is not asked again this session; the period's sheet can
   * still answer it.
   */
  const [scopeAsk, setScopeAsk] = useState<string | null>(null);
  const scopeDismissed = useRef(new Set<string>());
  const offerAfterScope = useRef(new Set<string>());
  /**
   * Changes still being written and offered. The question waits for them:
   * asked in between, it opened under the fasts sheet that followed the
   * last answer — two sheets at once.
   */
  const [busy, setBusy] = useState(0);

  /** Write, clear what no period holds, then ask or offer. */
  const offerAfter = async (change: Promise<ExcusedStore | null>, which: (next: ExcusedStore) => string[]) => {
    const next = await change;
    if (!next) return;
    const fastsNow = (await clearStaleExcusedFasts(next)) ?? fasts;
    const ids = new Set(which(next));
    const unasked = next.periods.some(
      p => ids.has(p.id) && needsScope(p, ramadanOpts, today) && !scopeDismissed.current.has(p.id),
    );
    if (next.enabled && unasked) {
      // The question first; its answer runs this again for these periods.
      for (const id of ids) offerAfterScope.current.add(id);
      return;
    }
    const seen = new Set<string>();
    const offer: OfferedDay[] = [];
    for (const p of next.periods) {
      if (!ids.has(p.id) || p.deleted || p.to == null) continue;
      for (const d of ramadanDaysToOffer(p, fastsNow, ramadanOpts, today)) {
        if (!seen.has(d.date)) {
          seen.add(d.date);
          offer.push(d);
        }
      }
    }
    if (worthOffering(offer)) setOfferedFasts(offer.sort((a, b) => (a.date < b.date ? -1 : 1)));
  };
  const afterChange = useCallback(
    async (change: Promise<ExcusedStore | null>, which: (next: ExcusedStore) => string[]) => {
      setBusy(n => n + 1);
      try {
        await offerAfter(change, which);
      } finally {
        setBusy(n => n - 1);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [fasts, ramadanOpts, today],
  );

  // A period not yet asked that reaches Ramadan — just made or changed
  // here, or (on the Log) one that ran into it — and nothing else open: ask.
  useEffect(() => {
    if (!store.enabled || scopeAsk || slotPick || editingPeriod || offeredFasts || busy) return;
    const waiting = offerAfterScope.current;
    const due = livePeriods(store.periods).find(
      p =>
        (input.askWhenDue || waiting.has(p.id)) &&
        needsScope(p, ramadanOpts, today) &&
        !scopeDismissed.current.has(p.id),
    );
    if (due) setScopeAsk(due.id);
  }, [input.askWhenDue, store, ramadanOpts, today, scopeAsk, slotPick, editingPeriod, offeredFasts, busy]);

  const answerScope = useCallback(
    (id: string, scope: ExcusedScope | null) => {
      // Handled for this session either way — before the sheet closes, so
      // the check above cannot see the period unanswered again while the
      // answer is still being written, and ask a second time.
      scopeDismissed.current.add(id);
      setScopeAsk(null);
      const pending = [...offerAfterScope.current];
      offerAfterScope.current.clear();
      if (scope == null) {
        // Not answered: counts as both, as before the question existed.
        if (pending.length) void afterChange(Promise.resolve(store), () => pending);
        return;
      }
      void afterChange(setExcusedScope(id, scope), () => [...new Set([...pending, id])]);
    },
    [afterChange, store],
  );

  /** Switch off, then offer what the periods that were on touched. */
  const endAt = useCallback(
    (slot: Slot) => {
      const wasOpen = openPeriods(store.periods).map(p => p.id);
      void afterChange(switchExcusedOff(slot), () => wasOpen);
    },
    [store, afterChange],
  );

  const onPickSlot = useCallback(
    (slot: Slot) => {
      const pick = slotPick;
      setSlotPick(null);
      if (!pick) return;
      if (pick.purpose === 'on') void switchExcusedOn(slot);
      else if (pick.purpose === 'off') endAt(slot);
      else if (pick.purpose === 'add-start') {
        // Then the end, held against this start.
        setSlotPick({
          kind: 'end',
          purpose: 'add-end',
          initial: addEndInitial(store.periods, slot, pickLimit),
          other: slot,
        });
      } else if (pick.purpose === 'add-end' && pick.other) {
        const before = new Set(store.periods.map(p => p.id));
        void afterChange(addExcusedPeriod(pick.other, slot), next =>
          next.periods.filter(p => !before.has(p.id)).map(p => p.id),
        );
      } else if (pick.purpose === 'edit' && pick.id) {
        const p = store.periods.find(x => x.id === pick.id);
        if (!p) return;
        void afterChange(
          editExcusedPeriod(p.id, pick.kind === 'start' ? { from: slot, to: p.to } : { from: p.from, to: slot }),
          () => [p.id],
        );
      }
    },
    [slotPick, store, pickLimit, endAt, afterChange],
  );

  const periodAt = useCallback(
    (date: string, prayer: JournalPrayer) =>
      store.enabled ? livePeriods(store.periods).find(p => covers(p, { date, prayer })) ?? null : null,
    [store],
  );
  const pickEnd = useCallback(
    () => setSlotPick({ kind: 'end', purpose: 'off', initial: pickLimit, other: openPeriod?.from ?? null }),
    [pickLimit, openPeriod],
  );
  const startEarlier = useCallback(
    () => setSlotPick({ kind: 'start', purpose: 'on', initial: pickLimit, other: null }),
    [pickLimit],
  );
  // A period already reaching the current prayer (ended later on another
  // device, say): the picker says which, rather than a switch that
  // silently does nothing.
  const startNow = useCallback(() => {
    if (nowSlot && !slotConflict(store.periods, { kind: 'start', purpose: 'on', other: null }, nowSlot)) {
      void switchExcusedOn(nowSlot);
    } else startEarlier();
  }, [nowSlot, store, startEarlier]);
  const endNow = useCallback(() => (nowSlot ? endAt(nowSlot) : pickEnd()), [nowSlot, endAt, pickEnd]);
  const addPast = useCallback(
    () => setSlotPick({ kind: 'start', purpose: 'add-start', initial: pickLimit, other: null }),
    [pickLimit],
  );
  const openPeriodSheet = useCallback((id: string, at: Slot | null) => setEditingPeriod({ id, at }), []);
  /**
   * With a period after this prayer (the open one, or a past one): a past
   * period starting here, whose end is asked next and may not reach it.
   * Otherwise: the start picker, on this prayer, for a period that runs on.
   */
  const startAt = useCallback(
    (slot: Slot) => {
      const later = livePeriods(store.periods).some(p => compareSlots(p.from, slot) > 0);
      setSlotPick({ kind: 'start', purpose: later ? 'add-start' : 'on', initial: slot, other: null });
    },
    [store],
  );

  const editing = editingPeriod ? store.periods.find(x => x.id === editingPeriod.id) ?? null : null;
  const asked = scopeAsk ? store.periods.find(x => x.id === scopeAsk && !x.deleted) ?? null : null;
  const label = t as never;

  const sheets = (
    <>
      {slotPick ? (
        <ExcusedSlotPicker
          visible
          kind={slotPick.kind}
          initial={slotPick.initial}
          current={pickLimit}
          other={slotPick.other}
          onPick={onPickSlot}
          onClose={() => setSlotPick(null)}
          overlap={s => slotConflict(store.periods, slotPick, s)}
        />
      ) : null}
      {editingPeriod && editing
        ? (() => {
            const p = editing;
            // Opened from a prayer inside it: end it there, after that prayer or before it.
            const at = editingPeriod.at;
            const ends = at ? endChoicesAt(p, at, pickLimit) : { after: null, before: null };
            const atName = at ? t(`prayer.${at.prayer}`) : '';
            const endHere = (to: Slot) => {
              // Still on: ended as "End" ends it (every open period, its fasts then offered).
              if (p.to == null) endAt(to);
              else void afterChange(editExcusedPeriod(p.id, { from: p.from, to }), () => [p.id]);
            };
            return (
              <RamadanChoiceSheet
                question={{
                  title: periodLabel(p, label, i18n.language),
                  body: [
                    ends.after
                      ? t('excused.endAfterHint', { prayer: atName, defaultValue: 'After: {{prayer}} counts as excused.' })
                      : null,
                    ends.before
                      ? t('excused.endBeforeHint', { prayer: atName, defaultValue: 'Before: {{prayer}} is to be logged.' })
                      : null,
                  ]
                    .filter(Boolean)
                    .join('\n'),
                  answers: [
                    ...(ends.after
                      ? [{ id: 'endAfter', label: t('excused.endAfter', { prayer: atName, defaultValue: 'End after {{prayer}}' }) }]
                      : []),
                    ...(ends.before
                      ? [{ id: 'endBefore', label: t('excused.endBefore', { prayer: atName, defaultValue: 'End before {{prayer}}' }) }]
                      : []),
                    // Still on: it may have ended at an earlier prayer than the one tapped.
                    ...(p.to == null ? [{ id: 'endEarlier', label: t('excused.endedEarlier', 'Ended earlier…') }] : []),
                    { id: 'start', label: t('excused.changeStart', 'Change the start') },
                    ...(p.to ? [{ id: 'end', label: t('excused.changeEnd', 'Change the end') }] : []),
                    // In Ramadan: what it excuses there, to change.
                    ...(periodInRamadan(p, ramadanOpts, today)
                      ? [
                          {
                            id: 'scope',
                            label: t('excused.scopeChange', {
                              scope: scopeLabel(p.scope ?? 'both', label),
                              defaultValue: 'Excuses: {{scope}}',
                            }),
                          },
                        ]
                      : []),
                    { id: 'remove', label: t('excused.remove', 'Remove') },
                  ],
                }}
                onAnswer={id => {
                  setEditingPeriod(null);
                  if (id === 'endAfter' && ends.after) endHere(ends.after);
                  else if (id === 'endBefore' && ends.before) endHere(ends.before);
                  else if (id === 'endEarlier')
                    setSlotPick({ kind: 'end', purpose: 'off', initial: pickLimit, other: p.from });
                  else if (id === 'scope') setScopeAsk(p.id);
                  else if (id === 'remove') void afterChange(removeExcusedPeriod(p.id), () => []);
                  else if (id === 'start')
                    setSlotPick({ kind: 'start', purpose: 'edit', id: p.id, initial: p.from, other: p.to });
                  else if (p.to) setSlotPick({ kind: 'end', purpose: 'edit', id: p.id, initial: p.to, other: p.from });
                }}
                onCancel={() => setEditingPeriod(null)}
              />
            );
          })()
        : null}
      {asked ? (
        <RamadanChoiceSheet<ExcusedScope>
          question={{
            title: t('excused.scopeTitle', 'What does it excuse in Ramadan?'),
            body: `${periodLabel(asked, label, i18n.language)}\n${t(
              'excused.scopeBody',
              'Some reasons excuse the prayer and the fast, some only one of them. Only what it excuses is kept, never why.',
            )}`,
            answers: (['both', 'prayer', 'fast'] as const).map(id => ({ id, label: scopeLabel(id, label) })),
          }}
          onAnswer={scope => answerScope(asked.id, scope)}
          onCancel={() => answerScope(asked.id, null)}
        />
      ) : null}
      <ExcusedFastsSheet
        days={offeredFasts}
        onAdd={dates => {
          setOfferedFasts(null);
          void addExcusedFasts(dates);
        }}
        onClose={() => setOfferedFasts(null)}
      />
    </>
  );

  return {
    openPeriod,
    periodAt,
    startNow,
    startEarlier,
    endNow,
    endEarlier: pickEnd,
    addPast,
    openPeriodSheet,
    startAt,
    sheets,
  };
}
