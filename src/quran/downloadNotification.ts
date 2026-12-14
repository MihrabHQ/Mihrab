/**
 * The Quran download, as the system sees it.
 *
 * ── WHY A NOTIFICATION AT ALL ─────────────────────────────────────────
 *
 * The mushaf is six hundred and four pages and the fonts are a hundred and
 * eighty megabytes; a reciter's Quran is six thousand two hundred and
 * thirty-six files. These are downloads people start and then go and do
 * something else. Until there was a notification, "something else" meant
 * leaving the Quran screen, which cancelled it — so the only way to get
 * the whole book was to sit and watch a progress bar. A notification is
 * what makes the download something the phone is doing rather than
 * something the screen is doing.
 *
 * ── ANDROID ONLY, AND HONESTLY SO ─────────────────────────────────────
 *
 * On Android the notification is a foreground service: it is what tells the
 * system this work is deliberate, and it is why the download survives the
 * app going into the background. iOS has neither a progress notification
 * nor a way for a JavaScript download to continue once the app is
 * suspended, so there is nothing here to show — the in-app progress on the
 * Quran screen is the whole story on that platform, and pretending
 * otherwise with a notification that cannot update would be worse than
 * saying nothing.
 *
 * ── TWO NOTIFICATIONS, NOT ONE ID USED TWICE ──────────────────────────
 *
 * Reported 2026-09-04: the "Downloading the Quran text" bar was still in
 * the shade after the download had finished.
 *
 * The progress bar and the final word used to share an id. Replacing one
 * with the other looks like the tidy thing to do — the bar becomes the
 * result, in place — but the progress notification is not an ordinary
 * notification: it IS the foreground service. Cancelling it asks Android
 * to tear a service down, which has not happened by the time the next line
 * runs, and posting the same id back into that gap hands the new
 * notification the old one's ongoing flag. What is left is a notification
 * that says the download finished and cannot be swiped away, or one that
 * still says it is running and never changes again.
 *
 * So the result gets an id of its own. The bar is cancelled and stays
 * cancelled, and nothing the finished run posts can inherit anything from
 * the service.
 *
 * ── AND ONE THAT OUTLIVED THE PROCESS ─────────────────────────────────
 *
 * The other way to be left with a stuck bar is for the app to die while it
 * is up — a crash, a Force stop, or an `adb install -r` over the top of a
 * running download. Nothing then runs `finishDownloadNotification`, and an
 * ongoing notification with no process behind it cannot even be swiped
 * away. `clearStaleDownloadNotification` is called once at startup for
 * exactly that: if we are only now booting, no download of ours is
 * running, so any bar in the shade is a ghost.
 *
 * ── THE BAR STAYS UP BETWEEN ONE DOWNLOAD AND THE NEXT ────────────────
 *
 * Android will not let an app START a foreground service from the
 * background (12 and later). The bar used to come down the moment a run
 * ended, service and all — so when the next download in the queue took its
 * turn with the app in the background, its first post asked for a service
 * the system refused (`ForegroundServiceStartNotAllowedException`): no bar
 * in the shade, nothing keeping the process awake, and the download stood
 * still until the app was opened again. Watched on an emulator: the second
 * tajwīd palette, queued behind the first, fetched 0 of 604 files.
 *
 * So a run that ended on its own leaves the bar (which IS the service) up
 * for `DOWNLOAD_BAR_LINGER_MS`, and a download that starts inside that
 * time takes it over: same id, same service, new words. Only when nothing
 * comes does it go down. A run the reader cancelled, or one the network
 * took, drops the queue behind it and takes the bar down at once.
 *
 * ── AND IT GOES UP ON THE TAP, FOR EVERY KIND ─────────────────────────
 *
 * Since Android 12 a foreground service's notification is held back ten
 * seconds unless it asks to be shown immediately, which the engine now
 * does (`NotificationManager.java`, FOREGROUND_SERVICE_IMMEDIATE). A
 * download with no count yet — the page fonts before their first file, a
 * riwayah's one file — posts an indeterminate bar rather than none.
 */
import { Platform } from 'react-native';
import notifee, {
  AndroidForegroundServiceType,
  AndroidImportance,
} from '../native/Alerts';
import i18n from '../i18n';

/**
 * The bar. Ongoing, and the foreground service's own notification —
 * cancelling it stops the service, which is why nothing else may share it.
 */
const PROGRESS_ID = 'mihrab.quran.download';
/** The result. An ordinary notification the user can swipe away. */
const DONE_ID = 'mihrab.quran.download.done';
/**
 * The result of a run that did not finish. Its own id, so that the next
 * download in the queue finishing well does not replace the one receipt
 * that said something needs doing.
 */
const PROBLEM_ID = 'mihrab.quran.download.problem';
/** How long the bar outlives a finished run, waiting for the next one. */
export const DOWNLOAD_BAR_LINGER_MS = 3000;
const CHANNEL_ID = 'mihrab.quran.download';

/** Resolves the foreground-service task; see `foregroundServiceTask`. */
let releaseService: (() => void) | null = null;
/** The last percent published, so a 604-page run posts ~100 updates. */
let lastPercent = -1;

function supported(): boolean {
  return Platform.OS === 'android';
}

/**
 * The channel, created once per download rather than once per update.
 *
 * `createChannel` is idempotent, so calling it before every
 * `displayNotification` looked free. It is not: it is a round trip to
 * native, awaited, in front of every single progress post — so the bar in
 * the shade ran a step or two behind the count in the app, and the gap
 * grew with the queue depth. Reported as the shade "lagging behind".
 *
 * Held as the promise rather than a boolean so that two publishes racing
 * at the start of a download await the same creation instead of starting
 * two. Cleared on teardown, which is also what picks up a language change:
 * the channel's name is translated, and the next download re-creates it.
 */
let channelReady: Promise<void> | null = null;

function ensureChannel(): Promise<void> {
  channelReady ??= notifee
    .createChannel({
      id: CHANNEL_ID,
      name: i18n.t('quran.downloadChannelName'),
      description: i18n.t('quran.downloadChannelDesc'),
      // LOW: it is a progress bar, not news. It must appear in the shade
      // and never make a sound — this thing updates a hundred times.
      importance: AndroidImportance.LOW,
      // Silent on purpose — said, because a channel that names no sound is
      // silent whether it meant to be or not (#134, systemTone.ts).
      sound: undefined,
    })
    .then(() => undefined)
    .catch(error => {
      // A failed creation must not be remembered as a success, or every
      // notification for the rest of the session goes to a channel that
      // does not exist.
      channelReady = null;
      throw error;
    });
  return channelReady;
}

/**
 * What notifee runs while the service is up.
 *
 * It has to be registered before the first notification is displayed and
 * it has to return a promise that stays pending for as long as the work
 * does — resolving it is what lets the system tear the service down.
 */
export function foregroundServiceTask(): Promise<void> {
  return new Promise<void>(resolve => {
    releaseService = resolve;
  });
}

/**
 * Post or update the bar.
 *
 * `onlyAlertOnce` and the percent guard between them keep this quiet: the
 * shade redraws, nothing buzzes, and a page is a third of a pixel on the
 * bar anyway.
 *
 * `body` comes from the caller because the unit does not: the mushaf
 * counts pages and a recitation counts ayahs, and a bar that says "pages"
 * while it downloads audio is a small lie that is easy to leave in.
 */
export async function publishDownloadProgress(input: {
  done: number;
  total: number;
  label: string;
  body: string;
  /** Where a tap on the bar lands — `notificationRoute` resolves it. */
  route?: string;
  /**
   * No count to show: a bar that only says the work is going on. Implied
   * by a total of nothing (the page fonts learn theirs from the first
   * file), and asked for by a download that is one file.
   */
  indeterminate?: boolean;
}): Promise<void> {
  if (!supported()) return;
  // A download is running again: the bar the last one left up is its own
  // now, and is not coming down on the last one's timer.
  adoptLingeringBar();
  const indeterminate = input.indeterminate === true || input.total <= 0;
  const total = Math.max(1, input.total);
  const done = Math.max(0, Math.min(total, input.done));
  const percent = indeterminate ? INDETERMINATE : Math.floor((done / total) * 100);
  if (percent === lastPercent && (indeterminate || done !== total)) return;
  lastPercent = percent;
  const next: PendingPost = { ...input, total, done, indeterminate, era: generation };
  // Something is already talking to native. Leave the newest state behind
  // for it and return — see `pending`.
  if (posting) {
    pending = next;
    return;
  }
  posting = true;
  const run = (async () => {
    try {
      let post: PendingPost | null = next;
      while (post) {
        // A teardown still talking to native finishes first: a bar posted
        // into the middle of one is cancelled by its last step.
        if (tearingDown) await tearingDown.catch(() => undefined);
        // A post from a run that has ended since is history. One from the
        // run that replaced it is not, and goes out — the loop is shared.
        if (post.era === generation) {
          const call = displayProgress(post);
          // Held so teardown can wait for it: a post still with native
          // when the bar is cancelled would land after the cancel and put
          // it straight back.
          inFlight = call;
          await call;
          if (inFlight === call) inFlight = null;
        }
        post = pending;
        pending = null;
      }
    } finally {
      posting = false;
    }
  })();
  await run;
}

type PendingPost = {
  done: number;
  total: number;
  label: string;
  body: string;
  route?: string;
  indeterminate: boolean;
  /** The `generation` it was made in — see the drain loop. */
  era: number;
};

/** `lastPercent` for a bar with no count: posted once, then left alone. */
const INDETERMINATE = -2;

/**
 * Whether a post is in flight, and the newest one waiting behind it.
 *
 * Every progress update used to fire its own `displayNotification` without
 * waiting for the last, so a download that reports faster than native can
 * draw built a queue: the shade was showing a percentage from several
 * seconds ago and kept climbing after the download had finished. Awaiting
 * each one in turn would be worse — a hundred posts strictly in order is
 * a hundred round trips.
 *
 * So there is one in flight and exactly one waiting, and a newer update
 * REPLACES the waiting one. Intermediate percentages are worth nothing;
 * the current one is worth everything, and it is always the one that goes
 * out next. The bar can then only be one post behind, and the last post of
 * a run is always the true final count.
 */
let posting = false;
let pending: PendingPost | null = null;
/** The one post that is with native right now; see where it is awaited. */
let inFlight: Promise<void> | null = null;
/**
 * Bumped by teardown so a post that was waiting behind it is dropped.
 *
 * Without this, cancelling a download could take the bar down and then
 * have the drain loop post the queued update straight back up — an
 * ongoing notification for a download that is no longer running, which is
 * the one kind the user cannot swipe away.
 */
let generation = 0;

async function displayProgress(input: PendingPost): Promise<void> {
  const { total, done } = input;
  try {
    await ensureChannel();
    await notifee.displayNotification({
      id: PROGRESS_ID,
      title: input.label,
      body: input.body,
      android: {
        channelId: CHANNEL_ID,
        smallIcon: 'ic_stat_prayer',
        ongoing: true,
        onlyAlertOnce: true,
        localOnly: true,
        // The service is what keeps the download alive with the app in the
        // background; without it Android is free to freeze the process the
        // moment the user switches away.
        asForegroundService: true,
        // Named here as well as declared in the manifest.
        //
        // The manifest says which types this service MAY take; a
        // startForeground call says which one it IS taking, and Android has
        // been tightening the difference since 14. Downloading a book is
        // dataSync by any reading of Google's list.
        //
        // Honest about what this does today: on the notifee build in this
        // tree the platform still logs the service as untyped, so the
        // manifest entry is what actually authorises it and the download
        // does survive being backgrounded — watched, on a real run, from
        // Isha until it finished. This is the call-site half of the same
        // statement, which is what the platform will eventually want and
        // what the next notifee that forwards it will pass through.
        foregroundServiceTypes: [
          AndroidForegroundServiceType.FOREGROUND_SERVICE_TYPE_DATA_SYNC,
        ],
        progress: input.indeterminate
          ? { max: 0, current: 0, indeterminate: true }
          : { max: total, current: done },
        pressAction: { id: 'default', launchActivity: 'default' },
      },
      // A tap opens Downloads, where the run is listed with its Cancel.
      // Without it the tap opened the app wherever it had been left.
      ...(input.route ? { data: { route: input.route } } : {}),
    });
  } catch {
    // A refused POST_NOTIFICATIONS permission must not stop the download.
    // The screen still shows the bar; the shade simply stays empty.
  }
}

/**
 * Take the bar down, whatever state it is in.
 *
 * All three steps, in this order, and none allowed to stop the others: the
 * task's promise is resolved so the service MAY stop, the service is asked
 * to stop, and the notification is cancelled in case it survived either.
 * Called on the way out of a download and again at startup, where there is
 * no download and possibly no service — so every step has to be a no-op
 * when there is nothing to do.
 */
/** The teardown in flight, so a post that arrives during it can wait. */
let tearingDown: Promise<void> | null = null;
/** The timer that takes a finished run's bar down — see the header. */
let lingerTimer: ReturnType<typeof setTimeout> | null = null;

function adoptLingeringBar(): void {
  if (!lingerTimer) return;
  clearTimeout(lingerTimer);
  lingerTimer = null;
}

function tearDownProgress(): Promise<void> {
  adoptLingeringBar();
  const run = tearDownNow();
  tearingDown = run;
  void run.finally(() => {
    if (tearingDown === run) tearingDown = null;
  });
  return run;
}

async function tearDownNow(): Promise<void> {
  lastPercent = -1;
  // Stop the drain loop, drop whatever it was about to post, and let the
  // one post that is already with native finish — all three before a
  // single cancel is asked for, or the bar comes back up behind us.
  generation += 1;
  pending = null;
  await inFlight?.catch(() => undefined);
  inFlight = null;
  // The next download re-creates it, which is also how a language change
  // reaches the channel's name.
  channelReady = null;
  releaseService?.();
  releaseService = null;
  await notifee.stopForegroundService().catch(() => undefined);
  await notifee.cancelNotification(PROGRESS_ID).catch(() => undefined);
  await sweepChannel();
}

/**
 * Cancel anything left on our channel, whatever id it went out under.
 *
 * `cancelNotification(PROGRESS_ID)` is the tidy way and it is not enough
 * on its own. A bar posted by a PREVIOUS process — the app was killed
 * mid-download — is still on screen with the foreground-service and
 * NO_CLEAR flags set and no service behind it, which is a notification
 * the user cannot swipe away and we have no handle on: the id we would
 * cancel belongs to a notifee instance that no longer exists.
 *
 * Verified on a Pixel: force-stop mid-download, relaunch, and the bar was
 * still there after `stopForegroundService` + `cancelNotification` had
 * both run and both reported success.
 *
 * So we ask the platform what is actually displayed and cancel what we
 * find on our own channel. Only our channel — the Live Activity is a
 * foreground-service notification too, on a channel of its own, and it is
 * very much alive.
 */
async function sweepChannel(): Promise<void> {
  try {
    const displayed = await notifee.getDisplayedNotifications();
    for (const entry of displayed) {
      const onOurChannel =
        entry.notification?.android?.channelId === CHANNEL_ID;
      if (!onOurChannel) continue;
      const id = entry.id ?? entry.notification?.id;
      if (!id) continue;
      // The receipts are on this channel too and are the reader's to
      // dismiss: a run that failed is still news after the next one ends.
      if (id === DONE_ID || id === PROBLEM_ID) continue;
      await notifee.cancelDisplayedNotification(id).catch(() => undefined);
      await notifee.cancelNotification(id).catch(() => undefined);
    }
  } catch {
    // Older notifee builds may not expose the query; the id-based cancel
    // above is still the common path and still runs.
  }
}

/**
 * The last word: what landed, and no ongoing flag.
 *
 * A finished download that leaves its progress notification behind reads
 * as one that stalled, so the bar is taken down first and the result is
 * posted under an id of its own — see the header for why sharing one was
 * the bug. A cancelled run leaves nothing at all, because the user already
 * knows.
 *
 * The four strings are optional because the mushaf's wording was here
 * first and is still the default; a recitation passes its own, which name
 * the reciter.
 */
export async function finishDownloadNotification(input: {
  complete: boolean;
  cancelled: boolean;
  failed: number;
  /**
   * The files had stopped arriving — issue #55. A third ending, and the
   * only one that is not a report about the download: it is a report
   * about the network, so it says what is kept and where to pick it up
   * rather than counting failures at somebody who has lost their wifi.
   */
  interrupted?: boolean;
  doneTitle?: string;
  doneBody?: string;
  incompleteTitle?: string;
  incompleteBody?: string;
  stoppedTitle?: string;
  stoppedBody?: string;
  /** Where a tap lands — `notificationRoute` resolves it. */
  route?: string;
}): Promise<void> {
  lastPercent = -1;
  if (!supported()) return;
  try {
    const stopped = !input.complete && input.interrupted === true;
    // Stopped by the reader or by the network: nothing follows it (the
    // manager drops the queue), so the bar goes now. Otherwise it stays a
    // moment for the next download to take over — see the header.
    if (input.cancelled || stopped) {
      await tearDownProgress();
    } else {
      // Whatever was about to be posted for the run that ended is dropped:
      // the bar is the next run's now, or nobody's.
      generation += 1;
      pending = null;
      adoptLingeringBar();
      lingerTimer = setTimeout(() => {
        lingerTimer = null;
        void tearDownProgress().catch(() => undefined);
      }, DOWNLOAD_BAR_LINGER_MS);
    }
    if (input.cancelled) return;
    await ensureChannel();
    await notifee.displayNotification({
      id: input.complete ? DONE_ID : PROBLEM_ID,
      title: input.complete
        ? (input.doneTitle ?? i18n.t('quran.downloadDoneTitle'))
        : stopped
          ? (input.stoppedTitle ?? i18n.t('quran.downloadStoppedTitle'))
          : (input.incompleteTitle ?? i18n.t('quran.downloadIncompleteTitle')),
      body: input.complete
        ? (input.doneBody ?? i18n.t('quran.downloadDoneBody'))
        : stopped
          ? (input.stoppedBody ?? i18n.t('quran.downloadStoppedTitle'))
          : (input.incompleteBody ??
            i18n.t('quran.downloadIncompleteBody', { count: input.failed })),
      // What a tap opens. Without it the tap opened the app and left the
      // reader wherever they were, which is precisely what #55 reports
      // as "nothing happened".
      data: input.route ? { route: input.route } : undefined,
      android: {
        channelId: CHANNEL_ID,
        smallIcon: 'ic_stat_prayer',
        localOnly: true,
        // Swipeable, and gone once tapped. It is a receipt, not a state.
        autoCancel: true,
        pressAction: { id: 'default', launchActivity: 'default' },
      },
    });
  } catch {
    // Same as above: the download is what matters, not the report.
  }
}

/**
 * Take down "Download stopped" — the download it spoke of is running again.
 *
 * The receipt is the reader's to dismiss while it is still true. Picked up
 * again (Continue, or the wifi coming back), a notification saying it
 * stopped, beside a bar counting it up, is two answers to one question.
 */
export async function clearDownloadProblemNotification(): Promise<void> {
  if (!supported()) return;
  await notifee.cancelNotification(PROBLEM_ID).catch(() => undefined);
}

/**
 * Clear a progress bar left over from a process that is no longer here.
 *
 * Safe to call unconditionally at startup: this module is the only thing
 * that posts PROGRESS_ID, and it has not posted one yet in this process,
 * so anything under that id belongs to a run that cannot resume. An
 * ongoing notification whose process is gone is also one the user cannot
 * dismiss themselves, which is why it has to be us.
 */
export async function clearStaleDownloadNotification(): Promise<void> {
  if (!supported()) return;
  try {
    await tearDownProgress();
  } catch {
    // Nothing here is worth failing a cold start over.
  }
}
