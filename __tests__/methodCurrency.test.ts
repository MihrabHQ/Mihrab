/**
 * The app says when a computed authority's calculation is not current, and
 * takes a newer correction list for the method it computes by itself.
 */
jest.mock('react-native-mmkv', () => require('../jest/noFastStore'));

const mockFetch = jest.fn();
jest.mock('../src/utils/fetchWithRetry', () => ({ fetchWithRetry: (...a: unknown[]) => mockFetch(...a) }));

import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  _resetMethodCurrencyForTests,
  loadCachedMethodCurrency,
  methodAuthorityFor,
  methodCurrency,
  refreshMethodCurrency,
} from '../src/providers/methodCurrency';
import { _resetCorrectionsForTests, correctionFor, correctionsInForce, correctionsKey } from '../src/providers/swedenCorrections';
import { METHOD_REVISION } from '../src/providers/methodRevisions';
import { _resetFirstPaintForTests, markFirstPaint } from '../src/boot/firstPaint';

const ok = (body: unknown) => ({ ok: true, json: async () => body });
const certification = (over: Record<string, unknown> = {}) => ({
  morocco: { certified: true, revision: METHOD_REVISION.morocco, corrections: correctionsInForce('morocco'), ...over },
});
const newer = {
  from: '2026-08-27',
  to: '2027-01-10',
  points: { '34.022,-6.844': ['2027-01-05 fajr +1'] },
};

beforeEach(async () => {
  await AsyncStorage.clear();
  mockFetch.mockReset();
  _resetMethodCurrencyForTests();
  _resetCorrectionsForTests();
  _resetFirstPaintForTests();
});
afterEach(() => _resetFirstPaintForTests());

describe('whose calculation it is', () => {
  it('follows the source, and a ministry’s method by hand only inside its country', () => {
    expect(methodAuthorityFor('habous', 'auto', 34.02, -6.84)).toBe('morocco');
    expect(methodAuthorityFor('habous', 'auto', 34.88, -1.31)).toBe('algeria'); // Tlemcen
    expect(methodAuthorityFor('marw', 'auto', 36.75, 3.06)).toBe('algeria');
    expect(methodAuthorityFor('kemenag', 'auto', -6.2, 106.85)).toBe('indonesia');
    expect(methodAuthorityFor('islamiska_forbundet', 'auto', 59.33, 18.07)).toBe('sweden');
    expect(methodAuthorityFor('diyanet', 'auto', 41.01, 28.98)).toBe('diyanet');
    // in Sweden too: the places Diyanet lists there are Diyanet's own; Islamiska Förbundet's timetable is the other source
    expect(methodAuthorityFor('diyanet', 'auto', 59.33, 18.07)).toBe('diyanet');
    expect(methodAuthorityFor('igmg', 'auto', 59.33, 18.07)).toBe('diyanet');
    expect(methodAuthorityFor('iggo', 'auto', 59.33, 18.07)).toBe('diyanet');
    expect(methodAuthorityFor('aladhan', 21, 34.02, -6.84)).toBe('morocco');
    expect(methodAuthorityFor('aladhan', 'auto', -6.2, 106.85)).toBe('indonesia');
    expect(methodAuthorityFor('aladhan', 21, 51.5, -0.12)).toBeNull();
    expect(methodAuthorityFor('aladhan', 3, 34.02, -6.84)).toBeNull();
    expect(methodAuthorityFor('muis', 'auto', 1.35, 103.82)).toBeNull();
  });
});

describe('is it current', () => {
  it('is, inside the correction list', () => {
    const { from } = correctionsInForce('morocco');
    const [y, m, d] = from.split('-').map(Number);
    expect(methodCurrency('morocco', new Date(y, m - 1, d + 1))).toEqual({ state: 'current' });
  });

  it('says when the day is past the list, and until when it ran', () => {
    const { to } = correctionsInForce('morocco');
    expect(methodCurrency('morocco', new Date(2031, 0, 1))).toEqual({ state: 'beyond', to });
  });

  it('says when the authority’s newest tables are not yet certified', async () => {
    mockFetch.mockResolvedValueOnce(ok(certification({ certified: false })));
    await refreshMethodCurrency(true);
    expect(methodCurrency('morocco').state).toBe('checking');
  });

  it('asks for an update only where a release brings the newer method', async () => {
    const revision = METHOD_REVISION.morocco + 1;
    const fed = async (app?: unknown) => {
      mockFetch.mockResolvedValueOnce(ok(certification({ revision, ...(app === undefined ? {} : { app }) })));
      await refreshMethodCurrency(true);
      return methodCurrency('morocco').state;
    };
    expect(await fed({ version: '9.9.9', revision })).toBe('update');
    // the release out now is no newer than this build in it: nothing to update to
    expect(await fed({ version: '9.9.8', revision: METHOD_REVISION.morocco })).toBe('coming');
    expect(await fed()).toBe('coming');
    expect(await fed({ revision: '2' })).toBe('coming');
    // …and what was read is kept for the next start
    await fed({ version: '9.9.9', revision });
    await loadCachedMethodCurrency();
    expect(methodCurrency('morocco').state).toBe('update');
  });

  it('a method that has moved on is said, and no list is taken for it', async () => {
    mockFetch.mockResolvedValueOnce(
      ok(certification({ revision: METHOD_REVISION.morocco + 1, corrections: { from: newer.from, to: newer.to, entries: 1 } })),
    );
    expect(await refreshMethodCurrency(true)).toBe(false);
    expect(methodCurrency('morocco').state).toBe('coming');
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });
});

describe('a newer list for this build’s method', () => {
  it('is downloaded, put in force, kept, and changes what is stored under it', async () => {
    const keyBefore = correctionsKey('morocco');
    mockFetch
      .mockResolvedValueOnce(ok(certification({ corrections: { from: newer.from, to: newer.to, entries: 1 } })))
      .mockResolvedValueOnce(ok(newer));
    expect(await refreshMethodCurrency(true)).toBe(true);
    expect(correctionsInForce('morocco')).toEqual({ from: newer.from, to: newer.to, entries: 1 });
    expect(correctionFor('morocco', 34.022, -6.844, 2027, 0, 5)).toEqual({ fajr: 1 });
    expect(correctionsKey('morocco')).not.toBe(keyBefore);
    expect(methodCurrency('morocco', new Date(2027, 0, 8)).state).toBe('current');

    // The next launch starts from the bundled list and takes the stored one back.
    _resetCorrectionsForTests();
    await loadCachedMethodCurrency();
    expect(correctionsInForce('morocco').to).toBe(newer.to);
  });

  it('is refused when the file is not the list the certification names', async () => {
    mockFetch
      .mockResolvedValueOnce(ok(certification({ corrections: { from: newer.from, to: newer.to, entries: 2 } })))
      .mockResolvedValueOnce(ok(newer));
    expect(await refreshMethodCurrency(true)).toBe(false);
    expect(correctionsInForce('morocco').to).not.toBe(newer.to);
  });

  it('is refused when it is not the shape of a list', async () => {
    mockFetch
      .mockResolvedValueOnce(ok(certification({ corrections: { from: newer.from, to: newer.to, entries: 1 } })))
      .mockResolvedValueOnce(ok({ ...newer, points: { '34.022,-6.844': ['2027-01-05 fajr +5'] } }));
    expect(await refreshMethodCurrency(true)).toBe(false);
  });

  it('is asked for at most twice a day', async () => {
    mockFetch.mockResolvedValue(ok(certification()));
    await refreshMethodCurrency(true);
    await refreshMethodCurrency();
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });
});

describe('the read at start', () => {
  it('is one round trip for the certification and every list (2.33)', async () => {
    // Every read of the prayer cache waits for this read, so it is on the
    // cold start's critical path; one getItem per key, in turn, was 175 ms
    // on a Pixel 10 Pro. multiGet is one bridge call.
    await AsyncStorage.setItem('methods.corrections.v1.morocco', JSON.stringify({ revision: 2, list: newer }));
    const multi = jest.spyOn(AsyncStorage, 'multiGet');
    const single = jest.spyOn(AsyncStorage, 'getItem');
    await loadCachedMethodCurrency();
    // (The mock's getItem is itself a multiGet of one key, so count the
    // calls that carry the certification: exactly one, with every list.)
    const ours = multi.mock.calls.filter(c => (c[0] as string[]).includes('methods.certification.v1'));
    expect(ours.length).toBeGreaterThanOrEqual(1);
    for (const c of ours) {
      expect(c[0]).toEqual(expect.arrayContaining(['methods.certification.v1', 'methods.corrections.v1.morocco']));
    }
    expect(single.mock.calls.map(c => c[0])).not.toContain('methods.certification.v1');
    expect(single.mock.calls.map(c => c[0])).not.toContain('methods.corrections.v1.morocco');
    // Not mockRestore: on the storage mock's own jest.fn it leaves the
    // function without an implementation, and every later read answers undefined.
    multi.mockClear();
    single.mockClear();
  });

  it('takes a stored list on its outline, and checks every entry after the first frame', async () => {
    // Diyanet's nine thousand entries were 22 ms of a cold start, walked by
    // regex before the first times could be read.
    const bundledTo = correctionsInForce('morocco').to;
    const damaged = { ...newer, points: { '34.022,-6.844': ['2027-01-05 fajr +1', 'not an entry'] } };
    await AsyncStorage.setItem('methods.corrections.v1.morocco', JSON.stringify({ revision: METHOD_REVISION.morocco, list: damaged }));
    await loadCachedMethodCurrency();
    expect(correctionsInForce('morocco').to).toBe(newer.to);
    markFirstPaint();
    await new Promise(r => setTimeout(r, 0));
    await new Promise(r => setTimeout(r, 0));
    expect(correctionsInForce('morocco').to).toBe(bundledTo);
    expect(await AsyncStorage.getItem('methods.corrections.v1.morocco')).toBeNull();
  });

  it('keeps a stored list that passes the whole check', async () => {
    await AsyncStorage.setItem('methods.corrections.v1.morocco', JSON.stringify({ revision: METHOD_REVISION.morocco, list: newer }));
    await loadCachedMethodCurrency();
    markFirstPaint();
    await new Promise(r => setTimeout(r, 0));
    await new Promise(r => setTimeout(r, 0));
    expect(correctionsInForce('morocco').to).toBe(newer.to);
    expect(await AsyncStorage.getItem('methods.corrections.v1.morocco')).not.toBeNull();
  });
});

describe('after the app is updated', () => {
  const LIST = 'methods.corrections.v1.morocco';
  const BUILT = 'methods.certification.v1.builtWith';
  const CHECKED = 'methods.certification.v1.checkedAt';
  /** An earlier issue of the list this build carries: the same dates, fewer entries — one point left out. */
  const earlierIssue = () => {
    const bundled = require('../src/providers/data/moroccoCorrections.json') as { from: string; to: string; points: Record<string, string[]> };
    const [first, ...rest] = Object.keys(bundled.points);
    expect(bundled.points[first].length).toBeGreaterThan(0);
    return { from: bundled.from, to: bundled.to, points: Object.fromEntries(rest.map(k => [k, bundled.points[k]])) };
  };

  it('a list kept from before the build, over the same dates, does not stand in for the build’s own — and is not kept', async () => {
    const here = correctionsInForce('morocco');
    await AsyncStorage.setItem(LIST, JSON.stringify({ revision: METHOD_REVISION.morocco, list: earlierIssue() }));
    await AsyncStorage.setItem(BUILT, 'another build');
    await loadCachedMethodCurrency();
    expect(correctionsInForce('morocco')).toEqual(here);
    await new Promise(r => setTimeout(r, 0));
    expect(await AsyncStorage.getItem(LIST)).toBeNull();
  });

  it('one that reaches past the build’s is still the list in force', async () => {
    await AsyncStorage.setItem(LIST, JSON.stringify({ revision: METHOD_REVISION.morocco, list: { ...newer, to: '2031-01-10' } }));
    await AsyncStorage.setItem(BUILT, 'another build');
    await loadCachedMethodCurrency();
    expect(correctionsInForce('morocco').to).toBe('2031-01-10');
    expect(await AsyncStorage.getItem(LIST)).not.toBeNull();
  });

  it('the feed is asked without waiting out the half day, once — and by the same build the wait is the half day again', async () => {
    await AsyncStorage.setItem(BUILT, 'another build');
    await AsyncStorage.setItem(CHECKED, String(Date.now() - 3_600_000)); // an hour ago, by the build before
    mockFetch.mockResolvedValue(ok(certification()));
    await refreshMethodCurrency();
    expect(mockFetch).toHaveBeenCalledTimes(1);
    expect(await AsyncStorage.getItem(BUILT)).not.toBe('another build');
    await refreshMethodCurrency();
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it('a new build whose first asking failed tries again after minutes, not at every call', async () => {
    await AsyncStorage.setItem(BUILT, 'another build');
    mockFetch.mockResolvedValue({ ok: false, json: async () => null });
    await refreshMethodCurrency();
    await refreshMethodCurrency();
    expect(mockFetch).toHaveBeenCalledTimes(1);
    await AsyncStorage.setItem(CHECKED, String(Date.now() - 11 * 60_000));
    await refreshMethodCurrency();
    expect(mockFetch).toHaveBeenCalledTimes(2);
  });

  it('by the same build, a list kept from the feed over the same dates is the list in force, as before', async () => {
    mockFetch.mockResolvedValue(ok(certification()));
    await refreshMethodCurrency(true); // this build has read the feed
    const kept = earlierIssue();
    await AsyncStorage.setItem(LIST, JSON.stringify({ revision: METHOD_REVISION.morocco, list: kept }));
    _resetMethodCurrencyForTests();
    _resetCorrectionsForTests();
    await loadCachedMethodCurrency();
    expect(correctionsInForce('morocco').entries).toBe(Object.values(kept.points).reduce((n, e) => n + e.length, 0));
  });
});

