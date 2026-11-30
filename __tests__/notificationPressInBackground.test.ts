/**
 * A notification tapped while the app is alive in the background is
 * reported to `onBackgroundEvent`, not to the foreground listener — and its
 * destination was never read: the app came to the front where it was
 * (seen with the Ramadan question, T10). The background handler now hands
 * the press to the navigation's listener when one is subscribed.
 */
jest.mock('../src/quran/pages', () => ({ findPageForAyah: () => 1 }));
jest.mock('../src/quran/khatmahTarget', () => ({ khatmahContinueTarget: () => ({}) }));
jest.mock('../src/quran/quranState', () => ({ getQuranState: () => ({}), hydrateQuranState: async () => {} }));
jest.mock('../src/quran/khatmahProgress', () => ({ activeKhatmah: () => null }));
jest.mock('../src/tasbih/tasbihStore', () => ({ hydrateTasbihState: async () => {}, setActiveTasbih: () => {} }));

import * as fs from 'fs';
import * as path from 'path';
import notifee from '../src/native/Alerts';
import { linking, routePressedInBackground } from '../src/navigation/linking';
import { takeRamadanAskRequest } from '../src/ramadan/askRequest';

beforeAll(() => {
  (notifee as unknown as { onForegroundEvent: jest.Mock }).onForegroundEvent = jest.fn(() => () => {});
});

test('with the app closed (nothing subscribed) it does nothing — the launch reads the press', async () => {
  await routePressedInBackground({ data: { route: 'hadithPlan' } });
  expect(takeRamadanAskRequest()).toBe(false);
});

test('with the navigation listening, the press goes where the notification says', async () => {
  const heard: string[] = [];
  const unsubscribe = linking.subscribe!(url => heard.push(url)) as () => void;
  await routePressedInBackground({ data: { route: 'hadithPlan' } });
  await routePressedInBackground({ data: { route: 'ramadanAsk' } });
  await routePressedInBackground({ data: {} });
  expect(heard).toEqual(['mihrab://hadith', 'mihrab://today']);
  expect(takeRamadanAskRequest()).toBe(true);
  unsubscribe();
  await routePressedInBackground({ data: { route: 'hadithPlan' } });
  expect(heard).toHaveLength(2);
});

test('the background handler hands presses on, after the journal actions', () => {
  const src = fs.readFileSync(path.join(__dirname, '../src/notifications/adhanSafetyControls.ts'), 'utf8');
  const handler = src.slice(src.indexOf('notifee.onBackgroundEvent(async event => {'));
  const journal = handler.indexOf('if (await handleJournalActions(event)) return;');
  const press = handler.indexOf('routePressedInBackground(event.detail.notification)');
  expect(journal).toBeGreaterThan(0);
  expect(press).toBeGreaterThan(journal);
});
