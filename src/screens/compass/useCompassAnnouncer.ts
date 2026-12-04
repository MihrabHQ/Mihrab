import { useCallback, useEffect, useRef } from 'react';
import { AccessibilityInfo } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { CompassMode, SignalQuality } from './useCompassSensor';
import { turnText, type QiblaTurn } from './turnGuide';

/**
 * Debounced screen-reader announcements for the turn and for signal
 * quality changes. Only fires when:
 *   • Mode is 'live' (we have actual sensor readings).
 *   • A screen reader is active.
 *   • The turn has changed side, been reached ("Facing the Qibla") or
 *     shifted ≥5° since the last announcement, OR signal quality has
 *     crossed a category boundary.
 *
 * It says what the line under the dial says — "Turn right 32°" — where it
 * used to say "Rotate 328 degrees", a clockwise figure with no direction
 * that was the long way round for half the compass (issue #146).
 */
export function useCompassAnnouncer(args: {
  mode: CompassMode;
  turn: QiblaTurn;
  signalQuality: SignalQuality;
}): void {
  const { mode, turn, signalQuality } = args;
  const { t } = useTranslation();
  const lastAnnouncedTurnRef = useRef<QiblaTurn | null>(null);
  const lastAnnouncedQualityRef = useRef<SignalQuality | null>(null);

  const announceTurn = useCallback(
    (next: QiblaTurn) => {
      const last = lastAnnouncedTurnRef.current;
      const changed =
        last === null ||
        last.kind !== next.kind ||
        (last.kind !== 'facing' &&
          next.kind !== 'facing' &&
          Math.abs(next.deg - last.deg) >= 5);
      if (!changed) return;
      lastAnnouncedTurnRef.current = next;
      AccessibilityInfo.announceForAccessibility(turnText(t, next));
    },
    [t],
  );

  const announceQuality = useCallback(
    (quality: SignalQuality) => {
      if (quality !== lastAnnouncedQualityRef.current) {
        lastAnnouncedQualityRef.current = quality;
        if (
          quality === 'good' ||
          quality === 'weak' ||
          quality === 'very_weak'
        ) {
          AccessibilityInfo.announceForAccessibility(
            t(`compass.a11ySignal_${quality}`),
          );
        }
      }
    },
    [t],
  );

  useEffect(() => {
    if (mode !== 'live') return;
    AccessibilityInfo.isScreenReaderEnabled()
      .then(enabled => {
        if (enabled) announceTurn(turn);
      })
      .catch(() => {});
  }, [mode, turn, announceTurn]);

  useEffect(() => {
    if (mode !== 'live') return;
    AccessibilityInfo.isScreenReaderEnabled()
      .then(enabled => {
        if (enabled) announceQuality(signalQuality);
      })
      .catch(() => {});
  }, [mode, signalQuality, announceQuality]);
}
