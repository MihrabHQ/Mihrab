/**
 * How long the full-screen prayer alert stays (#180): what is stored, and that
 * the words Kotlin reads are these.
 */
import fs from 'fs';
import path from 'path';
import { ALERT_STAYS, coerceAlertStay } from '../src/notifications/alertStay';
import { DEFAULT_SETTINGS } from '../src/settings/types';

const read = (f: string) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

it('is until half an hour before the end, unless another was chosen', () => {
  expect(DEFAULT_SETTINGS.prayerAlertStay).toBe('end');
  expect(coerceAlertStay(undefined)).toBe('end');
  expect(coerceAlertStay('5')).toBe('end');
  for (const s of ALERT_STAYS) expect(coerceAlertStay(s)).toBe(s);
});

it('is said to Kotlin in words it knows', () => {
  const kotlin = read('android/app/src/main/java/com/prayer_times/AlarmStay.kt');
  for (const s of ALERT_STAYS) if (Number.isNaN(Number(s))) expect(kotlin).toContain(`"${s}" ->`);
  expect(read('android/app/src/main/java/com/prayer_times/PrayerAlarmActivity.kt')).toContain('getString("fsStay")');
  for (const f of ['prayerNotifications', 'adhanMute']) expect(read(`src/notifications/${f}.ts`)).toMatch(/fullScreen \? \{ fsStay: /);
});
