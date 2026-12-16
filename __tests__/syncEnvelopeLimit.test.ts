/**
 * One limit on a file in the sync folder, on every platform (security
 * review follow-up, Dec 2026).
 *
 * The folder is shared, so a file in it may be anyone's. Each native reader
 * read a file whole before the app looked at it; each now stops at
 * `MAX_ENVELOPE_BYTES`, and the number is the app's. Held here: the four
 * copies of it agree, and each reader reads through its bounded path.
 */
import fs from 'fs';
import path from 'path';
import { MAX_ENVELOPE_BYTES } from '../src/sync/envelope';

const read = (p: string) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
const product = (expr: string) => expr.split('*').reduce((n, f) => n * Number(f.trim()), 1);

describe('the sync folder\'s size limit', () => {
  const kotlin = read('android/app/src/main/java/com/prayer_times/SyncFolderModule.kt');
  const swift = read('ios/PrayerApp/SyncFolder.swift');
  const electron = read('desktop/electron/services.js');

  it('is the same number in the app and in each native reader', () => {
    const found = [
      kotlin.match(/const val MAX_ENVELOPE_BYTES = ([\d *]+)/),
      swift.match(/static let maxEnvelopeBytes = ([\d *]+)/),
      electron.match(/const MAX_ENVELOPE_BYTES = ([\d *]+)/),
    ];
    for (const m of found) {
      expect(m).not.toBeNull();
      expect(product(m![1])).toBe(MAX_ENVELOPE_BYTES);
    }
  });

  it('is far above a real envelope and below what a phone can hold twice over', () => {
    expect(MAX_ENVELOPE_BYTES).toBeGreaterThanOrEqual(4 * 1024 * 1024);
    expect(MAX_ENVELOPE_BYTES).toBeLessThanOrEqual(32 * 1024 * 1024);
  });

  it('is what each reader stops at, with nothing read whole', () => {
    const kRead = kotlin.slice(kotlin.indexOf('override fun read('), kotlin.indexOf('override fun write('));
    expect(kRead).toContain('readAtMost(it, MAX_ENVELOPE_BYTES)');
    expect(kRead).toContain('"too_large"');
    expect(kRead).not.toMatch(/readText\(|readBytes\(/);

    const sRead = swift.slice(swift.indexOf('@objc(read:name:resolver:rejecter:)'), swift.indexOf('@objc(write:name:contents:resolver:rejecter:)'));
    expect(sRead).toContain('Self.readAtMost(url, Self.maxEnvelopeBytes)');
    expect(sRead).toContain('"too_large"');
    expect(sRead).not.toMatch(/String\(contentsOf|Data\(contentsOf/);

    const eRead = electron.slice(electron.indexOf('async function readEntry('), electron.indexOf('async function writeEntry('));
    expect(eRead).toContain('total > MAX_ENVELOPE_BYTES');
    expect(eRead).not.toMatch(/readFile\(/);
  });
});
