import notifee, {
  EventType,
  type Event,
  type Notification,
} from '../native/Alerts';
import { noted } from '../utils/quiet';
import { Platform } from 'react-native';
import i18n from '../i18n';
import { loadSettings, saveSettings } from '../settings/storage';
import { AdhanPlayer } from '../native/AdhanPlayer';
import { syncCustomAdhan } from '../native/CustomAdhan';
import {
  ADHAN_CONTROLS_CATEGORY_ID,
  ADHAN_CONTROLS_NOLOG_CATEGORY_ID,
  ADHAN_ACTION_STOP,
  ADHAN_ACTION_DISABLE,
  ADHAN_ACTION_SNOOZE,
  ADHAN_ACTION_SKIP,
  PRE_REMINDER_SKIP_CATEGORY_ID,
} from './adhanActionIds';
import { skipAdhanOnce } from './adhanMute';
import { keepsAdhan } from './keepAdhan';
import {
  parseSnoozeMinutes,
  snoozePrayerNotification,
} from './notificationActions';
import {
  SNOOZE_DEFAULT_MIN,
  isLastChanceChoice,
} from './prayerAlertActions';
import { handleEndOfDayLogEvent } from './endOfDayLog';
import { handleRamadanAlertEvent, handleRamadanAskDelivered } from './ramadanAlerts';
import { JOURNAL_LOG_ACTION_ID, handlePrayerLogEvent } from './prayerLogAction';
import { syncWidgetLogQueue } from '../widget/syncWidgetLogQueue';
import { syncWidgetTasbihQueue } from '../widget/syncWidgetTasbihQueue';
import { republishWidgetPayload } from '../widget/republishWidgetPayload';
import { applyReaderLanguage } from '../i18n/readerLanguage';
import { anyRowSetToAdhan, withoutAdhan } from '../settings/adhanVoice';
import { topUpAlertsIfLow } from './alertCoverage';

// Re-exported for back-compat with existing importers.
export {
  ADHAN_CONTROLS_CATEGORY_ID,
  ADHAN_CONTROLS_NOLOG_CATEGORY_ID,
  ADHAN_ACTION_STOP,
  ADHAN_ACTION_DISABLE,
};

function isAdhanPrayerNotification(notification?: Notification): boolean {
  const data = notification?.data ?? {};
  return data.kind === 'prayer_time' && data.usesAdhan === '1';
}

async function disableAdhanAndClose(notificationId?: string) {
  if (notificationId) {
    await notifee.cancelNotification(notificationId);
  }
  const settings = await loadSettings();
  // No adhan chosen, and no prayer left set to Adhan: a row still asking
  // for it would go on playing it (settings/adhanVoice.ts).
  if (settings.notificationSound !== 'default' || anyRowSetToAdhan(settings.prayerAlertModes)) {
    await saveSettings({ ...settings, ...withoutAdhan(settings.prayerAlertModes) });
  }
}

async function handleAdhanAction(event: Event, foreground: boolean) {
  const { type, detail } = event;
  const notification = detail.notification;

  // "Skip adhan" on the reminder before a prayer (issue #152). The reminder
  // goes once pressed: it has said what it came to say, and its button has
  // been answered.
  if (
    type === EventType.ACTION_PRESS &&
    detail.pressAction?.id === ADHAN_ACTION_SKIP
  ) {
    const data = notification?.data ?? {};
    await skipAdhanOnce(Number(data.prayerAt), String(data.prayer ?? ''));
    if (notification?.id) {
      await notifee.cancelNotification(notification.id).catch(noted('notifications/adhanSafetyControls'));
    }
    return;
  }

  // Snooze works for ANY prayer alert (adhan or plain), so it's handled before
  // the adhan-only guard below. Read the minutes from the action's text input
  // (Android RemoteInput / iOS text-input action); clamp + default inside.
  if (
    type === EventType.ACTION_PRESS &&
    detail.pressAction?.id === ADHAN_ACTION_SNOOZE
  ) {
    // "Last chance to pray X" arrives as its own label, not as minutes.
    const prayerKey = String(notification?.data?.prayer ?? '');
    const lastChance = isLastChanceChoice(detail.input, prayerKey);
    const minutes = lastChance ? SNOOZE_DEFAULT_MIN : parseSnoozeMinutes(detail.input);
    const keep = keepsAdhan(notification);
    if (!keep) void AdhanPlayer.stop();
    // Dismissed only once the re-fire is placed: a snooze refused because
    // the prayer is almost over must not also remove the alert.
    const scheduled = await snoozePrayerNotification(notification, minutes, {
      lastChance,
    });
    // "Keep the adhan playing": the alert, whose sound the adhan is, is left
    // as it is (keepAdhan.ts). Otherwise it goes as it always did.
    if (scheduled && notification?.id && !keep) {
      await notifee.cancelNotification(notification.id).catch(noted('notifications/adhanSafetyControls'));
    }
    return;
  }

  if (!isAdhanPrayerNotification(notification)) {
    return;
  }

  // iOS only: play the FULL adhan when the user taps the notification (which
  // foregrounds the app) or when it's delivered while the app is already open.
  // iOS caps the notification's own sound at 30s, so this is how the complete
  // adhan plays. Foreground-only (no background audio) keeps it App Store-safe.
  if (
    foreground &&
    Platform.OS === 'ios' &&
    (type === EventType.PRESS || type === EventType.DELIVERED)
  ) {
    const soundId = notification?.data?.adhanSound;
    if (typeof soundId === 'string' && soundId !== 'default') {
      if (soundId === 'custom') {
        // The user's own recording is not a bundle resource, so it plays by
        // path — and the full-length original, not the 29s clip the
        // notification itself was limited to.
        void syncCustomAdhan().then(imported => {
          if (imported?.path) void AdhanPlayer.playPath(imported.path);
        });
      } else {
        void AdhanPlayer.play(soundId);
      }
    }
    return;
  }

  if (type === EventType.DISMISSED) {
    // Stop the in-app adhan + clear the banner; don't disable the preference.
    void AdhanPlayer.stop();
    if (notification?.id) {
      await notifee.cancelNotification(notification.id);
    }
    return;
  }
  if (type !== EventType.ACTION_PRESS) {
    return;
  }
  const pressId = detail.pressAction?.id;
  if (pressId === ADHAN_ACTION_STOP) {
    void AdhanPlayer.stop();
    if (notification?.id) {
      await notifee.cancelNotification(notification.id);
    }
    return;
  }
  if (pressId === ADHAN_ACTION_DISABLE) {
    void AdhanPlayer.stop();
    await disableAdhanAndClose(notification?.id);
  }
}

/** Test seam: the handler behind the alert's Stop, Snooze and the rest. */
export const _handleAdhanActionForTests = handleAdhanAction;

let registered = false;

export function registerAdhanSafetyControls() {
  if (registered) {
    return;
  }
  registered = true;

  if (Platform.OS === 'ios') {
    // Stop and Snooze, with and without "Log prayer" (T16): an excused
    // prayer's alert names the second.
    const stopAction = {
      id: ADHAN_ACTION_STOP,
      title: i18n.t('alertCopy.adhanStopAction'),
      foreground: false,
    };
    const snoozeAction = {
      // Text-input action: iOS shows an inline field so the user can type
      // any number of minutes (there are no quick chips on iOS).
      id: ADHAN_ACTION_SNOOZE,
      title: i18n.t('alertCopy.snoozeAction', 'Snooze'),
      foreground: false,
      input: {
        buttonText: i18n.t('alertCopy.snoozeAction', 'Snooze'),
        placeholderText: i18n.t('alertCopy.snoozeMinutes', 'Minutes'),
      },
    };
    void notifee.setNotificationCategories([
      {
        id: ADHAN_CONTROLS_CATEGORY_ID,
        // Only the Stop action remains in the iOS category — the
        // Disable action was removed in v2.0.15 to keep the
        // notification simple. The disable-until-next-prayer
        // affordance lives in Settings instead, where it belongs.
        actions: [
          stopAction,
          snoozeAction,
          {
            // Same button Android has. The id is bare — a category's actions
            // are declared once for every notification that uses it, so the
            // prayer cannot be encoded here and is read from the payload
            // instead (see prayerForPress). `foreground: false` because the
            // whole point is to record it without opening the app.
            id: JOURNAL_LOG_ACTION_ID,
            title: i18n.t('journal.logActionTitle', 'Log prayer'),
            foreground: false,
          },
        ],
      },
      {
        id: ADHAN_CONTROLS_NOLOG_CATEGORY_ID,
        actions: [stopAction, snoozeAction],
      },
      {
        // The reminder before a prayer that will play the adhan (issue #152).
        id: PRE_REMINDER_SKIP_CATEGORY_ID,
        actions: [
          {
            id: ADHAN_ACTION_SKIP,
            title: i18n.t('alertCopy.skipAdhanAction', 'Skip adhan'),
            foreground: false,
          },
        ],
      },
    ]);
  }

  // notifee allows ONE background handler per app, so every feature that
  // needs to act on a notification press has to be dispatched from here.
  // The two journal actions must work with the app closed — that is the
  // entire point of a button on a notification — so they are answered first
  // and short-circuit when they own the event.
  //
  // Both handlers are registered on the FOREGROUND path as well. A press
  // that arrives while the app is open would otherwise fall through to the
  // adhan handler and be dropped, which is how "Log prayer" came to do
  // nothing but flash a row: the only code listening for it lived in the
  // Log screen, and the Log screen is not what you are looking at when you
  // press a button on a notification.
  const handleJournalActions = async (event: Event): Promise<boolean> =>
    (await handleEndOfDayLogEvent(event)) ||
    (await handleRamadanAlertEvent(event)) ||
    // A question notice delivered after the announcement says what it was (D18).
    (await handleRamadanAskDelivered(event)) ||
    (await handlePrayerLogEvent(event));

  notifee.onForegroundEvent(event => {
    void handleJournalActions(event).then(handled => {
      if (!handled) void handleAdhanAction(event, true);
    });
  });

  notifee.onBackgroundEvent(async event => {
    // Any notification interaction already has the JS runtime up, headless,
    // so draining the widget queues here is free — and it means they empty
    // for someone who answers prayer notifications for days without ever
    // opening the app. Deliberately not awaited before the handlers below:
    // the press the user just made comes first.
    //
    // BOTH queues. Only the log one was drained here, so a bead counted on
    // the Tasbih widget had exactly one way home — the app being opened —
    // and the entries expire after fourteen days. Someone who counts on the
    // widget and reads their prayer notifications, which is the whole point
    // of having both, could lose a fortnight of dhikr without ever seeing an
    // error, because the widget kept projecting the queue and looked right
    // the entire time.
    void syncWidgetLogQueue();
    void syncWidgetTasbihQueue();
    // Republish afterwards: the drains change what the widgets should say,
    // and out here there is no screen mounted to notice.
    void republishWidgetPayload('queue-drain');
    // The press is read in the reader's language: a snooze choice is
    // known by its label, and this process may not have spoken it yet
    // (readerLanguage.ts). The republish above sets it too, but is not
    // awaited, and the label was read before it got there.
    await applyReaderLanguage().catch(noted('notifications/adhanSafetyControls'));
    if (await handleJournalActions(event)) return;
    // A tap on the notification itself, with the app alive in the
    // background: its destination (`notificationRoute`), which only the
    // foreground listener used to read. Asked for here, not at the top:
    // a closed app's headless task has no navigation to load.
    if (event.type === EventType.PRESS) {
      const { routePressedInBackground } =
        require('../navigation/linking') as typeof import('../navigation/linking');
      await routePressedInBackground(event.detail.notification).catch(noted('notifications/adhanSafetyControls'));
    }
    await handleAdhanAction(event, false);
    // Last, and awaited — the task ends when this returns: an alert shown
    // with little of its schedule left has the next days written
    // (alertCoverage.ts). After the language, which the alerts are written in.
    await topUpAlertsIfLow(event);
  });
}
