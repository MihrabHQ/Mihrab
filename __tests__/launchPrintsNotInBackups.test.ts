/**
 * A print of the reader's place (hooks/keptDay.ts, boot/launchLoad.ts) is kept
 * for the next launch only where no backup takes the store it is in.
 */
import fs from 'fs';
import path from 'path';

const read = (f: string) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

it("Android: the launch's store is in no backup and no move to another phone", () => {
  expect(read('src/boot/launchReads.ts')).toContain("createMMKV({ id: 'mihrab.launch' })");
  for (const f of ['backup_rules', 'data_extraction_rules']) {
    const files = [...read(`android/app/src/main/res/xml/${f}.xml`).matchAll(/<include domain="file" path="([^"]+)"/g)].map(m => m[1]);
    expect(new Set(files)).toEqual(new Set(['mmkv/mihrab.app', 'mmkv/mihrab.app.crc']));
  }
});

it.each([
  ['android', 2],
  ['ios', 0],
  ['web', 0],
] as const)('%s: the prints written are %d', (os, written) => {
  jest.isolateModules(() => {
    const { Platform } = require('react-native');
    const was = Platform.OS;
    Platform.OS = os;
    const kept: string[] = [];
    jest.doMock('../src/boot/launchReads', () => ({
      ...jest.requireActual('../src/boot/launchReads'),
      launchKeep: (k: string) => void kept.push(k),
    }));
    void require('../src/boot/launchLoad').loadForLaunch().catch(() => undefined);
    expect(require('../src/utils/countryAt').countryAt(59.3293, 18.0686)).toBe('SE');
    const at = { locationOnboardingComplete: true, locationMode: 'manual', manualLatitude: 59.33, manualLongitude: 18.07 };
    const { DEFAULT_SETTINGS } = require('../src/settings/types');
    const now = new Date(2026, 11, 27, 9);
    const times = { Fajr: '06:04', Sunrise: '08:38', Dhuhr: '11:54', Asr: '12:50', Maghrib: '14:59', Isha: '17:17' };
    require('../src/hooks/keptDay').keepDay(
      { ...DEFAULT_SETTINGS, ...at },
      { phase: 'ready', latitude: 59.33, longitude: 18.07, baseDate: new Date(2026, 11, 27), today: times, week: [times, times], widgetWeek: [times], past: [] },
      now,
    );
    expect(kept).toHaveLength(written);
    Platform.OS = was;
  });
});
