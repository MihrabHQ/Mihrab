/**
 * What is playing and what is downloading, over the top of the page.
 *
 * There were two bars, one for each, standing in the page and pushing it
 * down. Held here: that nothing in a page moves for the card; that both are
 * on it when both are going on; that every row of a download is a way to
 * Settings › Downloads; that it folds out of the way of the page's buttons;
 * and that it is mounted once for every screen, with nothing said twice.
 */
import * as React from 'react';
import { act } from 'react';
import { AccessibilityInfo, StyleSheet } from 'react-native';
import { create, type ReactTestInstance } from '../jest/tree';
import fs from 'fs';
import path from 'path';

const mockNavigate = jest.fn();
let mockRoute = 'LogTab';
let mockHeader = 0;
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({ navigate: mockNavigate }),
}));
jest.mock('@react-navigation/elements', () => {
  const { createContext } = jest.requireActual('react');
  const HeaderHeightContext = createContext(undefined);
  // Read by the provider below, so a test can stand a header over the page.
  return { HeaderHeightContext };
});
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 59, bottom: 34, left: 0, right: 0 }) }));
jest.mock('../src/hooks/useAppPalette', () => ({
  useAppPalette: () => ({
    isDark: false,
    palette: {
      bg: '#fff', card: '#eee', text: '#000', textSolid: '#000', muted: '#666', mutedSolid: '#666',
      accent: '#0a0', accentSolid: '#0a0', accentBg: '#efe', controlBg: '#ddd', border: '#ccc',
    },
  }),
}));
jest.mock('../src/hooks/useIsActive', () => ({ useIsActive: () => true }));
jest.mock('../src/hooks/useReduceMotion', () => ({ useReduceMotion: () => true }));
const mockPlayback = { active: null as null | { surah: number; ayah: number }, playing: false, loading: false };
const mockPlayer = { pausePlayback: jest.fn(), resumePlayback: jest.fn(), stopPlayback: jest.fn() };
jest.mock('../src/quran/audio/playback', () => ({
  usePlaybackStatus: () => mockPlayback,
  pausePlayback: () => mockPlayer.pausePlayback(),
  resumePlayback: () => mockPlayer.resumePlayback(),
  stopPlayback: () => mockPlayer.stopPlayback(),
}));
const mockPolls = jest.fn(() => ({ position: 3, duration: 6 }));
jest.mock('../src/quran/audio/useProgressWhileActive', () => ({ useProgressWhileActive: () => mockPolls() }));

import type { QuranDownloadState } from '../src/quran/quranDownloadManager';
const mockIdle: QuranDownloadState = { running: null, progress: { done: 0, total: 0, failed: 0 }, last: null };
let mockRun: QuranDownloadState = mockIdle;
jest.mock('../src/quran/useQuranDownloadRun', () => ({ useQuranDownloadRun: () => mockRun }));
const mockManager = { hide: jest.fn(), resume: jest.fn(), dismiss: jest.fn() };
jest.mock('../src/quran/quranDownloadManager', () => ({
  ...jest.requireActual('../src/quran/quranDownloadManager'),
  hideQuranDownloadStrip: () => mockManager.hide(),
  resumeQuranDownload: () => mockManager.resume(),
  dismissResumableJob: () => mockManager.dismiss(),
}));

import { HeaderHeightContext } from '@react-navigation/elements';
import { NavigationRouteContext } from '@react-navigation/native';
import '../src/i18n';
import { TopActivity } from '../src/navigation/TopActivity';
import {
  _resetTopActivityForTests,
  FOLD_AFTER_MS,
  foldTopActivity,
  noteTopActivity,
  topActivityOpen,
} from '../src/navigation/topActivityState';
import { sourceOf } from '../jest/sourceOf';

const REPO = path.resolve(__dirname, '..');
const read = (p: string) => fs.readFileSync(path.join(REPO, p), 'utf-8');

const husary = (done = 1559, total = 6236): QuranDownloadState => ({
  running: { kind: 'audio', reciterId: 'husary' },
  progress: { done, total, failed: 0 },
  last: null,
});
const stoppedRun: QuranDownloadState = {
  ...mockIdle,
  last: { job: { kind: 'audio', reciterId: 'husary' }, complete: false, cancelled: false, failed: 3, interrupted: true, done: 5300, total: 6236 } as QuranDownloadState['last'],
};

const screenReader = jest.spyOn(AccessibilityInfo, 'isScreenReaderEnabled');
let tree: ReturnType<typeof create> | undefined;
const mount = (props: React.ComponentProps<typeof TopActivity> = { headerless: true }) => {
  act(() => {
    tree = create(
      <HeaderHeightContext.Provider value={mockHeader || undefined}>
        <NavigationRouteContext.Provider value={{ key: mockRoute, name: mockRoute }}>
          <TopActivity {...props} />
        </NavigationRouteContext.Provider>
      </HeaderHeightContext.Provider>,
    );
  });
  return tree!.root;
};
const texts = (root: ReactTestInstance) =>
  root
    .findAllByType('Text' as never, { deep: true })
    .map(n => [n.props.children].flat().join(''))
    .join(' | ');
const button = (root: ReactTestInstance, label: string) => root.findAll(n => n.props.accessibilityLabel === label && n.props.onPress)[0];
const card = (root: ReactTestInstance) => root.findAll(n => n.props.testID === 'top-activity-card').length > 0;
const pill = (root: ReactTestInstance) => root.findAll(n => n.props.testID === 'top-activity-pill' && n.props.onPress)[0];
/** The one view that holds it: absolute, or the page would move. */
const layer = (root: ReactTestInstance) =>
  root
    .findAllByType('View' as never, { deep: true })
    .map(n => StyleSheet.flatten(n.props.style) as Record<string, unknown> | undefined)
    .find(s => s?.position === 'absolute')!;

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  screenReader.mockReturnValue(new Promise(() => {}));
  _resetTopActivityForTests();
  Object.assign(mockPlayback, { active: null, playing: false, loading: false });
  mockRun = mockIdle;
  mockRoute = 'LogTab';
  mockHeader = 0;
});
afterEach(() => {
  act(() => tree?.unmount());
  tree = undefined;
  jest.useRealTimers();
});

describe('what is on it', () => {
  it('is nothing while nothing plays and nothing downloads, and nobody asks the player', () => {
    mount();
    expect(tree!.toJSON()).toBeNull();
    expect(mockPolls).not.toHaveBeenCalled();
  });

  it('a recitation and a download together: a row for each, in one card', () => {
    Object.assign(mockPlayback, { active: { surah: 18, ayah: 10 }, playing: true });
    mockRun = husary();
    const said = texts(mount());
    expect(said).toContain('Al-Kahf 18:10');
    expect(said).toMatch(/Husary \| 25%/);
    expect(card(tree!.root)).toBe(true);
  });

  it('either of them alone', () => {
    mockRun = { ...husary(3, 4), running: { kind: 'surah', reciterId: 'husary', surah: 1 } };
    expect(texts(mount())).toMatch(/Fatihah.*\| 75%/);
    act(() => tree!.unmount());
    mockRun = mockIdle;
    Object.assign(mockPlayback, { active: { surah: 2, ayah: 255 }, playing: true });
    expect(texts(mount())).toBe('Al-Baqarah 2:255');
  });

  it('a download put away takes its row with it, not the recitation’s', () => {
    Object.assign(mockPlayback, { active: { surah: 18, ayah: 10 }, playing: true });
    mockRun = { ...husary(), hidden: true };
    expect(texts(mount())).toBe('Al-Kahf 18:10');
  });

  it('a line that starts empty where the total is not known, and measures the surah where it is', () => {
    const widths = (root: ReactTestInstance) =>
      root
        .findAllByType('View' as never, { deep: true })
        .map(n => StyleSheet.flatten(n.props.style) as { width?: unknown })
        .filter(s => typeof s?.width === 'string' && s.width !== '100%')
        .map(s => s.width);
    mockRun = husary(0, 0);
    expect(widths(mount())).toEqual(['0%']);
    act(() => tree!.unmount());
    mockRun = mockIdle;
    Object.assign(mockPlayback, { active: { surah: 1, ayah: 4 }, playing: true });
    expect(widths(mount())).toEqual(['50%']); // three ayahs of seven, and half of the fourth
  });
});

describe('a download is a way to the download manager', () => {
  it('by its name and by its button', () => {
    mockRun = husary();
    const root = mount();
    act(() => root.findAll(n => n.props.testID === 'top-activity-downloads' && n.props.onPress)[0].props.onPress());
    // Folded as it is left, or it would lie over the page it leads to.
    expect(card(root)).toBe(false);
    act(() => pill(root).props.onPress());
    act(() => button(root, 'Manage downloads').props.onPress());
    expect(card(root)).toBe(false);
    expect(mockNavigate.mock.calls).toEqual([['SettingsDownloads'], ['SettingsDownloads']]);
  });

  it('its cross hides the row and nothing else', () => {
    mockRun = husary();
    const root = mount();
    act(() => button(root, 'Hide').props.onPress());
    expect(mockManager.hide).toHaveBeenCalledTimes(1);
    expect(mockNavigate).not.toHaveBeenCalled();
    // What throws the download away is in the manager, where it is listed.
    expect(read('src/navigation/TopActivity.tsx')).not.toContain('cancelQuranDownload');
    expect(read('src/quran/OngoingDownloads.tsx')).toContain('cancelQuranDownload');
  });

  it('is not said over the manager itself', () => {
    mockRoute = 'SettingsDownloads';
    mockRun = husary();
    mount();
    expect(tree!.toJSON()).toBeNull();
  });

  it('one that stopped is said on the Quran’s pages, with both answers', () => {
    mockRun = stoppedRun;
    mount();
    expect(tree!.toJSON()).toBeNull();
    act(() => tree!.unmount());
    mockRoute = 'QuranTab';
    const root = mount();
    expect(texts(root)).toMatch(/Husary stopped at 85%/);
    act(() => button(root, 'Continue downloading').props.onPress());
    act(() => button(root, 'Dismiss').props.onPress());
    expect([mockManager.resume, mockManager.dismiss].map(f => f.mock.calls.length)).toEqual([1, 1]);
  });
});

describe('the recitation', () => {
  it('has its controls, its player and the page it is on', () => {
    Object.assign(mockPlayback, { active: { surah: 18, ayah: 10 }, playing: true });
    const root = mount();
    act(() => button(root, 'Pause').props.onPress());
    act(() => button(root, 'Stop playback').props.onPress());
    expect(mockPlayer.pausePlayback).toHaveBeenCalled();
    expect(mockPlayer.stopPlayback).toHaveBeenCalled();
    act(() => button(root, 'Open in the reader').props.onPress());
    expect(mockNavigate).toHaveBeenCalledWith('QuranSurah', { surahNumber: 18, initialPage: 294, scrollToAyah: 10 });
  });

  it('is not said twice: the player and the reader have their own, and a download is still said there', () => {
    Object.assign(mockPlayback, { active: { surah: 18, ayah: 10 }, playing: true });
    mockRoute = 'QuranListen';
    mount();
    expect(tree!.toJSON()).toBeNull();
    act(() => tree!.unmount());
    mockRun = husary();
    expect(texts(mount())).not.toContain('Al-Kahf');
    act(() => tree!.unmount());
    // The navigators' copy stands down in the reader, which mounts its own.
    mockRoute = 'QuranSurah';
    mount({ underTransparentHeader: true });
    expect(tree!.toJSON()).toBeNull();
    act(() => tree!.unmount());
    expect(texts(mount({ top: 100 }))).toMatch(/Husary/);
  });
});

describe('it lies over the page', () => {
  it('below the status bar, or below the header where there is one', () => {
    mockRun = husary();
    expect(layer(mount()).top).toBeGreaterThanOrEqual(59);
    act(() => tree!.unmount());
    mockHeader = 106;
    expect(layer(mount({ underTransparentHeader: true })).top).toBeGreaterThanOrEqual(106); // iOS floats its header
    act(() => tree!.unmount());
    expect(layer(mount({ underTransparentHeader: false })).top).toBeLessThan(10); // Android's is in flow
    act(() => tree!.unmount());
    mockHeader = 0; // a pushed page that draws its own bar
    expect(layer(mount({ underTransparentHeader: true })).top).toBeGreaterThanOrEqual(59);
  });

  it('its pill in the middle of the strip under the camera, and at the end of the line under a header', () => {
    const atEnd = (root: ReactTestInstance) =>
      root.findAllByType('View' as never, { deep: true }).some(n => (StyleSheet.flatten(n.props.style) as { alignSelf?: string })?.alignSelf === 'flex-end');
    mockRun = husary();
    const seen = (props: React.ComponentProps<typeof TopActivity>) => {
      const root = mount(props);
      act(() => foldTopActivity());
      const was = atEnd(root);
      act(() => tree!.unmount());
      return was;
    };
    expect(seen({ headerless: true })).toBe(false);
    mockHeader = 106;
    expect(seen({ underTransparentHeader: true })).toBe(true);
    expect(seen({ top: 106, pillAt: 'center' })).toBe(false); // the muṣḥaf: a name at either side
  });

  it('lets the page under it be touched beside it', () => {
    mockRun = husary();
    const root = mount();
    expect(root.findAll(n => n.props.pointerEvents === 'box-none').length).toBeGreaterThan(0);
  });

  it('and no page makes room for it', () => {
    const tabTop = read('src/navigation/useTabPageTop.ts');
    expect(tabTop).toMatch(/return insets\.top \+ SPACING\.md;/);
    expect(tabTop).not.toMatch(/usePlaybackStatus|useQuranDownloadRun/);
    for (const page of ['src/screens/QuranScreen.tsx', 'src/screens/quran/TranslationSurahScreen.tsx', 'src/quran/MushafReader.tsx']) {
      expect(read(page)).not.toMatch(/stripShowsRun|useQuranDownloadRun/);
    }
    expect(sourceOf('src/screens/HomeScreen.tsx')).toMatch(/activityAnchor: \{ height: 0/);
  });
});

describe('it folds', () => {
  it('open when it is news, a pill a few seconds later, and open again at a press', () => {
    Object.assign(mockPlayback, { active: { surah: 18, ayah: 10 }, playing: true });
    mockRun = husary();
    const root = mount();
    expect(card(root)).toBe(true);
    act(() => jest.advanceTimersByTime(FOLD_AFTER_MS + 1));
    expect(card(root)).toBe(false);
    expect(texts(root)).toBe('18:10 | 25%');
    expect(pill(root).props.accessibilityLabel).toMatch(/^Al-Kahf 18:10, .*Husary 25%$/);
    act(() => pill(root).props.onPress());
    expect(card(root)).toBe(true);
  });

  it('not while it is being used', () => {
    mockRun = husary();
    const root = mount();
    act(() => jest.advanceTimersByTime(FOLD_AFTER_MS - 500));
    act(() => root.findAll(n => n.props.testID === 'top-activity-card' && n.props.onStartShouldSetResponderCapture)[0].props.onStartShouldSetResponderCapture());
    act(() => jest.advanceTimersByTime(FOLD_AFTER_MS - 500));
    expect(card(root)).toBe(true);
    act(() => jest.advanceTimersByTime(600));
    expect(card(root)).toBe(false);
  });

  it('not under a screen reader: a control that leaves by itself is one that is lost', async () => {
    screenReader.mockResolvedValue(true);
    mockRun = husary();
    foldTopActivity();
    const root = mount();
    await act(async () => {});
    act(() => jest.advanceTimersByTime(FOLD_AFTER_MS * 3));
    expect(card(root)).toBe(true);
  });

  it('leaves Today to its own copy exactly where Today draws one', () => {
    // A phone's browser is not the desktop layout: gated on the web, nobody drew it there.
    expect(read('src/navigation/TopActivity.tsx')).toContain("!(desktopLayout && name === 'TodayTab')");
    expect(read('src/screens/HomeScreen.tsx')).toMatch(/\{desktopLayout \? \([\s\S]*?<TopActivity top=\{0\} \/>/);
  });

  it('but folds in a browser, where react-native-web says yes to everybody', () => {
    // By the source: a platform that changes while the app runs is drawn differently for that alone.
    expect(read('src/hooks/useScreenReader.ts')).toMatch(/function useScreenReader[\s\S]*?if \(Platform\.OS === 'web'\) return undefined;\s*let live = true;/);
  });

  it('is news once: not on every screen, and not for each download of a queue', () => {
    const now = { playing: true, showsPlaying: true, downloading: false, showsDownload: false };
    noteTopActivity(now, 0);
    expect(topActivityOpen()).toBe(true);
    foldTopActivity();
    noteTopActivity(now, 1000); // the next screen's copy
    expect(topActivityOpen()).toBe(false);

    const down = { ...now, downloading: true, showsDownload: true };
    noteTopActivity(down, 2000);
    expect(topActivityOpen()).toBe(true);
    foldTopActivity();
    noteTopActivity(now, 3000); // one pack done
    noteTopActivity(now, 3100);
    noteTopActivity(down, 3500); // and the next begun
    expect(topActivityOpen()).toBe(false);
    noteTopActivity(now, 5000);
    noteTopActivity(down, 60_000); // a download of its own
    expect(topActivityOpen()).toBe(true);
  });

  it('keeps the news of a recitation begun in the player until there is a page to tell it on', () => {
    noteTopActivity({ playing: true, showsPlaying: false, downloading: false, showsDownload: false }, 0);
    expect(topActivityOpen()).toBe(false);
    noteTopActivity({ playing: true, showsPlaying: true, downloading: false, showsDownload: false }, 9000);
    expect(topActivityOpen()).toBe(true);
  });
});

describe('where it is mounted', () => {
  const tabs = read('src/navigation/MainTabs.tsx');
  const root = read('src/navigation/RootNavigator.tsx');

  it('on every tab and every pushed page, after the page', () => {
    expect(tabs).toMatch(/screenLayout=[\s\S]*?\{children\}[\s\S]*?<TopActivity headerless=/);
    expect(root).toMatch(/screenLayout=[\s\S]*?\{children\}[\s\S]*?<TopActivity underTransparentHeader=/);
  });

  it('asks for the player’s position only in the row that draws it', () => {
    const src = read('src/navigation/TopActivity.tsx');
    const gate = src.slice(src.indexOf('export function TopActivity'), src.indexOf('function Floating'));
    expect(gate).not.toMatch(/useProgress/);
    expect(gate).toMatch(/useIsActive\(\)/); // focused and in front: nothing is drawn in a pocket
    expect(src.match(/useProgressWhileActive\(500\)/g)).toHaveLength(1);
    expect(src).toMatch(/useContext\(HeaderHeightContext\) \?\? 0/); // the hook throws without a header
    expect(src).not.toMatch(/[▶✕❚⏮⏭]<\//); // drawn, not typed
  });

  it('the Quran page has no now-playing row of its own', () => {
    expect(sourceOf('src/screens/QuranScreen.tsx')).not.toMatch(/nowPlaying|usePlaybackStatus/);
  });
});
