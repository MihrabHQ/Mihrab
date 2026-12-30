// hover-ok: list-row / settings-row / sheet pressables. Hover-state
// treatment would visually noise these dense surfaces; the touch
// feedback (pressed opacity / ripple) is the right affordance here.
import { IS_WEB_APP } from '../../config/webApp';
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Linking, StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useTranslation } from 'react-i18next';
import { usePrayerSettings } from '../../context/PrayerSettingsContext';
import { useAppPalette } from '../../hooks/useAppPalette';
import { getInstalledAppVersionLabel } from '../../appVersion';
import type { RootStackParamList } from '../../navigation/types';
import { resetAppData } from '../../settings/storage';
import { DEFAULT_SETTINGS } from '../../settings/types';
import { ChangelogSheet } from '../../polish/ChangelogSheet';
import { NestedPageRows } from './NestedPageRows';
import { devicesSectionShown } from './subpages';
import {
  SettingsGroup,
  SettingsLinkRow,
  SettingsToggleRow,
} from './SettingsGroup';
import {
  MIHRAB_CONTACT,
  MIHRAB_INSTAGRAM_HANDLE,
  MIHRAB_INSTAGRAM_NAME,
  MIHRAB_WEBSITE,
  MIHRAB_WEBSITE_LABEL,
} from '../../config/links';
import { openInstagram } from '../../polish/openInstagram';
import { SPACING } from '../../theme/tokens';
import { TYPE } from '../../theme/typography';
import { clearCrash, loadPendingCrash, type PendingCrash } from '../../crash/crashReport';
import { dateLocale } from '../../i18n/dateLocale';
import { offerCrashReport } from '../../crash/CrashReportOffer';

/**
 * About card: the installed-version label and the GitHub link.
 *
 * The tip jar that used to head this card is gone. It was Play-flavour only,
 * which meant a section of the About screen that existed for some builds and
 * not others, an in-app purchase to maintain in two consoles, and a billing
 * dependency carried by every Play build for one optional button.
 */
function AboutCardImpl() {
  const { t, i18n } = useTranslation();
  const { palette } = useAppPalette();
  // A crash report still on the phone (crash/crashReport.ts): the row is
  // there only while there is one.
  const [crash, setCrash] = useState<PendingCrash | null>(null);
  useEffect(() => {
    let live = true;
    void loadPendingCrash()
      .then(found => {
        if (live) setCrash(found);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, []);
  const versionLabel = useMemo(() => getInstalledAppVersionLabel(), []);
  const navigation =
    useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { settings, updateSettings } = usePrayerSettings('dataStatsUnlocked', 'showDataStats');
  const [changelogOpen, setChangelogOpen] = useState(false);

  // Hidden "developer mode" unlock: tap the version 5× (resets after a 1.5 s
  // pause) to reveal the data-statistics toggle, à la Android developer mode.
  const versionTaps = useRef(0);
  const lastVersionTap = useRef(0);
  const onVersionTap = () => {
    if (settings.dataStatsUnlocked) return;
    const now = Date.now();
    versionTaps.current = now - lastVersionTap.current > 1500 ? 1 : versionTaps.current + 1;
    lastVersionTap.current = now;
    if (versionTaps.current >= 5) {
      versionTaps.current = 0;
      updateSettings({ dataStatsUnlocked: true, showDataStats: true });
      Alert.alert(
        t('dataStats.unlockedTitle', 'Data statistics enabled'),
        t(
          'dataStats.unlockedBody',
          'A statistics card now appears at the bottom of the home screen. Turn it off any time below.',
        ),
      );
    }
  };

  const goToBackup = () => navigation.navigate('Backup');

  // v2.7.28: replaying onboarding no longer wipes anything — it simply
  // reruns the welcome flow over the existing data. The destructive
  // wipe lives in its own clearly-labeled row below.
  const replayOnboarding = () => {
    updateSettings({ onboardingComplete: false });
    navigation.navigate('Onboarding');
  };

  const resetEverything = () => {
    // Destructive reset — wipes all data and walks the user through
    // onboarding again. Confirm before doing this so a stray tap can't
    // erase the journal / fasting log / settings.
    Alert.alert(
      t('settings.resetTitle', 'Reset the app?'),
      t(
        'settings.resetBody',
        'This wipes all settings, saved locations, journal entries, fasting log, and tasbih state, then takes you back to the onboarding flow. This cannot be undone.',
      ),
      [
        { text: t('common.cancel', 'Cancel'), style: 'cancel' },
        {
          text: t('settings.resetConfirm', 'Reset everything'),
          style: 'destructive',
          onPress: () => {
            void (async () => {
              try {
                await resetAppData();
              } catch (e) {
                console.warn('resetAppData failed:', e);
              }
              // Restore in-memory state to defaults so the running app
              // doesn't re-flush stale data into storage on the next
              // setting change. Auto-router on Home will pull the user
              // back to Onboarding once onboardingComplete=false.
              updateSettings({
                ...DEFAULT_SETTINGS,
                onboardingComplete: false,
                locationOnboardingComplete: false,
              });
              navigation.navigate('Onboarding');
            })();
          },
        },
      ],
    );
  };

  return (
    <>
      <SettingsGroup title={t('settings.sectionAbout')}>
        {/* "Rate Mihrab" was the first row here. It is on its own page
            now, Help Mihrab (below), beside the other ways to pass the
            app on: telling people, and the month's printable sheet. */}
        {/* "Show the app tour" was here. The tour is gone from first
            launch — the setup flow's last screen shows the user their own
            times instead of four slides describing them — and what it
            became is the sheet this row opens: the same one an update
            raises by itself, with nothing marked new because from here
            nothing is. See docs/design/onboarding-remake.md §9. */}
        <SettingsLinkRow
          title={t('whatsNew.title', 'What’s new')}
          help={t(
            'whatsNew.settingsHelp',
            'Everything that has changed, release by release.',
          )}
          onPress={() => setChangelogOpen(true)}
        />
        {crash ? (
          <SettingsLinkRow
            title={t('crash.aboutRow', 'Send the crash report')}
            help={t('crash.aboutRowHelp', {
              defaultValue: 'Mihrab closed unexpectedly on {{date}}. Email the report, or delete it.',
              date: new Date(crash.at).toLocaleDateString(dateLocale(i18n.language), { day: 'numeric', month: 'long' }),
            })}
            onPress={() =>
              offerCrashReport(
                crash,
                (key, fallback) => t(key, fallback),
                i18n.language,
                () => {
                  setCrash(null);
                  void clearCrash();
                },
              )
            }
          />
        ) : null}
        <SettingsLinkRow
          testID="about-contact"
          title={t('settings.contact')}
          help={t('settings.contactHelp')}
          onPress={() => void Linking.openURL(`mailto:${MIHRAB_CONTACT}`).catch(() => undefined)}
        />
        <SettingsLinkRow
          testID="about-privacy"
          title={t('settings.privacyPolicy')}
          help={t('settings.privacyPolicyHelp')}
          onPress={() => void Linking.openURL(`${MIHRAB_WEBSITE}/#privacy`).catch(() => undefined)}
        />
      </SettingsGroup>

      {/* Help Mihrab and Attributions, on their own pages. Eleven-point
          centred text under the version number read as small print; it is
          not small print. */}
      <NestedPageRows parent="SettingsAbout" />

      <SettingsGroup title={t('settings.dataAndPrivacy')}>
        {/* The backup's row is on Settings → Sync & backup, with sync:
            two answers to one question. It stays here only on a build
            with no such section (no folder to sync to, and not Android). */}
        {IS_WEB_APP || devicesSectionShown() ? null : (
          <SettingsLinkRow
            title={t('nav.backup')}
            help={t('backup.exportSection')}
            onPress={goToBackup}
          />
        )}
        {settings.dataStatsUnlocked ? (
          <SettingsToggleRow
            title={t('dataStats.toggle')}
            help={t('dataStats.toggleHelp')}
            value={settings.showDataStats}
            onValueChange={v => updateSettings({ showDataStats: v })}
          />
        ) : null}
        {/* What is done TO the data, with the data: running the setup
            again, and erasing everything. They were the last two rows of
            "About", under the version number's heading. */}
        <SettingsLinkRow
          title={t('settings.replayOnboarding')}
          help={t('settings.replayOnboardingHelp')}
          onPress={replayOnboarding}
        />
        {/* Last, and the only row that changes colour: a row that erases
            everything should not look like a row that opens things. */}
        <SettingsLinkRow
          destructive
          title={t('settings.resetApp', 'Reset app data')}
          help={t(
            'settings.resetAppHelp',
            'Erase all settings and data. Cannot be undone.',
          )}
          onPress={resetEverything}
        />
      </SettingsGroup>

      <View style={styles.versionBlock}>
        <Text
          suppressHighlighting
          onPress={onVersionTap}
          style={[styles.versionText, { color: palette.muted }]}>
          {t('settings.versionInstalled', { version: versionLabel })}
        </Text>
        {/* The website, not the repo. Someone who has scrolled to the foot
            of Settings wants to know about the app; the source tree is a
            different question, and it is still one tap away from the site
            and from the attributions page above. */}
        <Text
          accessibilityRole="link"
          accessibilityLabel={MIHRAB_WEBSITE_LABEL}
          style={[styles.versionLink, { color: palette.accent }]}
          onPress={() => {
            void Linking.openURL(MIHRAB_WEBSITE);
          }}>
          {MIHRAB_WEBSITE_LABEL}
        </Text>
        {/* And where the project speaks: the account, by its handle. */}
        <Text
          testID="about-instagram"
          accessibilityRole="link"
          accessibilityLabel={`${MIHRAB_INSTAGRAM_NAME} ${MIHRAB_INSTAGRAM_HANDLE}`}
          style={[styles.versionLink, { color: palette.accent }]}
          onPress={() => {
            void openInstagram();
          }}>
          {`${MIHRAB_INSTAGRAM_NAME} ${MIHRAB_INSTAGRAM_HANDLE}`}
        </Text>
      </View>

      {/* `since` is deliberately absent: opened from here, every release
          has been seen, and marking half the list new would be a lie
          about what this reader has already been told. */}
      <ChangelogSheet
        visible={changelogOpen}
        onClose={() => setChangelogOpen(false)}
      />
    </>
  );
}

export const AboutCard = memo(AboutCardImpl);

const styles = StyleSheet.create({
  versionBlock: {
    marginTop: SPACING.md,
    marginBottom: SPACING.xs,
    alignItems: 'center',
    gap: SPACING.xs,
  },
  versionText: {
    fontSize: TYPE.label.fontSize,
    textAlign: 'center',
  },
  versionLink: {
    fontSize: TYPE.label.fontSize,
    fontWeight: '400',
  },
});
