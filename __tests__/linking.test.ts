/**
 * The widget → screen route table.
 *
 * These are the URLs the Swift and Kotlin widget code hard-codes. A rename on
 * either side is silent — the link is accepted, the app comes to the front,
 * and it opens on the wrong screen — so the strings are pinned here.
 */
import { readFileSync } from 'fs';
import path from 'path';

import { getPathFromState, getStateFromPath } from '@react-navigation/native';

import { Linking } from 'react-native';
import { askLaunchLink, linking, MIHRAB_SCHEME, MONTH_SHARE_LINK } from '../src/navigation/linking';

const src = (p: string) => readFileSync(path.join(__dirname, '..', p), 'utf8');

/** What `linking` hands React Navigation, for a given mihrab:// URL. */
function stateFor(url: string) {
  const path = url.replace(MIHRAB_SCHEME, '');
  return getStateFromPath(path, linking.config);
}

/** The deepest route name in a nested navigation state. */
function leaf(state: ReturnType<typeof getStateFromPath>): string | undefined {
  let cur = state;
  let name: string | undefined;
  while (cur?.routes?.length) {
    const route = cur.routes[cur.routes.length - 1];
    name = route.name;
    cur = route.state as typeof cur;
  }
  return name;
}

/** Params of the deepest route. */
function params(url: string): Record<string, unknown> {
  const state = stateFor(url);
  let cur = state;
  let p: Record<string, unknown> = {};
  while (cur?.routes?.length) {
    const route = cur.routes[cur.routes.length - 1];
    p = (route.params as Record<string, unknown>) ?? {};
    cur = route.state as typeof cur;
  }
  return p;
}

describe('mihrab:// route table', () => {
  it('opens the month on its shareable sheet', () => {
    expect(MONTH_SHARE_LINK).toBe('mihrab://month?share=1');
    expect(leaf(stateFor(MONTH_SHARE_LINK))).toBe('MonthTimes');
    expect(params(MONTH_SHARE_LINK)).toEqual({ share: true });
    // The plain link is still the table.
    expect(params('mihrab://month')).toEqual({});
  });

  it.each([
    ['card/4-4', { kind: 'ayah', surah: 4, from: 4, to: 4 }],
    ['card/2-255-257', { kind: 'ayah', surah: 2, from: 255, to: 257 }],
    ['card/h:5351', { kind: 'hadith', id: 'h:5351' }],
  ])('a card has an address, %s, that a reload comes back to', (address, subject) => {
    const written = getPathFromState({ routes: [{ name: 'CardEditor', params: { subject } }] } as never, linking.config as never);
    expect(written).toBe(`/${address}`);
    expect(leaf(stateFor(`mihrab://${address}`))).toBe('CardEditor');
    expect(params(`mihrab://${address}`)).toEqual({ subject });
  });

  it('an address that names no ayah opens the first one, never a card of nothing', () => {
    for (const bad of ['%5Bobject%20Object%5D', '115-1', '2-0', '2-9-3', '2-287', 'h:', '{}']) {
      expect(params(`mihrab://card/${bad}`)).toEqual({ subject: { kind: 'ayah', surah: 1, from: 1, to: 1 } });
    }
  });

  it('opens Help Mihrab', () => {
    expect(leaf(stateFor('mihrab://help'))).toBe('SettingsHelpMihrab');
  });

  it('opens the Log', () => {
    expect(leaf(stateFor('mihrab://log'))).toBe('LogTab');
  });

  it('opens the Quran tab', () => {
    expect(leaf(stateFor('mihrab://quran'))).toBe('QuranTab');
  });

  it('opens a surah at a mushaf page', () => {
    expect(leaf(stateFor('mihrab://read/2?initialPage=3'))).toBe('QuranSurah');
    expect(params('mihrab://read/2?initialPage=3')).toMatchObject({
      surahNumber: 2,
      initialPage: 3,
    });
  });

  // ── issue #25 ──────────────────────────────────────────────────────

  it('carries a play position alongside the page, not instead of it', () => {
    // The muṣḥaf still has to open on its page. `playFromAyah` says what
    // to recite, which is a different question from what to draw.
    expect(params('mihrab://read/2?initialPage=3&playFromAyah=5')).toMatchObject(
      { surahNumber: 2, initialPage: 3, playFromAyah: 5 },
    );
  });

  it('carries it alongside the ayah in the translation reader too', () => {
    expect(
      params('mihrab://read/7?scrollToAyah=22&playFromAyah=22'),
    ).toMatchObject({ surahNumber: 7, scrollToAyah: 22, playFromAyah: 22 });
  });

  it('carries the ayah whose tafsir to open (#154, the ayah of the day)', () => {
    expect(
      params('mihrab://read/18?scrollToAyah=10&tafsirAyah=10'),
    ).toMatchObject({ surahNumber: 18, scrollToAyah: 10, tafsirAyah: 10 });
    expect(params('mihrab://read/2?initialPage=3')).not.toHaveProperty('tafsirAyah');
    // Not a number, not an ayah: dropped, the reader opens as it always did.
    expect(params('mihrab://read/2?scrollToAyah=1&tafsirAyah=x').tafsirAyah).toBeUndefined();
  });

  it('leaves a plain read link silent', () => {
    // Every link that existed before this one still opens a page and says
    // nothing. Silence is what a tap has always meant.
    expect(params('mihrab://read/2?initialPage=3')).not.toHaveProperty(
      'playFromAyah',
    );
  });

  it('refuses a play position that is not an ayah', () => {
    // Same guard as every other number in this table: zero is not an
    // ayah, and neither is "abc". A forged link should open a page, not
    // reach the audio queue with a nonsense index.
    for (const bad of ['0', '-3', 'abc', '']) {
      expect(
        params(`mihrab://read/2?initialPage=3&playFromAyah=${bad}`)
          .playFromAyah,
      ).toBeUndefined();
    }
  });

  it('opens a surah at an ayah in the translation reader', () => {
    expect(params('mihrab://read/4?scrollToAyah=12')).toMatchObject({
      surahNumber: 4,
      scrollToAyah: 12,
    });
  });

  it('parses the numbers as numbers, not strings', () => {
    // The screen indexes arrays with these. "2" would silently miss.
    const p = params('mihrab://read/2?initialPage=3');
    expect(typeof p.surahNumber).toBe('number');
    expect(typeof p.initialPage).toBe('number');
  });

  it('refuses a surah number that is not one', () => {
    expect(params('mihrab://read/0').surahNumber).toBeUndefined();
  });

  it('mihrab://khatmah is the Quran tab, asked for the sheet that starts one', () => {
    for (const link of ['mihrab://khatmah', 'mihrab://khatmah/', 'mihrab://khatmah?x=1']) {
      const state = linking.getStateFromPath!(link.replace('mihrab://', ''), linking.config) as never;
      expect([link, leaf(state)]).toEqual([link, 'QuranTab']);
      expect(JSON.stringify(state)).toContain('"params":{"khatmah":"start"}');
    }
  });

  // ── the khatmah's doors, outside the app ───────────────────────────

  it('carries sessionKhatmah as a boolean, not the string "1"', () => {
    // The screen branches on it to claim the visit for the plan. A
    // truthy "0" would make every door the khatmah's.
    const p = params('mihrab://read/3?initialPage=42&sessionKhatmah=1');
    expect(p.sessionKhatmah).toBe(true);
    expect(params('mihrab://read/3?initialPage=42&sessionKhatmah=0').sessionKhatmah)
      .toBe(false);
  });

  it('and a link without it leaves the visit to the marker', () => {
    // The trap this table's own comment warns about: a query key that is
    // not listed in `parse` is dropped in silence. That is what made the
    // widget and the reminder behave unlike the home card.
    expect(params('mihrab://read/2?initialPage=3')).not.toHaveProperty(
      'sessionKhatmah',
    );
  });

  it('both widgets send it, and only with a plan running', () => {
    // The payload carries `khatmah` exactly when the card's position is
    // the plan's own page, so its presence IS the question — and the
    // "play from here" link is the same destination, out loud.
    const kotlin = src(
      'android/app/src/main/java/com/prayer_times/glance/ReadingGlanceWidget.kt',
    );
    expect(kotlin).toContain(
      'val session = if (r.khatmah != null) "&sessionKhatmah=1" else ""',
    );
    // One builder makes both the card's and the play disc's URL.
    expect(kotlin.match(/\$session"\)/g) ?? []).toHaveLength(1);
    expect(kotlin.match(/readingAction\(context, r, play = (true|false)\)/g) ?? [])
      .toHaveLength(2);
    const swift = src('ios/PrayerWidgetExtension/ReadingWidget.swift');
    expect(swift).toMatch(/r\.khatmah != nil \? "&sessionKhatmah=1" : ""/);
    expect(swift.match(/\\\(sessionParam\(r\)\)/g) ?? []).toHaveLength(2);
  });
});

describe('the launch link, asked for before the container mounts', () => {
  const tick = async () => {
    for (let i = 0; i < 10; i++) await Promise.resolve();
  };
  const names = (url: string) => linking.getStateFromPath!(url.replace(MIHRAB_SCHEME, ''), linking.config)?.routes.map(r => r.name);
  let initial: jest.SpyInstance;
  const alerts = require('../src/native/Alerts').default;
  beforeEach(() => {
    alerts.getInitialNotification = jest.fn(async () => null);
    alerts.onForegroundEvent = jest.fn(() => () => undefined);
    initial = jest.spyOn(Linking, 'getInitialURL').mockResolvedValue(`${MIHRAB_SCHEME}downloads`);
  });
  afterEach(() => initial.mockRestore());

  it('is answered at once when it is known, and its page has Settings under it', async () => {
    askLaunchLink();
    await tick();
    const url = linking.getInitialURL!();
    expect(url).toBe(`${MIHRAB_SCHEME}downloads`);
    expect(names(url as string)).toEqual(['Home', 'Settings', 'SettingsDownloads']);
    expect(names(url as string)).toEqual(['SettingsDownloads']);
  });

  it('is waited for when it is not', async () => {
    askLaunchLink();
    const url = linking.getInitialURL!();
    expect(typeof (url as Promise<string>).then).toBe('function');
    await expect(url).resolves.toBe(`${MIHRAB_SCHEME}downloads`);
    expect(names(`${MIHRAB_SCHEME}downloads`)).toHaveLength(3);
  });

  it('is asked for once, and again by a later window', async () => {
    askLaunchLink();
    await tick();
    linking.getInitialURL!();
    expect(initial).toHaveBeenCalledTimes(1);
    initial.mockResolvedValue(null);
    await expect(linking.getInitialURL!()).resolves.toBeNull();
    expect(initial).toHaveBeenCalledTimes(2);
  });

  it('unused, is not a later window’s, nor a running link’s', async () => {
    askLaunchLink();
    await tick();
    linking.subscribe!(() => undefined)?.();
    expect(names(`${MIHRAB_SCHEME}downloads`)).toEqual(['SettingsDownloads']);
    initial.mockResolvedValue(null);
    await expect(linking.getInitialURL!()).resolves.toBeNull();
  });
});
