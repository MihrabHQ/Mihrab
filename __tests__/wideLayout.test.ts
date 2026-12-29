/**
 * A wide window: the tabs down its side and pages of two columns
 * (responsive/wideLayout.ts, navigation/SideBar.tsx).
 */
import { placeOf } from '../src/navigation/SideBar';
import { SIDE_ICONS_FROM, SIDE_NAMES_FROM, SPLIT_GAP, SPLIT_MAX, sideBarFor, sideBarWidth, splitOf } from '../src/responsive/wideLayout';

describe('the bar at the side', () => {
  it('is there by the width of the window, and on no phone held upright', () => {
    expect(sideBarFor(430)).toBeNull();
    expect(sideBarFor(SIDE_ICONS_FROM - 1)).toBeNull();
    expect(sideBarFor(SIDE_ICONS_FROM)).toBe('icons');
    expect(sideBarFor(SIDE_NAMES_FROM)).toBe('names');
    expect(sideBarFor(3440)).toBe('names');
  });

  it('knows the tab under a pushed page, and the page on top of it', () => {
    const tabs = { index: 1, routes: [{ name: 'TodayTab' }, { name: 'QuranTab' }] };
    expect(placeOf({ index: 0, routes: [{ name: 'Home', state: tabs }] })).toEqual({ tab: 'QuranTab', top: 'Home' });
    expect(placeOf({ index: 1, routes: [{ name: 'Home', state: tabs }, { name: 'SettingsAbout' }] })).toEqual({ tab: 'QuranTab', top: 'SettingsAbout' });
    // Before the tabs have a state of their own: what they were asked for.
    expect(placeOf({ routes: [{ name: 'Home', params: { screen: 'LogTab' } }] }).tab).toBe('LogTab');
    expect(placeOf(undefined)).toEqual({ tab: 'TodayTab', top: 'Home' });
  });
});

describe('two columns', () => {
  it('fit the room beside the bar at every width, and are one on a narrow one', () => {
    expect(splitOf(720).on).toBe(false);
    for (let w = SIDE_ICONS_FROM; w <= 4000; w += 10) {
      const room = w - sideBarWidth(sideBarFor(w));
      const s = splitOf(room);
      expect(s.on).toBe(true);
      expect(s.first + SPLIT_GAP + s.second).toBe(s.width);
      expect(s.width + 2 * SPLIT_GAP).toBeLessThanOrEqual(room);
      expect(s.width).toBeLessThanOrEqual(SPLIT_MAX);
      expect(s.second).toBeGreaterThanOrEqual(s.first);
    }
  });
});
