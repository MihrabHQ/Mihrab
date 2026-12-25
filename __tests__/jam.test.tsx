/**
 * Jamʿ (`journal/jam.ts`): for ten seconds after Ẓuhr or Maghrib is logged
 * as prayed in its own time today, "+ Jamʿ" by ʿAṣr or ʿIshāʾ logs that
 * one too — on the Log and on Today. The rule, the ten seconds, the button,
 * a check logged before its time, and the wiring on both screens.
 */
import * as React from 'react';
import { act } from 'react';
import { create, type ReactTestRenderer } from '../jest/tree';
import { Text } from 'react-native';
import { readFileSync } from 'fs';
import { join } from 'path';

jest.mock('react-i18next', () => ({
  ...jest.requireActual('react-i18next'),
  useTranslation: () => ({
    t: (k: string, d?: unknown) => {
      if (typeof d === 'string') return d;
      const o = d as { defaultValue?: string; [k: string]: unknown } | undefined;
      let s = o?.defaultValue ?? k;
      for (const [key, v] of Object.entries(o ?? {})) s = s.split(`{{${key}}}`).join(String(v));
      return s;
    },
    i18n: { language: 'en' },
  }),
}));

import { JAM_OFFER_MS, JAM_PARTNER, jamOfferAfter } from '../src/journal/jam';
import { useJamOffer } from '../src/journal/useJamOffer';
import { JamButton } from '../src/screens/log/JamButton';
import { LogCheck } from '../src/screens/home/LogCheck';
import type { JournalPrayer } from '../src/journal/journal';

const palette = {
  text: '#111111',
  muted: '#666666',
  border: '#DDDDDD',
  accent: '#0F5132',
  accentBg: '#E7F0EB',
  accentSolid: '#0F5132',
  onAccent: '#FFFFFF',
} as never;

const base = {
  prayer: 'Dhuhr' as JournalPrayer,
  status: 'on-time' as const,
  date: '2026-12-01',
  today: '2026-12-01',
  inOwnWindow: true,
  partnerStatus: null,
  partnerExcused: false,
};

describe('the rule', () => {
  it('Ẓuhr offers ʿAṣr and Maghrib offers ʿIshāʾ; nothing else offers anything', () => {
    expect(JAM_PARTNER).toEqual({ Dhuhr: 'Asr', Maghrib: 'Isha' });
    expect(jamOfferAfter(base)).toEqual({ prayer: 'Asr', with: 'Dhuhr', date: '2026-12-01' });
    expect(jamOfferAfter({ ...base, prayer: 'Maghrib' })).toEqual({ prayer: 'Isha', with: 'Maghrib', date: '2026-12-01' });
    for (const p of ['Fajr', 'Asr', 'Isha'] as const) expect(jamOfferAfter({ ...base, prayer: p })).toBeNull();
  });

  it('only when it was prayed: on time, or late inside its second window — not missed, made up or cleared', () => {
    expect(jamOfferAfter({ ...base, status: 'late' })).not.toBeNull();
    expect(jamOfferAfter({ ...base, status: 'missed' })).toBeNull();
    expect(jamOfferAfter({ ...base, status: 'qadha' })).toBeNull();
    expect(jamOfferAfter({ ...base, status: null })).toBeNull();
  });

  it('only today, inside its own window', () => {
    expect(jamOfferAfter({ ...base, date: '2026-11-30' })).toBeNull();
    expect(jamOfferAfter({ ...base, inOwnWindow: false })).toBeNull();
  });

  it('not when the partner is logged already, or excused', () => {
    expect(jamOfferAfter({ ...base, partnerStatus: 'on-time' })).toBeNull();
    expect(jamOfferAfter({ ...base, partnerStatus: 'missed' })).toBeNull();
    expect(jamOfferAfter({ ...base, partnerExcused: true })).toBeNull();
  });
});

describe('the ten seconds', () => {
  beforeEach(() => jest.useFakeTimers({ doNotFake: ['queueMicrotask'] }));
  afterEach(() => jest.useRealTimers());

  function harness() {
    const box: { current: ReturnType<typeof useJamOffer> | null } = { current: null };
    function Probe() {
      box.current = useJamOffer();
      return null;
    }
    let r!: ReactTestRenderer;
    act(() => {
      r = create(<Probe />);
    });
    return { box, r };
  }
  const offer = { prayer: 'Asr' as JournalPrayer, with: 'Dhuhr' as JournalPrayer, date: '2026-12-01' };

  it('shown, still there just before ten seconds, gone at ten', () => {
    const { box } = harness();
    act(() => box.current!.show(offer));
    expect(box.current!.offer).toEqual(offer);
    act(() => jest.advanceTimersByTime(JAM_OFFER_MS - 1));
    expect(box.current!.offer).toEqual(offer);
    act(() => jest.advanceTimersByTime(1));
    expect(box.current!.offer).toBeNull();
    expect(JAM_OFFER_MS).toBe(10_000);
  });

  it('a new offer starts its own ten seconds; null clears at once', () => {
    const { box } = harness();
    act(() => box.current!.show(offer));
    act(() => jest.advanceTimersByTime(8_000));
    const isha = { prayer: 'Isha' as JournalPrayer, with: 'Maghrib' as JournalPrayer, date: '2026-12-01' };
    act(() => box.current!.show(isha));
    act(() => jest.advanceTimersByTime(8_000));
    expect(box.current!.offer).toEqual(isha);
    act(() => box.current!.show(null));
    expect(box.current!.offer).toBeNull();
  });

  it('leaves no timer behind when the screen goes', () => {
    const { box, r } = harness();
    act(() => box.current!.show(offer));
    act(() => r.unmount());
    expect(jest.getTimerCount()).toBe(0);
  });
});

describe('the button', () => {
  it('reads "+ Jamʿ", says what it does, and logs on a tap', () => {
    const onPress = jest.fn();
    let r!: ReactTestRenderer;
    act(() => {
      r = create(<JamButton prayer="Isha" withPrayer="Maghrib" palette={palette} onPress={onPress} />);
    });
    expect(r.root.findAllByType(Text).map(n => [n.props.children].flat().join('')).join('')).toBe('+ Jamʿ\u200A');
    const b = r.root.find(n => n.props.testID === 'jam-Isha' && n.props.accessibilityRole === 'button');
    expect(b.props.accessibilityLabel).toBe('Combine prayer.Isha with prayer.Maghrib (jamʿ): log prayer.Isha as prayed on time');
    act(() => b.props.onPress());
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('is greyed: the muted ink, never the accent', () => {
    let r!: ReactTestRenderer;
    act(() => {
      r = create(<JamButton prayer="Asr" withPrayer="Dhuhr" palette={palette} onPress={() => {}} />);
    });
    const label = r.root.findByType(Text);
    expect([label.props.style].flat().some((st: { color?: string }) => st?.color === '#666666')).toBe(true);
  });

  it('the word is the books\' own in Arabic and Urdu, and is in every language', () => {
    const dir = join(__dirname, '../src/i18n/locales');
    const want: Record<string, string> = { ar: 'جمع', ur: 'جمع' };
    for (const l of ['en', 'sv', 'ar', 'bn', 'de', 'es', 'fr', 'hi', 'id', 'ru', 'tr', 'ur', 'zh']) {
      const j = JSON.parse(readFileSync(join(dir, `${l}.json`), 'utf8'));
      expect(typeof j.journal.jam).toBe('string');
      expect(j.journal.jamA11y).toContain('{{prayer}}');
      expect(j.journal.jamA11y).toContain('{{with}}');
      if (want[l]) expect(j.journal.jam).toBe(want[l]);
    }
  });
});

describe("Today's check for a prayer logged before its time", () => {
  it('is drawn as logged, not at the not-yet whisper, and can be pressed to undo', () => {
    let r!: ReactTestRenderer;
    act(() => {
      r = create(
        <LogCheck status="on-time" phase="not-yet" palette={palette} prayerLabel="Asr" onPress={() => {}} />,
      );
    });
    const press = r.root.find(n => n.props.accessibilityRole === 'checkbox' && n.props.accessibilityState);
    expect(press.props.accessibilityState).toEqual({ checked: true, disabled: false });
    const ring = r.root.findAll(n => Array.isArray(n.props.style) && n.props.style.some((x: { opacity?: number }) => x && x.opacity === 0.22));
    expect(ring).toHaveLength(0);
  });

  it('a prayer not yet come and not logged is still at a whisper', () => {
    let r!: ReactTestRenderer;
    act(() => {
      r = create(<LogCheck status={null} phase="not-yet" palette={palette} prayerLabel="Asr" onPress={() => {}} />);
    });
    const press = r.root.find(n => n.props.accessibilityRole === 'checkbox' && n.props.accessibilityState);
    expect(press.props.accessibilityState).toEqual({ checked: false, disabled: true });
  });
});

describe('the wiring', () => {
  const log = readFileSync(join(__dirname, '../src/screens/LogScreen.tsx'), 'utf8');
  const today = readFileSync(join(__dirname, '../src/screens/home/TodayCard.tsx'), 'utf8');

  it('the Log offers after a mark in its own window today, by the time of the offered prayer, and logs it on time', () => {
    expect(log).toMatch(/const phase = isToday && todayTimesForJam \? quickLogPhase\(prayer, todayTimesForJam, now\) : 'not-yet';/);
    expect(log).toMatch(/inOwnWindow: phase === 'in-window' \|\| phase === 'after-first',/);
    expect(log).toMatch(/partnerExcused: excused\(selected, partner\),/);
    expect(log).toMatch(/jam\.offer && jam\.offer\.prayer === prayer && jam\.offer\.date === selected && !current && !prayerExcused \? \(\s*<JamButton/);
    expect(log).toMatch(/upsertEntry\(entries, selected, prayer, 'on-time'\)/);
    // Un-logging the first prayer takes the offer with it.
    expect(log).toMatch(/if \(jam\.offer\?\.with === prayer\) jam\.show\(null\);/);
  });

  it('once ʿAṣr or ʿIshāʾ is logged early, its sunnah and the night prayers open', () => {
    expect(log).toMatch(/const sunnahNotYet = upcoming\.has\(prayer\) && sunnahDone === 0 && !current;/);
    expect(log).toMatch(/upcoming\.has\('Isha'\) &&\s*!current &&/);
  });

  it('Today offers after a tick in its window, or an answer in the second window, today only', () => {
    expect(today).toMatch(/if \(!wasLogged && offset === 0\) offerJam\(prayer, day, 'on-time', phaseBefore === 'in-window'\);/);
    expect(today).toMatch(/else if \(wasLogged && jam\.offer\?\.with === prayer\) jam\.show\(null\);/);
    expect(today).toMatch(/if \(q\.offset === 0\) offerJam\(q\.prayer, day, status, q\.secondOpen\);/);
    expect(today).toMatch(/if \(!o \|\| offset !== 0 \|\| o\.prayer !== key \|\| o\.date !== dayKey\(day\)\) return undefined;/);
    expect(today).toMatch(/void quickLog\.record\(o\.prayer, day, 'on-time'\);/);
    // Both of Today's layouts carry it.
    expect(today.match(/jam: jamFor\(key, day, offset\),/g)).toHaveLength(2);
  });
});
