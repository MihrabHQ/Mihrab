/**
 * "Reading on more than one device?" as a card that comes down over the
 * Qur'an page (`SyncHint`): when it is asked, and what each answer does.
 * When it has anything to say at all is `syncHint.test.tsx`'s.
 */
import * as React from 'react';
import { act } from 'react';
import { create } from '../jest/tree';

const mockNavigate = jest.fn();
let mockActive: { surah: number; ayah: number } | null = null;
const mockStore = new Map<string, string>();
jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(async (k: string) => mockStore.get(k) ?? null),
    setItem: jest.fn(async (k: string, v: string) => void mockStore.set(k, v)),
    removeItem: jest.fn(async (k: string) => void mockStore.delete(k)),
  },
}));
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({ navigate: mockNavigate }),
  useFocusEffect: (effect: () => void) => require('react').useEffect(effect, [effect]),
}));
jest.mock('react-i18next', () => ({
  ...jest.requireActual('react-i18next'),
  useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'en' } }),
}));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('../src/hooks/useAppPalette', () => ({
  useAppPalette: () => ({ isDark: false, palette: { card: '#eee', text: '#000', muted: '#666', accent: '#0a0', border: '#ddd' } }),
}));
jest.mock('../src/hooks/useReduceMotion', () => ({ useReduceMotion: () => true }));
jest.mock('../src/responsive/sheetSides', () => ({ useSheetSides: () => ({ left: 0, right: 0 }) }));
jest.mock('../src/quran/audio/playback', () => ({ usePlaybackStatus: () => ({ active: mockActive }) }));
jest.mock('../src/sync/folderAccess', () => ({ hasFolderPicker: () => true }));
jest.mock('../src/sync/secureRandom', () => ({ hasSecureRandom: () => true }));
jest.mock('../src/sync/runSync', () => ({ syncIsReady: async () => false }));

type Hint = typeof import('../src/screens/sync/SyncHint');
let hint: Hint;
beforeEach(() => {
  jest.useFakeTimers();
  mockStore.clear();
  mockNavigate.mockReset();
  mockActive = null;
  hint = require('../src/screens/sync/SyncHint') as Hint;
});
afterEach(() => jest.useRealTimers());

const has = (tree: ReturnType<typeof create>, testID: string) => tree.root.findAll(n => n.props.testID === testID && typeof n.props.onPress === 'function');
async function shown(when = true) {
  let tree!: ReturnType<typeof create>;
  await act(async () => {
    tree = create(<hint.SyncHint place="quran" when={when} />);
  });
  expect(tree.toJSON()).toBeNull(); // the page first
  await act(async () => {
    jest.advanceTimersByTime(1000);
  });
  return tree;
}

it('is not asked before there is a place to keep, nor over the player', async () => {
  expect((await shown(false)).toJSON()).toBeNull();
  mockActive = { surah: 1, ayah: 1 };
  expect((await shown()).toJSON()).toBeNull();
});

it('comes down over the page, and ✕ is the last of it', async () => {
  const tree = await shown();
  expect(JSON.stringify(tree.toJSON())).toContain('sync.hint.quranTitle');
  // The rest of it when touched, as the notices on Today.
  expect(JSON.stringify(tree.toJSON())).not.toContain('sync.hint.quranBody');
  await act(async () => has(tree, 'sync-hint-quran')[0].props.onPress());
  expect(JSON.stringify(tree.toJSON())).toContain('sync.hint.quranBody');
  await act(async () => has(tree, 'sync-hint-dismiss-quran')[0].props.onPress());
  expect(tree.toJSON()).toBeNull();
  expect(await hint.shouldShowSyncHint('quran')).toBe(false);
  expect((await shown()).toJSON()).toBeNull();
});

it('taken up, it leads to the devices and is not asked again on the way back', async () => {
  const tree = await shown();
  await act(async () => has(tree, 'sync-hint-set-up-quran')[0].props.onPress());
  expect(mockNavigate).toHaveBeenCalledWith('SettingsDevices');
  expect(tree.toJSON()).toBeNull();
  expect((await shown()).toJSON()).toBeNull();
  // Left half done, it is still a question for another day.
  expect(await hint.shouldShowSyncHint('quran')).toBe(true);
});
