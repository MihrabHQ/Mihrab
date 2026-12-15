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
    usePrayerSettings: () => ({ settings: DEFAULT_SETTINGS, hydrated: true, updateSettings: jest.fn() }),
    usePrayerSettingsOrDefaults: () => ({ settings: DEFAULT_SETTINGS, hydrated: true, updateSettings: jest.fn() }),
  };
});

import { PrayerSettingsProvider } from '../src/context/PrayerSettingsContext';
import { WindowSizeProvider } from '../src/responsive/windowSize';
import { CardEditorScreen, nearestReadable, unreadableStretches } from '../src/daily/card/CardEditorScreen';
import { coerceCardChoices, DEFAULT_CARD_CHOICES } from '../src/daily/types';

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

  it('opens a hadith card with the explanation in the tafsir’s place', async () => {
    const r = await render({ kind: 'hadith', id: 'h:5351' });
    expect(r.root.findAll(n => n.props.accessibilityLabel === 'Explanation').length).toBeGreaterThan(0);
  });
});
