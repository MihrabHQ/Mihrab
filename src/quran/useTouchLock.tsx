import type { TFunction } from 'i18next';
import type { ReadingLock } from './useVolumeKeyPaging';
import { useState, useRef, useCallback, useEffect, useMemo } from 'react';
import AsyncStorage from '../storage/appStorage';
import { setQuranPrefs } from './quranState';

/** The first time the lock goes on, its note stays long enough to read. */
const LOCK_EXPLAIN_MS = 6000;

/** How long the "touch is locked" note stays after a touch. */
const LOCK_HINT_MS = 2200;

/** Written once the first-lock note has been shown (#75). */
export const LOCK_EXPLAINED_KEY = 'mihrab.quran.touchLockExplained.v1';

/** A page locked against touches: the lock, and the word that explains it. */
export function useTouchLock({
  locked,
  pageBg,
  t,
  wordsLive,
  lock,
}: {
  locked: boolean;
  pageBg: string;
  t: TFunction<'translation', undefined>;
  wordsLive: boolean;
  lock: ReadingLock;
}) {
  // Left as written, as the screen it was part of is (babel.reactCompiler.js).
  'use no memo';
  const [lockHint, setLockHint] = useState<'touch' | 'explain' | null>(null);
  const lockHintTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const showLockHint = useCallback((kind: 'touch' | 'explain' = 'touch') => {
    if (lockHintTimer.current) clearTimeout(lockHintTimer.current);
    setLockHint(kind);
    lockHintTimer.current = setTimeout(
      () => setLockHint(null),
      kind === 'explain' ? LOCK_EXPLAIN_MS : LOCK_HINT_MS,
    );
  }, []);
  useEffect(
    () => () => {
      if (lockHintTimer.current) clearTimeout(lockHintTimer.current);
    },
    [],
  );
  // The first lock explains itself (#75): what the page no longer answers,
  // and that the words still do. Once per device; after that a touch on
  // the locked page gets the short note.
  useEffect(() => {
    if (!locked) return undefined;
    let live = true;
    AsyncStorage.getItem(LOCK_EXPLAINED_KEY)
      .then(seen => {
        if (!live || seen === '1') return;
        AsyncStorage.setItem(LOCK_EXPLAINED_KEY, '1').catch(() => undefined);
        showLockHint('explain');
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [locked, showLockHint]);
  const setLock = useCallback((next: boolean) => setQuranPrefs({ touchLock: next }), []);
  const lockBadge = useMemo(
    () =>
      locked
        ? {
            onUnlock: () => setLock(false),
            onHint: () => showLockHint('touch'),
            ground: String(pageBg),
          }
        : null,
    [locked, setLock, showLockHint, pageBg],
  );
  const lockHintText = (() => {
    const unlock = t('quran.touchLockUnlockHint', 'Hold the lock to unlock.');
    if (lockHint === 'explain') {
      return `${t(
        wordsLive ? 'quran.touchLockExplain' : 'quran.touchLockExplainFreeze',
        wordsLive
          ? 'The page is locked: it will not turn or scroll away under your hand, but a tap on a word still opens its āyah.'
          : 'The page is locked and answers nothing but a press and hold.',
      )} ${unlock}`;
    }
    return `${t(
      lock.buttonsTurn ? 'quran.touchLockedHintButtons' : 'quran.touchLockedHint',
      lock.buttonsTurn
        ? 'The page is locked: the volume buttons turn it.'
        : 'The page is locked.',
    )} ${unlock}`;
  })();
  return { lockHint, showLockHint, setLock, lockBadge, lockHintText };
}
