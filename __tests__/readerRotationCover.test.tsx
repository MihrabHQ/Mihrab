/**
 * A rotation must never show two pages.
 *
 * The pager's items are exactly one viewport wide and its scroll offset is
 * a multiple of that width. A rotation changes the width at once and the
 * offset a frame later (`reanchor`, in an effect), so in between a
 * landscape-wide window was showing an offset computed for a portrait-wide
 * item: two pages side by side, sliding into one. Reported as the reader
 * looking fragile, and it is — nothing about a phone muṣḥaf should ever
 * show a spread.
 */
import fs from 'fs';
import path from 'path';
import * as React from 'react';
import { act } from 'react';
import { create } from '../jest/tree';
import { Animated, NativeModules } from 'react-native';
import { SETTLING_MAX_MS, useRotationFade } from '../src/quran/rotationFade';
import { VEIL_OUT_MS, VEIL_SETTLE_MS } from '../src/quran/fullscreenVeil';

import {
  phoneGeometryFits,
  phonePageGeometry,
  geometryKey,
} from '../src/quran/phonePageGeometry';
import { sourceOf } from '../jest/sourceOf';

const read = (p: string) =>
  fs.readFileSync(path.join(__dirname, '..', p), 'utf8');

const portrait = {
  width: 390,
  height: 844,
  sideInset: 0,
  navPad: 0,
  listH: 720,
};
const landscape = { ...portrait, width: 844, height: 390, listH: 300 };

describe('a geometry knows which window it was computed for', () => {
  it('carries the item width', () => {
    expect(phonePageGeometry(portrait)!.pageWidth).toBe(390);
    expect(phonePageGeometry(landscape)!.pageWidth).toBe(844);
  });

  it('fits the window it came from, and no other', () => {
    const g = phonePageGeometry(portrait);
    expect(phoneGeometryFits(g, 390)).toBe(true);
    expect(phoneGeometryFits(g, 844)).toBe(false);
    expect(phoneGeometryFits(null, 390)).toBe(false);
  });

  // Two windows can want the same text width — landscape caps it at the
  // short side's zoom — so the width has to be part of the identity or a
  // stale geometry could pass for a fresh one.
  it('is part of what makes two geometries different', () => {
    expect(geometryKey(phonePageGeometry(portrait))).not.toBe(
      geometryKey(phonePageGeometry(landscape)),
    );
  });
});

describe('the pager is covered while the two disagree', () => {
  it.each([
    'src/quran/MushafPhoneReader.tsx',
    'src/quran/MushafSpreadReader.tsx',
  ])('%s covers it in the page colour', file => {
    const source = read(file);
    expect(source).toContain('pointerEvents="none"');
    expect(source).toMatch(
      /StyleSheet\.absoluteFill, \{ backgroundColor: pageBg \}/,
    );
  });
});

/**
 * And when they agree again, the page fades back in rather than cutting
 * in (`rotationFade.ts`). A turn is covered by the PLATFORM where it can
 * be — React hears about a rotation too late to hide its first frames —
 * and by a React sheet everywhere else.
 */
type NativeCover = { arm: jest.Mock; disarm: jest.Mock; lift: jest.Mock };

/** The platform, with — or without — the cover. */
function platformCover(native: NativeCover | null) {
  (NativeModules as Record<string, unknown>).MihrabRotationCover = native
    ? { ...native, getConstants: () => ({ enabled: true }) }
    : undefined;
}

describe('the rotation fade', () => {
  let opacity: Animated.Value | null = null;
  const value = () => (opacity as unknown as { __getValue(): number }).__getValue();

  function Probe({
    covered,
    settling,
    landscape: turned = false,
    active = true,
    onUncovered,
  }: {
    covered: boolean;
    settling?: boolean;
    onUncovered?: () => void;
    landscape?: boolean;
    active?: boolean;
  }) {
    opacity = useRotationFade({ covered, settling, landscape: turned, color: '#faf6ee', active, onUncovered });
    return null;
  }

  let timing: jest.SpyInstance;
  beforeEach(() => {
    jest.useFakeTimers();
    opacity = null;
    timing = jest.spyOn(Animated, 'timing');
  });
  afterEach(() => {
    timing.mockRestore();
    jest.useRealTimers();
  });

  describe('without the platform cover (the Mac, a resize, the tests)', () => {
    beforeEach(() => platformCover(null));

    it('does not fade the first page in — that is the opening, not a turn', () => {
      let tree: ReturnType<typeof create>;
      act(() => {
        tree = create(<Probe covered />);
      });
      expect(value()).toBe(0);
      act(() => tree.update(<Probe covered={false} />));
      act(() => jest.advanceTimersByTime(VEIL_SETTLE_MS + VEIL_OUT_MS));
      expect(value()).toBe(0);
      expect(timing).not.toHaveBeenCalled();
    });

    it('is opaque while a later cover is up, and fades once it is not', () => {
      let tree: ReturnType<typeof create>;
      act(() => {
        tree = create(<Probe covered />);
      });
      act(() => tree.update(<Probe covered={false} />));
      // The window turns.
      act(() => tree.update(<Probe covered landscape />));
      expect(value()).toBe(1);
      // The geometry fits again: nothing yet — the page gets its frames.
      act(() => tree.update(<Probe covered={false} landscape />));
      act(() => jest.advanceTimersByTime(VEIL_SETTLE_MS - 1));
      expect(timing).not.toHaveBeenCalled();
      expect(value()).toBe(1);
      act(() => jest.advanceTimersByTime(1));
      expect(timing).toHaveBeenCalledTimes(1);
      expect(timing.mock.calls[0][1]).toMatchObject({
        toValue: 0,
        duration: VEIL_OUT_MS,
        useNativeDriver: true,
      });
    });

    it('covers again at once if the window turns back before the fade', () => {
      let tree: ReturnType<typeof create>;
      act(() => {
        tree = create(<Probe covered />);
      });
      act(() => tree.update(<Probe covered={false} />));
      act(() => tree.update(<Probe covered landscape />));
      act(() => tree.update(<Probe covered={false} landscape />));
      act(() => tree.update(<Probe covered />));
      act(() => jest.advanceTimersByTime(VEIL_SETTLE_MS * 4));
      expect(timing).not.toHaveBeenCalled();
      expect(value()).toBe(1);
    });
  });

  describe('with the platform cover (Android, iPhone, iPad)', () => {
    const native: NativeCover = { arm: jest.fn(), disarm: jest.fn(), lift: jest.fn() };
    beforeEach(() => {
      platformCover(native);
      native.arm.mockClear();
      native.disarm.mockClear();
      native.lift.mockClear();
    });

    it('is armed in the page colour only while the reader is in front', () => {
      let tree: ReturnType<typeof create>;
      act(() => {
        tree = create(<Probe covered />);
      });
      expect(native.arm).toHaveBeenCalledTimes(1);
      expect(typeof native.arm.mock.calls[0][0]).toBe('number');
      act(() => tree.update(<Probe covered active={false} />));
      expect(native.disarm).toHaveBeenCalledTimes(1);
      act(() => tree.update(<Probe covered />));
      expect(native.arm).toHaveBeenCalledTimes(2);
      act(() => tree.unmount());
      expect(native.disarm).toHaveBeenCalledTimes(2);
    });

    it('leaves a turn to the platform, and lifts its cover once the page fits', () => {
      let tree: ReturnType<typeof create>;
      act(() => {
        tree = create(<Probe covered />);
      });
      act(() => tree.update(<Probe covered={false} />));
      // The phone turns: the platform has covered the window already, so
      // no React sheet goes up over it.
      act(() => tree.update(<Probe covered landscape />));
      expect(value()).toBe(0);
      act(() => tree.update(<Probe covered={false} landscape />));
      act(() => jest.advanceTimersByTime(VEIL_SETTLE_MS - 1));
      expect(native.lift).not.toHaveBeenCalled();
      act(() => jest.advanceTimersByTime(1));
      expect(native.lift).toHaveBeenCalledWith(VEIL_OUT_MS);
      expect(timing).not.toHaveBeenCalled();
    });

    const turnedAndFits = (props: { settling?: boolean; onUncovered?: () => void }) => {
      let tree!: ReturnType<typeof create>;
      act(() => {
        tree = create(<Probe covered />);
      });
      act(() => tree.update(<Probe covered={false} />));
      act(() => tree.update(<Probe covered landscape />));
      act(() => tree.update(<Probe covered={false} landscape {...props} />));
      return tree;
    };

    it('stays up while a size is still on its way, so no page is laid out again in view', () => {
      const tree = turnedAndFits({ settling: true });
      act(() => jest.advanceTimersByTime(VEIL_SETTLE_MS * 5));
      expect(native.lift).not.toHaveBeenCalled();
      act(() => tree.update(<Probe covered={false} landscape />));
      act(() => jest.advanceTimersByTime(VEIL_SETTLE_MS));
      expect(native.lift).toHaveBeenCalledTimes(1);
    });

    it('but never for good', () => {
      turnedAndFits({ settling: true });
      act(() => jest.advanceTimersByTime(SETTLING_MAX_MS));
      expect(native.lift).toHaveBeenCalledTimes(1);
    });

    it('says when its fade is over, and not before', () => {
      const back = jest.fn();
      turnedAndFits({ onUncovered: back });
      act(() => jest.advanceTimersByTime(VEIL_SETTLE_MS + VEIL_OUT_MS));
      expect(back).not.toHaveBeenCalled();
      act(() => jest.advanceTimersByTime(200));
      expect(back).toHaveBeenCalledTimes(1);
    });

    it('a page that changes size in front of the reader is not covered or lifted', () => {
      let tree!: ReturnType<typeof create>;
      act(() => {
        tree = create(<Probe covered />);
      });
      act(() => tree.update(<Probe covered={false} />));
      act(() => tree.update(<Probe covered={false} settling />));
      act(() => tree.update(<Probe covered={false} />));
      act(() => jest.advanceTimersByTime(SETTLING_MAX_MS * 2));
      expect(native.lift).not.toHaveBeenCalled();
      expect(value()).toBe(0);
    });

    it('still covers a change of size that is not a turn itself', () => {
      let tree: ReturnType<typeof create>;
      act(() => {
        tree = create(<Probe covered />);
      });
      act(() => tree.update(<Probe covered={false} />));
      // Same way up, new size — split screen, a fold: nothing native rose.
      act(() => tree.update(<Probe covered />));
      expect(value()).toBe(1);
      act(() => tree.update(<Probe covered={false} />));
      act(() => jest.advanceTimersByTime(VEIL_SETTLE_MS));
      expect(timing).toHaveBeenCalledTimes(1);
    });
  });

  it.each([
    'src/quran/MushafPhoneReader.tsx',
    'src/quran/MushafSpreadReader.tsx',
  ])('%s draws it over the pager and arms the platform cover', file => {
    const source = read(file);
    expect(source).toMatch(/useRotationFade\(\{[\s\S]*?color: pageBg,[\s\S]*?active: uiActive,/);
    expect(source).toMatch(
      /StyleSheet\.absoluteFill,\s*\{ backgroundColor: pageBg, opacity: rotationFade \}/,
    );
  });
});

describe('after a turn the page on show is drawn first', () => {
  const source = sourceOf('src/quran/MushafPhoneReader.tsx');
  it('the pages out of sight wait for the cover to have gone, or for a finger', () => {
    expect(source).toContain('onUncovered: drawBeside');
    expect(source).toContain('Math.abs(page - drawnAround) <= reach ? geometry : null');
    expect(source).toContain('if (reach < PAGES_EITHER_SIDE) drawAll();');
    // Whatever becomes of the cover, they are drawn.
    expect(source).toMatch(/setTimeout\(drawAll, reach === 0 \? VEIL_MAX_MS \* 2 : NEXT_PAGES_MS\)/);
  });
  it('and neither cover comes off while the page is settling', () => {
    expect(source).toContain('const settling = headerDue || geometryKey(live) !== geometryKey(settled);');
    expect(source).toContain('ready: geometry != null && !settling');
  });
  it('Android starts the fade after the frames that draw the page', () => {
    const kt = read('android/app/src/main/java/com/prayer_times/RotationCover.kt');
    expect(kt).toMatch(/view\.postOnAnimation \{\s*view\.postOnAnimation \{[\s\S]*?if \(overlay === view && lifting\)/);
  });
});

describe('the platform raises its cover at the turn itself', () => {
  it('Android: first thing in the configuration change, before anything draws', () => {
    const activity = read('android/app/src/main/java/com/prayer_times/MainActivity.kt');
    const body = activity.slice(activity.indexOf('override fun onConfigurationChanged'));
    expect(body.indexOf('RotationCover.onConfigurationChanged(this, newConfig)')).toBeGreaterThan(-1);
    expect(body.indexOf('RotationCover.onConfigurationChanged')).toBeLessThan(
      body.indexOf('super.onConfigurationChanged'),
    );
    expect(read('android/app/src/main/java/com/prayer_times/MihrabPackage.kt')).toContain(
      '"MihrabRotationCover" -> RotationCoverModule(reactContext)',
    );
  });

  it('iOS: in viewWillTransition, on the root view controller React Native is given', () => {
    const app = read('ios/PrayerApp/AppDelegate.swift');
    expect(app).toMatch(/override func createRootViewController\(\) -> UIViewController \{\s*MihrabRootViewController\(\)/);
    expect(app).toMatch(/override func viewWillTransition[\s\S]*?MihrabRotationCover\.shared\.willTransition/);
    expect(read('ios/PrayerApp.xcodeproj/project.pbxproj')).toContain('MihrabRotationCover.swift');
  });

  it('never on the Mac, where a window is resized rather than turned', () => {
    // The module's one constant, stated beside its contract.
    const module = read('ios/PrayerApp/MihrabRotationCover.mm');
    expect(module).toMatch(/#if TARGET_OS_MACCATALYST\s*BOOL enabled = NO;\s*#else\s*BOOL enabled = YES;/);
    expect(module).toMatch(/typedConstants<JS::NativeMihrabRotationCover::Constants>\(\{\.enabled = \(bool\)enabled\}\)/);
  });
});
