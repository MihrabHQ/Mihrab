/**
 * iPhone, iPad and Mac: the place the background last saw is in no backup
 * (security review, Dec 2026).
 *
 * BackgroundLocation.swift kept it, as coordinates, in UserDefaults, which
 * goes into an iCloud backup and a backup to a computer. It is now in a
 * file of its own, in a folder that says itself that it is not for backup.
 * Held here by the source: no coordinate goes back into UserDefaults, and
 * the folder's mark is read back before anything is written to it.
 */
import fs from 'fs';
import path from 'path';

const swift = fs.readFileSync(path.join(__dirname, '..', 'ios/PrayerApp/BackgroundLocation.swift'), 'utf8');
const COORDINATE_KEYS = ['placeLat', 'placeLng', 'placeAt', 'handoffAt', 'handoffLat', 'handoffLng'];

describe('the background-location place on Apple platforms', () => {
  it('never reads or writes a coordinate through UserDefaults', () => {
    for (const key of COORDINATE_KEYS) {
      expect(swift).not.toMatch(new RegExp(`defaults\\.[a-zA-Z]+\\([^)\\n]*Key\\.${key}\\b`));
    }
    // Only the switch is left there.
    const viaDefaults = swift.match(/defaults\.(?:set|bool|double|object)\([^)\n]*Key\.(\w+)/g) ?? [];
    expect(viaDefaults.length).toBeGreaterThan(0);
    for (const use of viaDefaults) expect(use).toMatch(/Key\.enabled$/);
  });

  it('moves every one of them out of UserDefaults, and removes it there', () => {
    const moved = /PlaceStore\(\s*movingFrom: UserDefaults\.standard,\s*keys: \[([^\]]+)\]/.exec(swift)?.[1] ?? '';
    for (const key of COORDINATE_KEYS) expect(moved).toContain(`Key.${key}`);
    expect(swift).toContain('defaults.removeObject(forKey: key)');
  });

  it('writes only to a folder that itself says it is not for backup', () => {
    const kept = swift.slice(swift.indexOf('static func kept('));
    expect(kept).toContain('values.isExcludedFromBackup = true');
    expect(kept).toContain('removeAllCachedResourceValues()');
    expect(kept).toMatch(/guard try dir\.resourceValues\(forKeys: \[\.isExcludedFromBackupKey\]\)\.isExcludedFromBackup == true else \{ return nil \}/);
    expect(swift).toContain('file = PlaceStore.kept(folder)?.appendingPathComponent("place.plist")');
  });
});
