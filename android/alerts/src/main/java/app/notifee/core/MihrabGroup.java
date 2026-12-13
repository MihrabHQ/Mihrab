package app.notifee.core;

import android.app.Notification;
import android.content.Context;
import android.os.Build;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.graphics.drawable.IconCompat;
import app.notifee.core.model.NotificationAndroidModel;

/**
 * MIHRAB'S NOTIFICATIONS AS ONE GROUP, WHOSE TAP IS THE NEWEST ONE'S (Mihrab #160).
 *
 * <p>Android bundles an app's notifications once there are two (fewer on recent versions, and
 * EMUI does the same), and the bundle it makes for an app that groups nothing has the app's
 * plain launch as its tap: a tap on the collapsed bundle — on the hadith of the day showing at
 * its top — opened the app wherever it had been left, and the notification's own destination
 * was never read. "Tapping notifications does not open the relevant section."
 *
 * <p>So the app groups its notifications itself, and the group's summary carries the tap of the
 * newest one: the one the collapsed group shows first. Posted again with each notification, so
 * it always leads where the top of the group does. The others are reached as in any app, by
 * opening the group. Android removes the summary itself when the last of the group goes.
 *
 * <p>Not grouped: what is ongoing or a foreground service (a download's progress, a playing
 * adhan's own controls), and what the app has put in a group of its own.
 */
final class MihrabGroup {
  static final String KEY = "mihrab.notifications";
  private static final String SUMMARY_TAG = "mihrab.notifications.summary";
  private static final int SUMMARY_ID = 0x4d494852; // "MIHR"

  private MihrabGroup() {}

  static boolean joins(NotificationAndroidModel android) {
    return Build.VERSION.SDK_INT >= Build.VERSION_CODES.N
        && android.getGroup() == null
        && !android.getGroupSummary()
        && !android.getOngoing()
        && !android.getAsForegroundService();
  }

  /** The group's summary, leading where [newest] does. */
  static void summarise(Context context, Notification newest) {
    try {
      NotificationCompat.Builder summary =
          new NotificationCompat.Builder(context, channelOf(newest))
              .setGroup(KEY)
              .setGroupSummary(true)
              // the children sound; the summary never does
              .setGroupAlertBehavior(NotificationCompat.GROUP_ALERT_CHILDREN)
              .setSilent(true)
              // NOT auto-cancel: a summary that goes takes its whole group with it,
              // and a tap on the top reminder cleared every other one.
              .setAutoCancel(false)
              .setContentIntent(newest.contentIntent)
              .setVisibility(newest.visibility)
              .setColor(newest.color)
              .setShowWhen(true)
              .setWhen(newest.when);
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M && newest.getSmallIcon() != null) {
        summary.setSmallIcon(IconCompat.createFromIcon(context, newest.getSmallIcon()));
      } else {
        summary.setSmallIcon(newest.icon);
      }
      NotificationManagerCompat.from(context).notify(SUMMARY_TAG, SUMMARY_ID, summary.build());
    } catch (Throwable ignored) {
      // Without a summary Android bundles as it did before: the notification itself is up.
    }
  }

  private static String channelOf(Notification n) {
    return Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && n.getChannelId() != null
        ? n.getChannelId()
        : "default";
  }
}
