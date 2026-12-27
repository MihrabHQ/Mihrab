import fs from 'fs';
import path from 'path';
import { plainFrame, plainHero, plainTop } from '../src/screens/home/plainHero';
import { patternFade, patternPath, patternTile } from '../src/screens/home/HeroPlain';
import { luminance, skyColorAt, skyFrame, skyInkAt, skyMoment } from '../src/screens/home/skyModel';
import { resolveThemePaletteForMode } from '../src/theme/appPalette';

jest.mock('react-native-svg', () => ({ __esModule: true, default: 'Svg', Path: 'Path' }));

const ACCENTS = ['green', 'teal', 'blue', 'amber', 'rose', 'violet', 'custom'] as const;
const paletteOf = (dark: boolean, accent: (typeof ACCENTS)[number], opts: { black?: boolean; tinted?: boolean; hex?: string } = {}) =>
  resolveThemePaletteForMode(
    {
      appearance: dark ? 'dark' : 'light',
      useSystemDynamicTheme: false,
      pureBlackDark: !!opts.black,
      appAccentId: accent,
      appAccentCustomHex: opts.hex ?? '#ffee00',
      tintedSurfaces: !!opts.tinted,
    },
    dark,
  );
const day = { Fajr: '06:04', Sunrise: '08:38', Dhuhr: '11:53', Asr: '12:49', Maghrib: '14:58', Isha: '17:16' };
const frameAt = (iso: string) => {
  const at = new Date(iso);
  return skyFrame(skyMoment(day, at, '06:04'), at, { latitude: 59.33, longitude: 18.07 });
};

it('is the same block at noon and at night, with no sun, moon or star', () => {
  const { color } = plainHero(paletteOf(false, 'green'));
  for (const iso of ['2026-12-26T12:00:00', '2026-12-26T15:10:00', '2026-12-26T23:00:00']) {
    const f = plainFrame(frameAt(iso), color);
    expect(f.body.kind).toBe('none');
    expect(f.stars).toBe(0);
    for (const y of [0, 0.3, 0.6, 1]) expect(skyColorAt(f, y).toLowerCase()).toBe(color.toLowerCase());
  }
});

it('takes white words at AA in every colour, light and dark, muted ones too', () => {
  for (const dark of [false, true]) {
    for (const accent of ACCENTS) {
      for (const hex of accent === 'custom' ? ['#ffee00', '#ffffff', '#000000', '#ff00ff'] : ['']) {
        const { color, accent: own } = plainHero(paletteOf(dark, accent, { tinted: true, hex: hex || undefined }));
        expect(own).toBeNull();
        expect(1.05 / (luminance(color) + 0.05)).toBeGreaterThanOrEqual(5.5);
        expect(luminance(plainHero(paletteOf(dark, accent, { tinted: true, hex: hex || undefined })).chip)).toBeLessThan(luminance(color));
        const ink = skyInkAt(plainFrame(frameAt('2026-12-26T12:00:00'), color), 0.5, 0.05);
        expect(ink.text).toBe('#FFFFFF');
        expect(ink.muted).not.toBe('rgba(255,255,255,1)');
      }
    }
  }
});

it('is black on the pure black page, with its details in the theme\u2019s colour and the countdown white', () => {
  for (const accent of ACCENTS) {
    const palette = paletteOf(true, accent, { black: true, tinted: true });
    const plain = plainHero(palette);
    expect(plain.color).toBe('#000000');
    expect(plain.accent).toBe(palette.accentSolid);
    expect(skyInkAt(plainFrame(frameAt('2026-12-26T12:00:00'), plain.color), 0.5, 0.05).text).toBe('#FFFFFF');
  }
});

it('has an edge only where the block and the page are both black', () => {
  for (const accent of ACCENTS) {
    expect(plainHero(paletteOf(true, accent, { black: true, tinted: true })).edge).toMatch(/^rgba\(/);
    expect(plainHero(paletteOf(true, accent)).edge).toBeNull();
    expect(plainHero(paletteOf(false, accent)).edge).toBeNull();
  }
});

it('begins in the air under the top row, never over the page\u2019s top', () => {
  // Status bar 62 and 12, a row of 28 and 12: the band is at 114, the block a little over it and clear of the row at 102.
  expect(plainTop(74, 40)).toBeGreaterThanOrEqual(102);
  expect(plainTop(74, 40)).toBeLessThan(114);
  expect(plainTop(4, 0)).toBe(0);
});

it('draws the pattern the same on both sides, and nothing in no room', () => {
  expect(patternPath(400, 0)).toBe('');
  const xs = [...patternPath(400, 56).matchAll(/M(-?[\d.]+) 16h24/g)].map(m => Number(m[1]) + 12);
  expect(xs.length).toBeGreaterThan(6);
  expect(xs.map(x => 400 - x).sort((a, b) => a - b)).toEqual(xs);
});

it('is whole down to the words on a low hero, and fades from higher up on a tall one', () => {
  expect(patternFade(0)).toEqual({ from: 0, to: 0 });
  for (const room of [40, 70, 90]) expect(patternFade(room)).toEqual({ from: room, to: room + 56 });
  let from = 90;
  for (const room of [120, 175, 240, 420]) {
    const fade = patternFade(room);
    expect(fade.from).toBeGreaterThan(from);
    expect(fade.from).toBeLessThan(room * 0.85);
    expect(fade.to).toBeGreaterThan(room);
    from = fade.from;
  }
});

it('fills the room over the words with whole rows of stars, on a low band and a tall one', () => {
  for (const room of [40, 70, 96, 200, 420]) {
    const tile = patternTile(room);
    expect(room / tile).toBeCloseTo(Math.round(room / tile), 5);
    expect(tile).toBeGreaterThanOrEqual(40);
    expect(tile).toBeLessThanOrEqual(75);
  }
});

it('the sky is the Sky theme\u2019s', () => {
  const src = fs.readFileSync(path.join(__dirname, '../src/screens/home/HeroToday.tsx'), 'utf8');
  expect(src).toContain('const skyless = !skyTheme;');
});
