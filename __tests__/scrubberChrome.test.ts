/**
 * The mushaf page bar takes the selected theme in the PAGE's mode, not the
 * app's. A night page under a light app used to get the deep light-mode
 * accent (invisible on dark) and unthemed surfaces — the surah bubble's
 * colours fell apart at exactly that mismatch.
 */
import { resolveThemePaletteForMode } from '../src/theme/appPalette';
import { hexToOklch } from '../src/theme/oklch';
import { contrastRatio } from '../src/theme/themeMap';
import {
  pageOrnament,
  scrubberChrome,
  TONE_CHROME,
  TONE_PAGE_BG,
  toneIsDark,
} from '../src/quran/mushafTone';

const verdantGreen = {
  appearance: 'light' as const,
  useSystemDynamicTheme: false,
  pureBlackDark: false,
  appAccentId: 'green' as const,
  appAccentCustomHex: '#22c55e',
  tintedSurfaces: true,
};

describe('scrubber chrome follows the page mode, not the app mode', () => {
  it('night page under a LIGHT app takes the dark accent and dark themed surfaces', () => {
    const page = resolveThemePaletteForMode(verdantGreen, toneIsDark('night'));
    const c = scrubberChrome('night', page);
    expect(c.accent).toBe('#46A081'); // the lifted dark accent, not #1F5F4A
    expect(c.card).not.toBe(TONE_CHROME.night.card); // themed, not the plain tone
    // And themed in the accent's hue.
    const diff = Math.abs(((hexToOklch(c.card).h - hexToOklch('#46A081').h + 540) % 360) - 180);
    expect(diff).toBeLessThanOrEqual(12);
  });

  it('paper page takes the light accent over the tone\'s own chrome', () => {
    const page = resolveThemePaletteForMode(verdantGreen, toneIsDark('paper'));
    const c = scrubberChrome('paper', page);
    expect(c.accent).toBe('#1F5F4A');
    expect(c.card).toBe(TONE_CHROME.paper.card);
    expect(c.ink).toBe(TONE_CHROME.paper.ink);
  });

  it('classic (no colour theme) on a night page: dark accent, plain night chrome', () => {
    const page = resolveThemePaletteForMode({ ...verdantGreen, tintedSurfaces: false }, true);
    const c = scrubberChrome('night', page);
    expect(c.accent).toBe('#46A081');
    expect(c.card).toBe(TONE_CHROME.night.card);
  });

  it('every preset keeps AA ink on its themed night surfaces', () => {
    for (const id of ['green', 'teal', 'blue', 'amber', 'rose', 'violet'] as const) {
      const page = resolveThemePaletteForMode({ ...verdantGreen, appAccentId: id }, true);
      const c = scrubberChrome('night', page);
      expect(c.ink).toBe(page.textSolid);
      expect(c.control).toBe(String(page.controlBg));
    }
  });
});

describe('the page ornament is the accent the plate and the bands wear', () => {
  const PRESETS = ['green', 'teal', 'blue', 'amber', 'rose', 'violet'] as const;
  const TONES = ['paper', 'sepia', 'night'] as const;
  const every = TONES.flatMap(tone =>
    PRESETS.flatMap(id => [true, false].map(tinted => [tone, id, tinted] as const)),
  );
  const paletteFor = (tone: (typeof TONES)[number], id: (typeof PRESETS)[number], tinted: boolean) =>
    resolveThemePaletteForMode(
      { ...verdantGreen, appAccentId: id, tintedSurfaces: tinted },
      toneIsDark(tone),
    );

  it.each(every)('%s, %s, themed %s: one hue, and readable as small text', (tone, id, tinted) => {
    const page = paletteFor(tone, id, tinted);
    const accent = scrubberChrome(tone, page).accent;
    const ornament = pageOrnament(tone, page);
    expect(contrastRatio(ornament, TONE_PAGE_BG[tone])).toBeGreaterThanOrEqual(4.5);
    // The accent itself wherever it can be read; its own hue where not.
    if (contrastRatio(accent, TONE_PAGE_BG[tone]) >= 4.5) expect(ornament).toBe(accent);
    const turn = Math.abs(((hexToOklch(ornament).h - hexToOklch(accent).h + 540) % 360) - 180);
    expect(turn).toBeLessThanOrEqual(6);
  });

  it('is read against the ground the page has, not the tone\'s usual one', () => {
    const page = paletteFor('night', 'green', true);
    expect(contrastRatio(pageOrnament('night', page, '#2a3350'), '#2a3350')).toBeGreaterThanOrEqual(4.5);
  });
});
