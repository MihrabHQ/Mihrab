/**
 * Who may be answered by the native side's own calculation (NativeDays.kt,
 * NativeDays.swift): the same list on both, and on it only an authority
 * compared at every place and day, at today's revision, with none off.
 */
import fs from 'fs';
import path from 'path';
import compared from '../contract-tests/native-methods/compared.json';
import { NATIVE_DAYS } from '../src/providers/nativeDays';
import { METHOD_REVISION } from '../src/providers/methodRevisions';

const read = (f: string) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const names = (s: string) => [...s.matchAll(/"([a-z]+)"/g)].map(m => m[1]).sort();
const kotlin = names(/MAY_ANSWER: Set<String> = (.*)/.exec(read('android/app/src/main/java/com/prayer_times/NativeDays.kt'))![1]);
const swift = names(/let mayAnswer: Set<String> = (.*)/.exec(read('ios/Methods/NativeDays/NativeDays.swift'))![1]);
type Record_ = { revision: number; places: number; days: number; kotlin: number; swift: number };

it('one list on every side', () => {
  expect(swift).toEqual(kotlin);
  expect([...NATIVE_DAYS].sort()).toEqual(kotlin);
});

it('only what was compared whole, at this revision, and never differed', () => {
  for (const a of kotlin) {
    const c = (compared as Record<string, Record_>)[a];
    expect(c).toMatchObject({ revision: METHOD_REVISION[a as keyof typeof METHOD_REVISION], kotlin: 0, swift: 0 });
  }
});

it('the copies are of the revisions the app computes', () => {
  for (const f of ['android/app/src/main/java/mihrab/methods/Api.kt', 'ios/Methods/Api.swift']) {
    const s = /REVISIONS[^=]*= (?:mapOf\()?(.*)/.exec(read(f))![1];
    const theirs = Object.fromEntries([...s.matchAll(/"([a-z]+)"(?: to|:) (\d+)/g)].map(m => [m[1], Number(m[2])]));
    for (const [a, r] of Object.entries(METHOD_REVISION)) expect([a, theirs[a]]).toEqual([a, r]);
  }
});
