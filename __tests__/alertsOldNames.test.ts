/**
 * The names an updated app still holds (Android).
 *
 * Until 2.48 the alerts were notifee's. An app updated from there has alarms
 * set that name notifee's receiver, and Android keeps them through the update:
 * were the name gone, an adhan would not ring. What becomes of them is
 * OwnAlertsTest.kt's; here, that the name is declared, and that nothing else of
 * the library is left.
 */
import fs from 'fs';
import path from 'path';

const ROOT = path.join(__dirname, '..');
const read = (...p: string[]) => fs.readFileSync(path.join(ROOT, ...p), 'utf8');
const manifest = read('android', 'app', 'src', 'main', 'AndroidManifest.xml');
const receiver = read('android', 'app', 'src', 'main', 'java', 'app', 'notifee', 'core', 'NotificationAlarmReceiver.kt');

it('every alarm’s receiver', () => {
  expect(manifest).toContain('android:name="app.notifee.core.NotificationAlarmReceiver"');
  expect(receiver).toMatch(/^class NotificationAlarmReceiver /m);
});

it('the table of waiting alerts is read under the name it has', () => {
  expect(read('android', 'app', 'src', 'main', 'java', 'com', 'prayer_times', 'alerts', 'LibraryAlerts.kt')).toContain('"notifee_core_database"');
});

it('the native library is gone from both', () => {
  for (const p of ['android/alerts', 'ios/Alerts']) expect(fs.existsSync(path.join(ROOT, p))).toBe(false);
  expect(read('android', 'settings.gradle')).not.toContain('alerts');
  expect(read('ios', 'Podfile.lock')).not.toContain('MihrabAlerts');
  expect(read('package-lock.json')).not.toContain('@notifee/react-native');
});

it('the licence stays beside the JavaScript of it that is kept', () => {
  expect(read('src', 'native', 'notifee', 'LICENSE')).toMatch(/Apache License\s+Version 2\.0/);
});
