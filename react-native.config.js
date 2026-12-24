/**
 * What React Native's autolinking is told.
 *
 * react-native-track-player plays on iPhone, iPad and the Mac only: Android
 * has a player of our own (docs/media3-player-plan.md), and the library's
 * Android half, with the old ExoPlayer under it, stays out of the app.
 */
module.exports = {
  dependencies: {
    'react-native-track-player': { platforms: { android: null } },
  },
};
