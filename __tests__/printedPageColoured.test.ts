/**
 * Issue #159: a printed page counts as coloured only once its words are.
 *
 * The line widths of a printed page are measured once and cached under a
 * key that says whether the page is coloured. The colours' switch is on
 * from the first frame, but each surah's rule data arrives a moment later,
 * so the key must follow the data, not the switch. Keyed on the switch, the
 * plain measurement was kept for the coloured lines and Warsh page 295's
 * second line ran off the page.
 */
import { NO_TAJWEED, pageIsColoured } from '../src/quran/MushafUnicodePage';

const rows = [
  { ayahs: [] },
  { ayahs: [{ surah: 18, ayah: 16 }] },
  { ayahs: [{ surah: 18, ayah: 16 }, { surah: 18, ayah: 17 }] },
];

describe('pageIsColoured', () => {
  it('is plain while the colours are off', () => {
    expect(pageIsColoured(NO_TAJWEED, rows)).toBe(false);
  });

  it('is plain while any ayah on the page has no runs yet', () => {
    const halfLoaded = (_surah: number, ayah: number) => (ayah === 16 ? [] : null);
    expect(pageIsColoured(halfLoaded, rows)).toBe(false);
  });

  it('is coloured once every ayah on the page has its runs', () => {
    expect(pageIsColoured(() => [], rows)).toBe(true);
  });
});
