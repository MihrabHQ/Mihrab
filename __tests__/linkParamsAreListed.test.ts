/**
 * What a mihrab:// link can carry (security review, Dec 2026).
 *
 * The scheme is BROWSABLE on Android and registered on iOS: any web page
 * and any app can open a link, not only the app's own widgets and
 * notifications. So every parameter a link can set is listed here, and a
 * new one fails this test until somebody has asked what a stranger's page
 * could do with it. Two already do more than choose a page, and are
 * marked: they are safe to repeat and lose nothing, and that is the bar.
 * A parameter that sent, deleted, paired, imported or bought something
 * must never be reachable from a link.
 */
jest.mock('../src/quran/pages', () => ({ findPageForAyah: () => 1 }));
jest.mock('../src/quran/khatmahTarget', () => ({ khatmahContinueTarget: () => ({}) }));
jest.mock('../src/quran/quranState', () => ({ getQuranState: () => ({}), hydrateQuranState: async () => {} }));
jest.mock('../src/quran/khatmahProgress', () => ({ activeKhatmah: () => null }));
jest.mock('../src/tasbih/tasbihStore', () => ({ hydrateTasbihState: async () => {}, setActiveTasbih: () => {} }));

import { linking } from '../src/navigation/linking';

type Route = { path?: string; parse?: Record<string, unknown>; screens?: Record<string, unknown> };

function carried(): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  const walk = (screens: Record<string, unknown>) => {
    for (const [name, v] of Object.entries(screens)) {
      const c: Route = typeof v === 'string' ? { path: v } : (v as Route);
      const params = [...(c.path ?? '').matchAll(/:(\w+)/g)].map(m => m[1]);
      const all = [...new Set([...params, ...Object.keys(c.parse ?? {})])].sort();
      if (all.length) out[name] = all;
      if (c.screens) walk(c.screens);
    }
  };
  walk(linking.config!.screens as Record<string, unknown>);
  return out;
}

describe('what a link from anywhere can set', () => {
  it('is this list and nothing more', () => {
    expect(carried()).toEqual({
      DhikrTab: ['category', 'view'],
      HadithReader: ['id'],
      QuranSurah: [
        'initialPage',
        'playFromAyah', // ACTS: starts the recitation aloud. The Tilawah widget's play control.
        'scrollToAyah',
        'sessionKhatmah', // ACTS: opens the page as the khatmah's reading session.
        'surahNumber',
        'tafsirAyah',
      ],
      // The month on its shareable page, with the buttons to send it: a page like
      // another. It was taken for the phone's share sheet and stripped, and the
      // link opened the table.
      MonthTimes: ['share'],
      CardEditor: ['subject'],
    });
  });
});
