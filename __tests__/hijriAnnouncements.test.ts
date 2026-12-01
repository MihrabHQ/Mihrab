/**
 * Published Ramadan and Eid announcements (docs/ramadan-excused-plan.md
 * §4.10, T10a): the file's reader, the rows one authority gives, whose
 * authority is in force, and the checked-in file itself.
 */
import fs from 'fs';
import path from 'path';
import {
  announcedRowsFor,
  parseAnnouncements,
  type Announcement,
} from '../src/hijri/announcementsFile';
import {
  ANNOUNCEMENT_AUTHORITIES,
  authorityForCountry,
  coerceAuthoritySetting,
  resolveAnnouncementAuthority,
} from '../src/hijri/authorities';
import { tabularMonthStartJd } from '../src/hijri/convert';
import { julianDay, MAX_OVERRIDE_SHIFT_DAYS } from '../src/hijri/calendar';
import { parseOverrides } from '../src/hijri/overridesFile';

const ok = {
  authority: 'ma',
  year: 1448,
  month: 9,
  start: '2027-02-08',
  source: 'Ministry of Habous and Islamic Affairs',
  url: 'https://www.habous.gov.ma/',
};

describe('parseAnnouncements', () => {
  it('reads a good entry', () => {
    const f = parseAnnouncements({ schema: 1, announcements: [ok] });
    expect(f?.announcements).toEqual([ok]);
  });

  it('refuses another schema, and only for that', () => {
    expect(parseAnnouncements({ schema: 2, announcements: [ok] })).toBeNull();
    expect(parseAnnouncements(null)).toBeNull();
    expect(parseAnnouncements('x')).toBeNull();
    expect(parseAnnouncements({ schema: 1 })?.announcements).toEqual([]);
  });

  it.each([
    ['an unlisted authority', { authority: 'eg' }],
    ['a month other than 9 or 10', { month: 12 }],
    ['a day that does not exist', { start: '2027-02-30' }],
    ['no source', { source: '  ' }],
    ['a link that is not https', { url: 'http://example.org/' }],
    ['a year out of range', { year: 1399 }],
  ])('drops %s and keeps its neighbours', (_label, change) => {
    const bad = { ...ok, authority: 'dz', ...change };
    const f = parseAnnouncements({ schema: 1, announcements: [bad, ok] });
    expect(f?.announcements).toEqual([ok]);
  });

  it('drops both entries for one authority and month', () => {
    const other = { ...ok, start: '2027-02-07' };
    const keep = { ...ok, authority: 'sa' };
    const f = parseAnnouncements({ schema: 1, announcements: [ok, other, keep] });
    expect(f?.announcements).toEqual([keep]);
  });

  it('keeps five years back and one ahead of the current year', () => {
    const list = [1442, 1443, 1448, 1449, 1450].map(year => ({ ...ok, year }));
    const f = parseAnnouncements({ schema: 1, announcements: list }, 1448);
    expect(f?.announcements.map(a => a.year)).toEqual([1443, 1448, 1449]);
  });
});

describe('announcedRowsFor', () => {
  const list = parseAnnouncements({
    schema: 1,
    announcements: [ok, { ...ok, month: 10, start: '2027-03-09' }, { ...ok, authority: 'sa', start: '2027-02-07' }],
  })!.announcements;

  it("gives one authority's months as confirmed rows, marked as announced", () => {
    expect(announcedRowsFor('ma', list, [])).toEqual([
      { year: 1448, month: 9, start: '2027-02-08', confirmed: true, at: expect.any(String), announcedBy: 'ma' },
      { year: 1448, month: 10, start: '2027-03-09', confirmed: true, at: expect.any(String), announcedBy: 'ma' },
    ]);
  });

  it('gives nothing for no authority', () => {
    expect(announcedRowsFor(null, list, [])).toEqual([]);
  });

  it("reads Indonesia from the corrections' mabims list, Ramadan and Shawwal only", () => {
    const mabims = [
      { year: 1448, month: 9, start: '2027-02-08' },
      { year: 1448, month: 12, start: '2027-05-07' },
    ];
    const rows = announcedRowsFor('id', list, mabims);
    expect(rows.map(r => [r.month, r.start, r.announcedBy])).toEqual([[9, '2027-02-08', 'id']]);
  });
});

describe('whose announcement', () => {
  it('coerces the setting, Automatic by default', () => {
    expect(coerceAuthoritySetting(undefined)).toBe('auto');
    expect(coerceAuthoritySetting('eg')).toBe('auto');
    expect(coerceAuthoritySetting('none')).toBe('none');
    expect(coerceAuthoritySetting('sa')).toBe('sa');
  });

  it.each([
    ['Rabat', 34.02, -6.84, 'ma'],
    ['Algiers', 36.75, 3.06, 'dz'],
    ['Jakarta', -6.2, 106.85, 'id'],
    ['Stockholm', 59.33, 18.07, null],
    ['London', 51.5, -0.12, null],
    // Not among the outlines the app carries: chosen by hand.
    ['Riyadh', 24.71, 46.68, null],
  ])('Automatic in %s', (_city, latitude, longitude, expected) => {
    expect(resolveAnnouncementAuthority('auto', { latitude, longitude })).toBe(expected);
  });

  it('follows nobody with no location, or at the (0, 0) sentinel', () => {
    expect(resolveAnnouncementAuthority('auto', null)).toBeNull();
    expect(resolveAnnouncementAuthority('auto', { latitude: 0, longitude: 0 })).toBeNull();
  });

  it('takes a chosen authority anywhere, and none when told', () => {
    const stockholm = { latitude: 59.33, longitude: 18.07 };
    expect(resolveAnnouncementAuthority('sa', stockholm)).toBe('sa');
    expect(resolveAnnouncementAuthority('none', { latitude: 34.02, longitude: -6.84 })).toBeNull();
  });

  it('maps countries to authorities', () => {
    expect(authorityForCountry('ma')).toBe('ma');
    expect(authorityForCountry('SE')).toBeNull();
    expect(authorityForCountry(null)).toBeNull();
  });
});

describe('the checked-in file', () => {
  const raw = JSON.parse(
    fs.readFileSync(path.join(__dirname, '../data/hijri/v1/announcements.json'), 'utf8'),
  );

  it('reads whole: no entry is dropped', () => {
    const f = parseAnnouncements(raw);
    expect(f).not.toBeNull();
    expect(f!.announcements).toHaveLength(raw.announcements.length);
  });

  it('has a source and an https link on every entry, and no Indonesia (that is overrides.json)', () => {
    for (const a of raw.announcements as Announcement[]) {
      expect(a.source.trim()).not.toBe('');
      expect(a.url).toMatch(/^https:\/\//);
      expect(a.authority).not.toBe('id');
      expect(ANNOUNCEMENT_AUTHORITIES).toContain(a.authority);
    }
  });

  it('puts every entry within two days of the arithmetic calendar', () => {
    for (const a of raw.announcements as Announcement[]) {
      const [y, m, d] = a.start.split('-').map(Number);
      const off = julianDay(y, m, d) - tabularMonthStartJd(a.year, a.month);
      expect(Math.abs(off)).toBeLessThanOrEqual(MAX_OVERRIDE_SHIFT_DAYS);
    }
  });

  it("Indonesia's announcements, the mabims Ramadan and Shawwal rows, are within two days too", () => {
    const o = parseOverrides(
      JSON.parse(fs.readFileSync(path.join(__dirname, '../data/hijri/v1/overrides.json'), 'utf8')),
    )!;
    for (const a of o.mabims.filter(e => e.month === 9 || e.month === 10)) {
      const [y, m, d] = a.start.split('-').map(Number);
      const off = julianDay(y, m, d) - tabularMonthStartJd(a.year, a.month);
      expect(Math.abs(off)).toBeLessThanOrEqual(MAX_OVERRIDE_SHIFT_DAYS);
    }
  });
});
