/**
 * Our own code for the notifications under the library's names
 * (src/native/ownAlerts.ts): asked only where it is on, and then for
 * everything the library's module is asked.
 */
import fs from 'fs';
import path from 'path';

const mockOwn = {
  isOn: jest.fn(() => true),
  cancelWaiting: jest.fn(async () => {}),
  cancelShown: jest.fn(async () => {}),
  createTriggerNotification: jest.fn(async () => {}),
  requestPermission: jest.fn(async () => ({})),
};
jest.mock('../src/native/specs/NativeMihrabAlerts', () => ({ __esModule: true, get default() { return mockOwn; } }));

import { _resetOwnAlertsForTests, ownAlerts } from '../src/native/ownAlerts';

type Calls = Record<string, (...a: unknown[]) => Promise<unknown>>;
const own = () => ownAlerts() as Calls;

beforeEach(() => {
  _resetOwnAlertsForTests();
  jest.clearAllMocks();
});

it('is not there unless it is on', () => {
  mockOwn.isOn.mockReturnValueOnce(false);
  expect(ownAlerts()).toBeNull();
});

it('has every call the library’s module is asked', () => {
  const module = fs.readFileSync(path.join(__dirname, '../src/native/notifee/NotifeeApiModule.ts'), 'utf8');
  const asked = [...new Set([...module.matchAll(/this\.native\s*\.(\w+)/g)].map(m => m[1]))];
  expect(asked.length).toBeGreaterThan(20);
  const has = ownAlerts()!;
  expect(asked.filter(a => !(a in has))).toEqual([]);
});

it('takes away what waits, what is shown, or both', async () => {
  await own().cancelTriggerNotification('a');
  expect(mockOwn.cancelWaiting).toHaveBeenCalledWith(['a']);
  expect(mockOwn.cancelShown).not.toHaveBeenCalled();
  mockOwn.cancelWaiting.mockClear();
  await own().cancelDisplayedNotification('a');
  expect(mockOwn.cancelShown).toHaveBeenCalledWith(['a'], null);
  expect(mockOwn.cancelWaiting).not.toHaveBeenCalled();
  mockOwn.cancelShown.mockClear();
  // Android's one call for all: 0 is both.
  await own().cancelAllNotificationsWithIds(['a', 'b'], 0, 'tag');
  expect(mockOwn.cancelShown).toHaveBeenCalledWith(['a', 'b'], 'tag');
  expect(mockOwn.cancelWaiting).toHaveBeenCalledWith(['a', 'b']);
  await own().cancelTriggerNotifications();
  expect(mockOwn.cancelWaiting).toHaveBeenLastCalledWith(null);
});
