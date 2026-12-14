/**
 * Downloads, opened before the riwayah store had been read from disk
 * (straight from Settings, or from a download's notification), offered
 * "Download" for every muṣḥaf already on the device — seen on an emulator
 * with all four installed.
 *
 * The section subscribes to the store, but its cards are the same elements
 * from one render to the next, so React skips them; a card has to follow
 * the store itself.
 */
import { readFileSync } from 'fs';
import path from 'path';

const source = readFileSync(
  path.join(__dirname, '..', 'src', 'quran', 'RiwayahDownloadSection.tsx'),
  'utf8',
);

describe('a riwayah card', () => {
  it('subscribes to the store itself, not only through the section', () => {
    const card = source.slice(source.indexOf('function RiwayahCard('));
    const body = card.slice(0, card.indexOf('const installed = riwayahProvenance('));
    expect(body.length).toBeGreaterThan(0);
    expect(body).toMatch(/\n\s*useRiwayahAvailability\(\);/);
  });
});
