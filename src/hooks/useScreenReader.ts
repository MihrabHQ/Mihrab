import { useEffect, useState } from 'react';
import { AccessibilityInfo, Platform } from 'react-native';

/**
 * Does a screen reader have the screen? A page in a browser is not told, and
 * react-native-web answers yes to everybody: there the card folds, into a
 * button that says what it holds.
 */
export function useScreenReader(): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    if (Platform.OS === 'web') return undefined;
    let live = true;
    void AccessibilityInfo.isScreenReaderEnabled().then(v => {
      if (live) setOn(v);
    });
    const sub = AccessibilityInfo.addEventListener('screenReaderChanged', setOn);
    return () => {
      live = false;
      sub.remove();
    };
  }, []);
  return on;
}
