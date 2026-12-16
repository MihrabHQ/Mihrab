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

  it.each(['android', 'ios'])('on %s, opens the app when the phone has it, and goes no further', async platform => {
    os(platform);
    open.mockResolvedValue(undefined);
    await expect(openInstagram()).resolves.toBe('app');
    expect(open.mock.calls).toEqual([[MIHRAB_INSTAGRAM_APP]]);
  });

  it.each(['android', 'ios'])('on %s, opens the browser when no app answers', async platform => {
    os(platform);
    open.mockImplementation(async url => {
      if (url === MIHRAB_INSTAGRAM_APP) throw new Error('No Activity found to handle Intent');
      return undefined;
    });
    await expect(openInstagram()).resolves.toBe('browser');
    expect(open.mock.calls).toEqual([[MIHRAB_INSTAGRAM_APP], [MIHRAB_INSTAGRAM]]);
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
    open.mockRejectedValue(new Error('nothing'));
    await expect(openInstagram()).resolves.toBe('nowhere');
  });
});
