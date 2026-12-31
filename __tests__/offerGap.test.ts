/**
 * One sheet nobody asked for, and then three days without: every one of them
 * asks `claimOffer` as it is about to open.
 */
jest.mock('react-native-mmkv', () => require('../jest/noFastStore'));
import fs from 'fs';
import path from 'path';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { _resetOfferGap, AFTER_NEWS_MS, AFTER_OFFER_MS, claimOffer, noteNewsShown, offerTooSoon } from '../src/home/offerGap';

const NOW = 2_000_000_000_000;
beforeEach(async () => {
  await AsyncStorage.clear();
  _resetOfferGap();
});

test('the first is shown, and the next not for three days, this launch or another', async () => {
  expect(await claimOffer(NOW)).toBe(true);
  expect(await claimOffer(NOW + 60_000)).toBe(false);
  _resetOfferGap(); // started again
  expect(await claimOffer(NOW + AFTER_OFFER_MS - 1)).toBe(false);
  expect(await claimOffer(NOW + AFTER_OFFER_MS)).toBe(true);
});

test('of two that ask together one is shown', async () => {
  expect((await Promise.all([claimOffer(NOW), claimOffer(NOW), claimOffer(NOW)])).filter(Boolean)).toHaveLength(1);
});

test('told to wait, a sheet does not make the wait longer', async () => {
  await claimOffer(NOW);
  await claimOffer(NOW + AFTER_OFFER_MS - 1);
  expect(await claimOffer(NOW + AFTER_OFFER_MS)).toBe(true);
});

test('what is new gives a day, and does not shorten three', async () => {
  await noteNewsShown(NOW);
  expect(await claimOffer(NOW + AFTER_NEWS_MS - 1)).toBe(false);
  expect(await claimOffer(NOW + AFTER_NEWS_MS)).toBe(true);
  await noteNewsShown(NOW + AFTER_NEWS_MS + 1000);
  expect(await claimOffer(NOW + 3 * AFTER_NEWS_MS)).toBe(false);
  expect(await claimOffer(NOW + AFTER_NEWS_MS + AFTER_OFFER_MS)).toBe(true);
});

test('a clock put back, or a damaged value, holds nobody', async () => {
  expect(offerTooSoon(NOW + AFTER_OFFER_MS + 1, NOW)).toBe(false);
  await AsyncStorage.setItem('mihrab.offers.notBefore.v1', 'soon');
  expect(await claimOffer(NOW)).toBe(true);
});

test('every one-time sheet asks here, and what is new is counted', () => {
  const read = (p: string) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
  const homes = fs.readdirSync(path.join(__dirname, '../src/home')).filter(f => /Offer\.tsx$/.test(f)).map(f => `src/home/${f}`);
  expect(homes.length).toBeGreaterThanOrEqual(4);
  for (const f of [...homes, 'src/quran/QuranFeaturesOffer.tsx']) expect([f, read(f).includes('claimOffer()')]).toEqual([f, true]);
  expect(read('src/screens/HomeScreen.tsx')).toContain('noteNewsShown()');
});
