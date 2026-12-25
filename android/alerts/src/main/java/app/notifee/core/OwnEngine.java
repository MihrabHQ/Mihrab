package app.notifee.core;

import android.app.Notification;
import android.app.PendingIntent;
import android.content.Context;
import android.os.Bundle;
import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import app.notifee.core.event.InitialNotificationEvent;
import app.notifee.core.model.NotificationModel;
import java.util.List;

/**
 * Where Mihrab's own code for the waiting alerts and their showing
 * (com.prayer_times.alerts.OwnAlerts) takes this engine's place, when it is
 * switched on. The names an installed app's alarms and notifications point at
 * (NotificationAlarmReceiver, the restart's, ReceiverService) stay these
 * classes: they are doors, and lead to whichever is on. Only one of the two
 * ever holds an alert that is waiting.
 */
public final class OwnEngine {
  public interface Engine {
    void schedule(@NonNull Bundle notification, @NonNull Bundle trigger) throws Exception;

    void show(@NonNull Bundle notification, @Nullable Bundle trigger) throws Exception;

    /** An alarm went off. */
    void ring(@NonNull String id);

    /** The phone was restarted; or not: alarms may be set to the minute (again). */
    void setAgain(boolean restarted);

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

  /** The tap on an alert the library showed that opened the app, once; or null. */
  @Nullable
  public static Bundle openedByLibrary() {
    InitialNotificationEvent event = EventBus.removeStickEvent(InitialNotificationEvent.class);
    if (event == null) return null;
    Bundle tap = new Bundle(event.getExtras());
    tap.putBundle("notification", event.getNotificationModel().toBundle());
    return tap;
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
