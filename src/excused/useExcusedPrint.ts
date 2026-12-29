/**
 * A fingerprint of the live excused periods, for the schedules Today
 * writes (docs/ramadan-excused-plan.md §4.6, T13): the end-of-day prompt
 * and the prayer alerts (the Mālikī second-time alerts take excused
 * prayers as answered) are rewritten when a period is switched on, off or
 * edited — from the Log, or by a sync round.
 *
 * A string, so a screen holding it re-renders only when the periods change,
 * not on every prayer logged (React keeps an equal state).
 */
import { noted } from '../utils/quiet';
import { useEffect, useState } from 'react';
import { loadPractice, subscribePractice } from '../practice/practiceStore';
import { livePeriods, type ExcusedStore } from './excused';

export function excusedPrint(store: ExcusedStore): string {
  if (!store.enabled) return '';
  // The alert pause changes what is scheduled as much as a period does.
  return (store.pauseAlerts ? 'paused|' : '') + livePeriods(store.periods)
    .map(p => `${p.id}:${p.from.date}${p.from.prayer}-${p.to ? `${p.to.date}${p.to.prayer}` : 'on'}:${p.scope ?? ''}`)
    .join(',');
}

export function useExcusedPrint(): string {
  const [print, setPrint] = useState('');
  useEffect(() => {
    let live = true;
    const read = () => {
      void loadPractice()
        .then(d => {
          if (live) setPrint(excusedPrint(d.excused));
        })
        .catch(noted('excused/useExcusedPrint'));
    };
    read();
    const off = subscribePractice(read);
    return () => {
      live = false;
      off();
    };
  }, []);
  return print;
}
