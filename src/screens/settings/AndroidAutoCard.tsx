/**
 * Settings › Devices › Android Auto.
 *
 * There is nothing to switch on: with the app installed, Tilawah is among
 * the car's media apps (docs/android-auto-plan.md). The card says so, says
 * the one thing an install from F-Droid or GitHub needs done in Android
 * Auto itself, and holds the one choice: the next-prayer row.
 */
import { Platform } from 'react-native';
import { useTranslation } from 'react-i18next';
import { usePrayerSettings } from '../../context/PrayerSettingsContext';
import { SettingsGroup, SettingsToggleRow } from './SettingsGroup';

export function AndroidAutoCard() {
  const { t } = useTranslation();
  const { settings, updateSettings } = usePrayerSettings('carShowNextPrayer');
  if (Platform.OS !== 'android') return null;
  return (
    <SettingsGroup
      title={t('settings.androidAutoTitle', 'Android Auto')}
      footer={`${t(
        'settings.androidAutoHelp',
        'Tilawah is among the media apps in your car: carry on where you stopped, choose a surah, a juz or a reciter, or ask by voice (“Play Surah Yasin”). Nothing plays until you choose it.',
      )}\n\n${t(
        'settings.androidAutoUnknownSources',
        'Installed from F-Droid or GitHub? In Android Auto’s settings on the phone, tap the version number ten times, open Developer settings from the menu and turn on “Unknown sources”.',
      )}`}
    >
      <SettingsToggleRow
        testID="settings-car-next-prayer"
        title={t('settings.androidAutoNextPrayer', 'Show the next prayer')}
        help={t(
          'settings.androidAutoNextPrayerHelp',
          'A row at the top of Tilawah in the car with the next prayer and its time.',
        )}
        value={settings.carShowNextPrayer}
        onValueChange={next => updateSettings({ carShowNextPrayer: next })}
      />
    </SettingsGroup>
  );
}
