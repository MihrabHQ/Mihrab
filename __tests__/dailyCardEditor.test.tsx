/**
 * The card editor (docs/daily-cards-plan.md §12.6 step 7). Jest cannot lay
 * out, so the fitting never finishes here; this holds the editor's own
 * decisions and that it renders every control for an ayah and a hadith.
 * The card itself is looked at on the emulator and simulators.
 */
import React from 'react';
import { act, create } from 'react-test-renderer';

jest.mock('../src/daily/card/cardText', () => {
  const actual = jest.requireActual('../src/daily/card/cardText');
  return {
    ...actual,
    loadAyahCardText: jest.fn(async () => ({ kind: 'ayah', arabic: [{ ayah: 1, text: 'وَٱلْعَصْرِ' }], hafs: [1, 1], translation: 'By time', tafsir: 'Allah swears by time.', missing: false })),
    loadHadithCardText: jest.fn(async () => ({ kind: 'hadith', arabic: 'إنما الأعمال بالنيات', translation: 'Actions are by intentions', textLang: 'en', explanation: 'A rule.', attribution: 'Agreed upon', grade: 'Authentic', version: '2026-11-25' })),
  };
});

jest.mock('../src/context/PrayerSettingsContext', () => {
  const actual = jest.requireActual('../src/context/PrayerSettingsContext');
  const { DEFAULT_SETTINGS } = jest.requireActual('../src/settings/types');
  return {
    ...actual,
    ...require('../jest/settingsStandIn').settingsHooks(() => ({ settings: DEFAULT_SETTINGS, hydrated: true, updateSettings: jest.fn() })),
    usePrayerSettingsOrDefaults: () => ({ settings: DEFAULT_SETTINGS, hydrated: true, updateSettings: jest.fn() }),
  };
});

import { PrayerSettingsProvider } from '../src/context/PrayerSettingsContext';
import { WindowSizeProvider } from '../src/responsive/windowSize';
import { CardEditorScreen, nearestReadable, ownPicture, styleThumb, unreadableStretches } from '../src/daily/card/CardEditorScreen';
import { coerceCardChoices, DEFAULT_CARD_CHOICES } from '../src/daily/types';
import { setQuranPrefs, getQuranState } from '../src/quran/quranState';
import { findPhoto, OPENING_PICTURES } from '../src/daily/photoBackgrounds';
import { recommendedCategories } from '../src/daily/pairing';

describe('the tone track', () => {
  it('shades exactly the unreadable tones', () => {
    const readable = Array.from({ length: 51 }, (_, i) => i / 50).filter(t => t >= 0.6);
    expect(unreadableStretches(readable)).toEqual([[0, 0.59]]);
    expect(unreadableStretches(Array.from({ length: 51 }, (_, i) => i / 50))).toEqual([]);
    expect(unreadableStretches([])).toEqual([[0, 1]]);
  });
  it('settles on the nearest readable tone, or stays where no tone reads', () => {
    expect(nearestReadable(0.3, [0, 0.1, 0.9, 1])).toBe(0.1);
    expect(nearestReadable(0.3, [])).toBe(0.3);
  });
});

describe('the style thumbnails', () => {
  it.each([320, 336, 360, 380, 411, 600])('all three fit a panel %d wide, whatever the card\'s shape', panel => {
    for (const [w, h] of [[1080, 1920], [1080, 1350], [1080, 1080], [1920, 1080]]) {
      const t = styleThumb({ w, h }, panel);
      expect(3 * (t.w + 4) + 2 * 12).toBeLessThanOrEqual(panel - 32);
      expect(t.h).toBeLessThanOrEqual(132);
      expect(t.w / t.h).toBeCloseTo(w / h, 1);
    }
    // An upright card's are as tall as they were wherever there is room.
    if (panel >= 336) expect(styleThumb({ w: 1080, h: 1920 }, panel).h).toBe(132);
  });
});

describe('the remembered choices', () => {
  it('fall back field by field, never breaking the editor', () => {
    expect(coerceCardChoices(undefined)).toEqual(DEFAULT_CARD_CHOICES);
    expect(coerceCardChoices({ format: '7:3', dim: 'x', tone: 'x', blur: 'y', translation: 'yes' })).toEqual(DEFAULT_CARD_CHOICES);
    // Out of range is clamped, not thrown away.
    expect(coerceCardChoices({ dim: 9, blur: -4 })).toMatchObject({ dim: 0.85, blur: 0 });
    expect(coerceCardChoices({ format: '1:1', dim: 0.5, tone: 0.2, tafsir: true, tafsirEdition: 'en-tafsir-al-mukhtasar' })).toMatchObject({
      format: '1:1',
      dim: 0.5,
      tone: 0.2,
      tafsir: true,
      tafsirEdition: 'en-tafsir-al-mukhtasar',
    });
  });
});

describe('the screen', () => {
  async function render(subject: object) {
    let r!: ReturnType<typeof create>;
    await act(async () => {
      r = create(
        <WindowSizeProvider>
          <PrayerSettingsProvider>
            <CardEditorScreen route={{ key: 'k', name: 'CardEditor', params: { subject } } as never} navigation={{} as never} />
          </PrayerSettingsProvider>
        </WindowSizeProvider>,
      );
    });
    await act(async () => {
      await Promise.resolve();
    });
    return r;
  }
  const texts = (r: ReturnType<typeof create>) => r.root.findAll(n => typeof n.props.children === 'string').map(n => n.props.children as string);

  it('shows every control for an ayah card', async () => {
    const r = await render({ kind: 'ayah', surah: 103, from: 1, to: 1, daily: { area: 'patience' } });
    const all = texts(r);
    for (const f of ['9:16', '4:5', '1:1', '16:9']) expect(all).toContain(f);
    expect(r.root.findAll(n => n.props.accessibilityRole === 'adjustable').length).toBeGreaterThanOrEqual(3);
  });

  // Every thumbnail's label is its kind of scene and its id.
  const strip = (r: ReturnType<typeof create>) =>
    r.root
      .findAll(n => n.props.accessibilityRole === 'button' && typeof n.props.onPress === 'function' && / [a-z]+-[a-z0-9-]+( — .*)?$/.test(n.props.accessibilityLabel ?? ''))
      .map(n => ({ id: (n.props.accessibilityLabel.match(/ ([a-z]+-[a-z0-9-]+)(?: — .*)?$/) as string[])[1], on: n.props.accessibilityState?.selected === true, press: n.props.onPress as () => void }));
  const once = <T extends { id: string }>(xs: T[]) => xs.filter((x, i) => xs.findIndex(y => y.id === x.id) === i);

  it.each([
    ['an ayah from the reader', { kind: 'ayah', surah: 2, from: 255, to: 255 }],
    ['a hadith from its reader', { kind: 'hadith', id: 'h:5351' }],
    ['the ayah of the day', { kind: 'ayah', surah: 103, from: 1, to: 3, daily: { area: 'signs' } }],
    ['the hadith of the day', { kind: 'hadith', id: 'h:5351', daily: { area: '269' } }],
  ])('the first card of %s opens on one of Mihrab\'s own pictures, first in its row', async (_what, subject) => {
    await act(async () => setQuranPrefs({ cardEditor: undefined } as never));
    const row = once(strip(await render(subject)));
    expect(row.length).toBeGreaterThan(20);
    expect(row.every(b => ownPicture(b.id))).toBe(true);
    expect(row.filter(b => b.on).map(b => b.id)).toEqual([row[0].id]);
    expect(OPENING_PICTURES).toContain(row[0].id);
    const area = (subject as { daily?: { area: string } }).daily?.area;
    if (area) expect(recommendedCategories(area)).toContain(findPhoto(row[0].id)?.category);
  });

  it('a style and a picture chosen on one card are the next card\'s, whichever way it is opened', async () => {
    await act(async () => setQuranPrefs({ cardEditor: undefined } as never));
    const r = await render({ kind: 'ayah', surah: 2, from: 255, to: 255 });
    const before = once(strip(r));
    await act(async () => before[5].press());
    // The row stays where it is under the finger.
    expect(once(strip(r)).map(b => b.id)).toEqual(before.map(b => b.id));
    const next = once(strip(await render({ kind: 'hadith', id: 'h:5351' })));
    expect(next.filter(b => b.on).map(b => b.id)).toEqual([before[5].id]);
    expect(next[0].id).toBe(before[5].id);
    await act(async () => setQuranPrefs({ cardEditor: { ...coerceCardChoices(getQuranState().prefs.cardEditor), style: 'paper' } }));
    // Paper has no picture to choose.
    expect(strip(await render({ kind: 'ayah', surah: 1, from: 1, to: 1, daily: { area: 'mercy' } }))).toEqual([]);
  });

  it('a row saved by a build that had Recommended opens on Mihrab\'s own', async () => {
    await act(async () => setQuranPrefs({ cardEditor: { ...DEFAULT_CARD_CHOICES, background: 'm-niche', backgroundCategory: 'recommended' } }));
    const row = once(strip(await render({ kind: 'ayah', surah: 2, from: 255, to: 255 })));
    expect(row[0].id).toBe('m-niche');
    expect(row.every(b => ownPicture(b.id))).toBe(true);
    await act(async () => setQuranPrefs({ cardEditor: undefined } as never));
  });

  it('opens a hadith card with the explanation in the tafsir’s place', async () => {
    const r = await render({ kind: 'hadith', id: 'h:5351' });
    expect(r.root.findAll(n => n.props.accessibilityLabel === 'Explanation').length).toBeGreaterThan(0);
  });
});
