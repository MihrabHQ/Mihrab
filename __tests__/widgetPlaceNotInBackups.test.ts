/**
 * The place the widgets' later days are worked out at stays out of backups
 * (security review, December 2026).
 *
 * So that a card can go on by itself for the days after the app's last, the
 * app hands the widgets `further`: a place, with its latitude and longitude.
 * The payload it rides on is kept where a backup takes it (Android's shared
 * preferences, the iPhone's group defaults), and a position is stored
 * encrypted everywhere else. So each side cuts `further` off the END of the
 * payload and keeps it in a file no backup carries. Held here: the app writes
 * it last, as the text each side looks for, and no reader on either side
 * goes round the one place that puts the two together again. The cutting
 * itself is tested where it runs (WidgetPayloadApartTest.kt,
 * contract-tests/swift-widgets).
 */
import fs from 'fs';
import path from 'path';
import { Platform } from 'react-native';
import { syncPrayerWidget } from '../src/widget/syncPrayerWidget';
import { getPrayerWidgetModule } from '../src/native/PrayerWidget';
import { widgetFurther } from '../src/widget/widgetFurther';

jest.mock('../src/native/PrayerWidget', () => ({ getPrayerWidgetModule: jest.fn() }));
jest.mock('../src/widget/widgetFurther', () => ({ widgetFurther: jest.fn() }));

const root = path.join(__dirname, '..');
const read = (file: string) => fs.readFileSync(path.join(root, file), 'utf8');
const TODAY = { Fajr: '05:12', Sunrise: '07:05', Dhuhr: '12:32', Asr: '15:50', Maghrib: '18:35', Isha: '20:15' };
const FURTHER = { place: { authority: 'sweden', lat: 59.3293, lon: 18.0686, tz: 'Europe/Stockholm' }, to: '2027-12-31' };

describe('what the app writes', () => {
  const setDataV2 = jest.fn(async (_v1: string, _v2: string) => {});
  beforeEach(() => {
    setDataV2.mockClear();
    Platform.OS = 'android';
    (getPrayerWidgetModule as jest.Mock).mockReturnValue({ setData: jest.fn(), setDataV2 });
  });
  const written = async (further: unknown) => {
    (widgetFurther as jest.Mock).mockResolvedValue(further);
    await syncPrayerWidget(TODAY, TODAY, new Date(2026, 3, 9, 13, 0), 'Stockholm', { lat: 59.3293, lng: 18.0686 }, undefined, [TODAY, TODAY]);
    return setDataV2.mock.calls[0][1];
  };

  it('puts the place last, as the text each side cuts at', async () => {
    const v2 = await written(FURTHER);
    const tail = `,"further":${JSON.stringify(FURTHER)}}`;
    expect(v2.endsWith(tail)).toBe(true);
    const rest = `${v2.slice(0, -tail.length)}}`;
    // What is left is the whole payload, and has no position in it.
    expect(JSON.parse(rest).schemaVersion).toBe(2);
    expect(rest).not.toMatch(/further|59\.3293|18\.0686|"lat"|"lon"/);
    expect(JSON.parse(v2).further).toEqual(FURTHER);
  });

  it('writes the payload as it always was where there is none', async () => {
    const v2 = await written(null);
    expect(v2).not.toContain('further');
    expect(JSON.parse(v2).schemaVersion).toBe(2);
  });
});

describe('Android', () => {
  const dir = 'android/app/src/main/java/com/prayer_times';
  const files = (d: string): string[] =>
    fs.readdirSync(path.join(root, d), { withFileTypes: true }).flatMap(e => (e.isDirectory() ? files(`${d}/${e.name}`) : e.name.endsWith('.kt') ? [`${d}/${e.name}`] : []));

  it('only the payload source reads the stored payload', () => {
    const readers = files(dir).filter(f => /getString\(\s*(WidgetPayloadSource\.)?PREFS_KEY_V2/.test(read(f)));
    expect(readers).toEqual([`${dir}/WidgetPayloadSource.kt`]);
  });

  it('the module stores the payload without the place, and the place where no backup goes', () => {
    const module = read(`${dir}/PrayerWidgetModule.kt`);
    expect(module).toContain('WidgetPayloadSource.apart(v2)');
    expect(module).toContain('WidgetPayloadSource.keepFurther(reactContext, further)');
    expect(module).not.toMatch(/putString\(WidgetPayloadSource\.PREFS_KEY_V2, v2\)/);
    expect(read(`${dir}/WidgetPayloadSource.kt`)).toMatch(/File\(context\.noBackupFilesDir, FURTHER_FILE\)/);
  });
});

describe('iPhone', () => {
  it('the module stores the payload without the place, in a file marked as not for backup', () => {
    const module = read('ios/PrayerApp/PrayerWidget.mm');
    expect(module).toContain('NSString *payload = MihrabStoreWidgetFurther(v2);');
    expect(module).toContain('[store setObject:payload forKey:@"prayer_widget_payload_v2"]');
    expect(module).not.toContain('setObject:v2 forKey');
    expect(module).toContain('NSURLIsExcludedFromBackupKey');
  });

  it('the widget reads the place from that file', () => {
    const swift = read('ios/Methods/WidgetDays/FurtherDays.swift');
    expect(swift).toContain('appendingPathComponent("widget-further.json")');
    expect(read('ios/PrayerApp/PrayerWidget.mm')).toContain('kMihrabFurtherFile = @"widget-further.json"');
  });
});
