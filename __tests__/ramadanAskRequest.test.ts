/**
 * A tapped Ramadan question notice (T8) leaves a request that Today's
 * question row takes once: it opens Today, and the row opens the sheet.
 */
jest.mock('../src/quran/pages', () => ({ findPageForAyah: () => 1 }));
jest.mock('../src/quran/khatmahTarget', () => ({ khatmahContinueTarget: () => ({}) }));
jest.mock('../src/quran/quranState', () => ({ getQuranState: () => ({}), hydrateQuranState: async () => {} }));
jest.mock('../src/quran/khatmahProgress', () => ({ activeKhatmah: () => null }));
jest.mock('../src/tasbih/tasbihStore', () => ({ hydrateTasbihState: async () => {}, setActiveTasbih: () => {} }));

import {
  onRamadanAskRequest,
  ramadanAskRequested,
  requestRamadanAsk,
  takeRamadanAskRequest,
} from '../src/ramadan/askRequest';
import { notificationRoute, ROUTE_FASTING, ROUTE_RAMADAN_ASK, ROUTE_TODAY } from '../src/notifications/notificationRoute';

beforeEach(() => {
  takeRamadanAskRequest();
});

test('taken once, and told to whoever listens', () => {
  const heard = jest.fn();
  const off = onRamadanAskRequest(heard);
  requestRamadanAsk(1_000);
  expect(heard).toHaveBeenCalledTimes(1);
  expect(ramadanAskRequested(1_000)).toBe(true);
  expect(takeRamadanAskRequest(2_000)).toBe(true);
  expect(takeRamadanAskRequest(2_000)).toBe(false);
  off();
  requestRamadanAsk(3_000);
  expect(heard).toHaveBeenCalledTimes(1);
});

test('a request nobody took within ten minutes lapses', () => {
  requestRamadanAsk(0);
  expect(ramadanAskRequested(10 * 60_000 + 1)).toBe(false);
  expect(takeRamadanAskRequest(10 * 60_000 + 1)).toBe(false);
});

test('the notices route to Today (asking, for a question) and to the Fasting page', async () => {
  expect(await notificationRoute({ data: { route: ROUTE_RAMADAN_ASK } })).toBe('mihrab://today');
  expect(takeRamadanAskRequest()).toBe(true);
  expect(await notificationRoute({ data: { route: ROUTE_TODAY } })).toBe('mihrab://today');
  expect(takeRamadanAskRequest()).toBe(false);
  expect(await notificationRoute({ data: { route: ROUTE_FASTING } })).toBe('mihrab://fasting');
});
