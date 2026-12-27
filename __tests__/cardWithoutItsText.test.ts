/**
 * A card is never made with its ayah left out: where the text cannot be had,
 * there is no card, and the editor says so (`dailyCard.textNotHere`). Seen in
 * Mihrab Web with its texts not fetched: a picture with a heading, credits,
 * and nothing between them (2026-12-26).
 */
jest.mock('../src/daily/card/cardText', () => ({
  ...jest.requireActual('../src/daily/card/cardText'),
  loadAyahCardText: jest.fn(),
}));
// The reader's riwāyah as chosen, its muṣḥaf not on the device.
jest.mock('../src/quran/riwayat', () => ({ ...jest.requireActual('../src/quran/riwayat'), resolveRiwayah: (r: string) => r }));

import { loadCardBase } from '../src/daily/card/cardContent';
import { loadAyahCardText } from '../src/daily/card/cardText';
import { resolveTafsirEdition } from '../src/quran/tafsir';

const load = loadAyahCardText as jest.Mock;
const answer = (text: string) => ({ kind: 'ayah', arabic: [{ ayah: 12, text }], hafs: [12, 12], missing: !text, translation: null, translationMissing: 'none', tafsir: null });
const opts = { translationId: 'en.sahih', tafsir: resolveTafsirEdition(null as never, 'en'), language: 'en' };

it.each(['hafs', 'warsh'] as const)('%s: no text at all is no card', async riwayah => {
  load.mockResolvedValue(answer(''));
  await expect(loadCardBase({ kind: 'ayah', surah: 49, from: 12, to: 12 }, { ...opts, riwayah })).resolves.toBeNull();
});

it('Ḥafṣ stands in for a riwāyah that is not here', async () => {
  load.mockResolvedValueOnce(answer('')).mockResolvedValueOnce(answer('نص'));
  const base = await loadCardBase({ kind: 'ayah', surah: 49, from: 12, to: 12 }, { ...opts, riwayah: 'warsh' });
  expect(base).toMatchObject({ riwayah: 'hafs', missing: true });
});
