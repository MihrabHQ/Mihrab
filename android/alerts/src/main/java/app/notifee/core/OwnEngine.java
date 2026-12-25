package app.notifee.core;

import android.app.Notification;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.os.Bundle;
import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import app.notifee.core.event.NotificationEvent;
import app.notifee.core.model.NotificationAndroidPressActionModel;
import app.notifee.core.model.NotificationModel;
import app.notifee.core.utility.IntentUtils;
import java.util.List;

/**
 * Where Mihrab's own code for the waiting alerts and their showing
 * (com.prayer_times.alerts.OwnAlerts) takes this engine's place, when it is
 * switched on. The names an installed app's alarms and notifications point at
 * (NotificationAlarmReceiver, the restart's, ReceiverService) stay these
 * classes: they are doors, and lead to whichever is on. Only one of the two
 * ever holds an alert that is waiting.
 *
 * <p>What is here besides is what a notification of its own must carry to come
 * back through those doors: the taps, the event, the full-screen page.
 */
public final class OwnEngine {
  public interface Engine {
    void schedule(@NonNull Bundle notification, @NonNull Bundle trigger) throws Exception;

    void show(@NonNull Bundle notification, @Nullable Bundle trigger) throws Exception;

    /** An alarm went off. */
    void ring(@NonNull String id);

    /** The phone was restarted, or alarms may be set to the minute (again). */
    void setAgain();

    /** Null: all of them. */
    void cancelWaiting(@Nullable List<String> ids);

    @NonNull List<String> waitingIds();

    /** Each with `notification` and `trigger`. */
    @NonNull List<Bundle> waiting();
  }

  private static volatile Engine engine;

  private OwnEngine() {}

  public static void use(@Nullable Engine own) {
    engine = own;
  }

  @Nullable
  static Engine get() {
    return engine;
  }

  public static void say(int type, Bundle notification) {
    EventBus.post(new NotificationEvent(type, NotificationModel.fromBundle(notification)));
  }

  /** The tap: on the notification (action null) or on one of its buttons. */
  public static PendingIntent tap(Bundle notification, @Nullable Bundle pressAction, boolean button) {
    String[] keys = new String[] {"notification", "pressAction"};
    if (android.os.Build.VERSION.SDK_INT >= 31) {
      return NotificationPendingIntent.createIntent(
          NotificationModel.fromBundle(notification).getHashCode(),
          pressAction,
          button ? NotificationEvent.TYPE_ACTION_PRESS : NotificationEvent.TYPE_PRESS,
          keys,
          notification,
          pressAction);
    }
    return ReceiverService.createIntent(
        button ? ReceiverService.ACTION_PRESS_INTENT : ReceiverService.PRESS_INTENT, keys, notification, pressAction);
  }

  public static PendingIntent swipedAway(Bundle notification) {
    return ReceiverService.createIntent(ReceiverService.DELETE_INTENT, new String[] {"notification"}, notification);
  }

  /** The page an alert opens over the lock screen, or null where there is none of that name. */
  @Nullable
  public static PendingIntent fullScreen(Context context, Bundle notification, Bundle action) {
    NotificationAndroidPressActionModel model = NotificationAndroidPressActionModel.fromBundle(action);
    Class<?> page = IntentUtils.getLaunchActivity(model.getLaunchActivity());
    if (page == null) return null;
    Intent intent = new Intent(context, page);
    if (model.getLaunchActivityFlags() != -1) intent.addFlags(model.getLaunchActivityFlags());
    if (model.getMainComponent() != null) {
      intent.putExtra("mainComponent", model.getMainComponent());
      intent.putExtra("notification", notification);
      EventBus.postSticky(new app.notifee.core.event.MainComponentEvent(model.getMainComponent()));
    }
    return PendingIntent.getActivity(
        context,
        NotificationModel.fromBundle(notification).getHashCode(),
        intent,
        PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_MUTABLE);
  }

  public static void asService(int id, Notification notification, Bundle bundle) {
    ForegroundService.start(id, notification, bundle);
  }

  /** The group every alert joins but what is ongoing (MihrabGroup). */
  public static final String GROUP = MihrabGroup.KEY;

  public static void summarise(Context context, Notification newest) {
    MihrabGroup.summarise(context, newest);
  }

  /** The alarm an alert waits on: the same one for both engines, so either can take it away. */
  public static PendingIntent alarm(String id) {
    return NotifeeAlarmManager.getAlarmManagerIntentForNotification(id);
  }

  /** What the library's own store holds, with its alarms left as they are; for the day of the change. */
  public static List<Bundle> heldByTheLibrary() throws Exception {
    java.util.concurrent.CompletableFuture<List<Bundle>> out = new java.util.concurrent.CompletableFuture<>();
    NotificationManager.getTriggerNotifications(
        (e, list) -> {
          if (e != null) out.completeExceptionally(e);
          else out.complete(list);
        });
    return out.get(20, java.util.concurrent.TimeUnit.SECONDS);
  }

  /** The library forgets its rows; the alarms stay. */
  public static void emptyTheLibrary(Context context) throws Exception {
    app.notifee.core.database.WorkDataRepository.getInstance(context).deleteAll();
    // It says nothing when it has: asked until it holds none.
    for (int i = 0; i < 100 && !heldByTheLibrary().isEmpty(); i++) Thread.sleep(50);
  }

  /** An alert given to the library, whichever engine is on. */
  public static void giveToTheLibrary(Bundle notification, Bundle trigger) throws Exception {
    NotificationManager.createTriggerNotificationInLibrary(NotificationModel.fromBundle(notification), trigger)
        .get(20, java.util.concurrent.TimeUnit.SECONDS);
  }
}
