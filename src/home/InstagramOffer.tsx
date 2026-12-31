/**
 * "Mihrab is now on Instagram" — the home screen's one-time sheet about
 * the account. Who gets it, when, and who gets a line in the alerts offer
 * instead, is in `instagramTurn.ts`.
 *
 * The button opens the account in the Instagram app when the phone has
 * it, and in the browser when it does not (polish/openInstagram.ts). Nothing is fetched from Instagram and nothing is
 * sent to it: it is a link, like the website's at the foot of About.
 */
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import AsyncStorage from '../storage/appStorage';
import { openInstagram } from '../polish/openInstagram';
import { usePrayerSettings } from '../context/PrayerSettingsContext';
import { useAppPalette } from '../hooks/useAppPalette';
import { nativeInstallMs } from '../journal/installDate';
import { ResponsiveModal } from '../responsive/ResponsiveModal';
import { RADIUS, SPACING } from '../theme/tokens';
import { typeStyle } from '../theme/typography';
import { claimOffer } from './offerGap';
import {
  NOT_BEFORE_KEY,
  OFFER_KEY as FEATURES_OFFER_KEY,
  SKY_ASKED_KEY,
  offerHeldBack,
  offerNotBefore,
} from './HomeFeaturesOffer';
import { SKY_OFFER_KEY } from './SkyThemeOffer';
import {
  INSTAGRAM_NEW_SINCE_KEY,
  INSTAGRAM_TOLD_KEY,
  OFFER_DELAY_MS,
  instagramAudience,
  instagramOfferDue,
  type InstagramAudience,
} from './instagramTurn';

/**
 * Mounted once on the home screen. `ready` is the page's gate: settings
 * are loaded, setup is done and no other sheet has been shown this launch.
 */
export function InstagramOffer({ ready }: { ready: boolean }) {
  const { t } = useTranslation();
  const { palette } = useAppPalette();
  const { settings } = usePrayerSettings('appearance');
  const [audience, setAudience] = useState<InstagramAudience | null>(null);

  useEffect(() => {
    if (!ready) return undefined;
    let live = true;
    let timer: ReturnType<typeof setTimeout> | null = null;
    AsyncStorage.multiGet([
      INSTAGRAM_TOLD_KEY,
      INSTAGRAM_NEW_SINCE_KEY,
      FEATURES_OFFER_KEY,
      SKY_OFFER_KEY,
      SKY_ASKED_KEY,
      NOT_BEFORE_KEY,
    ])
      .then(rows => {
        if (!live) return;
        const got = Object.fromEntries(rows) as Record<string, string | null>;
        const newSince = got[INSTAGRAM_NEW_SINCE_KEY] ?? null;
        const due = instagramOfferDue({
          told: got[INSTAGRAM_TOLD_KEY] === '1',
          newSince,
          featuresOfferAnswered: got[FEATURES_OFFER_KEY] === '1',
          skyOfferSettled:
            got[SKY_OFFER_KEY] === '1' || got[SKY_ASKED_KEY] === '1' || settings.appearance === 'sky',
          heldBack: offerHeldBack(offerNotBefore(got[NOT_BEFORE_KEY] ?? null, nativeInstallMs()), Date.now()),
          now: Date.now(),
        });
        if (due !== 'ask') return;
        timer = setTimeout(() => {
          if (live) void claimOffer().then(mine => mine && live && setAudience(instagramAudience(newSince)));
        }, OFFER_DELAY_MS);
      })
      .catch(() => undefined);
    return () => {
      live = false;
      if (timer) clearTimeout(timer);
    };
    // Once: what had been answered when the screen opened decides this launch.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  const close = () => {
    setAudience(null);
    AsyncStorage.setItem(INSTAGRAM_TOLD_KEY, '1').catch(() => undefined);
  };

  const open = () => {
    close();
    void openInstagram();
  };

  const fresh = audience === 'new';

  return (
    <ResponsiveModal visible={audience !== null} onClose={close} closeLabel={t('common.close', 'Close')}>
      <View style={styles.sheet}>
        <View style={styles.head}>
          <Text accessibilityRole="header" style={[typeStyle('title3'), { color: palette.text }]}>
            {t(fresh ? 'instagramOffer.titleNew' : 'instagramOffer.titleNews')}
          </Text>
          <Text style={[typeStyle('footnote'), { color: palette.muted }]}>
            {t(fresh ? 'instagramOffer.bodyNew' : 'instagramOffer.bodyNews')}
          </Text>
        </View>
        <Pressable
          testID="instagram-offer-open"
          accessibilityRole="link"
          onPress={open}
          style={({ pressed }) => [
            styles.button,
            { backgroundColor: palette.accentSolid },
            pressed ? styles.pressed : null,
          ]}>
          <Text style={[typeStyle('headline'), { color: palette.onAccent }]}>
            {t('instagramOffer.open')}
          </Text>
        </Pressable>
        <Pressable
          testID="instagram-offer-not-now"
          accessibilityRole="button"
          onPress={close}
          style={({ pressed }) => [
            styles.button,
            { backgroundColor: palette.controlBg },
            pressed ? styles.pressed : null,
          ]}>
          <Text style={[typeStyle('headline'), { color: palette.text }]}>
            {t('onboarding.notNow')}
          </Text>
        </Pressable>
      </View>
    </ResponsiveModal>
  );
}

const styles = StyleSheet.create({
  sheet: { gap: SPACING.md },
  head: { gap: SPACING.xs },
  button: {
    alignItems: 'center',
    paddingVertical: SPACING.md,
    borderRadius: RADIUS.lg,
  },
  pressed: { opacity: 0.7 },
});
