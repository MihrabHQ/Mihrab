/**
 * The day-before fasting reminders after T8 (docs/ramadan-excused-plan.md):
 * no calendar-only "Ramadan begins tomorrow", no statement of reward in the
 * words, and the make-up count on Monday and Thursday when asked for.
 */
const mockDisk = new Map<string, string>();
jest.mock('../src/storage/durableWrite', () => ({
  durableEncryptedGet: jest.fn(async (key: string) => mockDisk.get(key) ?? null),
}));
jest.mock('../src/practice/practiceStore', () => ({ FASTING_KEY: 'prayerapp.fasting.v1' }));
jest.mock('../src/i18n', () => ({
  __esModule: true,
  default: {
    t: (key: string, opt?: unknown) =>
      typeof opt === 'string'
        ? opt
        : String((opt as { defaultValue?: string } | undefined)?.defaultValue ?? key).replace(
            '{{count}}',
            String((opt as { count?: number } | undefined)?.count),
          ),
  },
}));

import * as fs from 'fs';
import * as path from 'path';
import notifee from '../src/native/Alerts';
import { setHijriCalendar, setHijriUserMonthStarts } from '../src/hijri/calendar';
import { rescheduleFastingReminders } from '../src/notifications/fastingReminders';

const bodies = () =>
  (notifee.createTriggerNotification as jest.Mock).mock.calls.map(c => [c[0].id as string, c[0].body as string]);

beforeEach(() => {
  mockDisk.clear();
  jest.clearAllMocks();
  setHijriCalendar('tabular', 0);
  setHijriUserMonthStarts([]);
});

test('no "Ramadan begins tomorrow" from the calendar: the start question asks instead', async () => {
  // 1 Ramadan 1448 is 2027-02-07 on the arithmetic calendar.
  await rescheduleFastingReminders({ enabled: true, hour: 20, now: new Date(2027, 0, 20, 9) });
  expect(bodies().some(([id]) => id.startsWith('fast-rem-ramadan-'))).toBe(false);
});

test('the words name the day and claim no reward', () => {
  const src = fs.readFileSync(path.join(__dirname, '../src/notifications/fastingReminders.ts'), 'utf8');
  const fallbacks = [...src.matchAll(/reasonEn: ['"]([^'"]*)['"]/g)].map(m => m[1]);
  expect(fallbacks.length).toBeGreaterThanOrEqual(6);
  for (const f of fallbacks) expect(f).not.toMatch(/reward|expiat|strength|Allah|Sunnah fast every/i);
});

test('the make-up count joins Monday and Thursday only, and only when switched on', async () => {
  // Three days of Ramadan 1447 not fasted (1 Ramadan 1447 is 2026-02-18).
  mockDisk.set(
    'prayerapp.fasting.v1',
    JSON.stringify(
      ['2026-02-20', '2026-02-21', '2026-02-22'].map(date => ({
        date,
        type: 'ramadan',
        completed: false,
        missed: true,
        loggedAt: 'x',
      })),
    ),
  );
  const now = new Date(2026, 4, 1, 9);
  await rescheduleFastingReminders({ enabled: true, hour: 20, makeUp: true, now });
  const all = bodies();
  const monThu = all.filter(([id]) => /fast-rem-(mon|thu)-/.test(id));
  expect(monThu.length).toBeGreaterThan(0);
  for (const [, body] of monThu) expect(body).toMatch(/Fasts to make up: 3$/);
  for (const [, body] of all.filter(([id]) => !/fast-rem-(mon|thu)-/.test(id))) {
    expect(body).not.toMatch(/make up/);
  }

  jest.clearAllMocks();
  await rescheduleFastingReminders({ enabled: true, hour: 20, makeUp: false, now });
  expect(bodies().some(([, body]) => /make up/.test(body))).toBe(false);
});

test('every reminder is in all 13 languages, and the English is the code’s fallback', () => {
  const src = fs.readFileSync(path.join(__dirname, '../src/notifications/fastingReminders.ts'), 'utf8');
  const pairs = [...src.matchAll(/reasonKey: '(\w+)',\s*reasonEn: '([^']*)'/g)].map(m => [m[1], m[2]]);
  expect(pairs.map(p => p[0]).sort()).toEqual(['arafah', 'ashura', 'monday', 'sixOfShawwal', 'thursday', 'whiteDays']);
  const dir = path.join(__dirname, '../src/i18n/locales');
  const langs = fs.readdirSync(dir).filter(f => f.endsWith('.json'));
  expect(langs).toHaveLength(13);
  for (const f of langs) {
    const fasting = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')).fasting;
    for (const [key, en] of pairs) {
      expect([f, typeof fasting.reminder?.[key]]).toEqual([f, 'string']);
      if (f === 'en.json') expect(fasting.reminder[key]).toBe(en);
    }
    expect([f, typeof fasting.reminderTitle]).toEqual([f, 'string']);
  }
});
