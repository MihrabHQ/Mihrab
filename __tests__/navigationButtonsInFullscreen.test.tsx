/**
 * Full screen in the muṣḥaf is the whole display.
 *
 * It hid the status bar and left a phone's navigation BUTTONS where they
 * were, a strip of the page theirs. They are put away with it now, and only
 * they are: under gestures there is nothing in the way but a hairline, and
 * hiding that would make every swipe back or home need a second go.
 */
import { readFileSync } from 'fs';
import path from 'path';
import * as React from 'react';
import { act } from 'react';
import { Platform } from 'react-native';
import { create } from 'react-test-renderer';
import { useVeilLift, VEIL_OUT_MS, VEIL_SETTLE_MS } from '../src/quran/fullscreenVeil';
import { useFootRoom } from '../src/quran/useFootRoom';
import { fullscreenFootRoom } from '../src/quran/phonePageGeometry';

let mockBottom = 0;
let mockButtons = true;
let mockInked: (() => Promise<void>) | undefined;
jest.mock('../src/native/specs/NativeMushafFont', () => ({
  __esModule: true,
  default: {
    get whenPageInked() {
      return mockInked;
    },
  },
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, left: 0, right: 0, bottom: mockBottom }),
}));
jest.mock('../src/navigation/tabBarInset', () => ({
  __esModule: true,
  useHasNavigationButtons: () => mockButtons,
}));

const read = (p: string) => readFileSync(path.join(__dirname, '..', p), 'utf8');

describe('the navigation buttons go in full screen', () => {
  const screen = read('src/screens/quran/MushafSurahScreen.tsx');
  const full = screen.slice(
    screen.indexOf('if (isFullscreen) {\n      navigation.setOptions({'),
    screen.indexOf('// Beside a vertical bar the screen draws its own title and column.'),
  );
  const rest = screen.slice(
    screen.indexOf('// Beside a vertical bar the screen draws its own title and column.'),
  );

  it('hidden in it, and back out of it, on buttons only', () => {
    expect(full).toContain('...(navButtons ? { navigationBarHidden: true } : null)');
    expect(rest).toContain('...(navButtons ? { navigationBarHidden: false } : null)');
    expect(screen).toContain('const navButtons = useHasNavigationButtons();');
    expect(read('src/navigation/tabBarInset.ts')).toMatch(
      /function useHasNavigationButtons\(\): boolean \{\s*return useButtonNavigation\(\)\.buttons === true;/,
    );
  });

  it('and back when the reader closes, whatever it was showing', () => {
    expect(rest).toMatch(/return \(\) => \{\s*navigation\.setOptions\(\{[^}]*navigationBarHidden: false/);
  });
});

describe.each(['src/quran/MushafPhoneReader.tsx', 'src/quran/MushafSpreadReader.tsx'])(
  '%s is laid out once, not again when the bar has gone',
  file => {
    const reader = read(file);

    it('takes the room at the foot from the mode', () => {
      expect(reader).toMatch(/paddingBottom: (vbar \? 0 : )?footRoom,/);
      expect(reader).not.toContain('paddingBottom: insets.bottom');
    });

    it('draws the veil, and lifts it only at the size the page will keep', () => {
      expect(reader).toContain('opacity: veil.opacity');
      // Not before the header is back, either: the page is laid out below it.
      expect(reader).toMatch(/const settling = headerDue \|\| /);
      expect(reader).toMatch(
        /useVeilLift\(\{ veil, ready: (geometry|availH) != null && !settling, layout: geometrySig, onLifted: draw(Beside|All) \}\)/,
      );
    });

    it('draws the pages out of sight after it, and never makes or unmakes a view for that', () => {
      expect(reader).toContain("isFullscreen ? 'full' : 'bars'");
      // A handler that comes and goes makes and unmakes its view natively,
      // and every page under it is taken out of the window on the way.
      expect(reader).toContain('onTouchStart={');
      expect(reader).not.toMatch(/onTouchStart=\{[^}\n]*undefined/);
    });
  },
);

describe('the veil comes off a page that has its ink', () => {
  const os = Platform.OS;
  let opacityLifts = 0;
  let pending = true;
  const veil = {
    opacity: {} as never,
    pending: () => pending,
    lift: () => {
      pending = false;
      opacityLifts += 1;
    },
  };
  function Reader({ ready, onLifted }: { ready: boolean; onLifted: () => void }) {
    useVeilLift({ veil, ready, layout: 'a', onLifted });
    return null;
  }
  beforeEach(() => {
    jest.useFakeTimers();
    opacityLifts = 0;
    pending = true;
    Platform.OS = 'android';
  });
  afterEach(() => {
    Platform.OS = os;
    jest.useRealTimers();
    mockInked = undefined;
  });

  it('not while its lines are being painted, nor before the page is ready', async () => {
    let inked: () => void = () => undefined;
    mockInked = () => new Promise<void>(done => (inked = done));
    const lifted = jest.fn();
    let tree!: ReturnType<typeof create>;
    act(() => {
      tree = create(<Reader ready={false} onLifted={lifted} />);
    });
    act(() => jest.advanceTimersByTime(500));
    expect(opacityLifts).toBe(0);
    act(() => tree.update(<Reader ready onLifted={lifted} />));
    act(() => jest.advanceTimersByTime(500));
    expect(opacityLifts).toBe(0);
    await act(async () => inked());
    expect(opacityLifts).toBe(1);
    // The rest is drawn when the fade is over, not during it.
    act(() => jest.advanceTimersByTime(VEIL_OUT_MS));
    expect(lifted).not.toHaveBeenCalled();
    act(() => jest.advanceTimersByTime(100));
    expect(lifted).toHaveBeenCalledTimes(1);
  });

  it('at once where a page is drawn as it is laid out', () => {
    act(() => {
      create(<Reader ready onLifted={() => undefined} />);
    });
    act(() => jest.advanceTimersByTime(VEIL_SETTLE_MS));
    expect(opacityLifts).toBe(1);
  });

  it('Android answers when no line on the screen is still being painted', () => {
    const kt = read('android/app/src/main/java/com/prayer_times/MushafLineView.kt');
    expect(kt).toContain('val awaited = firstInk && onScreen');
    expect(kt).toContain('if ((seen > 2 && inkDue <= 0) || waited >= INK_WAIT_MS) then()');
  });
});

describe('the room at the foot', () => {
  const seen: number[] = [];
  function Probe(props: { isFullscreen: boolean; landscape?: boolean }) {
    seen.push(useFootRoom({ landscape: false, bare: 7, ...props }));
    return null;
  }
  const at = (bottom: number, props: { isFullscreen: boolean; landscape?: boolean }) => {
    mockBottom = bottom;
    seen.length = 0;
    act(() => {
      if (tree) tree.update(<Probe {...props} />);
      else tree = create(<Probe {...props} />);
    });
    return seen[seen.length - 1];
  };
  let tree: ReturnType<typeof create> | null = null;
  beforeEach(() => {
    tree = null;
    mockButtons = true;
  });

  it('is its final size at once, before the buttons have moved', () => {
    expect(at(48, { isFullscreen: false })).toBe(48);
    // Asked away: still on screen for a few frames, then gone.
    expect(at(48, { isFullscreen: true })).toBe(7);
    expect(at(0, { isFullscreen: true })).toBe(7);
    // And back: the page is out of full screen before they are.
    expect(at(0, { isFullscreen: false })).toBe(48);
    expect(at(48, { isFullscreen: false })).toBe(48);
  });

  it('is remembered for each way up: on its side a phone has them at the side', () => {
    expect(at(48, { isFullscreen: false })).toBe(48);
    expect(at(0, { isFullscreen: false, landscape: true })).toBe(0);
    expect(at(0, { isFullscreen: false })).toBe(48);
  });

  it('is the system’s strip under gestures, in full screen too', () => {
    mockButtons = false;
    expect(at(24, { isFullscreen: false })).toBe(24);
    expect(at(24, { isFullscreen: true })).toBe(24);
  });
});

describe('what is left at the foot is the display’s own corners', () => {
  it('nothing on a square display', () => {
    expect(fullscreenFootRoom(0)).toBe(0);
  });

  it('more for a rounder corner, and never more than a gesture strip', () => {
    const rooms = [16, 32, 48, 64, 400].map(fullscreenFootRoom);
    expect([...rooms].sort((a, b) => a - b)).toEqual(rooms);
    expect(rooms[0]).toBeGreaterThan(0);
    expect(rooms[4]).toBe(24);
  });
});
