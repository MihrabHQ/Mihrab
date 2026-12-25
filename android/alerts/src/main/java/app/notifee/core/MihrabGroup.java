package app.notifee.core;

import android.app.Notification;
import android.app.NotificationManager;
import android.content.Context;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.service.notification.StatusBarNotification;
import java.util.Collections;
import java.util.Set;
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
 *
 * <p>THE SUMMARY IS NEVER A BLANK CARD (Mihrab #164). Android takes a summary away by itself only
 * when the person clears the group. When the APP clears the last notification in it — an alert
 * replaced, a stale one withdrawn, the adhan stopped from its full-screen alarm — the summary
 * stayed, and it had no title and no text: a card reading "Mihrab · 57 min ago" and nothing else
 * (reported on EMUI, which also shows a summary as a card of its own). So the summary says what
 * the newest notification says, and after every clear the app makes, {@link #tidy} takes it away
 * when nothing is left under it, or points it at the newest one that is.
 *
 * <p>AND IT LEAVES WITH THE LAST OF THEM. Nearly every alert clears itself on a timer
 * ({@code timeoutAfter}: a prayer's alert goes when the next prayer comes), and that is the
 * system's doing: no call of the app's runs, so no tidy does, and the summary was left over
 * nothing. That is the card in the report, 57 minutes after Maghrib. So the summary is given a
 * timer of its own, to just past the last moment any notification under it will still be there
 * ({@link #life}); the system takes it away then, with the app asleep or gone. While the app is
 * alive it also looks again each time one of them is due to go, so the summary's words move to
 * the newest that is left.
 */
public final class MihrabGroup {
  static final String KEY = "mihrab.notifications"; // OwnEngine.GROUP
  private static final String SUMMARY_TAG = "mihrab.notifications.summary";
  private static final int SUMMARY_ID = 0x4d494852; // "MIHR"
  /** The summary outlives its last notification by this much, so the two never race. */
  private static final long AFTER_LAST_MS = 2_000;
  /**
   * The summary's timer when a notification under it has none. Always set, never left off: a
   * summary posted again without a timer does not, on every Android, lose the one it had.
   */
  private static final long NO_END_MS = 30L * 24 * 60 * 60 * 1000;

  private MihrabGroup() {}

  static boolean joins(NotificationAndroidModel android) {
    return Build.VERSION.SDK_INT >= Build.VERSION_CODES.N
        && android.getGroup() == null
        && !android.getGroupSummary()
        && !android.getOngoing()
        && !android.getAsForegroundService();
  }

  /** When this notification clears itself, given when it was posted; never: Long.MAX_VALUE. */
  static long endOf(Notification n, long postedAt) {
    long after = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O ? n.getTimeoutAfter() : 0;
    return after > 0 ? postedAt + after : Long.MAX_VALUE;
  }

  /**
   * How long the summary stays from {@code now}: to just past the last end among {@code ends},
   * the moments its notifications clear themselves. Pure, for the reasoning: one that never ends
   * (Long.MAX_VALUE) or an empty list gives the long stop.
   */
  static long life(long[] ends, long now) {
    long last = 0;
    for (long end : ends) {
      if (end == Long.MAX_VALUE) return NO_END_MS;
      last = Math.max(last, end);
    }
    if (ends.length == 0) return NO_END_MS;
    return Math.min(NO_END_MS, Math.max(AFTER_LAST_MS, last - now + AFTER_LAST_MS));
  }

  /** The group's summary, leading where [newest] does. Called as [newest] is posted. */
  static void summarise(Context context, Notification newest) {
    summarise(context, newest, true);
  }

  /**
   * {@code fresh}: [newest] is being posted now and may not be listed yet, so its own timer is
   * counted from this moment; otherwise it is one of the listed and counted there.
   */
  private static void summarise(Context context, Notification newest, boolean fresh) {
    try {
      long now = System.currentTimeMillis();
      java.util.ArrayList<Long> ends = new java.util.ArrayList<>();
      if (fresh) ends.add(endOf(newest, now));
      long soonest = Long.MAX_VALUE;
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
        NotificationManager manager =
            (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (manager != null) {
          for (StatusBarNotification sbn : manager.getActiveNotifications()) {
            Notification n = sbn.getNotification();
            if (n == null || !KEY.equals(n.getGroup())) continue;
            if (SUMMARY_TAG.equals(sbn.getTag()) && sbn.getId() == SUMMARY_ID) continue;
            long end = endOf(n, sbn.getPostTime());
            ends.add(end);
            if (end > now) soonest = Math.min(soonest, end);
          }
        }
      }
      long[] all = new long[ends.size()];
      for (int i = 0; i < all.length; i++) all[i] = ends.get(i);
      if (fresh) soonest = Math.min(soonest, all[0]);
      // While the app lives: when the first of them goes, point the summary at what is left.
      if (soonest != Long.MAX_VALUE && soonest - now < NO_END_MS) {
        final Context app = context.getApplicationContext();
        new Handler(Looper.getMainLooper())
            .postDelayed(() -> tidyNow(app, Collections.emptySet()), soonest - now + AFTER_LAST_MS / 2);
      }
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
              .setWhen(newest.when)
              // gone with the last of them, by the system's own clock (see the class comment)
              .setTimeoutAfter(life(all, now));
      // Its own words, the newest one's: where a launcher shows the summary as a card of its own
      // (EMUI does), it reads as that notification and not as an empty card.
      if (newest.extras != null) {
        CharSequence title = newest.extras.getCharSequence(Notification.EXTRA_TITLE);
        CharSequence text = newest.extras.getCharSequence(Notification.EXTRA_TEXT);
        if (title != null) summary.setContentTitle(title);
        if (text != null) summary.setContentText(text);
      }
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M && newest.getSmallIcon() != null) {
        summary.setSmallIcon(IconCompat.createFromIcon(context, newest.getSmallIcon()));
      } else {
        summary.setSmallIcon(newest.icon);
      }
      NotificationManagerCompat.from(context).notify(SUMMARY_TAG, SUMMARY_ID, summary.build());
    } catch (Throwable e) {
      // Without a summary Android bundles as it did before: the notification itself is up.
      android.util.Log.w("MihrabGroup", "no summary", e);
    }
  }

  /**
   * After the app has cleared notifications: no summary over nothing, and the summary pointed at
   * the newest that is left. {@code gone} names what was just cleared, as "tag:id" (tag empty for
   * none), because the system may still list it for a moment after the call; a second look a
   * little later settles what the first could not.
   */
  public static void tidy(Context context, Set<String> gone) {
    tidyNow(context, gone);
    new Handler(Looper.getMainLooper())
        .postDelayed(() -> tidyNow(context, Collections.emptySet()), 1500);
  }

  public static void tidy(Context context) {
    tidy(context, Collections.emptySet());
  }

  static String key(String tag, int id) {
    return (tag == null ? "" : tag) + ":" + id;
  }

  private static void tidyNow(Context context, Set<String> gone) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) return;
    try {
      NotificationManager manager =
          (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
      if (manager == null) return;
      boolean summaryUp = false;
      StatusBarNotification newest = null;
      for (StatusBarNotification sbn : manager.getActiveNotifications()) {
        Notification n = sbn.getNotification();
        if (n == null || !KEY.equals(n.getGroup())) continue;
        if (SUMMARY_TAG.equals(sbn.getTag()) && sbn.getId() == SUMMARY_ID) {
          summaryUp = true;
          continue;
        }
        if (gone.contains(key(sbn.getTag(), sbn.getId()))) continue;
        if (newest == null || n.when > newest.getNotification().when) newest = sbn;
      }
      if (!summaryUp) return;
      if (newest == null) {
        NotificationManagerCompat.from(context).cancel(SUMMARY_TAG, SUMMARY_ID);
      } else {
        summarise(context, newest.getNotification(), false);
      }
    } catch (Throwable ignored) {
      // Left as it was: a summary over notifications that are still there is no harm.
    }
  }

  private static String channelOf(Notification n) {
    return Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && n.getChannelId() != null
        ? n.getChannelId()
        : "default";
  }
}
