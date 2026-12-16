/**
 * The group summary is never a blank card (#164).
 *
 * #160 grouped Mihrab's notifications under a summary of its own. Android
 * takes a summary away by itself only when the person clears the group;
 * when the app cleared the last notification under it, the summary stayed
 * — with no title and no text, a card reading "Mihrab · 57 min ago"
 * (reported on EMUI). Held here: the summary carries the newest one's
 * words, and every clear the app makes is followed by a tidy that takes an
 * empty summary away.
 */
import fs from 'fs';
import path from 'path';

const read = (p: string) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
const group = read('android/alerts/src/main/java/app/notifee/core/MihrabGroup.java');
const manager = read('android/alerts/src/main/java/app/notifee/core/NotificationManager.java');

describe('the group summary', () => {
  it('says what the newest notification says', () => {
    expect(group).toContain('newest.extras.getCharSequence(Notification.EXTRA_TITLE)');
    expect(group).toContain('summary.setContentTitle(title)');
    expect(group).toContain('summary.setContentText(text)');
  });

  it('goes when the app clears the last one under it, and is pointed at the newest left otherwise', () => {
    expect(group).toMatch(/if \(newest == null\) \{\s*NotificationManagerCompat\.from\(context\)\.cancel\(SUMMARY_TAG, SUMMARY_ID\);/);
    expect(group).toContain('summarise(context, newest.getNotification());');
    // What was just cleared does not count as still there, though the system may list it a moment longer.
    expect(group).toContain('if (gone.contains(key(sbn.getTag(), sbn.getId()))) continue;');
  });

  it('is tidied after every clear the app makes', () => {
    const byIds = manager.slice(manager.indexOf('static ListenableFuture<Void> cancelAllNotificationsWithIds('));
    expect(byIds).toContain('cleared.add(MihrabGroup.key(tag, id.hashCode()));');
    expect(byIds).toContain('MihrabGroup.tidy(getApplicationContext(), cleared)');
    expect(read('android/app/src/main/java/com/prayer_times/PrayerAlarmActivity.kt')).toContain('MihrabGroup.tidy(applicationContext');
    // …and one left over by an earlier version goes when the app next starts.
    expect(read('android/app/src/main/java/com/prayer_times/MainApplication.kt')).toContain('MihrabGroup.tidy(this)');
  });
});
