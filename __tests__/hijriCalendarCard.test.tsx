/**
 * Settings › Hijri calendar: Automatic says which calendar it is following
 * now, by the same rule as the date itself — the prayer source's, else the
 * country's (`resolveHijriCalendar`). The card once asked by the source
 * alone, so a country's calendar from the feed would have moved the date
 * while the card went on naming the arithmetic one.
 */
import { renderApp, screen } from '../jest/render';
import { HijriCalendarCard } from '../src/screens/settings/HijriCalendarCard';
import { setHijriFeed } from '../src/hijri/calendar';
import { hijriFeed, parseHijriFeed } from '../src/hijri/feedCalendars';
import type { PrayerAppSettings } from '../src/settings/types';

const bundledFeed = hijriFeed();
afterAll(() => setHijriFeed(bundledFeed));

const card = (over: Partial<PrayerAppSettings>) =>
  renderApp(<HijriCalendarCard />, { settings: { hijriCalendar: 'auto', dataProviderAuto: false, locationMode: 'manual', ...over } });

const RABAT: Partial<PrayerAppSettings> = { dataProvider: 'habous', manualLatitude: 34.0209, manualLongitude: -6.8416 };
const TUNIS: Partial<PrayerAppSettings> = { dataProvider: 'aladhan', manualLatitude: 36.8065, manualLongitude: 10.1815 };

it("names the source's calendar", async () => {
  await card(RABAT);
  expect(screen.getByText(/Now: Morocco — Ministry of Habous/)).toBeTruthy();
});

it("names the country's calendar where the source has none, as the date follows it", async () => {
  const before = await card(TUNIS);
  expect(screen.getByText(/Now: Standard/)).toBeTruthy();
  await before.unmount();
  const raw = require('../src/providers/data/hijriCalendars.json');
  setHijriFeed(
    parseHijriFeed({
      ...raw,
      calendars: { ...raw.calendars, tunisiacal: { basis: 'calculated', sources: [], countries: ['TN'], before: 'khgt', names: { en: 'Tunisia — its own' }, months: [] } },
    })!,
  );
  const { change } = await card(TUNIS);
  expect(screen.getByText(/Now: Tunisia — its own/)).toBeTruthy();
  // and still by the source first
  await change({ dataProvider: 'diyanet' });
  expect(screen.getByText(/Now: Türkiye/)).toBeTruthy();
});
