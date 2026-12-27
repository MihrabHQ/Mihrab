import type { JournalPrayer } from '../../journal/journal';
import { useCallback, useRef, useMemo, useEffect } from 'react';
import { dateFromKey, PRAYERS } from './logScreenParts';
import { dayKey } from '../../practice/practiceStore';
import { Animated, PanResponder } from 'react-native';
import { useLayoutRtl } from '../../i18n/useLayoutRtl';
import { useMinimalUi } from '../../navigation/tabBarInset';
import { dragTranslation, swipeDayDelta } from '../../journal/daySwipe';
import notifee, { EventType } from '../../native/Alerts';
import { JOURNAL_LOG_ACTION_ID } from '../../notifications/prayerNotifications';

/** The Log's day turned by a swipe. */
export function useDaySwipe({
  setSelected,
  today,
  canGoForward,
  setActionTargetPrayer,
}: {
  setSelected: React.Dispatch<React.SetStateAction<string>>;
  today: string;
  canGoForward: boolean;
  setActionTargetPrayer: React.Dispatch<React.SetStateAction<JournalPrayer | null>>;
}) {
  const stepDay = useCallback(
    (delta: number) => {
      setSelected(cur => {
        const d = dateFromKey(cur);
        d.setDate(d.getDate() + delta);
        const next = dayKey(d);
        return next > today ? cur : next;
      });
    },
    [today, setSelected],
  );

  /**
   * ── The day panel is a page you can throw sideways ──────────────────
   *
   * The arrows are precise and slow: reaching last month is thirty taps,
   * and the graph above already shows the square you want. Dragging the
   * panel is how anyone expects to move between days, and both remain —
   * the arrows for one day at a time, the drag for the habit.
   *
   * PanResponder rather than a paged ScrollView because this lives INSIDE
   * a vertical ScrollView: the responder only claims the gesture once it
   * is decisively horizontal, so scrolling the page still works with a
   * finger anywhere on the panel, including on top of it.
   *
   * The decision itself is `swipeDayDelta`, kept out of here and unit
   * tested — a gesture cannot be tested in Jest, an intent can.
   */
  const panX = useRef(new Animated.Value(0)).current;
  const panWidth = useRef(0);
  const canGoForwardRef = useRef(false);
  canGoForwardRef.current = canGoForward;
  /**
   * Which way a swipe runs — from the app's language, NOT `I18nManager`.
   *
   * The app mirrors itself with a Yoga `direction` rather than `forceRTL`,
   * so `I18nManager.isRTL` follows the phone, not the app: an English phone
   * with the app in Arabic reported `false` while the arrows either side of
   * the date were mirrored. The gesture then ran opposite to the buttons
   * doing the same job six points away. See `useLayoutRtl`.
   *
   * Held in a ref because the pan responder must NOT be rebuilt when the
   * language changes mid-gesture, and read at gesture time so a language
   * switch still takes effect on the next swipe.
   */
  const rtlLayout = useLayoutRtl();
  const rtlRef = useRef(rtlLayout);
  rtlRef.current = rtlLayout;
  const settle = useCallback(
    (delta: -1 | 0 | 1) => {
      if (delta === 0) {
        Animated.spring(panX, {
          toValue: 0,
          useNativeDriver: true,
          bounciness: 0,
          speed: 18,
        }).start();
        return;
      }
      // Out, swap the day, then in from the other side: the day being
      // replaced leaves the way the finger sent it, which is what makes it
      // read as a page rather than a redraw.
      const width = panWidth.current || 320;
      const rtl = rtlRef.current;
      const outward = (delta === -1 ? 1 : -1) * (rtl ? -1 : 1) * width;
      Animated.timing(panX, {
        toValue: outward,
        duration: 120,
        useNativeDriver: true,
      }).start(() => {
        stepDay(delta);
        panX.setValue(-outward);
        Animated.spring(panX, {
          toValue: 0,
          useNativeDriver: true,
          bounciness: 0,
          speed: 18,
        }).start();
      });
    },
    [panX, stepDay],
  );

  // As the navigator reads it (tabBarInset.ts): where the swipe is off
  // — the Mac, beside a vertical bar — the days keep their own.
  const minimalUi = useMinimalUi();
  const minimalRef = useRef(minimalUi);
  minimalRef.current = minimalUi;
  const panResponder = useMemo(
    () =>
      PanResponder.create({
        // Never on touch-down: a tap on a status chip must reach the chip.
        onStartShouldSetPanResponder: () => false,
        // Under Minimal a sideways drag turns the TAB (MinimalSwipe), so
        // the card does not take it; the chevrons still step the days.
        onMoveShouldSetPanResponder: (_e, g) =>
          !minimalRef.current && Math.abs(g.dx) > 14 && Math.abs(g.dx) > Math.abs(g.dy) * 1.6,
        onPanResponderMove: (_e, g) => {
          panX.setValue(
            dragTranslation({
              dx: g.dx,
              canGoForward: canGoForwardRef.current,
              rtl: rtlRef.current,
            }),
          );
        },
        onPanResponderTerminationRequest: () => false,
        onPanResponderRelease: (_e, g) => {
          settle(
            swipeDayDelta({
              dx: g.dx,
              vx: g.vx,
              width: panWidth.current || 320,
              canGoForward: canGoForwardRef.current,
              rtl: rtlRef.current,
            }),
          );
        },
        onPanResponderTerminate: () => settle(0),
      }),
    [panX, settle],
  );

  /**
   * A press on the notification's "Log prayer" writes the entry itself —
   * `prayerLogAction` owns that, and it works with the app closed, which is
   * the only way a button on a notification is any use. This handler is the
   * cosmetic half: if the Log happens to be open, jump to the day it landed
   * on and flash the row, so the record visibly gains what was just claimed
   * rather than changing behind the user's back.
   */
  useEffect(() => {
    const sub = notifee.onForegroundEvent(({ type, detail }) => {
      if (type !== EventType.ACTION_PRESS) return;
      const id = detail.pressAction?.id ?? '';
      if (!id.startsWith(JOURNAL_LOG_ACTION_ID)) return;
      const data = detail.notification?.data as
        | Record<string, unknown>
        | undefined;
      const fromId = id.startsWith(`${JOURNAL_LOG_ACTION_ID}:`)
        ? id.slice(JOURNAL_LOG_ACTION_ID.length + 1)
        : null;
      const name = (fromId ?? data?.prayer) as JournalPrayer;
      if (!PRAYERS.includes(name)) return;
      // The day the ALERT was for, which after midnight is not today — the
      // write lands there, so the screen must follow it there.
      const date = data?.targetDate;
      setSelected(
        typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date)
          ? date
          : dayKey(),
      );
      setActionTargetPrayer(name);
      setTimeout(() => setActionTargetPrayer(null), 4000);
    });
    return sub;
  }, [setActionTargetPrayer, setSelected]);
  return { stepDay, panX, panWidth, panResponder };
}
