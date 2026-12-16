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
const mockInApp = jest.fn();
jest.mock('../src/native/SystemTheme', () => ({ openUrlInApp: (...a: unknown[]) => mockInApp(...a) }));
import { openInstagram } from '../src/polish/openInstagram';

const os = (v: string) => Object.defineProperty(Platform, 'OS', { get: () => v, configurable: true });

describe('openInstagram', () => {
  const open = jest.spyOn(Linking, 'openURL');
  beforeEach(() => {
    open.mockReset();
    mockInApp.mockReset();
    mockCatalyst = false;
  });
  afterAll(() => os('ios'));

  it('on Android, hands the page\'s own address to the Instagram app by name, and goes no further', async () => {
    os('android');
    mockInApp.mockReturnValue(true);
    await expect(openInstagram()).resolves.toBe('app');
    // The profile's https address — not `instagram://user`, which opened the app's feed.
    expect(mockInApp.mock.calls).toEqual([['https://www.instagram.com/_u/mihrabhq/', 'com.instagram.android']]);
    expect(open).not.toHaveBeenCalled();
  });

  it('on Android without the Instagram app, opens the page in the browser', async () => {
    os('android');
    mockInApp.mockReturnValue(false);
    open.mockResolvedValue(undefined);
    await expect(openInstagram()).resolves.toBe('browser');
    expect(open.mock.calls).toEqual([[MIHRAB_INSTAGRAM]]);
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
    await expect(openInstagram()).resolves.toBe('browser');
    expect(open.mock.calls).toEqual([[MIHRAB_INSTAGRAM_APP], [MIHRAB_INSTAGRAM]]);
    expect(mockInApp).not.toHaveBeenCalled();
  });

  it('every address is Mihrab\'s page, by name', () => {
    for (const url of [MIHRAB_INSTAGRAM, MIHRAB_INSTAGRAM_APP, 'https://www.instagram.com/_u/mihrabhq/']) expect(url).toContain('mihrabhq');
  });

  it('on a Mac, on the desktop and on the web, opens the browser and never tries the app', async () => {
    for (const [platform, mac] of [['ios', true], ['web', false], ['windows', false]] as const) {
      os(platform);
      mockCatalyst = mac;
      open.mockReset();
      open.mockResolvedValue(undefined);
      await expect(openInstagram()).resolves.toBe('browser');
      expect(open.mock.calls).toEqual([[MIHRAB_INSTAGRAM]]);
    }
  });

  it('does not throw when nothing can open it', async () => {
    os('android');
    mockInApp.mockReturnValue(false);
    open.mockRejectedValue(new Error('nothing'));
    await expect(openInstagram()).resolves.toBe('nowhere');
  });
});
