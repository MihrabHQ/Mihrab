/**
 * While duas are read one at a time and this page is the one on show: the
 * arrow keys step, as the page runs, and the screen stays on. The screen is
 * let go `IDLE_MS` after the last step or count, so a phone put down is not
 * kept awake until its battery is flat.
 */
import { NavigationContext } from '@react-navigation/native';
import { useContext, useEffect, useState } from 'react';
import { useLayoutRtl } from '../../i18n/useLayoutRtl';
import { useKeepAwake } from '../../quran/keepAwakeLock';
import { useKeyPaging } from '../../quran/useKeyPaging';

const IDLE_MS = 5 * 60 * 1000;

/** A tab stays mounted under the others, and a page under the one pushed over it. */
function useOnShow(): boolean {
  const navigation = useContext(NavigationContext);
  const [on, setOn] = useState(() => navigation?.isFocused() ?? true);
  useEffect(() => {
    if (!navigation) return undefined;
    setOn(navigation.isFocused());
    const subs = [navigation.addListener('focus', () => setOn(true)), navigation.addListener('blur', () => setOn(false))];
    return () => subs.forEach(off => off());
  }, [navigation]);
  return on;
}

type Reading = {
  on: boolean;
  /** Changes with every step and every count. */
  beat: string;
  onNext: () => void;
  onBack: () => void;
};

export function useDuaReading({ on, beat, onNext, onBack }: Reading): void {
  const reading = useOnShow() && on;
  const [awake, setAwake] = useState(false);
  useEffect(() => {
    if (!reading) {
      setAwake(false);
      return undefined;
    }
    setAwake(true);
    const idle = setTimeout(() => setAwake(false), IDLE_MS);
    return () => clearTimeout(idle);
  }, [reading, beat]);
  useKeepAwake(awake);
  // The keys are the mushaf's, whose "forward" is the left arrow: that way is on in Arabic and back in English.
  const rtl = useLayoutRtl();
  useKeyPaging(rtl ? onNext : onBack, rtl ? onBack : onNext, reading);
}
