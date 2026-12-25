/**
 * Which player iPhone, iPad and the Mac play through: the library, unless this
 * launch was told to use our own (`-MihrabOwnPlayer YES`) and the build has it.
 * And seams.ts keeps the joins exactly where the player does not.
 */
const answers: { value: unknown } = { value: undefined };

function load(native: boolean) {
  let got: { player: unknown; joinsInPlayer: boolean; library: unknown; own: unknown };
  jest.isolateModules(() => {
    const rn = require('react-native');
    Object.defineProperty(rn, 'Settings', { configurable: true, get: () => ({ get: () => answers.value }) });
    if (native) rn.NativeModules.MihrabPlayer = { addListener: () => {}, removeListeners: () => {} };
    else delete rn.NativeModules.MihrabPlayer;
    const engine = require('../src/quran/audio/enginePlayer.ios');
    got = {
      player: engine.player,
      joinsInPlayer: engine.joinsInPlayer,
      library: require('react-native-track-player').default,
      own: require('../src/quran/audio/mihrabPlayer').default,
    };
  });
  return got!;
}

describe('the player on Apple devices', () => {
  it.each([undefined, null, false, 0, 'NO', 'no'])('is the library with the setting %p', value => {
    answers.value = value;
    const e = load(true);
    expect(e.player).toBe(e.library);
    expect(e.joinsInPlayer).toBe(false);
  });

  it.each([true, 1, 'YES'])('is our own with the setting %p', value => {
    answers.value = value;
    const e = load(true);
    expect(e.player).toBe(e.own);
    expect(e.joinsInPlayer).toBe(true);
  });

  it('is the library in a build that has no other, whatever was asked', () => {
    answers.value = true;
    const e = load(false);
    expect(e.player).toBe(e.library);
    expect(e.joinsInPlayer).toBe(false);
  });
});

it('Android always has its own, and the desktop’s stand-in never does', () => {
  jest.isolateModules(() => {
    expect(require('../src/quran/audio/enginePlayer.android').joinsInPlayer).toBe(true);
    expect(require('../src/quran/audio/enginePlayer.ts').joinsInPlayer).toBe(false);
  });
});
