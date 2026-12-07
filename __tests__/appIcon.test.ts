/**
 * The app's icon as a choice (Settings › Appearance › App icon): every icon
 * the picker lists exists as a picture, as an Android resource and as a
 * launcher alias, and the launcher entry people already have keeps its name.
 */
import { existsSync, readdirSync, readFileSync } from 'fs';
import path from 'path';
import { APP_ICON_DESIGNS, APP_ICON_IMAGES } from '../src/appIcon/appIcons.generated';
import { designForMaker } from '../src/appIcon/forMaker';

const ROOT = path.join(__dirname, '..');
const read = (p: string) => readFileSync(path.join(ROOT, p), 'utf8');
const MANIFEST = read('android/app/src/main/AndroidManifest.xml');
const RES = 'android/app/src/main/res';
const ids = APP_ICON_DESIGNS.flatMap(d => d.colours.map((_, i) => `${d.id}_${i}`));

test('twelve designs in four colours, six in a phone’s style and six more', () => {
  expect(APP_ICON_DESIGNS.map(d => d.id)).toEqual([
    'pixel', 'samsung', 'graphene', 'glossy', 'dots', 'glass', 'hilal', 'kaaba', 'dome', 'fanous', 'tasbih', 'quran',
  ]);
  expect(APP_ICON_DESIGNS.every(d => d.colours.length === 4)).toBe(true);
  expect(APP_ICON_DESIGNS.filter(d => d.group === 'system')).toHaveLength(6);
  expect(Object.keys(APP_ICON_IMAGES).sort()).toEqual([...ids].sort());
});

test.each(ids)('%s has its preview, its Android icon and its launcher alias', id => {
  expect(existsSync(path.join(ROOT, `assets/app-icons/${id}.png`))).toBe(true);
  expect(existsSync(path.join(ROOT, `${RES}/mipmap-xxxhdpi/ic_alt_${id}.png`))).toBe(true);
  expect(existsSync(path.join(ROOT, `${RES}/mipmap-xxxhdpi/ic_alt_${id}_fg.png`))).toBe(true);
  expect(read(`${RES}/mipmap-anydpi-v26/ic_alt_${id}.xml`)).toContain(`@mipmap/ic_alt_${id}_fg`);
  const alias = MANIFEST.match(new RegExp(`<activity-alias android:name="\\.Icon_${id}"[\\s\\S]*?</activity-alias>`))?.[0] ?? '';
  expect(alias).toContain('android:enabled="false"');
  expect(alias).toContain(`android:icon="@mipmap/ic_alt_${id}"`);
  expect(alias).toContain('android:targetActivity=".AppActivity"');
  expect(alias).toContain('android.intent.category.LAUNCHER');
});

test('no alias or resource is left over from an icon the list no longer has', () => {
  const aliases = [...MANIFEST.matchAll(/<activity-alias android:name="\.Icon_([a-z0-9_]+)"/g)].map(m => m[1]);
  expect(aliases.sort()).toEqual([...ids].sort());
  const xml = readdirSync(path.join(ROOT, RES, 'mipmap-anydpi-v26')).filter(f => f.startsWith('ic_alt_'));
  expect(xml.sort()).toEqual(ids.map(id => `ic_alt_${id}.xml`).sort());
});

describe('the launcher entry people already have', () => {
  test('`.MainActivity` is the default alias, enabled, and the real activity is `.AppActivity` with no launcher filter of its own', () => {
    const def = MANIFEST.match(/<activity-alias android:name="\.MainActivity"[\s\S]*?<\/activity-alias>/)?.[0] ?? '';
    expect(def).toContain('android:enabled="true"');
    expect(def).toContain('android:targetActivity=".AppActivity"');
    expect(def).toContain('android.intent.category.LAUNCHER');
    const real = MANIFEST.match(/<activity\s+android:name="\.AppActivity"[\s\S]*?<\/activity>/)?.[0] ?? '';
    expect(real).toContain('android:scheme="mihrab"');
    expect(real).not.toContain('android.intent.category.LAUNCHER');
    expect(MANIFEST).not.toMatch(/<activity\s+android:name="\.MainActivity"/);
  });

  test('nothing opens the app by the alias’s name: it is switched off while another icon is chosen', () => {
    const dir = path.join(ROOT, 'android/app/src/main/java/com/prayer_times');
    const offenders = readdirSync(dir, { recursive: true } as never)
      .map(String)
      .filter(f => f.endsWith('.kt'))
      .filter(f => /MainActivity::class\.java/.test(readFileSync(path.join(dir, f), 'utf8')));
    expect(offenders).toEqual([]);
    expect(read('android/app/src/main/java/com/prayer_times/AppActivity.kt')).toContain('class AppActivity : MainActivity()');
  });

  test('the Do Not Disturb rule is pointed at the real activity before the default alias can go', () => {
    const module = read('android/app/src/main/java/com/prayer_times/AppIconModule.kt');
    expect(module.indexOf('PrayerSilence.pointRuleAtApp')).toBeGreaterThan(0);
    expect(module.indexOf('PrayerSilence.pointRuleAtApp')).toBeLessThan(module.indexOf('COMPONENT_ENABLED_STATE_DISABLED'));
  });
});

test('the design offered first follows the phone’s maker; a maker not known gets none', () => {
  expect(designForMaker('Google google')).toBe('pixel');
  expect(designForMaker('samsung samsung')).toBe('samsung');
  expect(designForMaker('Nothing Nothing')).toBe('dots');
  for (const m of ['Xiaomi Redmi', 'OPPO', 'vivo', 'HONOR', 'HUAWEI', 'OnePlus', 'realme', 'POCO']) expect(designForMaker(m)).toBe('glossy');
  expect(designForMaker('Fairphone')).toBeNull();
  expect(designForMaker('')).toBeNull();
});
