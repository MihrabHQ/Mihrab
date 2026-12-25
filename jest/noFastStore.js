/**
 * react-native-mmkv on a phone where it will not open: the launch's reads and
 * writes (src/boot/launchReads.ts) all go to AsyncStorage. For a test that
 * seeds AsyncStorage by hand, or reads there what the app wrote:
 *
 *   jest.mock('react-native-mmkv', () => require('../jest/noFastStore'));
 */
module.exports = {
  MMKV: class {
    constructor() {
      throw new Error('react-native-mmkv does not open in this test');
    }
  },
};
