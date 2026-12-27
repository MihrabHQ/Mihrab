/**
 * The settings' hooks for a test that mocks PrayerSettingsContext, from one
 * function that gives { settings, hydrated, updateSettings }:
 *
 *   jest.mock('../src/context/PrayerSettingsContext', () => ({
 *     ...require('../jest/settingsStandIn').settingsHooks(() => ({ settings: mockSettings, … })),
 *   }));
 *
 * A setting the reader did not name is not there to be read, as in the app.
 */
module.exports.settingsHooks = value => ({
  useAllPrayerSettings: value,
  usePrayerSettingsNow: () => () => value().settings,
  usePrayerSettings: (...keys) => {
    const all = value();
    return { ...all, settings: Object.fromEntries(keys.map(k => [k, all.settings?.[k]])) };
  },
});
