/**
 * The jamʿ offer's ten seconds (`jam.ts`): shown, then gone on its own —
 * or at once when it is taken, when the first prayer is un-logged, or
 * when the screen goes away.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { JAM_OFFER_MS, type JamOffer } from './jam';

export function useJamOffer(): {
  offer: JamOffer | null;
  /** Show this offer for ten seconds (replacing any other), or clear with null. */
  show: (next: JamOffer | null) => void;
} {
  const [offer, setOffer] = useState<JamOffer | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const show = useCallback((next: JamOffer | null) => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    setOffer(next);
    if (next) timer.current = setTimeout(() => setOffer(null), JAM_OFFER_MS);
  }, []);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );
  return { offer, show };
}
