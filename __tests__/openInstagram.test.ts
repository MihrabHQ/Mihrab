/**
 * Opening Mihrab's Instagram account: the Instagram app when the phone has
 * it, the browser when it does not, and never an error in the person's face.
 */
import { Linking, Platform } from 'react-native';
import { MIHRAB_INSTAGRAM, MIHRAB_INSTAGRAM_APP } from '../src/config/links';

let mockCatalyst = false;
jest.mock('../src/responsive/breakpoints', () => ({
  get isMacCatalyst() {
    return mockCatalyst;
  },
}));
import { openInstagram } from '../src/polish/openInstagram';

const os = (v: string) => Object.defineProperty(Platform, 'OS', { get: () => v, configurable: true });

describe('openInstagram', () => {
  const open = jest.spyOn(Linking, 'openURL');
  beforeEach(() => {
    open.mockReset();
    mockCatalyst = false;
  });
  afterAll(() => os('ios'));

  it('on Android, opens the page\'s web address the ordinary way, and names no app', async () => {
    os('android');
    open.mockResolvedValue(undefined);
    await expect(openInstagram()).resolves.toBe('link');
    // Not `instagram://user`, and not the Instagram app by name: both opened the app without the page.
    expect(open.mock.calls).toEqual([[MIHRAB_INSTAGRAM]]);
  });

  it('has no way left to hand a link to one named app', () => {
    const fs = require('fs') as typeof import('fs');
    for (const f of [
      'src/polish/openInstagram.ts',
      'src/native/SystemTheme.ts',
      'src/native/specs/NativeSystemTheme.ts',
      'android/app/src/main/java/com/prayer_times/SystemThemeModule.kt',
      'src/config/links.ts',
    ]) {
      const src = fs.readFileSync(f, 'utf8');
      expect(src).not.toMatch(/openUrlInApp|setPackage\(|com\.instagram\.android/);
    }
  });

  it('on iOS, opens the app\'s own address for the profile, and the browser when no app answers', async () => {
    os('ios');
    open.mockResolvedValue(undefined);
    await expect(openInstagram()).resolves.toBe('app');
    expect(open.mock.calls).toEqual([[MIHRAB_INSTAGRAM_APP]]);
    open.mockReset();
    open.mockImplementation(async url => {
      if (url === MIHRAB_INSTAGRAM_APP) throw new Error('no app');
      return undefined;
    });
    await expect(openInstagram()).resolves.toBe('link');
    expect(open.mock.calls).toEqual([[MIHRAB_INSTAGRAM_APP], [MIHRAB_INSTAGRAM]]);
  });

  it('every address is Mihrab\'s page, by name', () => {
    for (const url of [MIHRAB_INSTAGRAM, MIHRAB_INSTAGRAM_APP]) expect(url).toContain('mihrabhq');
  });

  it('on a Mac, on the desktop and on the web, opens the browser and never tries the app', async () => {
    for (const [platform, mac] of [['ios', true], ['web', false], ['windows', false]] as const) {
      os(platform);
      mockCatalyst = mac;
      open.mockReset();
      open.mockResolvedValue(undefined);
      await expect(openInstagram()).resolves.toBe('link');
      expect(open.mock.calls).toEqual([[MIHRAB_INSTAGRAM]]);
    }
  });

  it('does not throw when nothing can open it', async () => {
    os('android');
    open.mockRejectedValue(new Error('nothing'));
    await expect(openInstagram()).resolves.toBe('nowhere');
  });
});
