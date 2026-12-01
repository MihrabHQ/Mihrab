/**
 * "Pause prayer alerts while excused" (the Log's ⋯ menu): off by default;
 * on, an excused prayer has no alert and no reminder before it — prayer-side
 * periods only, the five only, and the existing alarms taken away.
 */
import fs from 'fs';
import path from 'path';
import {
  alertsPausedFn,
  coerceExcused,
  EMPTY_EXCUSED,
  mergeExcused,
  setExcusedPrefs,
  type ExcusedPeriod,
  type ExcusedStore,
} from '../src/excused/excused';
import { excusedPrint } from '../src/excused/useExcusedPrint';

const P = (scope?: ExcusedPeriod['scope']): ExcusedPeriod => ({
  id: 'p',
  from: { date: '2026-12-01', prayer: 'Asr' },
  to: null,
  updatedAt: '2026-12-01T00:00:00.000Z',
  ...(scope ? { scope } : {}),
});
const store = (patch: Partial<ExcusedStore> = {}): ExcusedStore => ({ ...EMPTY_EXCUSED, enabled: true, periods: [P()], ...patch });

describe('the setting', () => {
  it('is off by default, and off for a store written before it', () => {
    expect(EMPTY_EXCUSED.pauseAlerts).toBe(false);
    expect(coerceExcused({ enabled: true, periods: [] }).pauseAlerts).toBe(false);
    expect(coerceExcused({ enabled: true, pauseAlerts: true, periods: [] }).pauseAlerts).toBe(true);
    expect(coerceExcused({ enabled: true, pauseAlerts: 'yes', periods: [] }).pauseAlerts).toBe(false);
  });

  it('travels with the other preferences: the newer wins', () => {
    const a = setExcusedPrefs(store(), { pauseAlerts: true }, '2026-12-02T00:00:00.000Z');
    const b = setExcusedPrefs(store(), { checkInDays: 3 }, '2026-12-01T00:00:00.000Z');
    expect(mergeExcused(a, b).pauseAlerts).toBe(true);
    expect(mergeExcused(b, a).pauseAlerts).toBe(true);
    // Equal moments: the same answer on both devices.
    const c = setExcusedPrefs(store(), { pauseAlerts: false }, '2026-12-02T00:00:00.000Z');
    expect(mergeExcused(a, c).pauseAlerts).toBe(mergeExcused(c, a).pauseAlerts);
  });

  it('changes the alert print, so the alerts are written again', () => {
    expect(excusedPrint(store({ pauseAlerts: true }))).not.toBe(excusedPrint(store()));
  });
});

describe('what it pauses', () => {
  it('off: nothing', () => {
    expect(alertsPausedFn(store())('2026-12-01', 'Isha')).toBe(false);
  });
  it('on: the prayers a period excuses, and no others', () => {
    const f = alertsPausedFn(store({ pauseAlerts: true }));
    expect(f('2026-12-01', 'Asr')).toBe(true);
    expect(f('2026-12-02', 'Fajr')).toBe(true);
    expect(f('2026-12-01', 'Dhuhr')).toBe(false);
  });
  it('a fasting-only period pauses nothing; a prayer-only one does', () => {
    expect(alertsPausedFn(store({ pauseAlerts: true, periods: [P('fast')] }))('2026-12-01', 'Isha')).toBe(false);
    expect(alertsPausedFn(store({ pauseAlerts: true, periods: [P('prayer')] }))('2026-12-01', 'Isha')).toBe(true);
  });
  it('the feature off pauses nothing, whatever the setting', () => {
    expect(alertsPausedFn(store({ pauseAlerts: true, enabled: false }))('2026-12-01', 'Isha')).toBe(false);
  });
});

describe('the scheduler', () => {
  const src = fs.readFileSync(path.join(__dirname, '../src/notifications/prayerNotifications.ts'), 'utf8');
  it('leaves an excused prayer out before the reminders are built from the alerts, and only the five', () => {
    const pause = src.indexOf('const alertsPaused = await storedAlertsPausedFn();');
    expect(pause).toBeGreaterThan(-1);
    expect(src.indexOf('buildPrePrayerReminderEvents(audibleEvents')).toBeGreaterThan(pause);
    expect(src).toContain('e => isNonPrayerEvent(e.name) || !alertsPaused(ymdLocal(e.at), e.name as JournalPrayer),');
  });
  it('takes the existing alarms away when everything ahead is paused, rather than keeping them', () => {
    expect(src).toMatch(/if \(\s*!pausedSome &&\s*audibleEvents\.length === 0 &&/);
  });
  it('reads the setting leniently the safe way: unreadable pauses nothing', () => {
    const store = fs.readFileSync(path.join(__dirname, '../src/excused/excusedStore.ts'), 'utf8');
    expect(store).toMatch(/export async function storedAlertsPausedFn\(\)[\s\S]{0,200}catch \(quietError\) \{\s*quiet\('excused\/excusedStore', quietError\);\s*return NEVER_EXCUSED;/);
  });
});
