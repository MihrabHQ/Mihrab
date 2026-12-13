/**
 * A newer list for the SECOND Asr arrives — Wifaqul Ulama's Shafi'i Asr,
 * the ACJU's Hanafi Asr — and is taken from the live feed as the main lists
 * are, with no app update: the certification names it under the authority's
 * `extra`, the file must be that list, and it must be for this build's
 * revision. It is kept on disk and in force at the next launch, and the
 * stored times' key moves with it.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  _resetMethodCurrencyForTests,
  loadCachedMethodCurrency,
  refreshMethodCurrency,
} from '../../src/providers/methodCurrency';
import { _resetCorrectionsForTests, correctionsKey, correctionsInForce, type Corrections } from '../../src/providers/swedenCorrections';
import { _resetExtraCorrectionsForTests, extraSummary } from '../../src/providers/extraCorrections';
import { wifaqShafiiAsrCorrection } from '../../src/providers/wifaqShafiiAsr';
import { METHOD_REVISION } from '../../src/providers/methodRevisions';
import { _resetClockSkewForTests } from '../../src/providers/clockSkew';
import { goOnline, response } from '../fixtures/scenarioHarness';

const bundled = require('../../src/providers/data/wifaqExtraCorrections.json') as Corrections;
const POINT = Object.keys(bundled.points)[0];
const [LAT, LNG] = POINT.split(',').map(Number);
// A day the bundled list leaves alone at that point
const FREE = ['2026-01-02', '2026-01-03', '2026-01-04', '2026-01-05'].find(d => !bundled.points[POINT].some(e => e.startsWith(d)))!;
const NEWER: Corrections = {
  ...bundled,
  to: '2028-12-31',
  points: { ...bundled.points, [POINT]: [...bundled.points[POINT], `${FREE} asr -1`] },
};
const summary = (l: Corrections) => ({ from: l.from, to: l.to, entries: Object.values(l.points).reduce((n, e) => n + e.length, 0) });

function serve(revision: number, list: unknown, extraSummary = summary(NEWER)) {
  const cert = {
    wifaq: {
      certified: true,
      revision,
      corrections: correctionsInForce('wifaq'),
      extra: { certified: true, columns: ['asr'], corrections: extraSummary },
    },
  };
  return goOnline(url => {
    if (url.includes('certification.json')) return response(200, cert);
    if (url.includes('data/corrections/wifaq.extra.json')) return response(200, list);
    return undefined;
  });
}

const [y, m, d] = FREE.split('-').map(Number);
const step = () => wifaqShafiiAsrCorrection(LAT, LNG, y, m - 1, d);

beforeEach(async () => {
  await AsyncStorage.clear();
  _resetMethodCurrencyForTests();
  _resetCorrectionsForTests();
  _resetExtraCorrectionsForTests();
  _resetClockSkewForTests();
  jest.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => jest.restoreAllMocks());

describe('the second Asr’s list, from the live feed', () => {
  it('is taken, moves the Asr it names, and moves the stored times’ key', async () => {
    const keyBefore = correctionsKey('wifaq');
    expect(step()).toBe(0);
    serve(METHOD_REVISION.wifaq, NEWER);
    expect(await refreshMethodCurrency(true)).toBe(true);
    expect(extraSummary('wifaq')).toEqual(summary(NEWER));
    expect(step()).toBe(-1);
    expect(correctionsKey('wifaq')).not.toBe(keyBefore);
  });

  it('is in force again at the next launch, from the copy kept', async () => {
    serve(METHOD_REVISION.wifaq, NEWER);
    await refreshMethodCurrency(true);
    _resetMethodCurrencyForTests();
    _resetExtraCorrectionsForTests();
    expect(step()).toBe(0);
    await loadCachedMethodCurrency();
    expect(step()).toBe(-1);
  });

  it('is refused for another revision of the method', async () => {
    serve(METHOD_REVISION.wifaq + 1, NEWER);
    await refreshMethodCurrency(true);
    expect(step()).toBe(0);
    expect(extraSummary('wifaq')).toEqual(summary(bundled));
  });

  it('is refused when the file is not the list the certification names', async () => {
    serve(METHOD_REVISION.wifaq, bundled);
    await refreshMethodCurrency(true);
    expect(step()).toBe(0);
  });

  it('is refused when the file is not a list at all', async () => {
    serve(METHOD_REVISION.wifaq, { from: '2026-01-01', to: '2028-12-31', points: { [POINT]: ['nonsense'] } });
    await refreshMethodCurrency(true);
    expect(step()).toBe(0);
  });
});
