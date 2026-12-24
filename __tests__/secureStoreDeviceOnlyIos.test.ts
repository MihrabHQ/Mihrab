/**
 * iPhone, iPad and Mac: this device's sync identity stays on this device
 * (security review, Dec 2026).
 *
 * A Keychain item with no accessibility of its own goes into an encrypted
 * backup and comes back on another phone, where two devices would be one
 * to their peers. The sync keys are stored "this device only"; the records
 * kept in the same store are not, because they are what a backup is for.
 */
import fs from 'fs';
import path from 'path';
import { SENSITIVE_KEYS } from '../src/storage/sensitiveKeys';

const mm = fs.readFileSync(path.join(__dirname, '..', 'ios/PrayerApp/SecureStore.mm'), 'utf8');

describe('the Keychain store on Apple platforms', () => {
  it('names the same device-only keys as the app', () => {
    const block = /MihrabDeviceOnlyKeys\(void\) \{[\s\S]*?setWithArray:@\[([\s\S]*?)\]\];/.exec(mm)?.[1] ?? '';
    const named = [...block.matchAll(/@"([^"]+)"/g)].map(m => m[1]).sort();
    expect(named).toEqual([...SENSITIVE_KEYS].sort());
  });

  it('stores those, and only those, as this device only: on a first write and on every later one', () => {
    expect(mm).toMatch(/NSDictionary \*deviceOnly = \[MihrabDeviceOnlyKeys\(\) containsObject:key\]\s+\? @\{ \(__bridge id\)kSecAttrAccessible : \(__bridge id\)kSecAttrAccessibleWhenUnlockedThisDeviceOnly \}\s+: @\{\};/);
    expect(mm).toContain('[change addEntriesFromDictionary:deviceOnly];');
    expect(mm).toContain('[item addEntriesFromDictionary:deviceOnly];');
    expect(mm.match(/kSecAttrAccessible\b/g)).toHaveLength(1);
  });
});
