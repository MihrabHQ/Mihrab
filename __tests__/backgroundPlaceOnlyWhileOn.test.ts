/**
 * The native side has a place only while "My location" in the background
 * is on (security review, Dec 2026).
 *
 * The app handed its coordinates to the native side at every launch,
 * whether or not the setting had ever been turned on, and the native side
 * kept them in a plain file. Held here: nothing is handed over while the
 * setting is off, the place is said before the native side is turned on,
 * and both platforms drop what they hold when it goes off.
 */
import fs from 'fs';
import path from 'path';

const mockCalls: string[] = [];
jest.mock('../src/native/BackgroundLocation', () => ({
  __esModule: true,
  setBackgroundPlace: (lat: number, lng: number) => void mockCalls.push(`place ${lat},${lng}`),
  setBackgroundLocationEnabled: async (on: boolean) => {
    mockCalls.push(`enabled ${on}`);
    return on;
  },
  confirmBackgroundPlace: () => {},
  backgroundLocationStatus: async () => ({ offered: true, enabled: false, permitted: true }),
  requestAlwaysLocation: async () => true,
  onBackgroundLocationMoved: () => () => {},
  takePendingBackgroundMove: async () => null,
  endBackgroundLocationTask: () => {},
}));

import AsyncStorage from '../src/storage/appStorage';
import { syncBackgroundLocation, turnOffBackgroundLocation, WISH_KEY } from '../src/location/backgroundLocation';

const HERE = { locationMode: 'automatic' as const, lastFetchedLatitude: 59.33, lastFetchedLongitude: 18.06 };

beforeEach(async () => {
  mockCalls.length = 0;
  await AsyncStorage.removeItem(WISH_KEY);
});

describe('the place and the switch', () => {
  it('never asked for: the native side is told to be off, and given no place', async () => {
    await syncBackgroundLocation(HERE);
    expect(mockCalls).toEqual(['enabled false']);
  });

  it('asked for: the place first, then on', async () => {
    await AsyncStorage.setItem(WISH_KEY, '1');
    await syncBackgroundLocation(HERE);
    expect(mockCalls).toEqual(['place 59.33,18.06', 'enabled true']);
  });

  it('a manual place is nobody\'s to follow: off, and no place', async () => {
    await AsyncStorage.setItem(WISH_KEY, '1');
    await syncBackgroundLocation({ ...HERE, locationMode: 'manual' });
    expect(mockCalls).toEqual(['enabled false']);
  });

  it('turned off: off, and nothing else', async () => {
    await AsyncStorage.setItem(WISH_KEY, '1');
    await turnOffBackgroundLocation();
    expect(mockCalls).toEqual(['enabled false']);
  });
});

describe('off drops the place on both platforms', () => {
  const read = (p: string) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');

  it('Android removes every coordinate key it writes', () => {
    const kt = read('android/app/src/main/java/com/prayer_times/BackgroundLocation.kt');
    const keys = /private val PLACE_KEYS = listOf\(([^)]+)\)/.exec(kt)?.[1] ?? '';
    const written = [...new Set([...kt.matchAll(/putLong\("((?:place|handoff)\w+)"/g)].map(m => m[1]))].sort();
    expect(written.length).toBeGreaterThan(0);
    expect([...keys.matchAll(/"(\w+)"/g)].map(m => m[1]).sort()).toEqual(written);
    expect(kt).toMatch(/if \(!on\) for \(key in PLACE_KEYS\) e\.remove\(key\)/);
  });

  it('the iPhone clears its store, and the file with it', () => {
    const swift = read('ios/PrayerApp/BackgroundLocation.swift');
    expect(swift).toMatch(/if !on \{ saved\.clear\(\) \}/);
    expect(swift).toMatch(/func clear\(\) \{[\s\S]*?values = \[:\][\s\S]*?removeItem\(at: file\)/);
  });
});
